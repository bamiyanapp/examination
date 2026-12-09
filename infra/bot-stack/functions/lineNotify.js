"use strict";

const { collectItems } = require("./ddbPages");
const { DynamoDBClient, ScanCommand } = require("@aws-sdk/client-dynamodb");
const { postJson } = require("./geminiConversation");
// deploy時に`npm run generate-config`が生成する（gitには含めない。.gitignore参照）
const config = require("./configuration.json");

const LINE_LINKS_TABLE = "examination-line-links";

const ddb = new DynamoDBClient({ region: "us-east-1" });

// examination-line-linksはlineUserId(PK)→emailの向きでしか引けないため、
// 管理用アカウントのemailからlineUserIdを引くにはScan＋FilterExpressionを使う
// （examination#259。テーブル規模は小さいためGSI追加は行わない）
async function findLineUserIdByEmail(email) {
  const items = await collectItems(ddb, ScanCommand, {
    TableName: LINE_LINKS_TABLE,
    FilterExpression: "email = :email",
    ExpressionAttributeValues: { ":email": { S: email } },
  });
  const item = items[0];
  return (item && item.lineUserId && item.lineUserId.S) || null;
}

function pushLineMessage(lineUserId, text) {
  return postJson(
    "api.line.me",
    "/v2/bot/message/push",
    { Authorization: `Bearer ${config.lineChannelAccessToken}` },
    { to: lineUserId, messages: [{ type: "text", text }] }
  );
}

module.exports = { findLineUserIdByEmail, pushLineMessage };
