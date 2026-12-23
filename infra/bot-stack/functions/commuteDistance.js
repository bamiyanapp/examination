"use strict";

// 通学時間の目安を、直線距離から求める（examination#964）。日本では、Routes APIの交通機関の経路が取れないため、
// 最寄駅と学校の座標（Places API (New)）から、球面上の距離を求め、迂回係数と平均速度で、分に換算する。
// 分は、あくまで目安（鉄道の乗換・本数は見ていない）。距離は、route に「直線約X.Xkm」として残す。
// 座標は、保存しない。取得した「分」と「距離」だけを、駅×学校ごとに、永続化する（commuteRouteCache.js）。
// 送るのは、駅名と、学校名・所在地（または place_id）だけ。住所・家族の情報は、送らない

const PLACES_HOST = "places.googleapis.com";
const EARTH_RADIUS_KM = 6371;
// 道・線路は、直線より長い。平均して、直線の1.3倍。電車とバス・徒歩を合わせた、平均の速度（時速）
const DETOUR_FACTOR = 1.3;
const AVERAGE_SPEED_KMH = 25;
const MAX_MINUTES = 300;
const KEY_PREFIX = "直線#";
const PLACE_ID_PATTERN = /^[A-Za-z0-9_-]{10,200}$/;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

// 2点（緯度・経度）の、球面上の距離（km）。ハーバーサイン公式
function haversineKm(a, b) {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  // 対蹠点付近では浮動小数点の丸めで h が1をわずかに超え、
  // asin が NaN になるため、範囲内へ丸める。
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

function minutesFromKm(km) {
  return Math.round(((km * DETOUR_FACTOR) / AVERAGE_SPEED_KMH) * 60);
}

function isLocation(loc) {
  return Number.isFinite(loc?.latitude) && Number.isFinite(loc?.longitude) && Math.abs(loc.latitude) <= 90 && Math.abs(loc.longitude) <= 180;
}

function stationQuery(station) {
  return `${String(station ?? "").normalize("NFKC").trim().replace(/駅$/, "")}駅`;
}

// 文字列の検索で、先頭の1件の座標を取る。見つからなければ null
async function searchLocation({ query, apiKey, post }) {
  const json = await post(
    PLACES_HOST,
    "/v1/places:searchText",
    { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "places.location" },
    { textQuery: query, languageCode: "ja", regionCode: "JP", maxResultCount: 1 },
  );
  const loc = json?.places?.[0]?.location;
  return isLocation(loc) ? loc : null;
}

// 学校の座標。place_id があれば、それで。無ければ、校名と所在地で検索する
async function schoolLocation({ school, apiKey, post, get }) {
  if (school.placeId && PLACE_ID_PATTERN.test(school.placeId)) {
    const json = await get(PLACES_HOST, `/v1/places/${school.placeId}`, { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "location" });
    if (isLocation(json?.location)) return json.location;
  }
  return searchLocation({ query: [school.name, school.area].filter(Boolean).join(" "), apiKey, post });
}

function cacheKey(station, schoolId) {
  return `${KEY_PREFIX}${stationQuery(station)}#${schoolId}`;
}

// 学校ごとに、直線距離から、目安の分を返す。保存済みの値があれば、APIを呼ばない。
// 求められない学校（座標なし・通信エラー）は、minutes を null で返す（呼び出し側が、AIへ切り替える）。
// cache: { get(key), put(key, {minutes, route}) }。post / get は、JSONを返す
async function resolveWithDistance({ nearestStation, schools, apiKey, post, get, cache }) {
  let origin;
  try {
    origin = await searchLocation({ query: stationQuery(nearestStation), apiKey, post });
  } catch (error) {
    console.error("station lookup failed", error.message);
  }
  return Promise.all(
    schools.map(async (school) => {
      const empty = { id: school.id, minutes: null, route: "", source: "distance" };
      if (!origin) return empty;
      const key = cacheKey(nearestStation, school.id);
      try {
        const cached = await cache.get(key);
        if (cached) return { id: school.id, minutes: cached.minutes, route: cached.route, source: "distance" };
        const dest = await schoolLocation({ school, apiKey, post, get });
        if (!dest) return empty;
        const km = haversineKm(origin, dest);
        const minutes = minutesFromKm(km);
        if (minutes > MAX_MINUTES) return empty;
        const value = { minutes, route: `直線約${km.toFixed(1)}km` };
        await cache.put(key, value);
        return { id: school.id, ...value, source: "distance" };
      } catch (error) {
        console.error("distance failed", school.id, error.message);
        return empty;
      }
    }),
  );
}

module.exports = { DETOUR_FACTOR, AVERAGE_SPEED_KMH, haversineKm, minutesFromKm, stationQuery, cacheKey, resolveWithDistance };
