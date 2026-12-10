"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const { MAX_FIELD_LENGTH, getFamilyProfile, saveFamilyProfile } = require("./familyProfile");
const { DEFAULT_SITUATION } = require("./geminiConversation");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function sanitizeField(value) {
  return typeof value === "string" ? value.trim().slice(0, MAX_FIELD_LENGTH) : "";
}

// プロフィール（志望先の特色・その他前提情報）の取得・更新API（examination#125）。
// app/profile-edit/がブラウザから直接呼ぶ。想定問答の閲覧等と同じ短期トークン
// （/_voice-token）で認証する
exports.handler = async (event) => {
  const method = event.requestContext?.http?.method;
  const auth = await verifyBearerEmail(event);
  if (!auth) {
    return jsonResponse(403, { error: "アクセスが許可されていません" });
  }
  const { email, familySlug } = auth;

  if (method === "GET") {
    return jsonResponse(200, await getFamilyProfile(familySlug));
  }

  if (method === "POST") {
    let payload;
    try {
      payload = JSON.parse(event.body || "{}");
    } catch {
      return jsonResponse(400, { error: "リクエストの形式（JSON）が正しくありません" });
    }
    const situation = sanitizeField(payload.situation) || DEFAULT_SITUATION;
    const schoolCharacteristics = sanitizeField(payload.schoolCharacteristics);
    const otherContext = sanitizeField(payload.otherContext);
    const childName = sanitizeField(payload.childName);
    const fatherName = sanitizeField(payload.fatherName);
    const motherName = sanitizeField(payload.motherName);
    await saveFamilyProfile({
      familySlug,
      situation,
      schoolCharacteristics,
      otherContext,
      childName,
      fatherName,
      motherName,
      updatedBy: email,
    });
    return jsonResponse(200, { situation, schoolCharacteristics, otherContext, childName, fatherName, motherName });
  }

  return jsonResponse(405, { error: "このメソッドは使えません" });
};
