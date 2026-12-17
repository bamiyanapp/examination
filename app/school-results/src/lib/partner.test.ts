import { describe, expect, it } from "vitest";
import { compare, hasAnyDifference, topCategories, type Partner } from "./partner";

// 価値観診断（examination#939）の夫婦比較（段階7・#997）。確信度が低い領域は
// 決めつけない、という方針を固定する。
const partner = (overrides: Partial<Partner> = {}): Partner => ({
  label: "パートナー",
  updatedAt: "",
  conditions: [],
  values: null,
  latestResult: null,
  ...overrides,
});

describe("topCategories", () => {
  it("重視度65以上で、確信度が中以上の領域だけを、重視度の高い順に出す", () => {
    const values = {
      importance: { stem: 80, english: 90, sports: 70, arts: 64, nature: null },
      confidence: { stem: "mid", english: "low", sports: "high", arts: "high", nature: "high" },
      answered: 10,
    };
    expect(topCategories(values)).toEqual(["STEM・探究教育", "体育・身体能力"]);
  });

  it("診断前（null）なら空", () => {
    expect(topCategories(null)).toEqual([]);
  });
});

describe("compare", () => {
  it("条件の片側だけ・重みの違いを分ける", () => {
    const mine = partner({
      conditions: [
        { key: "commute", kind: "must", weight: null, text: "通学30分以内" },
        { key: "lunch", kind: "want", weight: 1, text: "給食" },
      ],
    });
    const other = partner({
      conditions: [
        { key: "commute", kind: "want", weight: null, text: "通学30分以内" },
        { key: "pool", kind: "want", weight: 1, text: "プール" },
      ],
    });
    const result = compare(mine, other);
    expect(result.onlyMine).toEqual(["給食"]);
    expect(result.onlyPartner).toEqual(["プール"]);
    expect(result.differentWeight).toEqual(["通学30分以内"]);
    expect(hasAnyDifference(result)).toBe(true);
  });

  it("重視度の差が30以上で、両方とも確信度が中以上の領域だけを出す", () => {
    const mine = partner({
      values: { importance: { stem: 90, english: 90, sports: 90 }, confidence: { stem: "high", english: "low", sports: "high" }, answered: 10 },
    });
    const other = partner({
      values: { importance: { stem: 50, english: 50, sports: 65 }, confidence: { stem: "mid", english: "high", sports: "high" }, answered: 10 },
    });
    // stem: 差40・両方確信あり→出す。english: 自分の確信度が低い→出さない。sports: 差25→出さない
    expect(compare(mine, other).valueGaps).toEqual([{ label: "STEM・探究教育", mine: 90, partner: 50 }]);
  });

  it("両方の上位3校に共通する学校を出す。違いが無ければhasAnyDifferenceはfalse", () => {
    const top3 = [{ schoolId: "a", name: "A小学校", score: 90 }];
    const mine = partner({ latestResult: { computedAt: null, top3 } });
    const other = partner({ latestResult: { computedAt: null, top3 } });
    const result = compare(mine, other);
    expect(result.commonTop).toEqual(["A小学校"]);
    expect(hasAnyDifference(result)).toBe(false);
  });
});
