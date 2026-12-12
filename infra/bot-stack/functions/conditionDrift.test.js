import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { analyzeConditionDrift, topicsOf, TOPIC_KEYWORDS, MAX_SUGGESTIONS } = require("./conditionDrift.js");
const { LABELS } = require("./schoolBot.js");

// 質問の会話と、保存済みの条件のずれ（examination#1204）

const GROUPS = {
  basic: { establishment: null, coeducation: null, religion: null },
  philosophy: { summary: null, tags: null },
  access: { stations: null, schoolBus: null },
  life: { afterSchool: null, lunch: null, uniform: null },
  progression: { internalRate: null, internalRateScope: null, attitude: null, juniorHighExamSupport: null, note: null },
  admission: { year: null, capacity: null, fee: null, exams: null, parentInterview: null, competition: null, schedule: null, note: null },
};
const school = (id, name, over = {}) => ({ id, name, aliases: [], ...Object.fromEntries(Object.entries(GROUPS).map(([g, v]) => [g, { ...v, ...(over[g] ?? {}) }])) });
const kokuritsu = school("k", "国立大学附属小学校", { basic: { establishment: "国立" } });
const shiritsu = school("s", "成城学園初等学校", { basic: { establishment: "私立" } });
const schools = [kokuritsu, shiritsu];
const cond = (key, params, kind = "want", weight = 3) => ({ key, kind, params, weight });
const selection = (conditions) => ({ nearestStation: "喜多見", gender: null, conditions, commute: {} });
const turn = (q) => ({ q, a: "答え" });
const run = (history, sel) => analyzeConditionDrift({ history, selection: sel, schools, labels: LABELS });

describe("analyzeConditionDrift", () => {
  it("条件が未設定、または、会話が無いときは、何も提案しない", () => {
    expect(run([turn("スクールバスはありますか？")], selection([]))).toEqual([]);
    expect(run([], selection([cond("establishment", { anyOf: ["国立"] }, "must")]))).toEqual([]);
  });

  it("話に出た学校が、必須条件で外れるとき、その条件の見直しを提案する", () => {
    const sel = selection([cond("establishment", { anyOf: ["国立"] }, "must")]);
    const result = run([turn("成城学園初等学校について教えて")], sel);
    expect(result).toEqual([{ key: "establishment", label: "設置形態", reason: expect.stringContaining("成城学園初等学校") }]);
    expect(result[0].reason).toContain("必須の「設置形態」を満たしません");
  });

  it("話に出た学校が、条件に合えば、提案しない", () => {
    const sel = selection([cond("establishment", { anyOf: ["私立"] }, "must")]);
    expect(run([turn("成城学園初等学校について教えて")], sel)).toEqual([]);
  });

  it("条件に無い項目について質問していれば、条件に加えるかの確認を提案する", () => {
    const sel = selection([cond("establishment", { anyOf: ["私立"] })]);
    const result = run([turn("スクールバスはありますか？"), turn("給食は出ますか？")], sel);
    expect(result.map((r) => r.key)).toEqual(["schoolBus", "lunch"]);
    expect(result[0].reason).toContain("条件にありません");
  });

  it("すでに条件にある項目の質問は、提案しない", () => {
    const sel = selection([cond("schoolBus", { wanted: true })]);
    expect(run([turn("スクールバスはありますか？")], sel)).toEqual([]);
  });

  it("学校が外れる提案を先に、話題の提案を後に。同じ項目は、1つにまとめる。最大3件", () => {
    const sel = selection([cond("establishment", { anyOf: ["国立"] }, "must")]);
    const history = [turn("成城学園初等学校の学費は？"), turn("スクールバスは？"), turn("給食は？"), turn("共学ですか？"), turn("通学時間は？")];
    const result = run(history, sel);
    expect(result).toHaveLength(MAX_SUGGESTIONS);
    expect(result[0].key).toBe("establishment");
    expect(new Set(result.map((r) => r.key)).size).toBe(result.length);
  });

  it("答え（AIの文）は、判定に使わない。質問の文だけを見る", () => {
    expect(topicsOf([{ q: "どんな学校ですか？", a: "スクールバスがあります" }])).toEqual([]);
  });
});

describe("TOPIC_KEYWORDS", () => {
  it("辞書の項目は、すべて、条件の項目名（LABELS）に存在する", () => {
    for (const key of Object.keys(TOPIC_KEYWORDS)) expect(LABELS[key]).toBeTruthy();
  });
});
