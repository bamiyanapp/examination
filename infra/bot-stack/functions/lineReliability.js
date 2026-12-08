"use strict";

const { PutItemCommand } = require("@aws-sdk/client-dynamodb");

// LINEのWebhookを、確実に扱うための部品（examination#941）。
// - LINEは、同じイベントを、複数回送ることがある（webhookEventIdは、同じ）。2回目を処理すると、会話の状態が、二重に進む
// - 返信用トークンは、1回しか使えない。使えないときは、返信できず、利用者には何も返らない（本番で、実際に起きた）
const EVENT_TTL_SECONDS = 60 * 60 * 24;
const INVALID_REPLY_TOKEN = /Invalid reply token/;

/**
 * このイベントを、初めて処理するなら true。すでに処理済み（または処理中）なら false。
 * 会話の状態の表（BOT_SESSIONS）へ、イベントidをキーに、条件つきで書く（TTLで、1日後に消える）。
 * 判定できない（IDが無い・DynamoDBの失敗）ときは、処理を止めず、true にする
 */
async function claimEvent({ ddb, table, eventId, now = Date.now() }) {
  if (typeof eventId !== "string" || eventId === "") return true;
  try {
    await ddb.send(
      new PutItemCommand({
        TableName: table,
        Item: { lineUserId: { S: `event#${eventId}` }, mode: { S: "event" }, expiresAt: { N: String(Math.floor(now / 1000) + EVENT_TTL_SECONDS) } },
        ConditionExpression: "attribute_not_exists(lineUserId)",
      }),
    );
    return true;
  } catch (error) {
    if (error?.name === "ConditionalCheckFailedException") return false;
    console.error("Failed to claim LINE event", error);
    return true;
  }
}

/**
 * 返信する。返信用トークンが使えないときだけ、プッシュ（ユーザーへ直接送る）に切り替える。
 * ほかの失敗は、そのまま投げる。reply・push は、送る関数
 */
async function replyOrPush({ reply, push }) {
  try {
    await reply();
    return "reply";
  } catch (error) {
    if (!INVALID_REPLY_TOKEN.test(String(error?.message))) throw error;
    console.warn("Reply token was not usable. Falling back to push");
    await push();
    return "push";
  }
}

module.exports = { claimEvent, replyOrPush };
