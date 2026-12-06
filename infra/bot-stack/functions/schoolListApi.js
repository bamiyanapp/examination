"use strict";

const { verifyBearerEmail } = require("./apiAuth");
const { loadSchools } = require("./schoolData");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// 一覧の画面へ返す項目（examination#973）。学校データの全項目ではなく、一覧で見る分だけ。欠けた項目は null・空配列にする
const orNull = (value) => value ?? null;
const orEmpty = (value) => value ?? [];

function toListItem(school) {
  const { basic, philosophy, access, life, progression, admission } = school;
  const webSource = orEmpty(school.sources).find((s) => s.type === "web" && /^https:\/\//.test(s.url ?? ""));
  return {
    id: school.id,
    name: school.name,
    area: orNull(school.area),
    establishment: orNull(basic?.establishment),
    coeducation: orNull(basic?.coeducation),
    religion: orNull(basic?.religion),
    summary: orNull(philosophy?.summary),
    tags: orEmpty(philosophy?.tags),
    stations: orEmpty(access?.stations),
    schoolBus: access?.schoolBus?.available === true,
    lunch: orNull(life?.lunch?.type),
    annualCost: orNull(school.cost?.annualTotal),
    costYear: orNull(school.cost?.year),
    costNote: orNull(school.cost?.items),
    internalRate: orNull(progression?.internalRate),
    capacity: orNull(admission?.capacity),
    exams: orEmpty(admission?.exams),
    mapUrl: orNull(school.mapUrl),
    sourceUrl: orNull(webSource?.url),
  };
}

// 登録済みの学校の一覧を返す。想定問答の閲覧等と同じ短期トークン（/_voice-token）で認証する
exports.handler = async (event) => {
  const auth = await verifyBearerEmail(event);
  if (!auth) return jsonResponse(403, { error: "アクセスが許可されていません" });
  return jsonResponse(200, { schools: loadSchools().map(toListItem) });
};

exports.toListItem = toListItem;
