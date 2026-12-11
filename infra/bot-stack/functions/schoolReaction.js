"use strict";

// 結果カードの「◎いい・×違う・?わからない」ボタン（LINEのpostback）で、学校への反応を記録し、価値観診断の傾向を更新する
// （examination#1122。段階3b-1）。DB・LINEの送信は、引数で受け取る（テストで差し替える）

const { schoolCategories } = require("./schoolData/valuesMatch");
const { CATEGORIES } = require("./schoolData/valuesQuestions");
const { REACTIONS, proposeMustAvoid } = require("./schoolData/valuesDiagnosis");
const { prependResult } = require("./schoolSelection");
const { computeResults, buildResultSnapshot } = require("./schoolBot");

const POSTBACK_PREFIX = "school-reaction";
// ボタンの表示と、記録する値（◎=love・×=no・?=unknown）
const REACTION_BUTTONS = [
  { value: "love", label: "◎いい" },
  { value: "no", label: "×違う" },
  { value: "unknown", label: "?わからない" },
];
const REACTION_WORD = { love: "◎（いい）", no: "×（違う）", unknown: "?（わからない）" };
const SCHOOL_WEIGHT = 2;
const STRONG = 65;
const LABEL_OF = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));

const postbackData = (value, schoolId) => `${POSTBACK_PREFIX}:${value}:${schoolId}`;

// postbackのdataから、{ value, schoolId } を取り出す。形式が違えば null
function parseReactionPostback(data) {
  const match = new RegExp(`^${POSTBACK_PREFIX}:([a-z]+):(.+)$`).exec(String(data ?? ""));
  if (!match || !REACTIONS.includes(match[1])) return null;
  return { value: match[1], schoolId: match[2] };
}

// 学校の特色の領域 → 重み（確認できた領域だけ。タグが無い学校は、空）
function weightsOf(school) {
  const categories = schoolCategories(school);
  return Object.fromEntries([...(categories ?? [])].map((key) => [key, SCHOOL_WEIGHT]));
}

function trendLine(profile) {
  const strong = CATEGORIES.filter(({ key }) => profile.importance[key] !== null && profile.importance[key] >= STRONG).map(({ key }) => LABEL_OF[key]);
  return strong.length > 0 ? `いまの傾向: ${strong.slice(0, 3).join("・")}を、大切にしたいようです。` : "いまの傾向は、まだ、はっきりしません。いくつかの学校に、反応を付けてみてください。";
}

// 保存済みの診断に、この学校への反応を足した、保存の入力
function buildInput(saved, schoolId, value, weights) {
  return {
    childNote: saved.childNote ?? null,
    answers: saved.answers ?? {},
    rephrased: saved.rephrased ?? {},
    order: saved.order ?? [],
    reactions: saved.reactions ?? {},
    reactionOrder: saved.reactionOrder ?? [],
    schoolReactions: { ...(saved.schoolReactions ?? {}), [schoolId]: { value, weights } },
    adjust: saved.adjust ?? {},
    levels: saved.levels ?? {},
  };
}

// 反応で確信度が下がり、確定済みのMust・Avoidの条件を満たさなくなったときは、確定済みの値を、いったん外して、やり直す
function applyWithFallback(selection, input, applyChanges) {
  try {
    return applyChanges(selection, { values: { diagnosis: input } });
  } catch (error) {
    if (!/確信度が高い領域だけ/.test(String(error.message))) throw error;
    return applyChanges(selection, { values: { diagnosis: { ...input, levels: {} } } });
  }
}

function confirmation({ school, value, weights, profile }) {
  const note = Object.keys(weights).length === 0 && value !== "unknown" ? "（この学校は、教育内容のデータが少なく、傾向には、あまり反映されません）" : "";
  const lines = [`「${school.name}」への反応を、${REACTION_WORD[value]}として記録しました。${note}`];
  if (profile) lines.push(trendLine(profile));
  const avoid = value === "no" && profile ? avoidHint(weights, profile) : null;
  if (avoid) lines.push(avoid);
  return lines.join("\n");
}

// ×の反応で、この学校の特色の領域が、はっきり弱くなった（確信度が高く、重視度が低い）ときは、Avoid（避けたい）にするかを案内する。
// 確定は、アプリの診断結果の、領域ごとの扱いで行う（examination#1008）
function avoidHint(weights, profile) {
  const { avoid } = proposeMustAvoid(profile);
  const labels = CATEGORIES.filter(({ key }) => key in weights && avoid.includes(key)).map(({ key }) => LABEL_OF[key]);
  return labels.length === 0 ? null : `${labels.join("・")}は、避けたい傾向がはっきりしてきました。アプリの診断結果で、Avoid（避けたい）に設定できます。`;
}

// deps: { schools, getSelection(familySlug, email), applyChanges(selection, patch), saveSelection(fields) }
// 検証・保存は、LINEの診断（schoolBotRunner.js）と同じ経路（applyChanges → saveSchoolSelection）を使う
async function applySchoolReaction({ familySlug, email, schoolId, value }, { schools, getSelection, applyChanges, saveSelection }) {
  const school = schools.find((s) => s.id === schoolId);
  if (!school) return "この学校が見つかりませんでした。もう一度、「学校選び」から、結果を出してください。";
  const selection = await getSelection(familySlug, email);
  const saved = selection?.values?.diagnosis ?? {};
  const weights = value === "unknown" ? {} : weightsOf(school);
  const applied = applyWithFallback(selection, buildInput(saved, schoolId, value, weights), applyChanges);
  // 傾向が動いたときは、結果を計算し直して、履歴に残す（段階3b-2）。条件が無ければ、結果は出せないため、そのまま
  const trendChanged = value !== "unknown" && Object.keys(weights).length > 0;
  const refreshed = trendChanged ? refreshResults(applied, schools) : null;
  const current = refreshed ? { ...applied, results: refreshed.results } : applied;
  await saveSelection({ familySlug, email, ...current, updatedBy: email });
  const reply = confirmation({ school, value, weights, profile: current.values?.diagnosis?.profile });
  return [reply, refreshNote(value, refreshed)].filter(Boolean).join("\n");
}

// 傾向が変わったあとの結果を、計算し直す。条件が未設定なら null（更新しない）
function refreshResults(selection, schools) {
  if ((selection.conditions ?? []).length === 0) return null;
  const result = computeResults({ selection, schools });
  const snapshot = { computedAt: new Date().toISOString(), ...buildResultSnapshot({ result, selection, schools }) };
  return { results: prependResult(selection.results, snapshot), names: snapshot.top3.map((e) => e.name) };
}

// 反応のあとの案内。◎・×で結果を更新したときは、その旨と上位校。「わからない」のときは、別の質問へ誘う
function refreshNote(value, refreshed) {
  if (value === "unknown") return "判断がつかないときは、「診断」と送ると、別の質問で、傾向を確かめられます。";
  if (!refreshed) return null;
  return `傾向が変わったため、結果を更新しました（${refreshed.names.join("・")}）。「結果」と送ると、最新のカードを見られます。`;
}

module.exports = { applySchoolReaction, parseReactionPostback, postbackData, REACTION_BUTTONS, weightsOf, POSTBACK_PREFIX };
