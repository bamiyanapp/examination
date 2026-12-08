"use strict";

const { AI_API_DAILY_LIMIT, incrementAndCheckAiApiUsage } = require("./aiApiLimit");
const { saveSchoolSelection } = require("./schoolSelection");
const { selectTargets, mergeEstimates, estimateCommutes } = require("./commuteEstimate");
const { defaultMapsResolver } = require("./commuteMapsDefault");

// 通学時間の概算の実行（examination#832）。概算API（schoolCommuteEstimateApi.js）と、LINE bot（schoolBotRunner.js）が共有する。
// 最寄駅の確認 → 対象の選択 → AI上限の確認 → 概算 → 保存、の順。AIの呼び出しは、会話と同じ1日の上限に、1回として数える。
// 結果は status で返す: ok / no_station（最寄駅が未登録）/ limit（上限）/ error（AIの失敗）
// mapsResolver は、地図（Routes API）で計算する関数。既定は、APIキーがあれば地図、無ければ null（AIのみ。examination#884）
async function runCommuteEstimate({ selection, familySlug, email, schools, schoolIds, callModel, mapsResolver = defaultMapsResolver() }) {
  if (!selection.nearestStation) return { status: "no_station" };

  const { targets, remaining } = selectTargets({ schools, commute: selection.commute, schoolIds });
  if (targets.length === 0) return { status: "ok", commute: selection.commute, estimated: [], unknown: [], remaining: 0 };

  if (!(await incrementAndCheckAiApiUsage(email))) return { status: "limit", limit: AI_API_DAILY_LIMIT };

  let estimates;
  try {
    estimates = await estimateCommutes({ nearestStation: selection.nearestStation, schools: targets, callModel, mapsResolver });
  } catch (error) {
    console.error("Commute estimate failed", error.message);
    return { status: "error" };
  }

  const { commute, estimatedIds, unknownIds } = mergeEstimates(selection.commute, estimates);
  await saveSchoolSelection({ familySlug, email, ...selection, commute, updatedBy: email });
  return { status: "ok", commute, estimated: estimatedIds, unknown: unknownIds, remaining };
}

module.exports = { runCommuteEstimate };
