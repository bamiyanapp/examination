import { describe, it, expect } from "vitest";
import { scoreSchools, normalizeConditions, CONDITION_KEYS, DEFAULT_WEIGHT, TOP_COUNT } from "./scoring.js";
import { loadSchools } from "./index.js";

// 検証済みの学校データではなく、点数計算に必要な項目だけを持つ最小の学校（未指定の項目は null＝未確認）
const GROUPS = {
  basic: { establishment: null, coeducation: null, religion: null },
  philosophy: { summary: null, tags: null },
  access: { stations: null, schoolBus: null },
  life: { afterSchool: null, lunch: null, uniform: null },
  progression: { internalRate: null, internalRateScope: null, attitude: null, juniorHighExamSupport: null, note: null },
  admission: { year: null, capacity: null, fee: null, exams: null, parentInterview: null, competition: null, schedule: null, note: null },
};
const school = (id, over = {}) => ({
  id,
  name: id,
  ...Object.fromEntries(Object.entries(GROUPS).map(([g, v]) => [g, { ...v, ...(over[g] ?? {}) }])),
});
const must = (key, params, weight) => ({ key, kind: "must", params, weight });
const want = (key, params, weight) => ({ key, kind: "want", params, weight });
const find = (r, id) => r.ranked.find((x) => x.schoolId === id);

describe("必須の足切り", () => {
  it("必須を満たさない学校は、候補から外し、理由を返す", () => {
    const r = scoreSchools({
      schools: [school("near"), school("far")],
      conditions: [must("commuteTime", { maxMinutes: 60 })],
      commuteMinutes: { near: 40, far: 90 },
    });
    expect(r.ranked.map((x) => x.schoolId)).toEqual(["near"]);
    expect(r.excluded).toEqual([{ schoolId: "far", name: "far", reasons: [{ key: "commuteTime", label: "通学時間" }] }]);
  });

  it("必須が未確認の学校は、外さずに残し、未確認の条件を示す", () => {
    const r = scoreSchools({ schools: [school("a")], conditions: [must("commuteTime", { maxMinutes: 60 })] });
    expect(r.excluded).toEqual([]);
    expect(find(r, "a").unknownMust).toEqual(["commuteTime"]);
  });

  it("複数の必須のうち、1つでも満たさなければ、外す（理由はすべて返す）", () => {
    const r = scoreSchools({
      schools: [school("a", { basic: { establishment: "公立", coeducation: "女子校" } })],
      conditions: [must("establishment", { anyOf: ["私立"] }), must("coeducation", { anyOf: ["共学"] })],
    });
    expect(r.excluded[0].reasons.map((x) => x.key)).toEqual(["establishment", "coeducation"]);
  });
});

describe("年間の学費の条件（examination#986）", () => {
  const cost = (id, annualTotal) => school(id, {}) && { ...school(id), cost: annualTotal === undefined ? undefined : { annualTotal, year: "2026年度" } };
  it("上限以下=満たす。超えたら満たさず、超過が大きいほど適合度が下がる。調べていない学校は未確認", () => {
    const r = scoreSchools({
      schools: [cost("安", 800000), cost("ちょうど", 1000000), cost("やや高い", 1250000), cost("高い", 2000000), cost("不明", undefined)],
      conditions: [want("annualCost", { maxYen: 1000000 })],
    });
    const byId = Object.fromEntries(r.ranked.map((x) => [x.schoolId, x]));
    expect(byId["安"].score).toBe(100);
    expect(byId["ちょうど"].score).toBe(100);
    expect(byId["やや高い"].score).toBe(50);
    expect(byId["高い"].score).toBe(0);
    expect(byId["不明"].coverage).toBe(0);
  });
  it("必須にすると、上限を超える学校は外れる（未確認は残る）", () => {
    const r = scoreSchools({ schools: [cost("安", 800000), cost("高い", 2000000), cost("不明", undefined)], conditions: [must("annualCost", { maxYen: 1000000 })] });
    expect(r.ranked.map((x) => x.schoolId).sort()).toEqual(["不明", "安"]);
    expect(r.excluded.map((x) => x.id ?? x.schoolId)).toEqual(["高い"]);
  });
});

describe("給食の条件（examination#982）", () => {
  it("給食あり=満たす。注文制・なし=満たさない。調べていない学校は未確認。wanted:false は、逆", () => {
    const lunch = (type) => school(type ?? "none", { life: { lunch: type ? { type } : null } });
    const r = scoreSchools({
      schools: [lunch("給食"), lunch("注文制"), lunch("なし"), lunch(null)],
      conditions: [must("lunch", {})],
    });
    expect(r.ranked.map((x) => x.schoolId).sort()).toEqual(["none", "給食"]);
    expect(r.excluded.map((x) => x.id ?? x.schoolId)).toEqual(expect.arrayContaining(["注文制", "なし"]));
    const not = scoreSchools({ schools: [lunch("給食"), lunch("なし")], conditions: [must("lunch", { wanted: false })] });
    expect(not.ranked.map((x) => x.schoolId)).toEqual(["なし"]);
  });
});

describe("希望の点数", () => {
  it("点数は、重みつきの適合度の平均（100点満点）。重みで順位が変わる", () => {
    const schools = [
      school("P", { access: { schoolBus: { available: true } }, basic: { religion: "なし" } }),
      school("Q", { access: { schoolBus: { available: false } }, basic: { religion: "カトリック" } }),
    ];
    const bus = (w) => want("schoolBus", {}, w);
    const rel = (w) => want("religion", { anyOf: ["カトリック"] }, w);
    const busHeavy = scoreSchools({ schools, conditions: [bus(5), rel(1)] });
    expect(busHeavy.ranked.map((x) => [x.schoolId, x.score])).toEqual([["P", 83.3], ["Q", 16.7]]);
    const religionHeavy = scoreSchools({ schools, conditions: [bus(1), rel(5)] });
    expect(religionHeavy.ranked.map((x) => x.schoolId)).toEqual(["Q", "P"]);
  });

  it("重みを省略すると、既定の重みになる", () => {
    const [c] = normalizeConditions([want("schoolBus", {})]);
    expect(c.weight).toBe(DEFAULT_WEIGHT);
  });

  it("未確認の条件は、0点にせず、分母に入れない（確認できた割合を coverage で返す）", () => {
    const r = scoreSchools({
      schools: [school("a", { access: { schoolBus: { available: true } } })],
      conditions: [want("commuteTime", { maxMinutes: 60 }), want("schoolBus", {})],
    });
    const a = r.ranked[0];
    expect(a.score).toBe(100);
    expect(a.coverage).toBeCloseTo(0.5, 5);
    expect(a.breakdown.map((b) => b.status)).toEqual(["unknown", "met"]);
    expect(a.breakdown[0].points).toBe(0);
  });

  it("各条件の points の合計が、score に（丸めの誤差内で）一致する", () => {
    const r = scoreSchools({
      schools: [school("a", { access: { schoolBus: { available: false } }, basic: { establishment: "私立" } })],
      conditions: [want("schoolBus", {}, 2), want("establishment", { anyOf: ["私立"] }, 5), want("coeducation", { anyOf: ["共学"] }, 3)],
    });
    const a = r.ranked[0];
    const sum = a.breakdown.reduce((s, b) => s + b.points, 0);
    expect(Math.abs(sum - a.score)).toBeLessThan(0.2);
    expect(a.score).toBeCloseTo(71.4, 5);
  });

  it("確認できた希望が1つも無い学校は、score が null で、最後に並べる", () => {
    const r = scoreSchools({
      schools: [school("unknown"), school("known", { access: { schoolBus: { available: false } } })],
      conditions: [want("schoolBus", {})],
    });
    expect(r.ranked.map((x) => [x.schoolId, x.score])).toEqual([["known", 0], ["unknown", null]]);
  });

  it("同点なら、確認できた割合が高い順、それも同じなら名前順", () => {
    const bus = { access: { schoolBus: { available: true } } };
    const r = scoreSchools({
      schools: [school("b", bus), school("a", bus), school("c", { ...bus, basic: { establishment: "私立" } })],
      conditions: [want("schoolBus", {}), want("establishment", { anyOf: ["私立"] })],
    });
    expect(r.ranked.map((x) => [x.schoolId, x.score, x.coverage])).toEqual([
      ["c", 100, 1],
      ["a", 100, 0.5],
      ["b", 100, 0.5],
    ]);
  });

  it("上位3校だけを top3 に返す。3校に満たなければ、あるだけ返す", () => {
    const four = ["a", "b", "c", "d"].map((id) => school(id));
    expect(scoreSchools({ schools: four, conditions: [] }).top3).toHaveLength(TOP_COUNT);
    expect(scoreSchools({ schools: four.slice(0, 2), conditions: [] }).top3).toHaveLength(2);
    expect(scoreSchools({ schools: [], conditions: [] })).toEqual({ ranked: [], top3: [], excluded: [] });
  });

  it("条件が無ければ、全校を名前順に返し、score は null", () => {
    const r = scoreSchools({ schools: [school("b"), school("a")], conditions: [] });
    expect(r.ranked.map((x) => [x.schoolId, x.score, x.coverage])).toEqual([["a", null, 1], ["b", null, 1]]);
  });
});

describe("条件ごとの適合度", () => {
  const fitOf = (s, condition, extra = {}) => scoreSchools({ schools: [s], conditions: [condition], ...extra }).ranked[0].breakdown[0];

  it("通学時間: 上限以内は1、上限を超えると下がり、50%超過で0", () => {
    const c = want("commuteTime", { maxMinutes: 60 });
    const at = (m) => fitOf(school("a"), c, { commuteMinutes: { a: m } });
    expect(at(60)).toMatchObject({ fit: 1, status: "met" });
    expect(at(75)).toMatchObject({ fit: 0.5, status: "partial" });
    expect(at(90)).toMatchObject({ fit: 0, status: "unmet" });
    expect(at(120).fit).toBe(0);
  });

  it("スクールバス: wanted を false にすると、バスが無い学校を選べる", () => {
    const noBus = school("a", { access: { schoolBus: { available: false } } });
    expect(fitOf(noBus, want("schoolBus", {})).fit).toBe(0);
    expect(fitOf(noBus, want("schoolBus", { wanted: false })).fit).toBe(1);
  });

  it("教育理念: 指定したタグのうち、一致した割合", () => {
    const s = school("a", { philosophy: { tags: ["少人数", "国際・語学"] } });
    const b = fitOf(s, want("philosophyTags", { anyOf: ["少人数", "探究・科学"] }));
    expect(b).toMatchObject({ fit: 0.5, met: true, status: "met" });
    expect(fitOf(s, want("philosophyTags", { anyOf: ["自然・体験"] }))).toMatchObject({ fit: 0, met: false });
  });

  it("内部進学: 下限に届かなければ、割合で下がる", () => {
    const s = school("a", { progression: { internalRate: 60 } });
    expect(fitOf(s, want("internalRate", { minPercent: 80 }))).toMatchObject({ fit: 0.75, met: false });
    expect(fitOf(s, want("internalRate", { minPercent: 50 }))).toMatchObject({ fit: 1, met: true });
  });

  it("内部進学が特定の性別だけの学校: 性別が分からなければ未確認、対象外なら0", () => {
    const girlsOnly = school("a", { progression: { internalRate: 80, internalRateScope: "女子のみ" } });
    const c = want("internalRate", { minPercent: 50 });
    expect(fitOf(girlsOnly, c).status).toBe("unknown");
    expect(fitOf(girlsOnly, c, { gender: "男子" })).toMatchObject({ fit: 0, status: "unmet" });
    expect(fitOf(girlsOnly, c, { gender: "女子" })).toMatchObject({ fit: 1, status: "met" });
    const r = scoreSchools({ schools: [girlsOnly], conditions: [must("internalRate", { minPercent: 50 })], gender: "男子" });
    expect(r.excluded).toHaveLength(1);
  });

  it("内部進学率が未確認（性別の制限は無い）なら、未確認", () => {
    expect(fitOf(school("a"), want("internalRate", { minPercent: 50 })).status).toBe("unknown");
  });

  it("避けたい考査: 含まれていれば0、含まれていなければ1、未確認なら未確認", () => {
    const c = want("examsExclude", { exams: ["ペーパー"] });
    expect(fitOf(school("a", { admission: { exams: ["面接", "ペーパー"] } }), c).fit).toBe(0);
    expect(fitOf(school("a", { admission: { exams: ["面接"] } }), c).fit).toBe(1);
    expect(fitOf(school("a"), c).status).toBe("unknown");
  });

  it("保護者面接・中学受験サポート・設置形態・共学別学・宗教", () => {
    const s = school("a", {
      admission: { parentInterview: true },
      progression: { juniorHighExamSupport: false },
      basic: { establishment: "国立", coeducation: "共学", religion: "カトリック" },
    });
    expect(fitOf(s, want("parentInterview", {})).fit).toBe(1);
    expect(fitOf(s, want("juniorHighExamSupport", {})).fit).toBe(0);
    expect(fitOf(s, want("establishment", { anyOf: ["私立"] })).fit).toBe(0);
    expect(fitOf(s, want("coeducation", { anyOf: ["共学"] })).fit).toBe(1);
    expect(fitOf(s, want("religion", { anyOf: ["カトリック", "プロテスタント"] })).fit).toBe(1);
  });

  it("すべての条件が、未確認（null）の学校でも、例外なく動く", () => {
    const keys = {
      commuteTime: { maxMinutes: 60 },
      schoolBus: {},
      annualCost: { maxYen: 1000000 },
      lunch: {},
      establishment: { anyOf: ["私立"] },
      coeducation: { anyOf: ["共学"] },
      religion: { anyOf: ["なし"] },
      philosophyTags: { anyOf: ["少人数"] },
      internalRate: { minPercent: 50 },
      juniorHighExamSupport: {},
      examsExclude: { exams: ["ペーパー"] },
      parentInterview: {},
    };
    expect(Object.keys(keys).sort()).toEqual([...CONDITION_KEYS].sort());
    const r = scoreSchools({ schools: [school("a")], conditions: Object.entries(keys).map(([k, p]) => want(k, p)) });
    expect(r.ranked[0].breakdown.every((b) => b.status === "unknown")).toBe(true);
    expect(r.ranked[0].score).toBeNull();
  });
});

describe("条件の検証", () => {
  it("未知の条件・不正なkind・不正な重み・不正なparamsは、例外にする", () => {
    expect(() => normalizeConditions("x")).toThrow("配列");
    expect(() => normalizeConditions([{ key: "unknown", kind: "want" }])).toThrow("未知の条件");
    expect(() => normalizeConditions([{ key: "schoolBus", kind: "maybe" }])).toThrow("kind");
    expect(() => normalizeConditions([want("schoolBus", {}, 0)])).toThrow("weight");
    expect(() => normalizeConditions([want("schoolBus", {}, 6)])).toThrow("weight");
    expect(() => normalizeConditions([want("schoolBus", {}, 2.5)])).toThrow("weight");
    expect(() => normalizeConditions([want("commuteTime", { maxMinutes: -1 })])).toThrow("params");
    expect(() => normalizeConditions([want("establishment", { anyOf: [] })])).toThrow("params");
    expect(() => normalizeConditions([want("internalRate", { minPercent: 120 })])).toThrow("params");
  });
});

describe("純粋性", () => {
  it("入力を書き換えず、同じ入力なら同じ結果を返す", () => {
    const schools = [school("a", { access: { schoolBus: { available: true } } }), school("b")];
    const conditions = [want("schoolBus", {}, 4), must("commuteTime", { maxMinutes: 60 })];
    const commuteMinutes = { a: 30, b: 50 };
    const snapshot = JSON.stringify({ schools, conditions, commuteMinutes });
    const first = scoreSchools({ schools, conditions, commuteMinutes });
    const second = scoreSchools({ schools, conditions, commuteMinutes });
    expect(JSON.stringify({ schools, conditions, commuteMinutes })).toBe(snapshot);
    expect(second).toEqual(first);
  });
});

describe("実データ（最初の3校）", () => {
  // 学校データは、今後増える（#835）。この3校を前提にしたテストなので、増えても壊れないよう、3校に固定する
  const FIRST_THREE = ["成城学園初等学校", "国本小学校", "聖ドミニコ学園小学校"];
  const schools = loadSchools().filter((s) => FIRST_THREE.includes(s.name));
  const idOf = (name) => schools.find((s) => s.name === name).id;

  it("最初の3校が、読み込めている", () => {
    expect(schools).toHaveLength(FIRST_THREE.length);
  });

  it("宗教を希望すると、カトリックの学校が先頭に来る。内訳から理由が分かる", () => {
    const r = scoreSchools({
      schools,
      conditions: [want("religion", { anyOf: ["カトリック"] }, 5), want("schoolBus", {}, 2)],
    });
    expect(r.top3[0].name).toBe("聖ドミニコ学園小学校");
    expect(r.top3[0].breakdown.map((b) => b.key)).toEqual(["religion", "schoolBus"]);
    // バスも宗教も未確認の学校（国本）は、点数が出ない。成城は、バスが「なし」と確認できたため（examination#864）、点数が出る
    expect(r.ranked.find((x) => x.name === "国本小学校").score).toBeNull();
  });

  it("通学時間を必須にすると、家庭の入力値で足切りされる", () => {
    const commuteMinutes = { [idOf("成城学園初等学校")]: 30, [idOf("国本小学校")]: 90, [idOf("聖ドミニコ学園小学校")]: 45 };
    const r = scoreSchools({ schools, conditions: [must("commuteTime", { maxMinutes: 60 })], commuteMinutes });
    expect(r.excluded.map((x) => x.name)).toEqual(["国本小学校"]);
    expect(r.ranked.map((x) => x.name).sort()).toEqual(["成城学園初等学校", "聖ドミニコ学園小学校"].sort());
  });

  it("内部進学は、男子の場合、女子のみの学校（聖ドミニコ）が対象外になる", () => {
    const r = scoreSchools({ schools, conditions: [must("internalRate", { minPercent: 70 })], gender: "男子" });
    expect(r.excluded.map((x) => x.name)).toContain("聖ドミニコ学園小学校");
    expect(r.ranked.map((x) => x.name)).toContain("成城学園初等学校");
  });
});
