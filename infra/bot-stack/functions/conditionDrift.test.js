import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { analyzeConditionDrift, analyzeDrift, reviewChoice, topicsOf, TOPIC_KEYWORDS, VALUE_TOPIC_KEYWORDS, MAX_SUGGESTIONS } = require("./conditionDrift.js");
const { buildDiagnosis } = require("./schoolData/valuesDiagnosis.js");
const { CATEGORY_KEYS } = require("./schoolData/valuesQuestions.js");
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


// 診断の志向とのずれ・会話の途中の確認（examination#1210）
describe("analyzeDrift（条件と、診断の志向）", () => {
  // 学力・進学実績（academics）の確信度が高い診断。避けたいとしている
  const diagnosis = buildDiagnosis({ answers: { "s-exam": "b", "s-homework": "b", "s-class-style": "b" }, levels: { academics: "avoid" } });
  const strong = school("g", "進学重視学園小学校", { basic: { establishment: "私立" } });
  strong.education = { academics: { level: "strong", evidence: "x" } };
  const plain = school("p", "のびのび学園小学校", { basic: { establishment: "私立" } });
  plain.education = { academics: { level: "none", evidence: "x" } };
  const withDiag = (conditions = []) => ({ ...selection(conditions), values: { parent: null, child: null, diagnosis } });
  const runAll = (history, sel, extra = {}) => analyzeDrift({ history, selection: sel, schools: [strong, plain, kokuritsu, shiritsu], labels: LABELS, ...extra });

  it("話に出た学校が、避けたいとした領域に当たるとき、志向の見直しを提案する", () => {
    const result = runAll([turn("進学重視学園小学校について教えて")], withDiag());
    expect(result).toEqual([{ id: "values:academics", kind: "values", key: "academics", label: "学力・進学実績", reason: expect.stringContaining("避けたいとした「学力・進学実績」に当たります") }]);
    expect(reviewChoice(result[0])).toBe("志向を見直す:学力・進学実績");
  });
  it("避けたいとした領域に当たらない学校なら、提案しない", () => {
    expect(runAll([turn("のびのび学園小学校について教えて")], withDiag())).toEqual([]);
  });
  it("避けたいとした領域について、質問しているとき、志向の見直しを提案する", () => {
    const result = runAll([turn("進学実績はどのくらいですか？")], withDiag());
    expect(result.map((r) => r.id)).toEqual(["values:academics"]);
    expect(result[0].reason).toContain("診断では、避けたいとしています");
  });
  it("診断が無ければ、志向の提案はしない", () => {
    expect(runAll([turn("進学実績はどのくらいですか？")], selection([cond("establishment", { anyOf: ["私立"] })]))).toEqual([]);
  });
  it("条件と志向の提案を、合わせて返す。idは、条件が condition:項目、志向が values:領域。条件が未設定でも、志向は提案する", () => {
    const sel = withDiag([cond("establishment", { anyOf: ["私立"] })]);
    const result = runAll([turn("進学実績は？"), turn("スクールバスはありますか？")], sel);
    expect(result.map((r) => r.id).sort()).toEqual(["condition:schoolBus", "values:academics"]);
    expect(result.find((r) => r.kind === "condition").label).toBe("スクールバス");
  });
  it("すでに提案した項目（suggested）は、繰り返さない", () => {
    const sel = withDiag([cond("establishment", { anyOf: ["私立"] })]);
    const history = [turn("進学実績は？"), turn("スクールバスはありますか？")];
    expect(runAll(history, sel, { suggested: ["values:academics"] }).map((r) => r.id)).toEqual(["condition:schoolBus"]);
    expect(runAll(history, sel, { suggested: ["values:academics", "condition:schoolBus"] })).toEqual([]);
  });
  it("すでに提案した項目に、枠を取られず、新しい項目を、最大3件まで出す", () => {
    const sel = selection([cond("establishment", { anyOf: ["私立"] })]);
    const history = [turn("スクールバスは？"), turn("給食は？"), turn("共学ですか？"), turn("学費は？")];
    const result = runAll(history, sel, { suggested: ["condition:schoolBus", "condition:lunch"] });
    expect(result.map((r) => r.key).sort()).toEqual(["annualCost", "coeducation"]);
  });
});

describe("VALUE_TOPIC_KEYWORDS", () => {
  it("辞書の領域は、すべて、診断の領域に存在する", () => {
    for (const key of Object.keys(VALUE_TOPIC_KEYWORDS)) expect(CATEGORY_KEYS).toContain(key);
  });
});
