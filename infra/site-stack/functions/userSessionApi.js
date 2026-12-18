"use strict";

const crypto = require("crypto");

// ログイン中ユーザー情報と短期トークン発行（examination#708: checkAuth.jsから抽出）。
// allowedEmails.js・families.js・lineLink.jsと同じファクトリ形式で、
// DynamoDBクライアント・コマンド・認証確認・許可メール判定・応答生成を注入する。
// 挙動は抽出前と変えていない。
function createUserSessionApi({
  ddb,
  PutItemCommand,
  UpdateItemCommand,
  incrementAndCheckDailyLimit,
  voiceTokensTableName,
  voiceTokenTtlSeconds,
  issuanceTableName,
  dailyLimit,
  e2eDailyLimit,
  e2eTestUserEmail,
  verifyIdTokenFromCookie,
  isAllowedEmail,
  forbiddenResponse,
  jsonResponse,
}) {
  const VOICE_TOKENS_TABLE = voiceTokensTableName;
  const VOICE_TOKEN_TTL_SECONDS = voiceTokenTtlSeconds;
  const VOICE_TOKEN_ISSUANCE_TABLE = issuanceTableName;
  const VOICE_TOKEN_DAILY_LIMIT = dailyLimit;
  const E2E_VOICE_TOKEN_DAILY_LIMIT = e2eDailyLimit;
  const E2E_TEST_USER_EMAIL = e2eTestUserEmail;

  function voiceTokenDailyLimit(email) {
    return email === E2E_TEST_USER_EMAIL ? E2E_VOICE_TOKEN_DAILY_LIMIT : VOICE_TOKEN_DAILY_LIMIT;
  }

  async function incrementAndCheckVoiceTokenIssuance(email) {
    return incrementAndCheckDailyLimit({
      ddb,
      UpdateItemCommand,
      tableName: VOICE_TOKEN_ISSUANCE_TABLE,
      keyAttribute: "emailDate",
      identifier: email,
      limit: voiceTokenDailyLimit(email),
    });
  }

  // ログイン中のユーザー情報（examination#150、画面上のユーザー名・アイコン表示用）。
  // name・pictureはGoogleログイン時にauth-stackのAttributeMappingでCognitoの
  // ユーザー属性へ反映されたものがid_tokenのクレームとして返る。未設定の場合は
  // 空文字（アイコン表示側でイニシャル等へフォールバックする）
  // familySlugに対応する家族名を取得する（examination#285、トップページの見出し表示用）
  async function handleMeApi(request) {
    if (request.method !== "GET") {
      return { status: "405", statusDescription: "Method Not Allowed", body: "method not allowed" };
    }
    const payload = await verifyIdTokenFromCookie(request);
    if (!payload) {
      return forbiddenResponse();
    }
    if (!(await isAllowedEmail(payload.email))) {
      return forbiddenResponse();
    }
    return jsonResponse(200, "OK", {
      email: payload.email,
      name: payload.name || "",
      picture: payload.picture || "",
    });
  }

  // refresh_tokenを使ってid_tokenを再発行する（examination#150）。/_callbackの
  // トークン交換と同じgrant_type違いのリクエストで、Cognitoは新しいrefresh_token
  // を返さない（既存のrefresh_tokenがそのまま有効期限まで使い続けられる）ため
  // refresh_tokenクッキー自体は書き換えない
  // 音声対話ページ（クロスオリジンのbot-stack API）用の短期トークンを発行する
  // （examination#62）。HttpOnlyのid_tokenクッキーはクロスオリジンでは送られないため、
  // 同一オリジンのこのAPIでログイン中のユーザーを確認した上でBearerトークンを発行し、
  // ブラウザのJSがそれをAPI Gateway経由のLambdaへ渡して認証する
  async function handleVoiceTokenApi(request) {
    const payload = await verifyIdTokenFromCookie(request);
    if (!payload) {
      return forbiddenResponse();
    }
    const requesterEmail = String(payload.email || "").toLowerCase();
    if (!(await isAllowedEmail(requesterEmail))) {
      return forbiddenResponse();
    }
    if (request.method !== "POST") {
      return { status: "405", statusDescription: "Method Not Allowed", body: "method not allowed" };
    }

    // 1日あたりの発行上限チェック（examination#69）。誤操作やアカウント乗っ取り等で
    // API呼び出しが想定外に増えるリスクを抑える。Gemini呼び出し回数そのものの上限は
    // 別途bot-stack側でチェックする（examination#124）
    if (!(await incrementAndCheckVoiceTokenIssuance(requesterEmail))) {
      return jsonResponse(429, "Too Many Requests", {
        error: `本日の発行上限（${voiceTokenDailyLimit(requesterEmail)}回）に達しました。日付が変わってからお試しください。`,
      });
    }

    const token = crypto.randomBytes(32).toString("hex");
    await ddb.send(
      new PutItemCommand({
        TableName: VOICE_TOKENS_TABLE,
        Item: {
          token: { S: token },
          email: { S: requesterEmail },
          expiresAt: { N: String(Math.floor(Date.now() / 1000) + VOICE_TOKEN_TTL_SECONDS) },
        },
      })
    );
    return jsonResponse(200, "OK", { token, expiresInSeconds: VOICE_TOKEN_TTL_SECONDS });
  }

  return { voiceTokenDailyLimit, handleMeApi, handleVoiceTokenApi };
}

module.exports = { createUserSessionApi };
