"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const { ValidationError, applyChanges, getSchoolSelection, saveSchoolSelection, prependResult } = require("./schoolSelection");
const { loadSchools } = require("./schoolData");
const { listPartnerSummaries } = require("./partnerSummary");
const { computeResults, buildResultSnapshot } = require("./schoolBot");
const { currentStep, applyAnswer, describeStep } = require("./diagnosisApp");
const { DiagnosisError } = require("./schoolData/valuesDiagnosis");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// 小学校選びサポート（examination#825）の、家庭ごとの条件・最寄駅・通学時間の取得・更新API（#832）。
// LINE bot（#833）とプロフィール編集画面（#836）が、同じデータを読み書きする。
// 想定問答の閲覧等と同じ短期トークン（/_voice-token）で認証し、familySlugは認証結果から解決する
// （他の家族のデータは、読み書きできない）
function isRecommendRequest(event) {
  return event.requestContext?.http?.method === "POST" && String(event.rawPath ?? "").endsWith("/recommend");
}

async function recommend({ familySlug, email, schools = loadSchools() }) {
  const selection = await getSchoolSelection(familySlug, email);
  if (selection.conditions.length === 0) return jsonResponse(400, { error: "条件が未設定です。先に、条件を保存してください" });
  const result = computeResults({ selection, schools });
  const snapshot = { computedAt: new Date().toISOString(), ...buildResultSnapshot({ result, selection, schools }) };
  const results = prependResult(selection.results, snapshot);
  await saveSchoolSelection({ familySlug, email, ...selection, results, updatedBy: email });
  return jsonResponse(200, { results });
}

// アプリから診断に答える（examination#1155。#942 の段階5b）。ログイン本人の記録だけを読み書きする
async function diagnosisStep({ familySlug, email }) {
  const selection = await getSchoolSelection(familySlug, email);
  return jsonResponse(200, currentStep(selection.values?.diagnosis ?? null));
}

async function diagnosisAnswer({ familySlug, email, body }) {
  let payload;
  try {
    payload = JSON.parse(body || "{}");
  } catch {
    return jsonResponse(400, { error: "リクエストの形式（JSON）が正しくありません" });
  }
  try {
    const selection = await getSchoolSelection(familySlug, email);
    const { input, state } = applyAnswer(selection.values?.diagnosis ?? null, payload);
    const next = applyChanges(selection, { values: { diagnosis: input } });
    await saveSchoolSelection({ familySlug, email, ...next, updatedBy: email });
    return jsonResponse(200, describeStep({ ...state, ...(next.values?.diagnosis ?? {}) }));
  } catch (error) {
    if (error instanceof ValidationError || error instanceof DiagnosisError) return jsonResponse(400, { error: error.message });
    throw error;
  }
}

async function save({ familySlug, email, body }) {
  let payload;
  try {
    payload = JSON.parse(body || "{}");
  } catch {
    return jsonResponse(400, { error: "リクエストの形式（JSON）が正しくありません" });
  }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    return jsonResponse(400, { error: "JSONオブジェクトで渡してください" });
  }
  try {
    const next = applyChanges(await getSchoolSelection(familySlug, email), payload);
    const updatedAt = await saveSchoolSelection({ familySlug, email, ...next, updatedBy: email });
    return jsonResponse(200, { ...next, updatedAt });
  } catch (error) {
    if (error instanceof ValidationError) return jsonResponse(400, { error: error.message });
    throw error;
  }
}

exports.handler = async (event) => {
  const method = event.requestContext?.http?.method;
  const auth = await verifyBearerEmail(event);
  if (!auth) return jsonResponse(403, { error: "アクセスが許可されていません" });
  const { email, familySlug } = auth;

  // パートナーの要約（読み取り専用。examination#1024）
  if (method === "GET" && String(event.rawPath ?? "").endsWith("/family")) return jsonResponse(200, await listPartnerSummaries({ familySlug, email }));

  if (String(event.rawPath ?? "").endsWith("/diagnosis")) {
    if (method === "GET") return diagnosisStep({ familySlug, email });
    if (method === "POST") return diagnosisAnswer({ familySlug, email, body: event.body });
    return jsonResponse(405, { error: "このメソッドは使えません" });
  }

  if (method === "GET") return jsonResponse(200, await getSchoolSelection(familySlug, email));

  // アプリ画面から、保存済みの条件で、おすすめを出して保存する（examination#936）。LINEの「結果」と、同じ計算・同じ保存
  if (isRecommendRequest(event)) return recommend({ familySlug, email });

  if (method === "POST") return save({ familySlug, email, body: event.body });

  return jsonResponse(405, { error: "このメソッドは使えません" });
};

exports.recommend = recommend;
