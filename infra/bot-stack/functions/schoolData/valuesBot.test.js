import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const bot = require("./valuesBot.js");
const d = require("./valuesDiagnosis.js");

// 会話を、1通ずつ進める。保存（patch）は、本番と同じ検証（buildDiagnosis）を通して、次の通の「保存済み」にする
function session() {
  let saved = null;
  let diag = null;
  const log = [];
  const start = () => {
    const t = bot.startDiagnosis({ saved });
    diag = t.diag;
    log.push(t);
    return t;
  };
  const say = (text) => {
    const t = bot.handleDiagnosisMessage({ text, diag, saved });
    if (t.patch) saved = d.buildDiagnosis(t.patch.values.diagnosis);
    diag = t.diag;
    log.push(t);
    return t;
  };
  return { start, say, get saved() { return saved; }, get diag() { return diag; }, log };
}

describe("診断の会話", () => {
  it("始めると、前提を伝え、子どもの様子を聞く（スキップ可）", () => {
    const s = session();
    const t = s.start();
    expect(t.reply).toContain("答えは、決まっていなくて大丈夫");
    expect(t.diag.phase).toBe("note");
    expect(t.diag.choices).toContain("スキップ");
  });

  it("子どもの様子を保存し、場面の質問へ進む。選択肢は、番号と「どちらも」「わからない」", () => {
    const s = session();
    s.start();
    const t = s.say("電車が大好き");
    expect(s.saved.childNote).toBe("電車が大好き");
    expect(t.diag.phase).toBe("scenario");
    expect(t.reply).toContain("1. ");
    expect(t.diag.choices).toEqual(expect.arrayContaining(["1", "2", "どちらも", "わからない"]));
    expect(t.diag.choices.length).toBeLessThanOrEqual(13);
  });

  it("スキップすると、様子は保存せず、質問へ進む。300文字を超えたら、聞き直す", () => {
    const a = session();
    a.start();
    expect(a.say("スキップ").diag.phase).toBe("scenario");
    expect(a.saved).toBeNull();
    const b = session();
    b.start();
    const t = b.say("あ".repeat(301));
    expect(t.diag.phase).toBe("note");
    expect(t.reply).toContain("300文字以内");
  });

  it("場面の質問に、番号で答えると保存される。不正な入力は、同じ質問を聞き直し、保存しない", () => {
    const s = session();
    s.start();
    s.say("スキップ");
    const first = s.diag.pending.id;
    const bad = s.say("あいうえお");
    expect(bad.reply).toContain("番号か");
    expect(bad.diag.pending.id).toBe(first);
    expect(s.saved).toBeNull();
    s.say("1");
    expect(s.saved.answers[first]).toBeDefined();
    expect(s.saved.profile.answered).toBe(1);
  });

  it("「わからない」には、言い換えて、もう一度聞く。聞き直しても不明なら、次へ進む", () => {
    const s = session();
    s.start();
    s.say("スキップ");
    const first = s.diag.pending.id;
    const again = s.say("わからない");
    expect(again.reply).toContain("言い方を変えて");
    expect(again.diag.pending).toMatchObject({ id: first, rephrase: true });
    const next = s.say("わからない");
    expect(next.diag.pending.id).not.toBe(first);
    expect(s.saved.answers[first]).toBe("unknown");
    expect(s.saved.profile.confidence.stem).toBe("unknown");
  });

  it("「わからない」が続くと、学校像カードを提案する。「はい」でカード、「あとで」で、保存して終わる", () => {
    const s = session();
    s.start();
    s.say("スキップ");
    let t;
    for (let i = 0; i < 6 && s.diag.phase !== "suggest"; i += 1) t = s.say("わからない");
    expect(s.diag.phase).toBe("suggest");
    expect(t.reply).toContain("好き嫌い");
    const card = s.say("はい");
    expect(card.diag.phase).toBe("card");
    expect(card.reply).toContain("【");

    const s2 = session();
    s2.start();
    s2.say("スキップ");
    for (let i = 0; i < 6 && s2.diag.phase !== "suggest"; i += 1) s2.say("わからない");
    const later = s2.say("あとで");
    expect(later.exit).toBe(true);
    expect(later.reply).toContain("保存しました");
  });

  it("学校像カードへの反応を保存する。不正な入力は、聞き直す", () => {
    const s = session();
    s.start();
    s.say("スキップ");
    for (let i = 0; i < 6 && s.diag.phase !== "suggest"; i += 1) s.say("わからない");
    s.say("はい");
    const id = s.diag.pending.id;
    expect(s.say("まる").reply).toContain("選んでください");
    s.say("◎いい");
    expect(s.saved.reactions[id]).toBe("love");
  });

  it("最後まで進めると、傾向の要約と、確認が出る。「合っている」で、保存して終わる", () => {
    const s = session();
    s.start();
    s.say("スキップ");
    let guard = 0;
    while (!["summary"].includes(s.diag.phase) && guard < 40) {
      s.say(s.diag.phase === "card" ? "◎いい" : "1");
      guard += 1;
    }
    expect(s.diag.phase).toBe("summary");
    expect(s.log.at(-1).reply).toContain("ここまでの傾向です");
    expect(s.log.at(-1).diag.choices).toEqual(["合っている", "ちょっと違う", "わからない"]);
    const end = s.say("合っている");
    expect(["confirm", "done"]).toContain(end.diag.phase);
    if (end.diag.phase === "confirm") {
      const done = s.say("はい");
      expect(done.exit).toBe(true);
      expect(Object.keys(s.saved.levels).length).toBeGreaterThan(0);
    } else {
      expect(end.exit).toBe(true);
    }
  });

  it("「ちょっと違う」で、項目を選んで、強く・弱くできる。やめることもできる", () => {
    const s = session();
    s.start();
    s.say("スキップ");
    let guard = 0;
    while (s.diag.phase !== "summary" && guard < 40) {
      s.say(s.diag.phase === "card" ? "◎いい" : "1");
      guard += 1;
    }
    const before = s.saved.profile.importance.arts;
    const pick = s.say("ちょっと違う");
    expect(pick.diag.phase).toBe("adjust_pick");
    expect(pick.reply).toContain("芸術・表現教育");
    const artsNumber = String(["stem", "english", "academics", "arts"].indexOf("arts") + 1);
    expect(s.say(artsNumber).diag.phase).toBe("adjust_dir");
    const back = s.say("強く");
    expect(back.diag.phase).toBe("summary");
    expect(back.reply).toContain("直しました");
    expect(s.saved.adjust.arts).toBe(1);
    expect(s.saved.profile.importance.arts).toBeGreaterThan(before);
    s.say("ちょっと違う");
    expect(s.say("やめる").diag.phase).toBe("summary");
  });

  it("確定の確認で「いいえ」なら、Must・Avoidにしない", () => {
    const s = session();
    s.start();
    s.say("スキップ");
    let guard = 0;
    while (s.diag.phase !== "summary" && guard < 40) {
      s.say(s.diag.phase === "card" ? "◎いい" : "1");
      guard += 1;
    }
    const t = s.say("合っている");
    if (t.diag.phase === "confirm") {
      const done = s.say("いいえ");
      expect(done.exit).toBe(true);
      expect(s.saved.levels).toEqual({});
    }
  });

  it("途中で止めても、保存済みの診断から、続きを再開できる", () => {
    const s = session();
    s.start();
    s.say("電車が好き");
    s.say("1");
    const resumed = bot.startDiagnosis({ saved: s.saved });
    expect(resumed.reply).toContain("前回の続きから");
    expect(resumed.diag.phase).toBe("scenario");
  });

  it("状態が壊れていても、最初から始められる", () => {
    expect(bot.handleDiagnosisMessage({ text: "1", diag: null, saved: null }).diag.phase).toBe("note");
    expect(bot.handleDiagnosisMessage({ text: "1", diag: { phase: "zzz" }, saved: null }).diag.phase).toBe("note");
  });
});
