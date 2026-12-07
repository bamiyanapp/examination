import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const d = require("./valuesDiagnosis.js");
const { CATEGORY_KEYS } = require("./valuesQuestions.js");

const fresh = () => d.emptyDiagnosis();

describe("定義", () => {
  it("すべての選択肢・学校像の重みは、既知の領域だけを指す。各領域は、2つ以上の場面で見られる", () => {
    const seen = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, new Set()]));
    for (const s of d.SCENARIOS) {
      expect(s.options.length).toBeGreaterThanOrEqual(2);
      expect(Object.keys(s.rephrase.labels).sort()).toEqual(s.options.map((o) => o.id).sort());
      for (const o of s.options) for (const k of Object.keys(o.weights)) { expect(CATEGORY_KEYS).toContain(k); seen[k].add(s.id); }
    }
    for (const c of d.CARDS) for (const k of Object.keys(c.weights)) { expect(CATEGORY_KEYS).toContain(k); seen[k].add(c.id); }
    for (const k of CATEGORY_KEYS) expect(seen[k].size, k).toBeGreaterThanOrEqual(2);
  });
});

describe("回答の記録", () => {
  it("選択・どちらも・わからないを記録する。元の状態は変えない。不正な値・未知の質問は、例外", () => {
    const s0 = fresh();
    const s1 = d.recordAnswer(s0, "s-home", "a");
    expect(s0.order).toEqual([]);
    expect(s1.answers["s-home"]).toBe("a");
    expect(d.recordAnswer(s1, "s-home", "both").answers["s-home"]).toBe("both");
    expect(d.recordAnswer(s0, "s-home", "unknown").rephrased["s-home"]).toBe(false);
    expect(() => d.recordAnswer(s0, "s-home", "z")).toThrow(d.DiagnosisError);
    expect(() => d.recordAnswer(s0, "nope", "a")).toThrow(d.DiagnosisError);
  });

  it("学校像への反応と、子どもの様子を記録する。不正は例外", () => {
    expect(d.recordReaction(fresh(), "c-arts", "love").reactions["c-arts"]).toBe("love");
    expect(() => d.recordReaction(fresh(), "c-arts", "great")).toThrow(d.DiagnosisError);
    expect(() => d.recordReaction(fresh(), "x", "love")).toThrow(d.DiagnosisError);
    expect(d.recordChildNote(fresh(), "  折り紙に夢中  ").childNote).toBe("折り紙に夢中");
    expect(d.recordChildNote(d.recordChildNote(fresh(), "a"), null).childNote).toBeNull();
    expect(() => d.recordChildNote(fresh(), "")).toThrow(d.DiagnosisError);
    expect(() => d.recordChildNote(fresh(), "あ".repeat(301))).toThrow(d.DiagnosisError);
  });
});

describe("プロフィール（重視度・確信度）", () => {
  it("回答が無ければ、すべて未確認（重視度は null）", () => {
    const p = d.computeProfile(fresh());
    for (const k of CATEGORY_KEYS) { expect(p.importance[k]).toBeNull(); expect(p.confidence[k]).toBe("unknown"); }
  });

  it("「わからない」は、根拠にしない（未確認のまま）", () => {
    const p = d.computeProfile(d.recordAnswer(fresh(), "s-home", "unknown"));
    expect(p.confidence.stem).toBe("unknown");
    expect(p.importance.stem).toBeNull();
  });

  it("選んだ側の領域は、重視度が上がり、確信度は、まず低。選ばなかった側は、やや下がる。「どちらも」は、中立（50）", () => {
    const chosen = d.computeProfile(d.recordAnswer(fresh(), "s-home", "a"));
    expect(chosen.importance.stem).toBeGreaterThan(50);
    expect(chosen.confidence.stem).toBe("low");
    expect(chosen.importance.social).toBeLessThan(50);
    expect(chosen.importance.social).toBeGreaterThan(40);
    const both = d.computeProfile(d.recordAnswer(fresh(), "s-home", "both"));
    expect(both.importance.stem).toBe(50);
  });

  it("負の重みは、重視度を下げる。根拠が重なって一致すると、確信度が上がる", () => {
    let s = d.recordAnswer(fresh(), "s-exam", "b");
    expect(d.computeProfile(s).importance.academics).toBeLessThan(50);
    s = d.recordAnswer(s, "s-homework", "b");
    s = d.recordAnswer(s, "s-class-style", "b");
    const p = d.computeProfile(s);
    expect(p.importance.academics).toBeLessThan(50);
    expect(p.confidence.academics).toBe("high");
  });

  it("根拠が食い違うと、確信度が上がらない", () => {
    let s = d.recordAnswer(fresh(), "s-exam", "a");
    s = d.recordAnswer(s, "s-class-style", "a");
    s = d.recordAnswer(s, "s-homework", "b");
    expect(["low", "mid"]).toContain(d.computeProfile(s).confidence.academics);
  });

  it("学校像への反応: ◎は上げ、×は下げ、?は根拠にしない", () => {
    expect(d.computeProfile(d.recordReaction(fresh(), "c-arts", "love")).importance.arts).toBeGreaterThan(50);
    expect(d.computeProfile(d.recordReaction(fresh(), "c-arts", "no")).importance.arts).toBeLessThan(50);
    expect(d.computeProfile(d.recordReaction(fresh(), "c-arts", "unknown")).importance.arts).toBeNull();
  });
});

describe("次にすること（nextStep）", () => {
  it("最初は、場面の質問を出す", () => {
    expect(d.nextStep(fresh()).kind).toBe("scenario");
  });

  it("「わからない」には、場面を変えて、1回だけ聞き直す。聞き直しても不明なら、次へ進む", () => {
    const s1 = d.recordAnswer(fresh(), "s-home", "unknown");
    const step = d.nextStep(s1);
    expect(step).toMatchObject({ kind: "rephrase" });
    expect(step.scenario.id).toBe("s-home");
    const s2 = d.recordAnswer(s1, "s-home", "unknown", { rephrase: true });
    expect(d.nextStep(s2).kind).toBe("scenario");
    expect(d.nextStep(s2).scenario.id).not.toBe("s-home");
    const s3 = d.recordAnswer(s1, "s-home", "a", { rephrase: true });
    expect(d.nextStep(s3).kind).toBe("scenario");
  });

  it("「わからない」が3問続くと、質問をやめて、学校像カードを提案する", () => {
    let s = fresh();
    for (const id of ["s-home", "s-homework", "s-failure"]) {
      s = d.recordAnswer(s, id, "unknown", { rephrase: true });
    }
    expect(d.nextStep(s).kind).toBe("suggest-cards");
    s = d.recordReaction(s, "c-arts", "love");
    expect(d.nextStep(s).kind).not.toBe("suggest-cards");
  });

  it("確信度が低い領域に関わる質問を、先に出す", () => {
    const s = d.recordAnswer(fresh(), "s-home", "a");
    const next = d.nextStep(s).scenario;
    expect(next.id).not.toBe("s-home");
  });

  it("場面の質問は、上限（12問）で終わり、学校像カードへ進む。カードは、上限（8枚）で終わる", () => {
    let s = fresh();
    for (const sc of d.SCENARIOS) s = d.recordAnswer(s, sc.id, "unknown", { rephrase: true });
    expect(d.nextStep(s).kind).not.toBe("scenario");
    for (const c of d.CARDS) s = d.recordReaction(s, c.id, "unknown");
    expect(d.nextStep(s).kind).toBe("done");
  });

  it("全領域の確信度が足りたら、done", () => {
    let s = fresh();
    for (const sc of d.SCENARIOS) s = d.recordAnswer(s, sc.id, sc.options[0].id);
    for (const c of d.CARDS) s = d.recordReaction(s, c.id, "love");
    expect(d.nextStep(s).kind).toBe("done");
  });
});

describe("Must / Avoid の提案", () => {
  it("確信度が高い領域だけ。重視度が高ければ Must、低ければ Avoid。確信度が低い領域は、提案しない", () => {
    let s = fresh();
    for (const id of ["s-exam", "s-homework", "s-class-style"]) s = d.recordAnswer(s, id, "b");
    const proposal = d.proposeMustAvoid(d.computeProfile(s));
    expect(proposal.avoid).toContain("academics");
    expect(proposal.must).not.toContain("academics");
    expect(d.proposeMustAvoid(d.computeProfile(d.recordAnswer(fresh(), "s-home", "a")))).toEqual({ must: [], avoid: [] });
  });
});

describe("buildDiagnosis（クライアントの入力の検証）", () => {
  it("検証して正規化し、プロフィールは、サーバー側で導出する（クライアントの値は使わない）", () => {
    const out = d.buildDiagnosis({
      childNote: "電車が好き",
      answers: { "s-home": "a", "s-exam": "unknown" },
      rephrased: { "s-exam": true },
      order: ["s-home", "s-exam"],
      reactions: { "c-arts": "love" },
      profile: { importance: { stem: 999 } },
    });
    expect(out.profile.importance.stem).toBeLessThanOrEqual(100);
    expect(out.rephrased["s-exam"]).toBe(true);
    expect(out.childNote).toBe("電車が好き");
    expect(out.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(out.profile.answered).toBe(2);
  });

  it("不正な入力は、例外", () => {
    expect(() => d.buildDiagnosis(null)).toThrow(d.DiagnosisError);
    expect(() => d.buildDiagnosis({ answers: { x: "a" } })).toThrow(d.DiagnosisError);
    expect(() => d.buildDiagnosis({ answers: { "s-home": "z" } })).toThrow(d.DiagnosisError);
    expect(() => d.buildDiagnosis({ answers: {}, order: ["s-home"] })).toThrow(d.DiagnosisError);
    expect(() => d.buildDiagnosis({ reactions: { "c-arts": "great" } })).toThrow(d.DiagnosisError);
    expect(d.buildDiagnosis({}).order).toEqual([]);
  });
});

describe("調整（強く・弱く）と、Must / Avoid の確定", () => {
  it("調整は、重視度をずらし、確信度を少なくとも中にする。上限は±2。不正は例外", () => {
    let s = d.recordAdjust(fresh(), "stem", 1);
    let p = d.computeProfile(s);
    expect(p.importance.stem).toBe(65);
    expect(p.confidence.stem).toBe("mid");
    s = d.recordAdjust(d.recordAdjust(d.recordAdjust(s, "stem", 1), "stem", 1), "stem", 1);
    expect(s.adjust.stem).toBe(2);
    expect(d.computeProfile(d.recordAdjust(fresh(), "stem", -1)).importance.stem).toBe(35);
    expect(() => d.recordAdjust(fresh(), "nope", 1)).toThrow(d.DiagnosisError);
    expect(() => d.recordAdjust(fresh(), "stem", 2)).toThrow(d.DiagnosisError);
    p = d.computeProfile(fresh());
    expect(p.importance.stem).toBeNull();
  });

  it("Must・Avoidは、確信度が高い領域だけ。wantは、いつでも", () => {
    let s = fresh();
    for (const id of ["s-exam", "s-homework", "s-class-style"]) s = d.recordAnswer(s, id, "b");
    expect(d.recordLevels(s, { academics: "avoid" }).levels).toEqual({ academics: "avoid" });
    expect(d.recordLevels(fresh(), { stem: "want" }).levels).toEqual({ stem: "want" });
    expect(() => d.recordLevels(fresh(), { stem: "must" })).toThrow(d.DiagnosisError);
    expect(() => d.recordLevels(s, { academics: "great" })).toThrow(d.DiagnosisError);
    expect(() => d.recordLevels(s, { nope: "want" })).toThrow(d.DiagnosisError);
    expect(() => d.recordLevels(s, [])).toThrow(d.DiagnosisError);
  });

  it("buildDiagnosis は、調整と levels も検証して取り込む", () => {
    const out = d.buildDiagnosis({ answers: { "s-exam": "b", "s-homework": "b", "s-class-style": "b" }, adjust: { stem: 1 }, levels: { academics: "avoid" } });
    expect(out.adjust).toEqual({ stem: 1 });
    expect(out.levels).toEqual({ academics: "avoid" });
    expect(() => d.buildDiagnosis({ adjust: { stem: 3 } })).toThrow(d.DiagnosisError);
    expect(() => d.buildDiagnosis({ levels: { stem: "must" } })).toThrow(d.DiagnosisError);
  });

  it("nextCard: 次の学校像を返す。出し尽くしたら null", () => {
    expect(d.nextCard(fresh()).id).toMatch(/^c-/);
    let s = fresh();
    for (const c of d.CARDS) s = d.recordReaction(s, c.id, "unknown");
    expect(d.nextCard(s)).toBeNull();
  });
});
