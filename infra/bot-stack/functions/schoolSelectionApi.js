"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const {
  ValidationError,
  validateStation,
  validateGender,
  validateConditions,
  validateCommute,
  getSchoolSelection,
  saveSchoolSelection,
} = require("./schoolSelection");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// 渡された項目だけを検証して置き換え、渡されなかった項目は、保存済みの値を保つ
const VALIDATORS = {
  nearestStation: validateStation,
  gender: validateGender,
  conditions: validateConditions,
  commute: validateCommute,
};

function applyChanges(current, payload) {
  const next = { ...current };
  for (const [field, validate] of Object.entries(VALIDATORS)) {
    if (field in payload) next[field] = validate(payload[field]);
  }
  return next;
}

// 小学校選びサポート（examination#825）の、家庭ごとの条件・最寄駅・通学時間の取得・更新API（#832）。
// LINE bot（#833）とプロフィール編集画面（#836）が、同じデータを読み書きする。
// 想定問答の閲覧等と同じ短期トークン（/_voice-token）で認証し、familySlugは認証結果から解決する
// （他の家族のデータは、読み書きできない）
exports.handler = async (event) => {
  const method = event.requestContext?.http?.method;
  const auth = await verifyBearerEmail(event);
  if (!auth) return jsonResponse(403, { error: "アクセスが許可されていません" });
  const { email, familySlug } = auth;

  if (method === "GET") return jsonResponse(200, await getSchoolSelection(familySlug));

  if (method === "POST") {
    let payload;
    try {
      payload = JSON.parse(event.body || "{}");
    } catch {
      return jsonResponse(400, { error: "invalid JSON" });
    }
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      return jsonResponse(400, { error: "JSONオブジェクトで渡してください" });
    }
    try {
      const next = applyChanges(await getSchoolSelection(familySlug), payload);
      const updatedAt = await saveSchoolSelection({ familySlug, ...next, updatedBy: email });
      return jsonResponse(200, { ...next, updatedAt });
    } catch (error) {
      if (error instanceof ValidationError) return jsonResponse(400, { error: error.message });
      throw error;
    }
  }

  return jsonResponse(405, { error: "method not allowed" });
};
