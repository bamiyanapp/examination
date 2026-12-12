"use strict";

// 質問の会話と、保存済みの条件との乖離（examination#1204）。DB・AIなしの、純粋な部品。
// 会話の質問から、次の2つを見つけ、見直しを提案する。
// 1) 会話に出た学校が、必須条件で外れる（その必須条件を、見直すとよい）
// 2) 条件に無い項目について、繰り返し質問している（条件に加えるか、確認するとよい）
// 質問の文は、AIなど外部へ送らない。キーワードの辞書で、サーバー内だけで判定する

const { findMentionedSchools } = require("./freeQuestion");
const { scoreSchools } = require("./schoolData/scoring");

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
  return suggestions.slice(0, MAX_SUGGESTIONS);
}

module.exports = { analyzeConditionDrift, topicsOf, TOPIC_KEYWORDS, MAX_SUGGESTIONS };
