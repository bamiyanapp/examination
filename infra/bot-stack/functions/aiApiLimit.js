"use strict";

const { DynamoDBClient, UpdateItemCommand } = require("@aws-sdk/client-dynamodb");
const { incrementAndCheckDailyLimit } = require("./dailyRateLimit"); // symlink先: dev-standards#165

const AI_API_ISSUANCE_TABLE = "examination-ai-api-issuance";
// 誤操作・アカウント乗っ取り等でGemini API呼び出しが想定外に増えるリスクを抑えるための
// 1日あたりの呼び出し上限（examination#124）。/_voice-token発行回数の上限
// （examination#69、site-stack/checkAuth.js）とは別に、実際のGemini呼び出し回数を
// アカウント（email）単位で制限する。音声対話ページ（voiceChat.js）・LINE bot
// （lineWebhook.js）の両チャネルから同じGoogleアカウント単位でカウントを共有する。
// カウント対象は会話のラリー（練習開始・各ターンの質問生成）のみで、練習終了時の
// サマリー生成・想定問答の登録抽出はラリーではないため対象外（examination#235）
const AI_API_DAILY_LIMIT = 100;
// 共有E2Eテストユーザー（site-stackのcheckAuth.jsのE2E_TEST_USER_EMAILと同じ）だけの上限
// （examination#124の続き）。音声で面接練習のE2Eは、本物のGeminiで会話を始めるため、PRを何本も
// 回す日は、100回を使い切り、PRの内容と無関係に、E2Eが失敗した。家族の実アカウントの上限は、変えない
const E2E_TEST_USER_EMAIL = "e2e-test@example.com";
const E2E_AI_API_DAILY_LIMIT = 1000;

// メールアドレスは大文字・小文字や前後の空白の違いで別アカウントには
// ならないため、カウンタのキーと上限判定の両方で正規化する。
// 正規化しないと、表記ゆれごとにカウンタが分かれて上限が実質緩む（#1229）
function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

function aiApiDailyLimit(email) {
  return normalizeEmail(email) === E2E_TEST_USER_EMAIL ? E2E_AI_API_DAILY_LIMIT : AI_API_DAILY_LIMIT;
}

// bot-stackは実行リージョンをus-east-1に統一済み（examination#63）
const ddb = new DynamoDBClient({ region: "us-east-1" });

async function incrementAndCheckAiApiUsage(email) {
  return incrementAndCheckDailyLimit({
    ddb,
    UpdateItemCommand,
    tableName: AI_API_ISSUANCE_TABLE,
    keyAttribute: "emailDate",
    identifier: normalizeEmail(email),
    limit: aiApiDailyLimit(email),
  });
}

module.exports = { AI_API_DAILY_LIMIT, E2E_AI_API_DAILY_LIMIT, aiApiDailyLimit, incrementAndCheckAiApiUsage };
