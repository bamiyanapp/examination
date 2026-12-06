"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const { AI_API_DAILY_LIMIT, incrementAndCheckAiApiUsage } = require("./aiApiLimit");
const { callGemini } = require("./geminiConversation");
const { loadSchools } = require("./schoolData");
const { getSchoolSelection, saveSchoolSelection } = require("./schoolSelection");
const { selectTargets, mergeEstimates, estimateCommutes } = require("./commuteEstimate");

const MAX_SCHOOL_IDS = 100;

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function parsePayload(body) {
  let payload;
  try {
    payload = JSON.parse(body || "{}");
  } catch {
    return { error: "invalid JSON" };
  }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return { error: "JSONオブジェクトで渡してください" };
  const { schoolIds } = payload;
  if (schoolIds !== undefined) {
    const ok = Array.isArray(schoolIds) && schoolIds.length <= MAX_SCHOOL_IDS && schoolIds.every((id) => typeof id === "string");
    if (!ok) return { error: `schoolIds は、文字列の配列（${MAX_SCHOOL_IDS}件まで）で渡してください` };
  }
  return { schoolIds };
}

// 通学時間の概算API（examination#832）。家庭の最寄駅から、まだ確認済みでない学校の通学時間を、AIに概算させ、
// 「概算」として保存する（確認済みは変えない）。1回の呼び出しは、BATCH_SIZE校まで。残りは remaining で返すので、
// 呼び出し側が、続けて呼ぶ。AIの呼び出しは、会話と同じ1日の上限（aiApiLimit）に数える
function createHandler({ callModel = (prompt) => callGemini([{ role: "user", content: prompt }]) } = {}) {
  return async (event) => {
    if (event.requestContext?.http?.method !== "POST") return jsonResponse(405, { error: "method not allowed" });
    const auth = await verifyBearerEmail(event);
    if (!auth) return jsonResponse(403, { error: "アクセスが許可されていません" });
    const { email, familySlug } = auth;

    const { error, schoolIds } = parsePayload(event.body);
    if (error) return jsonResponse(400, { error });

    const selection = await getSchoolSelection(familySlug);
    if (!selection.nearestStation) return jsonResponse(400, { error: "最寄駅を先に登録してください" });

    const { targets, remaining } = selectTargets({ schools: loadSchools(), commute: selection.commute, schoolIds });
    if (targets.length === 0) return jsonResponse(200, { commute: selection.commute, estimated: [], unknown: [], remaining: 0 });

    if (!(await incrementAndCheckAiApiUsage(email))) {
      return jsonResponse(429, { error: `本日のAI応答生成の上限（${AI_API_DAILY_LIMIT}回）に達しました。日付が変わってからお試しください。` });
    }

    let estimates;
    try {
      estimates = await estimateCommutes({ nearestStation: selection.nearestStation, schools: targets, callModel });
    } catch (e) {
      console.error("Commute estimate failed", e.message);
      return jsonResponse(502, { error: "通学時間の概算に失敗しました" });
    }

    const { commute, estimatedIds, unknownIds } = mergeEstimates(selection.commute, estimates);
    await saveSchoolSelection({ familySlug, ...selection, commute, updatedBy: email });
    return jsonResponse(200, { commute, estimated: estimatedIds, unknown: unknownIds, remaining });
  };
}

exports.createHandler = createHandler;
exports.handler = createHandler();
