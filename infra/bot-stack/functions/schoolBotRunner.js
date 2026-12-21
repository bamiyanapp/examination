"use strict";

const { ValidationError, applyChanges, getSchoolSelection, saveSchoolSelection, prependResult } = require("./schoolSelection");
const { loadSchools } = require("./schoolData");
const { handleSchoolMessage, quickReplyChoices } = require("./schoolBot");
const { buildResultFlex } = require("./schoolResultFlex");
const { resolvePlacePhotos } = require("./placePhotos");
const { listPartnerSummaries, formatPartnerReply } = require("./partnerSummary");
const { runCommuteEstimate } = require("./commuteEstimateRunner");

// 小学校選びのLINE botの会話を、保存・概算とつなぐ（examination#833）。
// 会話の中身（状態遷移・文面）は schoolBot.js（DB・AIなし）、保存は schoolSelection.js、概算は commuteEstimateRunner.js。
// ここは、保存済みの設定を読み、会話を1通ぶん進め、変更を保存し、必要なら概算を行う
const SCHOOL_BOT_KEYWORD = "学校選び";

function formatEstimateReply(result, schools) {
  switch (result.status) {
    case "no_station":
      return "先に最寄駅を登録してください。「最寄駅」と送ってください。";
    case "limit":
      return `本日のAI応答生成の上限（${result.limit}回）に達しました。日付が変わってからお試しください。`;
    case "error":
      return "通学時間の概算に失敗しました。もう一度「概算」と送ってください。";
    default:
  }
  if (result.estimated.length === 0 && result.unknown.length === 0 && result.remaining === 0) {
    return "概算する学校がありません（すべて確認済みです）。「結果」で、条件に合う学校を確認できます。";
  }
  const nameOf = (id) => schools.find((s) => s.id === id)?.name ?? id;
  const lines = result.estimated.map((id) => {
    const entry = result.commute[id];
    const route = entry.route ? "（" + entry.route + "）" : "";
    return `・${nameOf(id)}: 約${entry.minutes}分${route}`;
  });
  for (const id of result.unknown) lines.push(`・${nameOf(id)}: 分かりませんでした`);
  if (result.remaining > 0) lines.push(`\n残り${result.remaining}校あります。もう一度「概算」と送ってください。`);
  const fromMaps = result.estimated.some((id) => result.commute[id].status === "地図で算出");
  const fromAi = result.estimated.some((id) => result.commute[id].status === "概算");
  const fromDistance = result.estimated.some((id) => result.commute[id].status === "直線距離");
  if (fromDistance) lines.push("\n最寄駅と学校の直線距離からの目安です（乗換・本数は見ていません）。");
  if (fromMaps) lines.push("\n地図の経路検索（平日の朝に着く場合）による値です。");
  if (fromAi) lines.push("\nAIの概算を含みます（目安です）。");
  lines.push("\n「結果」で、条件に合う学校を確認できます。");
  return `通学時間を概算しました。\n${lines.join("\n")}`;
}

/**
 * 学校選びの会話を、1通ぶん進める。
 * @returns {Promise<{reply: string, state: object|null, choices: string[]}>} state が null なら、学校選びを終える。choices は、クイックリプライの選択肢
 */
async function runSchoolConversation({ text, state, email, familySlug, callModel, mapsResolver, schools = loadSchools() }) {
  const selection = await getSchoolSelection(familySlug, email);
  const turn = handleSchoolMessage({ text, state, selection, schools });

  let current = selection;
  if (turn.patch) {
    try {
      current = applyChanges(selection, turn.patch);
    } catch (error) {
      if (error instanceof ValidationError) return { reply: error.message, state: turn.state, choices: quickReplyChoices(turn.state) };
      throw error;
    }
    await saveSchoolSelection({ familySlug, email, ...current, updatedBy: email });
  }

  // 「結果」を出したときは、結果を保存する（アプリの画面から見られる。examination#919）。保存に失敗しても、返信は返す
  if (turn.snapshot) {
    try {
      const results = prependResult(current.results, { computedAt: new Date().toISOString(), ...turn.snapshot });
      current = { ...current, results };
      await saveSchoolSelection({ familySlug, email, ...current, updatedBy: email });
    } catch (error) {
      console.error("Failed to save school result history", error);
    }
  }

  if (turn.action === "partner") {
    const summaries = await listPartnerSummaries({ familySlug, email });
    return { reply: formatPartnerReply(summaries), state: turn.state, choices: quickReplyChoices(turn.state) };
  }
  if (turn.action === "estimate") {
    const result = await runCommuteEstimate({ selection: current, familySlug, email, schools, callModel, mapsResolver });
    return { reply: formatEstimateReply(result, schools), state: turn.state, choices: quickReplyChoices(turn.state) };
  }
  // 「結果」と、履歴がある開始には、画像つきのカードを添える（上位校が無ければ null）
  const shown = turn.snapshot ?? turn.previous;
  // Googleマップの写真は、保存せず、その場で取る（規約。取れなくても、結果は返す）
  const photos = shown ? await resolvePlacePhotos({ schools: (shown.top3 ?? []).map((s) => ({ id: s.schoolId, placeId: s.placeId })) }) : undefined;
  const flex = buildResultFlex(shown, photos, current.candidates ?? []);
  return { reply: turn.reply, state: turn.state, choices: quickReplyChoices(turn.state), flex };
}

module.exports = { SCHOOL_BOT_KEYWORD, runSchoolConversation, formatEstimateReply };
