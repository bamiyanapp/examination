import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { matchValues, TAG_CATEGORY } = require("./valuesMatch.js");
const d = require("./valuesDiagnosis.js");
const { PHILOSOPHY_TAGS } = require("./schema.js");

const school = (tags) => ({ philosophy: { summary: null, tags } });
const diagnosisOf = (answers, levels) => d.buildDiagnosis({ answers, levels });
// 探究・自主性を重視（確信度が高い）
const stemLover = () => diagnosisOf({ "s-class-style": "b", "s-science": "a", "s-home": "a" });

describe("タグと領域の対応", () => {
  it("対応は、既知のタグだけ。対応できないタグ（情操・少人数・宗教教育）は、領域に使わない", () => {
    for (const tag of Object.keys(TAG_CATEGORY)) expect(PHILOSOPHY_TAGS).toContain(tag);
    expect(Object.keys(TAG_CATEGORY)).not.toContain("少人数");
  });
});

describe("matchValues", () => {
  it("診断が無い・回答が無ければ null", () => {
    expect(matchValues(school(["探究・科学"]), null)).toBeNull();
    expect(matchValues(school(["探究・科学"]), d.buildDiagnosis({}))).toBeNull();
  });

  it("重視する領域を、学校の特色が満たせば「合う点」。満たさない領域は、合わないと決めつけず、要確認", () => {
    const m = matchValues(school(["探究・科学", "規律・礼儀"]), stemLover());
    expect(m.fits).toContain("STEM・探究教育");
    expect(m.score).toBe(100);
    const none = matchValues(school(["国際・語学"]), stemLover());
    expect(none.fits).toEqual([]);
    expect(none.score).toBeNull();
    expect(none.unknown).toContain("STEM・探究教育");
  });

  it("学校のタグが未確認（null）なら、評価せず、すべて「要確認」", () => {
    const m = matchValues(school(null), stemLover());
    expect(m.score).toBeNull();
    expect(m.fits).toEqual([]);
    expect(m.unknown.length).toBeGreaterThan(0);
  });

  it("学校のデータが無い領域（学力・社会性・体育）は、要確認にする", () => {
    const sporty = diagnosisOf({ "s-home": "d", "s-holiday": "c", "s-event": "a" });
    const m = matchValues(school(["探究・科学"]), sporty);
    expect(m.unknown).toContain("体育・身体能力");
    expect(m.score).toBeNull();
  });

  it("避けたい領域が、学校の特色にあれば「合わない点」。Mustを満たさなければ、「合わない点」", () => {
    const avoider = diagnosisOf({ "s-manners": "b", "s-class": "b" });
    expect(matchValues(school(["個性尊重"]), avoider).conflicts).toEqual([]);
    const strictSchool = matchValues(school(["規律・礼儀"]), avoider);
    expect(strictSchool.conflicts).toContain("規律・礼儀・人間教育");
    const must = diagnosisOf({ "s-class-style": "b", "s-science": "a", "s-home": "a" }, { stem: "must" });
    const miss = matchValues(school(["国際・語学"]), must);
    expect(miss.conflicts).toContain("STEM・探究教育");
    expect(miss.score).toBe(0);
  });

  it("確信度が足りない領域は、使わない", () => {
    const weak = diagnosisOf({ "s-home": "a" });
    const m = matchValues(school(["探究・科学"]), weak);
    expect(m.fits).toEqual([]);
    expect(m.unknown).toEqual([]);
    expect(m.score).toBeNull();
  });
});
