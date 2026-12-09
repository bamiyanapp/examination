"use strict";

const https = require("node:https");

// 学校の写真（Googleマップ。Places API (New)。examination#949）。
// Google Maps Platformの規約に沿い、写真の画像・URLは、保存しない（保存してよいのは place_id だけ）。
// 結果のカードを作るたびに、place_idから、その場のURLを取る。作者の表示（authorAttributions）を、カードへ出す。
// 取得に失敗しても、例外にしない（写真なしで、結果を返す）
const PLACES_HOST = "places.googleapis.com";
const PLACE_ID_PATTERN = /^[A-Za-z0-9_-]{10,200}$/;
const PHOTO_NAME_PATTERN = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
const PHOTO_SIZE = "maxHeightPx=800&maxWidthPx=1200";

function getJson(hostname, path, headers) {
  return new Promise((resolve, reject) => {
    const req = https.request({ hostname, path, method: "GET", headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const data = Buffer.concat(chunks).toString("utf-8");
        if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error(`request to ${hostname}${path.split("?")[0]} returned ${res.statusCode}: ${data.slice(0, 300)}`));
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch {
          reject(new Error("invalid JSON response"));
        }
      });
    });
    req.setTimeout(8000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

// 作者の表示（規約で、写真に添える）。名前が無ければ、「Google マップ」のみ。リンクは、httpsだけ使う
function attributionOf(author) {
  const credit = author?.displayName ? `${author.displayName}（Google マップ）` : "Google マップ";
  const isHttps = /^https:\/\//.test(author?.uri ?? "");
  return { credit, pageUrl: isHttps ? author.uri : null };
}

// 1校ぶんの写真。{ url, credit, pageUrl } か、写真が無ければ null
async function fetchPlacePhoto({ placeId, apiKey, get }) {
  if (!PLACE_ID_PATTERN.test(placeId ?? "")) return null;
  const headers = { "X-Goog-Api-Key": apiKey };
  const place = await get(PLACES_HOST, `/v1/places/${placeId}`, { ...headers, "X-Goog-FieldMask": "photos" });
  const photo = place?.photos?.[0];
  if (!PHOTO_NAME_PATTERN.test(photo?.name ?? "")) return null;
  const media = await get(PLACES_HOST, `/v1/${photo.name}/media?${PHOTO_SIZE}&skipHttpRedirect=true`, headers);
  if (!/^https:\/\//.test(media?.photoUri ?? "")) return null;
  return { url: media.photoUri, ...attributionOf(photo.authorAttributions?.[0]) };
}

/**
 * place_idを持つ学校の写真を、まとめて取る。キーが無い・失敗した学校は、含めない。例外にしない。
 * @param {{schools: {id: string, placeId?: string|null}[], apiKey?: string, get?: Function}} input
 * @returns {Promise<Map<string, {url: string, credit: string, pageUrl: string|null}>>}
 */
async function resolvePlacePhotos({ schools, apiKey = process.env.GOOGLE_MAPS_API_KEY, get = getJson }) {
  const photos = new Map();
  if (!apiKey) return photos;
  await Promise.all(
    schools
      .filter((school) => school.placeId)
      .map(async (school) => {
        try {
          const photo = await fetchPlacePhoto({ placeId: school.placeId, apiKey, get });
          if (photo) photos.set(school.id, photo);
        } catch (error) {
          console.error("Place photo failed", school.id, error.message);
        }
      }),
  );
  return photos;
}

module.exports = { getJson, fetchPlacePhoto, resolvePlacePhotos };
