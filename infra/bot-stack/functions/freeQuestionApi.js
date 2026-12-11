"use strict";

// アプリの画面から、学校・受験について質問するAPI（examination#1177。#1017 の段階3）
// LINEと同じ回答の仕組み（askFreeQuestion）を使う。往復の履歴は、画面側が持ち、サーバーには保存しない
// 1日のAI呼び出しの上限は、LINE・音声練習と共通（aiApiLimit）

const { askFreeQuestion, normalizeHistory, MAX_INPUT_CHARS } = require("./freeQuestion");
const { callGemini } = require("./geminiConversation");
const { verifyBearerEmail } = require("./apiAuth");
const { AI_API_DAILY_LIMIT, incrementAndCheckAiApiUsage } = require("./aiApiLimit");
const { loadSchools } = require("./schoolData");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function parseBody(raw) {
  try {
    const body = JSON.parse(raw || "{}");
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

function createHandler(deps = {}) {
  return async (event) => {
  if (event.requestContext?.http?.method !== "POST") return jsonResponse(405, { error: "このメソッドは使えません" });

  const auth = await (deps.verify ?? verifyBearerEmail)(event);
  if (!auth) return jsonResponse(403, { error: "アクセスが許可されていません" });

  const body = parseBody(event.body);
  if (!body || typeof body.text !== "string") return jsonResponse(400, { error: "質問の文を、text に指定してください" });
  const text = body.text.trim();
  if (!text) return jsonResponse(400, { error: "質問の文が空です" });
  if (text.length > MAX_INPUT_CHARS) return jsonResponse(400, { error: `質問は、${MAX_INPUT_CHARS}字までにしてください` });

  const result = await askFreeQuestion(
    { text, email: auth.email, history: normalizeHistory(body.history) },
    {
      schools: (deps.loadSchools ?? loadSchools)(),
      callGemini: deps.callGemini ?? callGemini,
      checkLimit: deps.checkLimit ?? incrementAndCheckAiApiUsage,
      dailyLimit: AI_API_DAILY_LIMIT,
    },
  );
  if (!result) return jsonResponse(400, { error: "質問の文が空です" });
  return jsonResponse(200, { answer: result.text, ok: result.ok, history: result.history });
  };
}

exports.createHandler = createHandler;
exports.handler = createHandler();
