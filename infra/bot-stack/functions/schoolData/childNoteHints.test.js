import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { KEYWORDS, matchChildNote, childHintFor } = require("./childNoteHints.js");
const { CATEGORIES } = require("./valuesQuestions.js");

// 子どもの様子と学校の特色の結びつけ（examination#945・#1196。案A）

const school = (education = {}, tags = null) => ({ id: "s", philosophy: { tags }, education });

describe("matchChildNote", () => {
  it("文が無い・空・文字列でないときは null", () => {
    for (const v of [null, undefined, "", "  ", 3]) expect(matchChildNote(v)).toBeNull();
  });
  it("キーワードが当たらなければ null", () => {
    expect(matchChildNote("よく笑う子です")).toBeNull();
  });
  it("当たった言葉と領域を返す。1つの言葉が、複数の領域に当たってよい", () => {
    const m = matchChildNote("電車と虫が大好きです");
    expect(m.words).toEqual(["電車", "虫"]);
    expect(m.domains).toEqual(expect.arrayContaining(["stem", "nature"]));
  });
  it("言葉は、重複させず、最大3つまで", () => {
    const m = matchChildNote("電車・虫・実験・ブロック・パズルが好き");
    expect(m.words).toHaveLength(3);
    expect(new Set(m.words).size).toBe(3);
  });
});

describe("childHintFor", () => {
  it("学校が、結びつく領域に特色を持てば、言葉と合う領域のラベルを返す", () => {
    const hint = childHintFor(school({ stem: { level: "strong", evidence: "x" } }), "電車が大好き");
    expect(hint).toEqual({ words: ["電車"], fits: ["STEM・探究教育"] });
  });
  it("教育内容のデータが無くても、教育理念のタグで対応づけられる領域は、結びつける", () => {
    const hint = childHintFor(school({}, ["探究・科学"]), "電車が大好き");
    expect(hint?.fits).toEqual(["STEM・探究教育"]);
  });
  it("学校が、その領域に特色を持たない・不明なら、null（推測しない）", () => {
    expect(childHintFor(school({ stem: { level: "none", evidence: "x" } }), "電車が大好き")).toBeNull();
    expect(childHintFor(school({}, null), "電車が大好き")).toBeNull();
  });
  it("子どもの様子が無い、または言葉が当たらなければ null", () => {
    expect(childHintFor(school({ stem: { level: "strong", evidence: "x" } }), null)).toBeNull();
    expect(childHintFor(school({ stem: { level: "strong", evidence: "x" } }), "よく笑う")).toBeNull();
  });
});

describe("KEYWORDS", () => {
  it("辞書の領域は、すべて、価値観の領域に存在する", () => {
    const keys = new Set(CATEGORIES.map((c) => c.key));
    for (const key of Object.keys(KEYWORDS)) expect(keys.has(key)).toBe(true);
  });
});
