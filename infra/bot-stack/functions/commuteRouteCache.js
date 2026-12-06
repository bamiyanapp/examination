"use strict";

const { DynamoDBClient, GetItemCommand, PutItemCommand } = require("@aws-sdk/client-dynamodb");

// 駅×学校ごとの所要時間の保存（examination#884）。Routes APIの費用を抑えるため、取得した値を永続化する。
// 駅と学校が同じなら、どの家庭でも同じ値のため、家庭に共通。個人情報は、含まない（駅名・学校id・分・路線だけ）。
// 電車の時刻・路線は、たまに変わるため、一定期間（TTL）で自動失効させ、次の利用で、取り直す
const COMMUTE_ROUTE_CACHE_TABLE = "examination-commute-route-cache";
const TTL_SECONDS = 60 * 60 * 24 * 180;

const ddb = new DynamoDBClient({ region: "us-east-1" });

async function get(key) {
  const result = await ddb.send(new GetItemCommand({ TableName: COMMUTE_ROUTE_CACHE_TABLE, Key: { routeKey: { S: key } } }));
  const item = result.Item;
  if (!item?.minutes?.N) return null;
  return { minutes: Number(item.minutes.N), route: item.route?.S ?? "" };
}

async function put(key, { minutes, route }) {
  await ddb.send(
    new PutItemCommand({
      TableName: COMMUTE_ROUTE_CACHE_TABLE,
      Item: {
        routeKey: { S: key },
        minutes: { N: String(minutes) },
        route: { S: route ?? "" },
        computedAt: { S: new Date().toISOString() },
        expiresAt: { N: String(Math.floor(Date.now() / 1000) + TTL_SECONDS) },
      },
    }),
  );
}

module.exports = { COMMUTE_ROUTE_CACHE_TABLE, TTL_SECONDS, get, put };
