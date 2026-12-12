"use strict";

// 質問の会話と、保存済みの条件との乖離（examination#1204）。DB・AIなしの、純粋な部品。
// 会話の質問から、次の2つを見つけ、見直しを提案する。
// 1) 会話に出た学校が、必須条件で外れる（その必須条件を、見直すとよい）
// 2) 条件に無い項目について、繰り返し質問している（条件に加えるか、確認するとよい）
// 質問の文は、AIなど外部へ送らない。キーワードの辞書で、サーバー内だけで判定する

const { findMentionedSchools } = require("./freeQuestion");
const { scoreSchools } = require("./schoolData/scoring");
const { valueConflictKeys, LABEL_OF: VALUE_LABELS } = require("./schoolData/valuesMatch");

const MAX_SUGGESTIONS = 3;

// 質問に出たことばと、条件の項目（schoolBot.js の QUESTIONS のキー）の対応
const TOPIC_KEYWORDS = {
  schoolBus: ["スクールバス", "送迎バス", "通学バス"],
  lunch: ["給食", "お弁当", "弁当"],
  annualCost: ["学費", "授業料", "費用", "お金"],
  commuteTime: ["通学時間", "通学", "最寄駅", "遠い", "近い"],
  establishment: ["国立", "私立"],
  coeducation: ["共学", "別学", "男子校", "女子校"],
  internalRate: ["内部進学", "附属", "付属", "エスカレーター"],
  juniorHighExamSupport: ["中学受験"],
  parentInterview: ["親子面接", "保護者面接", "親の面接"],
  religion: ["宗教", "キリスト", "仏教", "ミッション"],
  philosophyTags: ["校風", "教育方針", "教育理念", "雰囲気"],
};

// 会話（質問の文だけ）から、話題の項目を拾う。答え（AIの文）は、見ない
function topicsOf(history) {
  const questions = history.map((turn) => String(turn.q ?? "")).join("\n");
  return Object.entries(TOPIC_KEYWORDS)
    .filter(([, words]) => words.some((word) => questions.includes(word)))
    .map(([key]) => key);
}

// 1) 話に出た学校が、必須条件で外れる。[{key, reason}]
function excludedSchoolSuggestions({ history, selection, schools, labels }) {
  const mentioned = [];
  for (const turn of history) for (const school of findMentionedSchools(String(turn.q ?? ""), schools)) if (!mentioned.includes(school)) mentioned.push(school);
  if (mentioned.length === 0) return [];
  const commuteMinutes = Object.fromEntries(Object.entries(selection.commute ?? {}).map(([id, e]) => [id, e.minutes ?? null]));
  const { excluded } = scoreSchools({ schools: mentioned, conditions: selection.conditions, commuteMinutes, gender: selection.gender });
  return excluded.flatMap((entry) => entry.reasons.map((reason) => ({ key: reason.key, reason: `お話に出た「${entry.name}」は、必須の「${labels[reason.key] ?? reason.label}」を満たしません` })));
}

// 2) 条件に無い項目について、質問している。[{key, reason}]
function newTopicSuggestions({ history, selection, labels }) {
  const set = new Set(selection.conditions.map((c) => c.key));
  return topicsOf(history).filter((key) => !set.has(key)).map((key) => ({ key, reason: `「${labels[key] ?? key}」について質問されましたが、条件にありません` }));
}

/**
 * 会話と条件のずれを、見直しの提案にする。
 * @param {{history: {q: string, a: string}[], selection: object, schools: object[], labels: Record<string,string>}} input
 * @returns {{key: string, label: string, reason: string}[]} 最大3件。条件が未設定・ずれが無ければ []
 */
function analyzeConditionDrift(input) {
  const { history, selection, labels } = input;
  if (!Array.isArray(history) || history.length === 0 || (selection?.conditions ?? []).length === 0) return [];
  const seen = new Set();
  const suggestions = [];
  for (const { key, reason } of [...excludedSchoolSuggestions(input), ...newTopicSuggestions(input)]) {
    if (seen.has(key) || !labels[key]) continue;
    seen.add(key);
    suggestions.push({ key, label: labels[key], reason });
  }
  return suggestions.slice(0, input.limit ?? MAX_SUGGESTIONS);
}

// 質問に出たことばと、診断の領域（schoolData/valuesQuestions.js の CATEGORIES のキー）の対応（examination#1210）
const VALUE_TOPIC_KEYWORDS = {
  stem: ["理科", "算数", "探究", "プログラミング", "STEM", "実験"],
  english: ["英語", "英会話", "国際", "留学"],
  academics: ["進学実績", "学力", "偏差値", "中学受験"],
  arts: ["音楽", "芸術", "図工", "美術", "合唱"],
  nature: ["自然", "農業", "田植え", "体験学習", "野外"],
  social: ["協働", "異学年", "縦割り", "ボランティア"],
  autonomy: ["自主性", "主体性", "自由な校風", "自由研究"],
  discipline: ["礼儀", "規律", "しつけ", "宗教", "校則", "制服"],
  sports: ["体育", "運動", "スポーツ", "水泳", "部活"],
  safety: ["個性", "いじめ", "カウンセラー", "安心"],
};

const questionsOf = (history) => history.map((turn) => String(turn.q ?? "")).join("\n");

// 話に出た学校を、重複なく集める
function mentionedSchools(history, schools) {
  const out = [];
  for (const turn of history) for (const school of findMentionedSchools(String(turn.q ?? ""), schools)) if (!out.includes(school)) out.push(school);
  return out;
}

// 話に出た学校が、「必ず取り入れたい」領域を満たさない／「避けたい」領域に当たる。[{key, reason}]
function schoolValueConflicts(history, diagnosis, schools) {
  return mentionedSchools(history, schools).flatMap((school) =>
    valueConflictKeys(school, diagnosis).map(({ key, kind }) => {
      const label = VALUE_LABELS[key] ?? key;
      const reason = kind === "missed" ? `お話に出た「${school.name}」は、診断で必ず取り入れたいとした「${label}」を、確認できる範囲で満たしません` : `お話に出た「${school.name}」は、診断で避けたいとした「${label}」に当たります`;
      return { key, reason };
    }),
  );
}

// 避けたいとした領域について、質問している。[{key, reason}]
function avoidedTopicQuestions(history, diagnosis) {
  const questions = questionsOf(history);
  return Object.entries(VALUE_TOPIC_KEYWORDS)
    .filter(([key, words]) => diagnosis.levels?.[key] === "avoid" && words.some((word) => questions.includes(word)))
    .map(([key]) => ({ key, reason: `「${VALUE_LABELS[key] ?? key}」について質問されましたが、診断では、避けたいとしています` }));
}

// 志向（診断）とのずれ。[{key, reason}]。診断が無ければ []
function valuesSuggestions({ history, selection, schools }) {
  const diagnosis = selection?.values?.diagnosis;
  if (!diagnosis?.profile) return [];
  return [...schoolValueConflicts(history, diagnosis, schools), ...avoidedTopicQuestions(history, diagnosis)];
}

/**
 * 条件と、診断の志向の、両方のずれ（会話の途中・終了時の確認用。examination#1210）。
 * @param {{history, selection, schools, labels, suggested?: string[]}} input suggested: すでに提案した項目のid（繰り返さない）
 * @returns {{id: string, kind: "condition"|"values", key: string, label: string, reason: string}[]} 最大3件。ずれが無ければ []
 */
function analyzeDrift(input) {
  const { history, suggested = [] } = input;
  if (!Array.isArray(history) || history.length === 0) return [];
  const conditions = analyzeConditionDrift({ ...input, limit: Infinity }).map((s) => ({ ...s, kind: "condition", id: `condition:${s.key}` }));
  const seen = new Set();
  const values = valuesSuggestions(input).flatMap(({ key, reason }) => {
    const id = `values:${key}`;
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ id, kind: "values", key, label: VALUE_LABELS[key] ?? key, reason }];
  });
  return [...conditions, ...values].filter((s) => !suggested.includes(s.id)).slice(0, MAX_SUGGESTIONS);
}

// 提案の選択肢の文言（ボタンの文言＝送られる言葉）。条件は「条件を見直す:項目名」、志向は「志向を見直す:領域名」
const REVIEW_PREFIX = { condition: "条件を見直す:", values: "志向を見直す:" };
const reviewChoice = (suggestion) => `${REVIEW_PREFIX[suggestion.kind]}${suggestion.label}`;

module.exports = { analyzeConditionDrift, analyzeDrift, reviewChoice, REVIEW_PREFIX, topicsOf, TOPIC_KEYWORDS, VALUE_TOPIC_KEYWORDS, MAX_SUGGESTIONS };
