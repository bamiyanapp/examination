"use strict";

const { DynamoDBClient, GetItemCommand, PutItemCommand } = require("@aws-sdk/client-dynamodb");
const { COMMUTE_ROUTE_CACHE_TABLE } = require("./commuteRouteCache");

// 学校の位置（緯度経度）の保存（examination#1020）。Google Maps Platformの規約で、緯度経度は、最長30日まで、キャッシュしてよい。
// 保存先は、駅×学校の所要時間と同じ表（TTLで自動失効）。キーの先頭「座標#」で、区別する。個人情報は、含まない
const TTL_SECONDS = 60 * 60 * 24 * 30;
const KEY_PREFIX = "座標#";

const ddb = new DynamoDBClient({ region: "us-east-1" });

const keyOf = (placeId) => `${KEY_PREFIX}${placeId}`;

async function get(placeId) {
  const result = await ddb.send(new GetItemCommand({ TableName: COMMUTE_ROUTE_CACHE_TABLE, Key: { routeKey: { S: keyOf(placeId) } } }));
  const [lat, lng] = String(result.Item?.location?.S ?? "").split(",").map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

async function put(placeId, { lat, lng }) {
  await ddb.send(
    new PutItemCommand({
      TableName: COMMUTE_ROUTE_CACHE_TABLE,
      Item: {
        routeKey: { S: keyOf(placeId) },
        location: { S: `${lat},${lng}` },
        computedAt: { S: new Date().toISOString() },
        expiresAt: { N: String(Math.floor(Date.now() / 1000) + TTL_SECONDS) },
      },
    }),
  );
}

module.exports = { TTL_SECONDS, KEY_PREFIX, get, put };
