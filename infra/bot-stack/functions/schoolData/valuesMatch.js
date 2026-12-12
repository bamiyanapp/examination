"use strict";

// 価値観と、学校の相性（examination#939・#944。段階3）。DB・AIなしの、純粋な部品。
// 学校側の教育内容データ（段階4）が揃うまでは、既存の philosophy.tags（教育理念の10種類）で、対応づけられる領域だけを評価する。
// 対応づけられない領域・学校の情報が無い場合は、推測せず「情報不足」にする。点数だけでなく、合う点・合わない点・要確認の点を返す

const { CATEGORIES } = require("./valuesQuestions");

const LABEL_OF = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
// 教育理念のタグと、価値観の領域の対応。タグが無い領域（学力・社会性・体育）は、学校側のデータが無い（段階4で補う）
const TAG_CATEGORY = {
  "個性尊重": "safety",
  "自然・体験": "nature",
  "探究・科学": "stem",
  "表現・芸術": "arts",
  "国際・語学": "english",
  "規律・礼儀": "discipline",
  "自主・自立": "autonomy",
};
const EVALUABLE = new Set(Object.values(TAG_CATEGORY));
const STRONG = 65;
const WEAK = 35;
const CONFIDENT = new Set(["mid", "high"]);

// 学校の特色として確認できた領域。タグ自体が無い（未確認）学校は null
function schoolCategories(school) {
  const tags = school.philosophy?.tags ?? null;
  return tags === null ? null : new Set(tags.map((tag) => TAG_CATEGORY[tag]).filter(Boolean));
}

// 学校が、この領域に特色を持つか。教育内容のデータ（education。段階4）があれば、それを優先し、
// 無ければ、教育理念のタグで、対応づけられる領域だけを評価する。has=特色あり／absent=確認できる範囲では、特色なし／unknown=確認できない
function categoryState(school, key, tagCategories) {
  const level = school.education?.[key]?.level ?? null;
  if (level === "strong" || level === "some") return "has";
  if (level === "none") return "absent";
  if (tagCategories === null || !EVALUABLE.has(key)) return "unknown";
  return tagCategories.has(key) ? "has" : "absent";
}

const labels = (keys) => keys.map((key) => LABEL_OF[key]);

// 領域を、「大切にしたい」「避けたい」に分ける。確信度が足りない領域は、使わない。Must・Avoidは、確定したレベルを優先する
function wantsAndAvoids(diagnosis) {
  const { importance, confidence } = diagnosis.profile;
  const levels = diagnosis.levels ?? {};
  const wants = [];
  const avoids = [];
  for (const { key } of CATEGORIES) {
    if (levels[key] === "must" || (levels[key] !== "avoid" && CONFIDENT.has(confidence[key]) && importance[key] >= STRONG)) wants.push(key);
    if (levels[key] === "avoid" || (CONFIDENT.has(confidence[key]) && importance[key] !== null && importance[key] <= WEAK)) avoids.push(key);
  }
  return { wants, avoids, levels };
}

/**
 * 1校の、価値観との相性。
 * @returns {{score: number|null, fits: string[], conflicts: string[], unknown: string[]}|null} 診断が無ければ null。
 * score は、評価できた領域（学校のデータで対応づけられるもの）だけで、0〜100。評価できる領域が無ければ null
 */
function matchValues(school, diagnosis) {
  if (!diagnosis?.profile || (diagnosis.order?.length ?? 0) + (diagnosis.reactionOrder?.length ?? 0) === 0) return null;
  const known = schoolCategories(school);
  const { wants, avoids, levels } = wantsAndAvoids(diagnosis);
  const fits = [];
  const missed = [];
  const unknown = [];
  for (const key of wants) {
    const state = categoryState(school, key, known);
    if (state === "has") fits.push(key);
    else if (state === "absent" && levels[key] === "must") missed.push(key);
    else unknown.push(key);
  }
  const conflicts = avoids.filter((key) => categoryState(school, key, known) === "has");
  const evaluated = fits.length + missed.length + conflicts.length;
  const score = evaluated === 0 ? null : Math.round((fits.length / evaluated) * 100);
  return { score, fits: labels(fits), conflicts: labels([...missed, ...conflicts]), unknown: labels(unknown) };
}

/**
 * 1校について、診断の志向と合わない領域。「必ず取り入れたい」（must）のに、確認できる範囲で特色が無い領域（missed）と、
 * 「避けたい」のに、特色がある領域（conflict）（examination#1210。会話の途中の、ずれの確認用）。診断が無ければ []
 * @returns {{key: string, kind: "missed"|"conflict"}[]}
 */
function valueConflictKeys(school, diagnosis) {
  if (!diagnosis?.profile || (diagnosis.order?.length ?? 0) + (diagnosis.reactionOrder?.length ?? 0) === 0) return [];
  const known = schoolCategories(school);
  const { wants, avoids, levels } = wantsAndAvoids(diagnosis);
  const missed = wants.filter((key) => levels[key] === "must" && categoryState(school, key, known) === "absent").map((key) => ({ key, kind: "missed" }));
  const conflicts = avoids.filter((key) => categoryState(school, key, known) === "has").map((key) => ({ key, kind: "conflict" }));
  return [...missed, ...conflicts];
}

module.exports = { TAG_CATEGORY, matchValues, valueConflictKeys, schoolCategories, categoryState, LABEL_OF };
