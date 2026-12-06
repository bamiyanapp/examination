"use strict";

const { postJson } = require("./geminiConversation");
const cache = require("./commuteRouteCache");
const { resolveWithMaps } = require("./commuteMaps");
const { resolveWithDistance } = require("./commuteDistance");
const { getJson } = require("./placePhotos");

// 本番の、地図による通学時間の計算（examination#884）。APIキー（環境変数 GOOGLE_MAPS_API_KEY）が
// 無いとき、または、COMMUTE_MAPS_ENABLED が "true" でないときは、null を返す。呼び出し側は、AIの概算だけにする。
// 既定で止めている理由（examination#960）: Routes APIのTRANSIT（公共交通機関）は、日本では、経路を返さない
// （200・経路0件。東京駅→新宿駅でも）。呼んでも値が取れず、費用だけがかかる。日本の経路APIへ差し替えるときに有効にする
function defaultMapsResolver(apiKey = process.env.GOOGLE_MAPS_API_KEY, enabled = process.env.COMMUTE_MAPS_ENABLED === "true") {
  if (!apiKey) return null;
  // 日本では、交通機関の経路が取れないため、既定は、座標からの直線距離（examination#964）
  if (!enabled) return ({ nearestStation, schools }) => resolveWithDistance({ nearestStation, schools, apiKey, post: postJson, get: getJson, cache });
  return ({ nearestStation, schools }) => resolveWithMaps({ nearestStation, schools, apiKey, post: postJson, cache });
}

module.exports = { defaultMapsResolver };
