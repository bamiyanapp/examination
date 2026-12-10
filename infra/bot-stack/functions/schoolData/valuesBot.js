"use strict";

// 価値観診断の、LINE botの会話（examination#939・#941。段階2）。DB・AIなしの、純粋な部品。
// 保護者が答えを持たない前提で、具体的な場面（STEP 1）と、名前を伏せた学校像（STEP 2）への反応から、傾向を見つける。
// 確信度が足りるまで、必要な問いを重ねる（所要時間は選ばせない）。回答のたびに、保存する診断（patch）を返す。
// 設計: docs/values-diagnosis-design.md

const { CATEGORIES } = require("./valuesQuestions");
const d = require("./valuesDiagnosis");

const SKIP = /^(スキップ|skip|どちらでもよい|わからない|なし)$/i;
const BOTH_TEXT = /^(どちらも|どちらも同程度|同じくらい)$/;
const UNKNOWN_TEXT = /^(わからない|分からない|不明|\?|？)$/;
const REACTION_BY_TEXT = [
  [/^(◎|◎いい|いい|好き)$/, "love"],
  [/^(△|△気になる|気になる)$/, "maybe"],
  [/^(×|×違う|違う|ちがう)$/, "no"],
  [UNKNOWN_TEXT, "unknown"],
];
const LABEL_OF = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
const STRONG = 65;
const WEAK = 35;
const MENU_BUTTON = "メニュー";

const INTRO =
  "価値観診断です。教育方針の答えは、決まっていなくて大丈夫です。具体的な場面や、学校のイメージへの反応から、一緒に傾向を探します。" +
  "「わからない」も、答えのひとつです。途中で止めても、続きから再開できます。\n\n" +
  "まず、お子さんの最近の様子を、ひとこと教えてください。（例: 電車が大好き。夢中になっていること。不要なら「スキップ」）";

const toState = (saved) => ({ ...d.emptyDiagnosis(), ...(saved ?? {}) });
// 保存する形（プロフィール・更新日時は、サーバー側で導出する）
const toInput = (state) => ({
  childNote: state.childNote,
  answers: state.answers,
  rephrased: state.rephrased,
  order: state.order,
  reactions: state.reactions,
  reactionOrder: state.reactionOrder,
  schoolReactions: state.schoolReactions,
  adjust: state.adjust,
  levels: state.levels,
});

const turn = (reply, diag, choices, extra = {}) => ({ reply, diag: { ...diag, choices }, patch: null, exit: false, ...extra });
const save = (state) => ({ values: { diagnosis: toInput(state) } });

const levelWord = (value) => {
  if (value >= STRONG) return "大切にしたい";
  return value <= WEAK ? "あまり重視しない" : "どちらでもよい";
};

function askScenario(scenario, rephrase, prefix = "") {
  const labels = rephrase ? scenario.rephrase.labels : null;
  const lines = scenario.options.map((o, i) => `${i + 1}. ${labels?.[o.id] ?? o.label}`);
  const prompt = rephrase ? scenario.rephrase.prompt : scenario.prompt;
  const reply = `${prefix}${prompt}\n${lines.join("\n")}\n（番号で。「どちらも」「わからない」でも大丈夫です）`;
  const choices = [...scenario.options.map((_, i) => String(i + 1)), "どちらも", "わからない", MENU_BUTTON];
  return turn(reply, { phase: "scenario", pending: { id: scenario.id, rephrase } }, choices);
}

function askCard(card, prefix = "") {
  const reply = `${prefix}こんな学校は、どうですか？\n【${card.title}】${card.text}`;
  return turn(reply, { phase: "card", pending: { id: card.id } }, ["◎いい", "△気になる", "×違う", "わからない", MENU_BUTTON]);
}

function summaryLines(profile) {
  const known = CATEGORIES.filter((c) => profile.importance[c.key] !== null).sort((a, b) => profile.importance[b.key] - profile.importance[a.key]);
  const lines = known.map((c) => `・${c.label}: ${levelWord(profile.importance[c.key])}${profile.confidence[c.key] === "high" ? "" : "（仮）"}`);
  const unknown = CATEGORIES.filter((c) => profile.importance[c.key] === null).map((c) => c.label);
  if (unknown.length > 0) lines.push(`・まだ傾向が見えていない: ${unknown.join("・")}`);
  return lines;
}

function askSummary(state, prefix = "") {
  const profile = d.computeProfile(state);
  const reply = `${prefix}ここまでの傾向です。\n${summaryLines(profile).join("\n")}\n\n合っていますか？（仮と書いた項目は、確信が弱いものです）`;
  return turn(reply, { phase: "summary", pending: null }, ["合っている", "ちょっと違う", "わからない"]);
}

function advance(state, prefix = "") {
  const step = d.nextStep(state);
  switch (step.kind) {
    case "rephrase":
      return askScenario(step.scenario, true, `${prefix}では、言い方を変えて、もう一度。\n`);
    case "scenario":
      return askScenario(step.scenario, false, prefix);
    case "card":
      return askCard(step.card, prefix);
    case "suggest-cards":
      return turn(`${prefix}質問が続いて、迷われているようです。学校のイメージを見て、好き嫌いで答える方法に変えてみませんか？`, { phase: "suggest", pending: null }, ["はい", "あとで"]);
    default:
      return askSummary(state, prefix);
  }
}

/** 診断を始める（または、続きから再開する）。 */
function startDiagnosis({ saved }) {
  const state = toState(saved);
  const started = state.order.length > 0 || state.reactionOrder.length > 0 || state.childNote !== null;
  if (!started) return turn(INTRO, { phase: "note", pending: null }, ["スキップ", MENU_BUTTON]);
  return advance(state, "前回の続きから、再開します。\n");
}

function parseScenarioAnswer(text, scenario) {
  if (BOTH_TEXT.test(text)) return d.BOTH;
  if (UNKNOWN_TEXT.test(text)) return d.UNKNOWN;
  const n = /^\d{1,2}$/.test(text) ? Number(text) : 0;
  return n >= 1 && n <= scenario.options.length ? scenario.options[n - 1].id : null;
}

function handleScenario(text, diag, state) {
  const scenario = d.SCENARIOS.find((s) => s.id === diag.pending.id);
  const value = parseScenarioAnswer(text, scenario);
  if (value === null) return askScenario(scenario, diag.pending.rephrase, "番号か、「どちらも」「わからない」で答えてください。\n\n");
  const next = d.recordAnswer(state, scenario.id, value, { rephrase: diag.pending.rephrase });
  return { ...advance(next), patch: save(next) };
}

function handleCard(text, diag, state) {
  const found = REACTION_BY_TEXT.find(([pattern]) => pattern.test(text));
  if (!found) return askCard(d.CARDS.find((c) => c.id === diag.pending.id), "「いい」「気になる」「違う」「わからない」から選んでください。\n\n");
  const next = d.recordReaction(state, diag.pending.id, found[1]);
  return { ...advance(next), patch: save(next) };
}

function handleNote(text, state) {
  if (SKIP.test(text)) return advance(state, "スキップしました。\n");
  try {
    const next = d.recordChildNote(state, text);
    return { ...advance(next, "ありがとうございます。\n"), patch: save(next) };
  } catch (error) {
    if (error instanceof d.DiagnosisError) return turn("ひとこと（300文字以内）で送ってください。不要なら「スキップ」。", { phase: "note", pending: null }, ["スキップ", MENU_BUTTON]);
    throw error;
  }
}

function handleSuggest(text, state) {
  if (text === "あとで") return turn("ここまでの回答は保存しました。「診断」と送ると、続きから再開できます。", { phase: "done", pending: null }, [], { exit: true });
  const card = d.nextCard(state);
  return card ? askCard(card) : askSummary(state);
}

const adjustList = () => CATEGORIES.map((c, i) => `${i + 1}. ${c.label}`).join("\n");

function askAdjustPick() {
  const choices = [...CATEGORIES.map((_, i) => String(i + 1)), "やめる"];
  return turn(`どの項目を直しますか？（番号で）\n${adjustList()}`, { phase: "adjust_pick", pending: null }, choices);
}

function handleAdjustPick(text, state) {
  if (text === "やめる") return askSummary(state);
  const n = /^\d{1,2}$/.test(text) ? Number(text) : 0;
  const category = CATEGORIES[n - 1];
  if (!category) return askAdjustPick();
  return turn(`「${category.label}」を、強くしますか、弱くしますか？`, { phase: "adjust_dir", pending: { key: category.key } }, ["強く", "弱く", "やめる"]);
}

function handleAdjustDir(text, diag, state) {
  const delta = { 強く: 1, 弱く: -1 }[text];
  if (!delta) return askSummary(state);
  const next = d.recordAdjust(state, diag.pending.key, delta);
  return { ...askSummary(next, "直しました。\n"), patch: save(next) };
}

function finish(prefix) {
  return turn(`${prefix}診断の内容を保存しました。条件と合わせた相性の評価は、このあと「結果」に反映していきます。`, { phase: "done", pending: null }, [], { exit: true });
}

function askConfirm(state) {
  const { must, avoid } = d.proposeMustAvoid(d.computeProfile(state));
  if (must.length === 0 && avoid.length === 0) return finish("");
  const lines = [must.length > 0 && `必ず満たしたい: ${must.map((k) => LABEL_OF[k]).join("・")}`, avoid.length > 0 && `避けたい: ${avoid.map((k) => LABEL_OF[k]).join("・")}`].filter(Boolean);
  return turn(`強い反応が重なった項目です。\n${lines.join("\n")}\nこの内容で、確定しますか？（「いいえ」なら、希望の強さとして使います）`, { phase: "confirm", pending: { must, avoid } }, ["はい", "いいえ"]);
}

function handleConfirm(text, diag, state) {
  if (text !== "はい") return finish("");
  const levels = { ...Object.fromEntries(diag.pending.must.map((k) => [k, "must"])), ...Object.fromEntries(diag.pending.avoid.map((k) => [k, "avoid"])) };
  const next = d.recordLevels(state, levels);
  return { ...finish("確定しました。"), patch: save(next) };
}

function handleSummary(text, state) {
  if (text === "ちょっと違う") return askAdjustPick();
  return askConfirm(state);
}

/**
 * 診断の会話を、1通ぶん進める。
 * @param {object} input
 * @param {string} input.text 利用者の文面
 * @param {{phase: string, pending: object|null}} input.diag 診断の会話の状態
 * @param {object|null} input.saved 保存済みの診断（values.diagnosis）
 * @returns {{reply: string, diag: object, patch: object|null, exit: boolean}} patch は、保存する変更（values.diagnosis）。exit は、診断を終えて、メニューへ戻る
 */
function handleDiagnosisMessage({ text, diag, saved }) {
  const state = toState(saved);
  switch (diag?.phase) {
    case "note":
      return handleNote(text, state);
    case "scenario":
      return handleScenario(text, diag, state);
    case "card":
      return handleCard(text, diag, state);
    case "suggest":
      return handleSuggest(text, state);
    case "summary":
      return handleSummary(text, state);
    case "adjust_pick":
      return handleAdjustPick(text, state);
    case "adjust_dir":
      return handleAdjustDir(text, diag, state);
    case "confirm":
      return handleConfirm(text, diag, state);
    default:
      return startDiagnosis({ saved });
  }
}

module.exports = { INTRO, startDiagnosis, handleDiagnosisMessage };
