import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { compareValues, byGap, levelOf } = require("./partnerCompare");
const { formatPartnerReply } = require("./partnerSummary");

const values = (importance, confidence = "high") => ({ importance, confidence: Object.fromEntries(Object.keys(importance).map((k) => [k, confidence])) });

describe("levelOf", () => {
  it("65以上は強い、35以下は弱い、その間はふつう", () => {
    expect([levelOf(90), levelOf(65), levelOf(50), levelOf(35), levelOf(10)]).toEqual(["強い", "強い", "ふつう", "弱い", "弱い"]);
  });
});

describe("compareValues", () => {
  it("どちらかが診断前なら null", () => {
    expect(compareValues(null, values({ stem: 80 }))).toBeNull();
    expect(compareValues(values({ stem: 80 }), null)).toBeNull();
  });

  it("同じ段階は「一致」、違う段階は「違う点」。確信度が低い領域・未回答の領域は「まだ比べられない」", () => {
    const self = values({ stem: 80, english: 50, sports: 20, arts: null });
    const partner = { importance: { stem: 90, english: 80, sports: 25, arts: 70 }, confidence: { stem: "high", english: "high", sports: "low", arts: "high" } };
    const result = compareValues(self, partner);
    expect(result.agree).toEqual(["STEM・探究教育"]);
    expect(result.differ).toEqual([{ label: "英語・国際教育", self: "ふつう", partner: "強い" }]);
    expect(result.unknown).toContain("体育・身体能力");
    expect(result.unknown).toContain("芸術・表現教育");
  });

  it("NaNや文字列の重視度は「ふつう」に倒さず、まだ比べられない扱いにする", () => {
    const self = values({ stem: Number.NaN, english: "80" });
    const partner = values({ stem: 80, english: 80 });
    const result = compareValues(self, partner);
    expect(result.agree).not.toContain("STEM・探究教育");
    expect(result.differ.map((d) => d.label)).not.toContain("英語・国際教育");
    expect(result.unknown).toContain("STEM・探究教育");
    expect(result.unknown).toContain("英語・国際教育");
  });

  // 相手側を50（ふつう）にし、壊れた値が「ふつう」に倒れたら「一致」に出て失敗するようにする（#1376）
  it.each([
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["数字の文字列", "50"],
    ["数字でない文字列", "abc"],
    ["オブジェクト", {}],
    ["null", null],
    ["undefined", undefined],
  ])("重視度が%sなら、自分・パートナーのどちら側でも、まだ比べられない扱いにする", (_name, broken) => {
    const normal = values({ stem: 50 });
    for (const result of [compareValues(values({ stem: broken }), normal), compareValues(normal, values({ stem: broken }))]) {
      expect(result.agree).toEqual([]);
      expect(result.differ).toEqual([]);
      expect(result.unknown).toContain("STEM・探究教育");
    }
  });

  it.each([
    [0, "弱い"],
    [50, "ふつう"],
    [100, "強い"],
  ])("重視度が数値の%dなら「%s」として比べる", (value, level) => {
    const same = compareValues(values({ stem: value }), values({ stem: value }));
    expect(same.agree).toEqual(["STEM・探究教育"]);
    expect(same.unknown).not.toContain("STEM・探究教育");

    const other = value === 50 ? 100 : 50;
    const different = compareValues(values({ stem: value }), values({ stem: other }));
    expect(different.agree).toEqual([]);
    expect(different.differ).toEqual([{ label: "STEM・探究教育", self: level, partner: levelOf(other) }]);
  });
});

describe("byGap", () => {
  it("強い⇔弱い を先に、1段階の差を後にする", () => {
    const sorted = byGap([
      { label: "A", self: "強い", partner: "ふつう" },
      { label: "B", self: "強い", partner: "弱い" },
    ]);
    expect(sorted.map((d) => d.label)).toEqual(["B", "A"]);
  });
});

describe("LINEの「パートナー」の返信（話し合いのポイント）", () => {
  const base = { label: "パートナー", conditions: [], latestResult: null };
  const self = { label: "自分", conditions: [], values: values({ stem: 80, english: 20 }), latestResult: null };

  it("比較できるときは、一致・違う点を出す。診断の回答の自由入力は出さない", () => {
    const partner = { ...base, values: values({ stem: 85, english: 80 }), comparison: compareValues(self.values, values({ stem: 85, english: 80 })) };
    const reply = formatPartnerReply({ self, partners: [partner] });
    expect(reply).toContain("【話し合いのポイント】");
    expect(reply).toContain("一致している点: STEM・探究教育");
    expect(reply).toContain("・英語・国際教育（自分: 弱い ／ パートナー: 強い）");
  });

  it("比較できないとき（パートナーが診断前）は、出さない", () => {
    const reply = formatPartnerReply({ self, partners: [{ ...base, values: null, comparison: null }] });
    expect(reply).not.toContain("話し合いのポイント");
  });
});
