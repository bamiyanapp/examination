"use strict";

const crypto = require("crypto");

// LINE連携（examination#708: checkAuth.jsから抽出）。allowedEmails.js・
// families.jsと同じファクトリ形式で、DynamoDBクライアント・コマンド・
// 認証確認・許可メール判定・応答生成を注入する。挙動は抽出前と変えていない。
function createLineLink({
  ddb,
  GetItemCommand,
  PutItemCommand,
  linksTableName,
  codesTableName,
  codeTtlSeconds,
  parseCookies,
  cognitoTokens,
  isAllowedEmail,
  forbiddenResponse,
  jsonResponse,
}) {
  const LINE_LINKS_TABLE = linksTableName;
  const LINE_LINK_CODES_TABLE = codesTableName;
  const LINE_LINK_CODE_TTL_SECONDS = codeTtlSeconds;

  // LINEでログインしたユーザー（examination#872）。CognitoのOIDC Identity Providerとして、LINE Loginを
  // 足している。LINEのIDトークンには、メールがない（メールの権限は使わない）。そのため、署名済みの
  // id_tokenの`identities`クレーム（LINEのユーザーID）から、LINE連携の記録（examination-line-links）を引き、
  // 連携済みのGoogleメールを、emailとして扱う。連携していないLINEアカウントは、lineUnlinked=trueにする。
  // 連携は、アプリへGoogleでログインして発行するワンタイムコードをbotへ送ることで成立する
  // （＝そのGoogleアカウントの持ち主であることの確認）。メールだけの入力では、連携させない
  function lineUserIdOf(payload) {
    const identities = Array.isArray(payload.identities) ? payload.identities : [];
    const line = identities.find((identity) => identity && identity.providerName === "LINE");
    return (line && typeof line.userId === "string" && line.userId) || "";
  }

  async function findEmailByLineUserId(lineUserId) {
    try {
      const result = await ddb.send(
        new GetItemCommand({ TableName: LINE_LINKS_TABLE, Key: { lineUserId: { S: lineUserId } } })
      );
      return (result.Item && result.Item.email && result.Item.email.S) || "";
    } catch (error) {
      console.error("DynamoDB GetItem (line-links) failed", error.message);
      return "";
    }
  }

  // emailがあるトークン（Googleログイン）は、そのまま返す。LINEログインは、連携済みのメールを補う
  async function resolveLinePayload(payload) {
    if (!payload || payload.email) return payload;
    const lineUserId = lineUserIdOf(payload);
    if (!lineUserId) return payload;
    const email = await findEmailByLineUserId(lineUserId);
    return email ? { ...payload, email: email.toLowerCase() } : { ...payload, lineUnlinked: true };
  }

  async function verifyIdTokenFromCookie(request) {
    const cookies = parseCookies(request.headers);
    if (!cookies.id_token) return null;
    try {
      const payload = await resolveLinePayload(await cognitoTokens.verifyIdToken(cookies.id_token));
      // 連携が解除された等で、メールを引けないLINEログインは、未認証として扱う
      return payload && payload.lineUnlinked ? null : payload;
    } catch (error) {
      console.warn("id_token verification failed", error.message);
      return null;
    }
  }

  // 連携していないLINEアカウントでログインしたときの案内（Cookieは発行しない）
  function lineUnlinkedResponse() {
    return {
      status: "403",
      statusDescription: "Forbidden",
      headers: { "content-type": [{ key: "Content-Type", value: "text/html; charset=utf-8" }] },
      body: [
        "<!doctype html>",
        '<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
        "<title>LINEが未連携です</title></head>",
        '<body style="font-family:sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;line-height:1.7">',
        "<h1>このLINEアカウントは、まだ連携されていません</h1>",
        "<p>LINEでログインするには、先に、連携が必要です。</p>",
        "<ol>",
        "<li>Googleアカウントでログインします。</li>",
        "<li>「LINE連携」で、ワンタイムコードを発行します。</li>",
        "<li>LINE botへ、6桁のコードを送ります。</li>",
        "</ol>",
        '<p><a href="/_login">Googleでログインする</a></p>',
        "</body></html>",
      ].join("\n"),
    };
  }

  // LINE botとの連携用ワンタイムコードを発行する（examination#49）。ログイン中のユーザーの
  // メールアドレスと紐付けて保存し、LINE bot側（lineWebhook.js）がクロススタックで検証する
  async function handleLinkLineApi(request) {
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

    const code = String(crypto.randomInt(100000, 1000000));
    await ddb.send(
      new PutItemCommand({
        TableName: LINE_LINK_CODES_TABLE,
        Item: {
          code: { S: code },
          email: { S: requesterEmail },
          expiresAt: { N: String(Math.floor(Date.now() / 1000) + LINE_LINK_CODE_TTL_SECONDS) },
        },
      })
    );
    return jsonResponse(200, "OK", { code, expiresInSeconds: LINE_LINK_CODE_TTL_SECONDS });
  }

  return { lineUserIdOf, resolveLinePayload, verifyIdTokenFromCookie, lineUnlinkedResponse, handleLinkLineApi };
}

module.exports = { createLineLink };
