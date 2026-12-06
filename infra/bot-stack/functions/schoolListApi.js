"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const { loadSchools } = require("./schoolData");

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
    mapUrl: at(school, "mapUrl"),
    sourceUrl: webSource?.url ?? null,
  };
}

// 登録済みの学校の一覧を返す。想定問答の閲覧等と同じ短期トークン（/_voice-token）で認証する
exports.handler = async (event) => {
  const auth = await verifyBearerEmail(event);
  if (!auth) return jsonResponse(403, { error: "アクセスが許可されていません" });
  return jsonResponse(200, { schools: loadSchools().map(toListItem) });
};

exports.toListItem = toListItem;
