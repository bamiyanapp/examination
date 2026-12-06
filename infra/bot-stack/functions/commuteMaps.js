"use strict";

// 通学時間を、Googleマップの経路検索（Routes API、交通機関）で計算する（examination#884）。
// 最寄駅から学校までの、平日の朝の到着で、所要時間（分）と、使う路線を返す。
// 費用を抑えるため、取得した値は、永続化する（commuteRouteCache.js。駅×学校ごと。家庭に共通の値）。
// 送るのは、駅名と、学校名・所在地だけ。住所・家族の情報は、送らない。
// 外部への通信・保存は、呼び出し側が渡す（post・cache）。このファイルは、設定にも、AWSにも、依存しない

const ROUTES_HOST = "routes.googleapis.com";
const ROUTES_PATH = "/directions/v2:computeRoutes";
const FIELD_MASK = [
  "routes.duration",
  "routes.legs.steps.travelMode",
  "routes.legs.steps.transitDetails.transitLine.name",
  "routes.legs.steps.transitDetails.transitLine.nameShort",
].join(",");
const MAX_MINUTES = 300;
const MAX_ROUTE_LENGTH = 200;
const ARRIVAL_HOUR_JST = 8;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SATURDAY = 6;
const SUNDAY = 0;

// 駅名を、保存・検索のキーにそろえる（全角半角・前後の空白・末尾の「駅」の違いを吸収する）
function normalizeStation(station) {
  return String(station ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/駅$/, "");
}

function routeKey(station, schoolId) {
  return `${normalizeStation(station)}#${schoolId}`;
}

// 次の平日の、朝8時（日本時間）。通学時間帯の所要時間にするため、到着時刻に指定する（UTCのISO文字列）
function nextWeekdayArrival(now = new Date()) {
  const jstNow = new Date(now.getTime() + JST_OFFSET_MS);
  const day = new Date(Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate(), ARRIVAL_HOUR_JST));
  let candidate = day.getTime();
  // 今日の8時を過ぎていたら、明日以降にする。土日は、飛ばす
  if (candidate <= jstNow.getTime()) candidate += DAY_MS;
  for (;;) {
    const weekday = new Date(candidate).getUTCDay();
    if (weekday !== SATURDAY && weekday !== SUNDAY) break;
    candidate += DAY_MS;
  }
  return new Date(candidate - JST_OFFSET_MS).toISOString();
}

function buildRoutesRequest({ station, school, arrivalTime }) {
  const destination = [school.name, school.area].filter(Boolean).join(" ");
  return {
    origin: { address: `${normalizeStation(station)}駅` },
    destination: { address: destination },
    travelMode: "TRANSIT",
    arrivalTime,
    languageCode: "ja-JP",
    regionCode: "JP",
    computeAlternativeRoutes: false,
  };
}

// 経路の各区間から、使う路線の名前を、順に取り出す（連続する同じ路線は、まとめる）
function transitLineNames(route) {
  const steps = (route.legs ?? []).flatMap((leg) => leg.steps ?? []);
  const names = steps.map((step) => step.transitDetails?.transitLine).map((line) => line?.nameShort || line?.name);
  return names.filter((name, i) => name && name !== names.slice(0, i).findLast(Boolean));
}

// 応答から、所要時間（分）と、路線を取り出す。経路が無い・形式が不正・範囲外は、null
function parseRoutesResponse(json) {
  const route = json?.routes?.[0];
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(route?.duration ?? ""));
  if (!match) return null;
  const minutes = Math.round(Number(match[1]) / 60);
  if (minutes < 0 || minutes > MAX_MINUTES) return null;
  return { minutes, route: transitLineNames(route).join("→").slice(0, MAX_ROUTE_LENGTH) };
}

// 学校ごとに、保存済みの値があれば、それを使い、無い学校だけ、APIを呼ぶ。成功した値は、保存する。
// 失敗（経路なし・通信エラー）は、保存せず、minutes を null で返す（呼び出し側が、AIへ切り替える）。
// cache: { get(key), put(key, {minutes, route}) }、post(host, path, headers, body) は、JSONを返す
async function resolveWithMaps({ nearestStation, schools, apiKey, post, cache, now = new Date() }) {
  const arrivalTime = nextWeekdayArrival(now);
  return Promise.all(
    schools.map(async (school) => {
      const key = routeKey(nearestStation, school.id);
      try {
        const cached = await cache.get(key);
        if (cached) return { id: school.id, minutes: cached.minutes, route: cached.route, source: "maps" };
        const body = buildRoutesRequest({ station: nearestStation, school, arrivalTime });
        const json = await post(ROUTES_HOST, ROUTES_PATH, { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": FIELD_MASK }, body);
        const parsed = parseRoutesResponse(json);
        if (!parsed) return { id: school.id, minutes: null, route: "", source: "maps" };
        await cache.put(key, parsed);
        return { id: school.id, ...parsed, source: "maps" };
      } catch (error) {
        console.error("Routes API failed", school.id, error.message);
        return { id: school.id, minutes: null, route: "", source: "maps" };
      }
    }),
  );
}

module.exports = {
  normalizeStation,
  routeKey,
  nextWeekdayArrival,
  buildRoutesRequest,
  parseRoutesResponse,
  resolveWithMaps,
};
