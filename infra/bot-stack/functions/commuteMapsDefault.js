"use strict";

const { postJson } = require("./geminiConversation");
const cache = require("./commuteRouteCache");
const { resolveWithMaps } = require("./commuteMaps");

// 本番の、地図による通学時間の計算（examination#884）。APIキー（環境変数 GOOGLE_MAPS_API_KEY）が
// 無いときは、null を返す。呼び出し側は、従来どおり、AIの概算だけにする（キーの設定前でも、止まらない）
function defaultMapsResolver(apiKey = process.env.GOOGLE_MAPS_API_KEY) {
  if (!apiKey) return null;
  return ({ nearestStation, schools }) => resolveWithMaps({ nearestStation, schools, apiKey, post: postJson, cache });
}

module.exports = { defaultMapsResolver };
