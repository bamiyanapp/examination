"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const { getMockInterviewSummary } = require("./mockInterviews");
const { queryQuestionsByTargetPerson } = require("./interviewQuestionsStore");
const { AI_API_DAILY_LIMIT, incrementAndCheckAiApiUsage } = require("./aiApiLimit");
const { ROLE_DESCRIPTIONS } = require("./geminiConversation");
const { suggestQuestions } = require("./suggestQuestions");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

const SESSION_ID_PATTERN = /^\d{10,16}-[0-9a-f]{8}$/;

// 模擬面接記録から、次の想定問答の案を作るAPI（examination#645）。
// 案を返すだけで、登録はしない。登録は、画面から /interview-questions へ行う
exports.handler = async (event) => {
  if (event.requestContext?.http?.method !== "POST") {
    return jsonResponse(405, { error: "このメソッドは使えません" });
  }
  const auth = await verifyBearerEmail(event);
  if (!auth) {
    return jsonResponse(403, { error: "アクセスが許可されていません" });
  }
  const { email, familySlug } = auth;

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return jsonResponse(400, { error: "リクエストの形式（JSON）が正しくありません" });
  }
  const sessionId = typeof payload.sessionId === "string" ? payload.sessionId : "";
  if (!SESSION_ID_PATTERN.test(sessionId)) {
    return jsonResponse(400, { error: "sessionId（模擬面接記録の識別子）が正しくありません" });
  }

  const record = await getMockInterviewSummary(familySlug, sessionId);
  if (!record || !ROLE_DESCRIPTIONS[record.role]) {
    return jsonResponse(404, { error: "模擬面接記録が見つかりません" });
  }

  if (!(await incrementAndCheckAiApiUsage(email))) {
    return jsonResponse(429, {
      error: `本日のAI応答生成の上限（${AI_API_DAILY_LIMIT}回）に達しました。日付が変わってからお試しください。`,
    });
  }

  try {
    const existingQuestions = await queryQuestionsByTargetPerson(record.role, familySlug);
    const suggestions = await suggestQuestions({ record, existingQuestions });
    return jsonResponse(200, { suggestions });
  } catch (error) {
    console.error("Suggest questions failed", error.message);
    return jsonResponse(502, { error: "想定問答の案の生成に失敗しました。時間をおいて、もう一度お試しください" });
  }
};
