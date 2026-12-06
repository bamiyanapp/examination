"use strict";

// 通学時間の概算（examination#825・#832）。家庭の最寄駅から各校までの片道の所要時間を、AIに概算させる。
// AIの出力は「下書き」。家庭が確認・修正するまでは、状態を「概算」とし、点数計算にも、概算として使う。
// 方式は後から差し替えられる（経路検索APIなど）。点数計算は、通学時間を入力値として受け取るだけ。
// 送るのは、駅名と学校名・最寄駅だけ。住所・家族の情報は、送らない

const BATCH_SIZE = 10;
const MAX_MINUTES = 300;
const MAX_ROUTE_LENGTH = 200;
const CONFIRMED = "確認済";
const ESTIMATED = "概算";
// Googleマップの経路検索で計算した値（examination#884）。AIの概算より、信頼できる
const MAPS_COMPUTED = "地図で算出";
// 最寄駅と学校の座標の、直線距離から求めた目安（examination#964）
const DISTANCE_BASED = "直線距離";
// AIが分からなかった学校（minutes は null）。試したことを残し、概算を繰り返したとき、まだ試していない学校を先に処理する
const UNKNOWN = "未取得";

// 概算する学校を選ぶ。確認済みの通学時間は、概算で上書きしない。1回の呼び出しは、BATCH_SIZE校まで。
// schoolIds を指定しない（LINEの「概算」）ときは、まだ値が無い学校だけを対象にする。概算済み・地図で算出済みは、除く。
// まだ試していない学校を先に、AIが分からなかった学校（未取得）を後にする。これで、繰り返すと、残りへ進む。
// schoolIds を指定したとき（画面から、特定の学校を取り直す）は、その学校を、確認済み以外、すべて対象にする
function selectTargets({ schools, commute, schoolIds }) {
  const wanted = Array.isArray(schoolIds) ? new Set(schoolIds) : null;
  const needsEstimate = (entry) => !entry || entry.minutes === null || entry.minutes === undefined;
  const rank = (school) => (commute?.[school.id] ? 1 : 0);
  const candidates = schools
    .filter((s) => (wanted ? wanted.has(s.id) : needsEstimate(commute?.[s.id])) && commute?.[s.id]?.status !== CONFIRMED)
    .map((school, index) => ({ school, index }))
    .sort((a, b) => rank(a.school) - rank(b.school) || a.index - b.index)
    .map(({ school }) => school);
  return { targets: candidates.slice(0, BATCH_SIZE), remaining: Math.max(0, candidates.length - BATCH_SIZE) };
}

function describeSchool(school) {
  const lineOf = (s) => (s.line ? "（" + s.line + "）" : "");
  const stations = (school.access.stations ?? []).map((s) => s.station + "駅" + lineOf(s)).join("・");
  const bus = school.access.schoolBus?.available ? `スクールバス発着: ${school.access.schoolBus.stations.join("・")}` : "";
  const parts = [`id: ${school.id}`, `校名: ${school.name}`, school.area ? `所在地: ${school.area}` : "", stations && `最寄駅: ${stations}`, bus];
  return `- ${parts.filter(Boolean).join(" / ")}`;
}

function buildEstimatePrompt({ nearestStation, schools }) {
  return (
    "次の出発駅から、下の各小学校まで、朝の通学時間帯に電車・バスなどで通う場合の、片道の所要時間（分）を概算してください。" +
    "乗換と待ち時間を含め、駅から学校までの徒歩・バスも含めてください。\n\n" +
    `出発駅: ${nearestStation}\n\n学校:\n` +
    schools.map(describeSchool).join("\n") +
    "\n\n守ること:\n" +
    "- 正確に分からない学校は、推測で断定せず、minutes を null にする\n" +
    `- route には、使う路線と乗換駅を、駅名と路線名だけで、${MAX_ROUTE_LENGTH}文字以内で書く（分からなければ空文字）\n` +
    "- 概算であり、正確な値は、利用者が後で確認する\n\n" +
    "出力は必ず次のJSON形式のみとし、他の文章を含めないでください。\n" +
    '{"results": [{"id": "学校のid", "minutes": 数値またはnull, "route": "路線と乗換駅"}]}'
  );
}

// AIの返答から、概算を取り出す。依頼していないid・範囲外の値・形式不備は、取り除く。壊れた返答は、空にする
function parseEstimateReply(raw, requestedIds) {
  let parsed;
  try {
    // Geminiの応答（信頼できる外部APIのレスポンス）からJSON部分を抽出する、既存と同じパターン
    // eslint-disable-next-line sonarjs/super-linear-regex
    const match = String(raw).match(/\{[\s\S]*\}/);
    parsed = JSON.parse(match ? match[0] : raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed?.results)) return [];
  const allowed = new Set(requestedIds);
  const seen = new Set();
  const results = [];
  for (const item of parsed.results) {
    if (!item || !allowed.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    const minutes = Number.isFinite(item.minutes) && item.minutes >= 0 && item.minutes <= MAX_MINUTES ? Math.round(item.minutes) : null;
    const route = typeof item.route === "string" ? item.route.trim().slice(0, MAX_ROUTE_LENGTH) : "";
    results.push({ id: item.id, minutes, route: minutes === null ? "" : route });
  }
  return results;
}

// 概算を、保存済みの通学時間へ反映する。確認済みは変えない。minutes が null（分からない）は、既存の値を消さず、
// まだ値が無い学校だけ、「未取得」として残す（試したことが分かり、繰り返したとき、先へ進める）。
// 地図で計算した値（source: "maps"）は、状態を「地図で算出」にする
function statusOf(source) {
  if (source === "maps") return MAPS_COMPUTED;
  return source === "distance" ? DISTANCE_BASED : ESTIMATED;
}

function mergeEstimates(commute, estimates) {
  const merged = { ...(commute ?? {}) };
  const estimatedIds = [];
  const unknownIds = [];
  for (const { id, minutes, route, source } of estimates) {
    if (merged[id]?.status === CONFIRMED) continue;
    if (minutes === null) {
      unknownIds.push(id);
      if (merged[id]?.minutes === null || merged[id]?.minutes === undefined) merged[id] = { minutes: null, route: "", status: UNKNOWN };
      continue;
    }
    merged[id] = { minutes, route, status: statusOf(source) };
    estimatedIds.push(id);
  }
  return { commute: merged, estimatedIds, unknownIds };
}

// 通学時間を求める。mapsResolver があれば、まず地図で計算し（保存済みの値は、APIを呼ばずに使う）、
// 計算できなかった学校だけ、AIに概算させる。地図が無ければ、すべてAI。
// callModel は、プロンプト（文字列）を受け取り、AIの返答（文字列）を返す関数（既定は geminiConversation.callGemini）。
// mapsResolver は、{nearestStation, schools} を受け取り、[{id, minutes, route, source}] を返す関数（無ければ null）
async function estimateCommutes({ nearestStation, schools, callModel, mapsResolver = null }) {
  let fromMaps = [];
  let pending = schools;
  if (mapsResolver) {
    const all = await mapsResolver({ nearestStation, schools });
    fromMaps = all.filter((r) => r.minutes !== null);
    const done = new Set(fromMaps.map((r) => r.id));
    pending = schools.filter((school) => !done.has(school.id));
  }
  if (pending.length === 0) return fromMaps;
  try {
    const raw = await callModel(buildEstimatePrompt({ nearestStation, schools: pending }));
    return [
      ...fromMaps,
      ...parseEstimateReply(
        raw,
        pending.map((s) => s.id),
      ),
    ];
  } catch (error) {
    // 地図で求めた分があれば、AIの失敗で、捨てない
    if (fromMaps.length === 0) throw error;
    console.error("AI estimate failed after maps", error.message);
    return fromMaps;
  }
}

module.exports = {
  BATCH_SIZE,
  CONFIRMED,
  ESTIMATED,
  MAPS_COMPUTED,
  DISTANCE_BASED,
  UNKNOWN,
  selectTargets,
  buildEstimatePrompt,
  parseEstimateReply,
  mergeEstimates,
  estimateCommutes,
};
