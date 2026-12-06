import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { CATEGORIES, CATEGORY_KEYS, QUESTIONS, maxPointsPerCategory } = require("./valuesQuestions");
const { ValuesError, validateAnswers, validateLevels, deriveProfile, buildParentValues, nextQuestion } = require("./valuesProfile");

describe("質問の定義", () => {
  it("10の領域と、Q1〜Q9の9問がある。STEP 1→2→3に分かれている", () => {
    expect(CATEGORIES).toHaveLength(10);
    expect(QUESTIONS.map((q) => q.id).sort()).toEqual(["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9"]);
    expect(new Set(QUESTIONS.map((q) => q.step))).toEqual(new Set([1, 2, 3]));
  });

  it("選択肢のidは、重複せず、重みは、10領域のどれかに、1〜3点で付く", () => {
    const ids = QUESTIONS.flatMap((q) => (q.options ?? q.pairs).map((o) => o.id));
    expect(new Set(ids).size).toBe(ids.length);
    const weights = QUESTIONS.flatMap((q) => (q.type === "pairs" ? q.pairs.flatMap((p) => [p.a.weights, p.b.weights]) : q.options.map((o) => o.weights)));
    for (const w of weights) {
      for (const [key, points] of Object.entries(w)) {
        expect(CATEGORY_KEYS).toContain(key);
        expect(points).toBeGreaterThanOrEqual(1);
        expect(points).toBeLessThanOrEqual(3);
      }
    }
  });

  it("対立軸は、両側に、望むこと（want）と避けたいこと（avoid）の文がある", () => {
    for (const q of QUESTIONS.filter((x) => x.type === "pairs")) {
      for (const p of q.pairs) for (const side of [p.a, p.b]) expect(side.want && side.avoid && side.label).toBeTruthy();
    }
  });

  it("領域の満点は、答えた質問だけでも数えられる", () => {
    const all = maxPointsPerCategory();
    const q1Only = maxPointsPerCategory(["q1"]);
    for (const key of CATEGORY_KEYS) expect(q1Only[key]).toBeLessThanOrEqual(all[key]);
    expect(q1Only.english).toBe(3);
    // 複数選択（最大3つ）は、stemの点が高い上位3つ（3点・1点・1点）を、足す
    expect(q1Only.stem).toBe(5);
  });
});

describe("validateAnswers", () => {
  it("単一・複数・対立軸の回答を、正規化して返す（重複は除く。空の回答は、取り除く）", () => {
    const r = validateAnswers({ q3: "q3-think", q1: ["q1-solve", "q1-solve", "q1-voice"], q4: { "q4-rule": "B", "q4-grade": "BOTH" }, q2: [] });
    expect(r).toEqual({ q3: "q3-think", q1: ["q1-solve", "q1-voice"], q4: { "q4-rule": "B", "q4-grade": "BOTH" } });
  });

  it("未知の質問・選択肢・選びすぎ・不正な形は、ValuesError", () => {
    expect(() => validateAnswers({ q99: "x" })).toThrow(ValuesError);
    expect(() => validateAnswers({ q3: "q3-nothing" })).toThrow(ValuesError);
    expect(() => validateAnswers({ q1: ["q1-solve", "q1-logic", "q1-english", "q1-create"] })).toThrow("選べるのは3つまで");
    expect(() => validateAnswers({ q1: "q1-solve" })).toThrow(ValuesError);
    expect(() => validateAnswers({ q4: { "q4-rule": "C" } })).toThrow(ValuesError);
    expect(() => validateAnswers({ q4: { "q4-none": "A" } })).toThrow(ValuesError);
    expect(() => validateAnswers({ q4: ["A"] })).toThrow(ValuesError);
    expect(() => validateAnswers(null)).toThrow(ValuesError);
  });
});

describe("validateLevels（Must / Want / Avoid）", () => {
  it("領域ごとの水準を、検証して返す。null・空は、外す。未指定は、空", () => {
    expect(validateLevels({ stem: "must", english: "want", sports: "avoid", arts: null, nature: "" })).toEqual({ stem: "must", english: "want", sports: "avoid" });
    expect(validateLevels(undefined)).toEqual({});
  });

  it("未知の領域・水準は、ValuesError", () => {
    expect(() => validateLevels({ unknown: "must" })).toThrow(ValuesError);
    expect(() => validateLevels({ stem: "maybe" })).toThrow(ValuesError);
    expect(() => validateLevels("must")).toThrow(ValuesError);
  });
});

describe("deriveProfile", () => {
  const answers = validateAnswers({
    q1: ["q1-solve", "q1-voice", "q1-english"],
    q2: ["q2-stem", "q2-inquiry"],
    q3: "q3-think",
    q4: { "q4-rule": "B", "q4-compete": "B", "q4-grade": "BOTH" },
  });

  it("答えた質問を満点として、領域ごとの重視度（0〜100）を出す", () => {
    const { importance } = deriveProfile(answers);
    expect(importance.stem).toBeGreaterThanOrEqual(60);
    expect(importance.autonomy).toBeGreaterThanOrEqual(60);
    expect(importance.discipline).toBe(0);
    for (const v of Object.values(importance)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
  });

  it("重視度の高い領域と、選んだ側の対立軸から、希望する学校像を作る。「どちらも同程度」は、何も足さない", () => {
    const { ideal } = deriveProfile(answers);
    expect(ideal.want).toContain("探究型・プロジェクト型の学習や、科学・プログラミングに力を入れている");
    expect(ideal.want).toContain("協力して学ぶ場面が多い");
    expect(ideal.avoid).toEqual(["過度に競争的な校風", "過度に管理的な校風"]);
    expect(ideal.want.join()).not.toContain("学力を高める教育");
  });

  it("1問も答えていなければ、すべてnull（推測しない）。学校像も、空", () => {
    const p = deriveProfile({});
    expect(Object.values(p.importance).every((v) => v === null)).toBe(true);
    expect(p.ideal).toEqual({ want: [], avoid: [] });
  });

  it("希望する学校像は、最大6行に絞る", () => {
    const all = validateAnswers({ q4: Object.fromEntries(QUESTIONS.find((q) => q.id === "q4").pairs.map((p) => [p.id, "A"])), q9: Object.fromEntries(QUESTIONS.find((q) => q.id === "q9").pairs.map((p) => [p.id, "B"])) });
    const { ideal } = deriveProfile(all);
    expect(ideal.want.length).toBeLessThanOrEqual(6);
    expect(ideal.avoid.length).toBeLessThanOrEqual(6);
  });
});

describe("buildParentValues", () => {
  it("回答とMust/Want/Avoidを検証し、プロフィールを回答から導出して、回答日時を付ける（クライアントのプロフィールは、使わない）", () => {
    const v = buildParentValues({ answers: { q3: "q3-think" }, levels: { stem: "must" }, profile: { importance: { stem: 999 } } }, new Date("2026-12-06T03:00:00.000Z"));
    expect(v.levels).toEqual({ stem: "must" });
    expect(v.profile.importance.stem).toBeLessThanOrEqual(100);
    expect(v.answeredAt).toBe("2026-12-06T03:00:00.000Z");
    expect(() => buildParentValues("x")).toThrow(ValuesError);
  });
});

describe("nextQuestion（段階的に出す）", () => {
  it("STEP 1 → 2 → 3 の順に、未回答の質問を、1つ返す。すべて答え済みなら null", () => {
    expect(nextQuestion({}).step).toBe(1);
    const answerFor = (q) => {
      if (q.type === "single") return q.options[0].id;
      if (q.type === "multi") return [q.options[0].id];
      return { [q.pairs[0].id]: "A" };
    };
    const all = Object.fromEntries(QUESTIONS.map((q) => [q.id, answerFor(q)]));
    expect(nextQuestion(all)).toBeNull();
    const step1 = QUESTIONS.filter((q) => q.step === 1).map((q) => q.id);
    const answeredStep1 = Object.fromEntries(step1.map((id) => [id, all[id]]));
    expect(nextQuestion(answeredStep1).step).toBe(2);
  });
});
