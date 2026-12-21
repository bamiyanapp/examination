"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const { loadSchools } = require("./schoolData");
const { scoreSchools } = require("./schoolData/scoring");
const { getSchoolSelection, toCommuteMinutes } = require("./schoolSelection");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// 一覧の画面へ返す項目（examination#973）。学校データの全項目ではなく、一覧で見る分だけ。欠けた項目は null・空配列にする
const at = (school, ...keys) => keys.reduce((value, key) => value?.[key], school) ?? null;
const listAt = (school, ...keys) => at(school, ...keys) ?? [];

function toListItem(school) {
  const webSource = (school.sources ?? []).find((s) => s.type === "web" && /^https:\/\//.test(s.url ?? ""));
  return {
    id: school.id,
    name: school.name,
    area: at(school, "area"),
    establishment: at(school, "basic", "establishment"),
    coeducation: at(school, "basic", "coeducation"),
    religion: at(school, "basic", "religion"),
    summary: at(school, "philosophy", "summary"),
    tags: listAt(school, "philosophy", "tags"),
    stations: listAt(school, "access", "stations"),
    schoolBus: at(school, "access", "schoolBus", "available") === true,
    lunch: at(school, "life", "lunch", "type"),
    annualCost: at(school, "cost", "annualTotal"),
    costYear: at(school, "cost", "year"),
    costNote: at(school, "cost", "items"),
    internalRate: at(school, "progression", "internalRate"),
    capacity: at(school, "admission", "capacity"),
    exams: listAt(school, "admission", "exams"),
    // サムネイル用の校章（examination#1041）。出典の表示（credit）とページは、詳細に出す
    emblem: school.emblem ? { url: school.emblem.url, pageUrl: school.emblem.pageUrl, credit: school.emblem.credit } : null,
    mapUrl: at(school, "mapUrl"),
    sourceUrl: webSource?.url ?? null,
  };
}

// 条件ごとの照合（満たす・一部・満たさない・未確認）。LINEの結果と同じ値（examination#1083）
const toMatches = (breakdown) => breakdown.map(({ key, label, kind, status, points }) => ({ key, label, kind, status, points }));

// 条件に合う順に並べる（examination#1037）。本人の条件で採点し、点数の高い順 → 必須条件で外れた学校（理由つき）の順。
// 条件が未設定なら、並べ替えず、点数も付けない
function rankItems(schools, selection) {
  const items = schools.map(toListItem);
  if (!selection || selection.conditions.length === 0) return { items: items.map((item) => ({ ...item, score: null, excludedReasons: null, matches: null })), ranked: false };
  const { ranked, excluded } = scoreSchools({ schools, conditions: selection.conditions, commuteMinutes: toCommuteMinutes(selection.commute), gender: selection.gender, withExcludedBreakdown: true });
  const byId = new Map(items.map((item) => [item.id, item]));
  const matched = ranked.map((r) => ({ ...byId.get(r.schoolId), score: r.score, excludedReasons: null, matches: toMatches(r.breakdown) }));
  const out = excluded.map((e) => ({ ...byId.get(e.schoolId), score: null, excludedReasons: e.reasons.map((reason) => reason.label), matches: toMatches(e.breakdown) }));
  return { items: [...matched, ...out], ranked: true };
}

// 候補の学校（家族ごと。examination#1348）に、印を付ける。選択が読めなかったときは、すべて false
function markCandidates(items, selection) {
  const candidates = new Set(selection?.candidates ?? []);
  return items.map((item) => ({ ...item, isCandidate: candidates.has(item.id) }));
}

// 登録済みの学校の一覧を返す。想定問答の閲覧等と同じ短期トークン（/_voice-token）で認証する。
// 認証した本人の条件（個人別。examination#1024）で並べる。条件の読み取りに失敗しても、並べ替えなしで返す
exports.handler = async (event) => {
  const auth = await verifyBearerEmail(event);
  if (!auth) return jsonResponse(403, { error: "アクセスが許可されていません" });
  let selection = null;
  try {
    selection = await getSchoolSelection(auth.familySlug, auth.email);
  } catch (error) {
    console.error("Failed to load school selection for ranking", error.message);
  }
  const { items, ranked } = rankItems(loadSchools(), selection);
  return jsonResponse(200, { schools: markCandidates(items, selection), ranked });
};

exports.toListItem = toListItem;
exports.markCandidates = markCandidates;
exports.rankItems = rankItems;
