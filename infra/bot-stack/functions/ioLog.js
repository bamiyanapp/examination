"use strict";

const crypto = require("node:crypto");
const { DynamoDBClient, PutItemCommand, QueryCommand } = require("@aws-sdk/client-dynamodb");

// ユーザーの入出力の履歴（examination#930）。アカウント・日時・入力・出力を、期限なしで保存する。
// PK: logDate（日本時間のYYYY-MM-DD）、SK: at（ISO日時#乱数。同じ時刻でも、重ならない）。
// 記録の失敗は、本来の処理（返信）を止めない。閲覧は、管理者だけ（ioLogApi.js）
const IO_LOG_TABLE = "examination-io-log";
const MAX_FIELD_LENGTH = 4000;
const DEFAULT_PAGE_SIZE = 100;
const MAX_PAGE_SIZE = 200;
const CHANNELS = ["line", "voice"];

const ddb = new DynamoDBClient({ region: "us-east-1" });

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

// 日本時間の日付（YYYY-MM-DD）
function jstDate(date = new Date()) {
  return new Date(date.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);
}

function clip(value) {
  const text = String(value ?? "");
  return text.length > MAX_FIELD_LENGTH ? `${text.slice(0, MAX_FIELD_LENGTH)}…（以降は省略）` : text;
}

/**
 * 1往復（入力と出力）を記録する。失敗しても、例外にしない（false を返す）。
 * @param {{account: string, channel: "line"|"voice", input: string, output: string, now?: Date}} entry
 */
async function recordIo({ account, channel, input, output, now = new Date() }) {
  try {
    if (!CHANNELS.includes(channel)) throw new Error(`unknown channel: ${channel}`);
    await ddb.send(
      new PutItemCommand({
        TableName: IO_LOG_TABLE,
        Item: {
          logDate: { S: jstDate(now) },
          at: { S: `${now.toISOString()}#${crypto.randomBytes(3).toString("hex")}` },
          account: { S: clip(account) },
          channel: { S: channel },
          input: { S: clip(input) },
          output: { S: clip(output) },
        },
      }),
    );
    return true;
  } catch (error) {
    console.error("Failed to record io log", error.message);
    return false;
  }
}

const encodeCursor = (key) => (key ? Buffer.from(JSON.stringify(key), "utf-8").toString("base64url") : null);

function decodeCursor(cursor, date) {
  if (!cursor) return undefined;
  try {
    const key = JSON.parse(Buffer.from(cursor, "base64url").toString("utf-8"));
    // 他の日の続きを、指定させない（日付の検証をすり抜けるのを防ぐ）
    return key?.logDate?.S === date && typeof key?.at?.S === "string" ? { logDate: key.logDate, at: key.at } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 1日分の履歴を、新しい順に返す。続きがあれば、nextCursor を返す。
 * @returns {Promise<{date: string, items: object[], nextCursor: string|null}>}
 */
async function listIoLog({ date, limit = DEFAULT_PAGE_SIZE, cursor } = {}) {
  const pageSize = Math.min(Math.max(Number(limit) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const result = await ddb.send(
    new QueryCommand({
      TableName: IO_LOG_TABLE,
      KeyConditionExpression: "logDate = :d",
      ExpressionAttributeValues: { ":d": { S: date } },
      ScanIndexForward: false,
      Limit: pageSize,
      ExclusiveStartKey: decodeCursor(cursor, date),
    }),
  );
  const items = (result.Items ?? []).map((item) => ({
    at: item.at.S.split("#")[0],
    account: item.account?.S ?? "",
    channel: item.channel?.S ?? "",
    input: item.input?.S ?? "",
    output: item.output?.S ?? "",
  }));
  return { date, items, nextCursor: encodeCursor(result.LastEvaluatedKey) };
}

module.exports = { IO_LOG_TABLE, MAX_FIELD_LENGTH, jstDate, recordIo, listIoLog };
