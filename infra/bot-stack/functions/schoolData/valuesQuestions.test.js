import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  CATEGORIES,
  CATEGORY_KEYS,
  QUESTIONS,
  maxPointsPerCategory,
} = require("./valuesQuestions.js");

// 価値観診断の質問定義（データだけの部品）への直接テストが無かったため、
// 定義の整合性と分母計算（maxPointsPerCategory）を固定する（#1229）。
// 質問や重みを編集したときに、診断結果が静かに壊れるのを防ぐ。

function allWeights(question) {
  if (question.type === "pairs") {
    return question.pairs.flatMap((p) => [p.a.weights, p.b.weights]);
  }
  return question.options.map((o) => o.weights);
}

function expectValidWeights(weights) {
  // 「特にこだわらない」のような無重みの選択肢はありうるため、
  // 空であること自体は許し、中身がある場合の整合性だけを見る
  const entries = Object.entries(weights);
  for (const [key, points] of entries) {
    expect(CATEGORY_KEYS).toContain(key);
    expect(points).toBeGreaterThanOrEqual(1);
    expect(points).toBeLessThanOrEqual(3);
  }
}

describe("valuesQuestions 定義の整合性", () => {
  it("領域はキーが重複せず、ラベルを持つ", () => {
    expect(new Set(CATEGORY_KEYS).size).toBe(CATEGORY_KEYS.length);
    expect(CATEGORY_KEYS.length).toBeGreaterThan(0);
    for (const category of CATEGORIES) {
      expect(category.label).toBeTruthy();
    }
  });

  it("質問id・選択肢id・対立軸idは全体で重複せず、stepは進む順に並ぶ", () => {
    const questionIds = QUESTIONS.map((q) => q.id);
    expect(new Set(questionIds).size).toBe(questionIds.length);

    const choiceIds = QUESTIONS.flatMap((q) =>
      q.type === "pairs" ? q.pairs.map((p) => p.id) : q.options.map((o) => o.id)
    );
    expect(new Set(choiceIds).size).toBe(choiceIds.length);

    const steps = QUESTIONS.map((q) => q.step);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    for (const question of QUESTIONS) {
      expect(question.prompt).toBeTruthy();
    }
  });

  it("重みは既知の領域だけを1〜3点で指す", () => {
    for (const question of QUESTIONS) {
      for (const weights of allWeights(question)) {
        expectValidWeights(weights);
      }
    }
  });

  it("複数選択の上限は選択肢数以下で、対立軸は両側に学校像の文を持つ", () => {
    for (const question of QUESTIONS.filter((q) => q.type === "multi")) {
      expect(question.maxPicks).toBeGreaterThanOrEqual(1);
      expect(question.maxPicks).toBeLessThanOrEqual(question.options.length);
    }
    const sides = QUESTIONS.filter((q) => q.type === "pairs")
      .flatMap((q) => q.pairs)
      .flatMap((p) => [p.a, p.b]);
    expect(sides.length).toBeGreaterThan(0);
    for (const side of sides) {
      expect(side.label).toBeTruthy();
      expect(side.want).toBeTruthy();
      expect(side.avoid).toBeTruthy();
    }
  });
});

describe("maxPointsPerCategory（重視度の分母）", () => {
  it("全質問では全領域の分母が正で、答えた質問だけに絞ると分母は増えない", () => {
    const all = maxPointsPerCategory();
    expect(Object.keys(all).sort()).toEqual([...CATEGORY_KEYS].sort());
    for (const key of CATEGORY_KEYS) {
      expect(all[key], key).toBeGreaterThan(0);
    }

    const firstOnly = maxPointsPerCategory([QUESTIONS[0].id]);
    for (const key of CATEGORY_KEYS) {
      expect(firstOnly[key], key).toBeLessThanOrEqual(all[key]);
    }
    // 最初の質問で選べる領域は分母を持ち、選べない領域は0のまま
    expect(firstOnly.stem).toBeGreaterThan(0);
    expect(firstOnly.nature).toBe(0);
  });

  it("質問が無い・未知の質問idだけでは、全領域の分母が0になる", () => {
    for (const caps of [maxPointsPerCategory([]), maxPointsPerCategory(["unknown"])]) {
      for (const key of CATEGORY_KEYS) {
        expect(caps[key], key).toBe(0);
      }
    }
  });
});
