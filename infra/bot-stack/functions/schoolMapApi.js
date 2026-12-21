"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const { loadSchools } = require("./schoolData");
const { toListItem, rankItems } = require("./schoolListApi");
const { getSchoolSelection } = require("./schoolSelection");
// モジュールごと受け取る（テストで、位置の取得を差し替えるため）
const placeLocations = require("./placeLocations");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// 地図用の、学校の一覧（examination#1020）。位置（place_idから取得・30日キャッシュ）と、前回の結果の順位、ブラウザ用のAPIキーを返す。
// 想定問答の閲覧等と同じ短期トークン（/_voice-token）で認証する。ブラウザ用のキーは、ログイン済みの利用者だけに渡す（HTTPリファラー制限つき）
function rankOf(selection) {
  const top3 = selection.results?.[0]?.top3 ?? [];
  return new Map(top3.map((entry, i) => [entry.schoolId, i + 1]));
}

exports.handler = async (event) => {
  const auth = await verifyBearerEmail(event);
  if (!auth) return jsonResponse(403, { error: "アクセスが許可されていません" });
  const schools = loadSchools();
  const [locations, selection] = await Promise.all([placeLocations.resolvePlaceLocations({ schools }), getSchoolSelection(auth.familySlug, auth.email)]);
  // 自宅側の最寄駅（駅名だけを保存している）の位置。引けなければ、home は null
  const stationName = selection.nearestStation || null;
  const stationLocation = stationName ? await placeLocations.resolveStationLocation({ station: stationName }) : null;
  const ranks = rankOf(selection);
  // 現在の条件での、点数・外れた理由（一覧と同じ採点。examination#1020 段階2）。条件が未設定なら、どちらも null
  const scored = new Map(rankItems(schools, selection).items.map((item) => [item.id, item]));
  const items = schools.map((school) => ({
    ...toListItem(school),
    score: scored.get(school.id)?.score ?? null,
    excludedReasons: scored.get(school.id)?.excludedReasons ?? null,
    lat: locations.get(school.id)?.lat ?? null,
    lng: locations.get(school.id)?.lng ?? null,
    rank: ranks.get(school.id) ?? null,
    isCandidate: (selection.candidates ?? []).includes(school.id),
    distanceKm: stationLocation && locations.get(school.id) ? placeLocations.straightDistanceKm(stationLocation, locations.get(school.id)) : null,
  }));
  return jsonResponse(200, { candidates: selection.candidates ?? [], home: stationLocation ? { station: stationName, ...stationLocation } : null, schools: items, mapsApiKey: process.env.GOOGLE_MAPS_BROWSER_API_KEY || null, resultAt: selection.results?.[0]?.computedAt ?? null });
};

exports.rankOf = rankOf;
