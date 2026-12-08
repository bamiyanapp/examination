"use strict";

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

module.exports = { toLocation, resolvePlaceLocations };
