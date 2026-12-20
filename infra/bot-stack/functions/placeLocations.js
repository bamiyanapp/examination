"use strict";

const https = require("node:https");
const { getJson } = require("./placePhotos");
const cache = require("./placeLocationCache");

// 学校の位置（緯度経度）を、place_id から取る（examination#1020）。学校データには、place_id だけを持つ（Google規約）。
// 保存済み（30日以内）の位置があれば、APIを呼ばない。取れなかった学校は、含めない（例外にしない）
const PLACES_HOST = "places.googleapis.com";
const PLACE_ID_PATTERN = /^[A-Za-z0-9_-]{10,200}$/;

function toLocation(json) {
  const { latitude, longitude } = json?.location ?? {};
  const ok = Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  return ok ? { lat: latitude, lng: longitude } : null;
}

async function resolveOne({ placeId, apiKey, get, store }) {
  const cached = await store.get(placeId);
  if (cached) return cached;
  const json = await get(PLACES_HOST, `/v1/places/${placeId}`, { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "location" });
  const location = toLocation(json);
  if (location) await store.put(placeId, location);
  return location;
}

/**
 * place_idを持つ学校の位置を、まとめて取る。
 * @returns {Promise<Map<string, {lat: number, lng: number}>>} 学校id → 位置。キーが無い・取れなかった学校は、含めない
 */
async function resolvePlaceLocations({ schools, apiKey = process.env.GOOGLE_MAPS_API_KEY, get = getJson, store = cache }) {
  const locations = new Map();
  if (!apiKey) return locations;
  await Promise.all(
    schools
      .filter((school) => PLACE_ID_PATTERN.test(school.placeId ?? ""))
      .map(async (school) => {
        try {
          const location = await resolveOne({ placeId: school.placeId, apiKey, get, store });
          if (location) locations.set(school.id, location);
        } catch (error) {
          console.error("Place location failed", school.id, error.message);
        }
      }),
  );
  return locations;
}

// 自宅側の最寄駅の位置（examination#1345）。保存しているのは駅名だけで、位置はここで引く。
// 駅名は公開情報で、キャッシュは、駅名だけを鍵にする（利用者とは結びつけない）。取れなければ null
const STATION_PREFIX = "station:";

function postJson(hostname, path, headers, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = https.request(
      { hostname, path, method: "POST", headers: { ...headers, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const data = Buffer.concat(chunks).toString("utf-8");
          if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error(`request to ${hostname}${path.split("?")[0]} returned ${res.statusCode}`));
          try {
            resolve(data ? JSON.parse(data) : {});
          } catch {
            reject(new Error("invalid JSON response"));
          }
        });
      },
    );
    req.setTimeout(8000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end(payload);
  });
}

async function resolveStationLocation({ station, apiKey = process.env.GOOGLE_MAPS_API_KEY, post = postJson, store = cache }) {
  const name = String(station ?? "").trim();
  if (!apiKey || !name) return null;
  const key = `${STATION_PREFIX}${name}`;
  try {
    const cached = await store.get(key);
    if (cached) return cached;
    const query = name.endsWith("駅") ? name : `${name}駅`;
    const json = await post(PLACES_HOST, "/v1/places:searchText", { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "places.location" }, { textQuery: query, languageCode: "ja", regionCode: "JP", maxResultCount: 1 });
    const location = toLocation(json?.places?.[0]);
    if (location) await store.put(key, location);
    return location;
  } catch (error) {
    console.error("Station location failed", error.message);
    return null;
  }
}

// 2点間の直線距離（km。球面。小数1桁）。道のりではなく、目安
function straightDistanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

module.exports = { toLocation, resolvePlaceLocations, resolveStationLocation, straightDistanceKm };
