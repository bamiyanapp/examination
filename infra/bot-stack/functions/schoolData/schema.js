"use strict";

// 小学校選びサポート（examination#825・#830）の学校データのスキーマと検証。
// 学校の「公開情報」だけを持つ。通学時間・利用者の評価・メモなど、家庭固有の情報は、
// リポジトリが公開のため、持たない（DynamoDBに家族単位で保存する。#832）。
// 値が不明な項目は`null`（「未確認」）にする。0や空文字で埋めない。
// 各項目は、出典（sources）で裏付ける。裏付けの無い項目は、検証で失敗させる

const ESTABLISHMENTS = ["国立", "私立", "公立"];
const COEDUCATION = ["共学", "男子校", "女子校"];
const LUNCH_TYPES = ["給食", "注文制", "弁当", "なし"];
const UNIFORM = ["あり", "なし", "一部"];
const INTERNAL_RATE_SCOPES = ["全員", "女子のみ", "男子のみ"];
const EXAMS = ["面接", "ペーパー", "知能テスト", "行動観察", "運動", "絵画・制作", "口頭試問"];
const SOURCE_TYPES = ["web", "briefing"];
// 公式で確認＝学校の公式資料／二次情報で確認＝学校情報サイト・受験情報サイト・口コミ／
// 聞き取り＝説明会での聞き取り（照合前）／未確認
const SOURCE_STATUSES = ["公式で確認", "二次情報で確認", "聞き取り", "未確認"];
const GROUPS = ["basic", "philosophy", "access", "life", "progression", "admission"];
// 出典が裏付ける項目。グループのほか、年間の学費（cost。examination#986）
const SOURCE_FIELDS = [...GROUPS, "cost", "education"];
const PHILOSOPHY_TAGS = [
  "個性尊重",
  "自然・体験",
  "探究・科学",
  "表現・芸術",
  "情操・心の教育",
  "少人数",
  "国際・語学",
  "宗教教育",
  "規律・礼儀",
  "自主・自立",
];
const MAX_SUMMARY_LENGTH = 80;
// 教育内容（examination#1121。価値観診断の10領域）。領域ごとに、学校の特色の度合いと、確認できた内容（短い文）を持つ。
// level: strong=力を入れている／some=取り組みがある／none=確認できる範囲では、特色が見当たらない／null=未確認
const EDUCATION_DOMAINS = ["stem", "english", "academics", "arts", "nature", "social", "autonomy", "discipline", "sports", "safety"];
const EDUCATION_LEVELS = ["strong", "some", "none"];
const MAX_EVIDENCE_LENGTH = 80;
const FORBIDDEN_KEYS = ["commute", "commuteMinutes", "通学時間", "rank", "ランク", "memo", "メモ", "address", "住所"];

const isNullOrOf = (list) => (v) => v === null || list.includes(v);
const isNullOrBool = (v) => v === null || typeof v === "boolean";
// 徒歩分・給食日数・検定料のように、負数や小数があり得ない項目用（examination#1229）
const isNullOrIntegerInRange = (min, max) => (v) =>
  v === null || (Number.isInteger(v) && v >= min && v <= max);
const isNullOrString = (v) => v === null || (typeof v === "string" && v.trim() !== "");
const isNullOrObject = (v) => v === null || (typeof v === "object" && !Array.isArray(v));

// グループごとの項目定義（キー → 検証関数）。未知のキーは、エラーにする
const SPEC = {
  basic: {
    establishment: isNullOrOf(ESTABLISHMENTS),
    coeducation: isNullOrOf(COEDUCATION),
    religion: isNullOrString,
  },
  philosophy: {
    summary: (v) => v === null || (typeof v === "string" && v.length > 0 && v.length <= MAX_SUMMARY_LENGTH),
    tags: (v) => v === null || (Array.isArray(v) && v.every((t) => PHILOSOPHY_TAGS.includes(t))),
  },
  access: {
    stations: (v) =>
      v === null ||
      (Array.isArray(v) &&
        v.every(
          (s) =>
            s &&
            typeof s.station === "string" && s.station.trim() !== "" &&
            isNullOrString(s.line ?? null) &&
            isNullOrIntegerInRange(0, Number.MAX_SAFE_INTEGER)(s.walkMinutes ?? null) &&
            // note: バス前提など、徒歩分で表せない場合のメモ（例: 「バスで約15分」。examination#968）
            isNullOrString(s.note ?? null),
        )),
    schoolBus: (v) =>
      v === null ||
      (isNullOrObject(v) && isNullOrBool(v.available ?? null) && (v.stations ?? []).every((s) => typeof s === "string")),
  },
  life: {
    afterSchool: (v) => v === null || (isNullOrObject(v) && isNullOrBool(v.available ?? null)),
    lunch: (v) =>
      v === null ||
      (isNullOrObject(v) && LUNCH_TYPES.includes(v.type) && isNullOrIntegerInRange(0, 7)(v.daysPerWeek ?? null)),
    uniform: isNullOrOf(UNIFORM),
  },
  progression: {
    internalRate: (v) => v === null || (typeof v === "number" && v >= 0 && v <= 100),
    internalRateScope: isNullOrOf(INTERNAL_RATE_SCOPES),
    attitude: isNullOrString,
    juniorHighExamSupport: isNullOrBool,
    note: isNullOrString,
  },
  admission: {
    year: isNullOrString,
    capacity: isNullOrString,
    fee: isNullOrIntegerInRange(0, Number.MAX_SAFE_INTEGER),
    exams: (v) => v === null || (Array.isArray(v) && v.every((e) => EXAMS.includes(e))),
    parentInterview: isNullOrBool,
    competition: isNullOrString,
    schedule: isNullOrString,
    note: isNullOrString,
  },
};

const hasValue = (v) => v !== null && v !== undefined;
const groupHasValue = (group) => Object.values(group).some(hasValue);

function findForbiddenKeys(value, path = "") {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const here = path ? `${path}.${key}` : key;
    return [...(FORBIDDEN_KEYS.includes(key) ? [here] : []), ...findForbiddenKeys(child, here)];
  });
}

function validateSources(sources, errors) {
  if (!Array.isArray(sources) || sources.length === 0) {
    errors.push("sources: 出典が1件以上必要です");
    return [];
  }
  sources.forEach((s, i) => {
    const at = `sources[${i}]`;
    if (!SOURCE_TYPES.includes(s.type)) errors.push(`${at}.type: ${SOURCE_TYPES.join("/")} のいずれか`);
    if (!SOURCE_STATUSES.includes(s.status)) errors.push(`${at}.status: ${SOURCE_STATUSES.join("/")} のいずれか`);
    if (!Array.isArray(s.fields) || s.fields.length === 0 || !s.fields.every((f) => SOURCE_FIELDS.includes(f))) {
      errors.push(`${at}.fields: 裏付ける項目（${SOURCE_FIELDS.join("/")}）を1つ以上`);
    }
    if (s.type === "web") {
      if (typeof s.url !== "string" || !/^https?:\/\//.test(s.url)) errors.push(`${at}.url: http(s)のURLが必要です`);
      if (typeof s.retrievedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s.retrievedOn)) {
        errors.push(`${at}.retrievedOn: YYYY-MM-DD の取得日が必要です`);
      }
    }
    if (s.type === "briefing" && (typeof s.label !== "string" || s.label.trim() === "")) {
      errors.push(`${at}.label: 説明会などの出所の名前が必要です`);
    }
  });
  return sources.flatMap((s) => (Array.isArray(s.fields) ? s.fields : []));
}

function validateGroups(school, errors) {
  for (const [group, spec] of Object.entries(SPEC)) {
    const value = school[group];
    if (!value || typeof value !== "object") {
      errors.push(`${group}: オブジェクトが必要です（不明な項目は null）`);
      continue;
    }
    for (const key of Object.keys(value)) {
      if (!(key in spec)) errors.push(`${group}.${key}: 未知の項目です`);
    }
    for (const [key, check] of Object.entries(spec)) {
      if (!(key in value)) errors.push(`${group}.${key}: 項目がありません（不明なら null）`);
      else if (!check(value[key])) errors.push(`${group}.${key}: 値が不正です`);
    }
  }
}

function validateHeader(school, errors) {
  if (typeof school.id !== "string" || !/^[a-z0-9-]+$/.test(school.id)) errors.push("id: 英小文字・数字・ハイフンのslug");
  if (typeof school.name !== "string" || school.name.trim() === "") errors.push("name: 必須");
  const aliasesOk = school.aliases === undefined || (Array.isArray(school.aliases) && school.aliases.every((a) => typeof a === "string"));
  if (!aliasesOk) errors.push("aliases: 文字列の配列");
  if (!isNullOrString(school.area ?? null)) errors.push("area: 文字列またはnull");
  for (const path of findForbiddenKeys(school)) errors.push(`${path}: 家庭固有の情報は、公開データに入れません`);
}

// 学校の画像（公式サイトの紹介画像）と、校章（公式サイトのロゴ・アイコン。examination#1041）。
// 画像ファイルは、リポジトリへ置かない。表示のたびに、公式サイトの画像を参照する。出典（ページのURL・取得日）を、必ず持つ
function validateImageLike(image, errors, field) {
  if (image === undefined || image === null) return;
  const isHttps = (v) => typeof v === "string" && /^https:\/\/[^\s]+$/.test(v) && v.length <= 1000;
  if (typeof image !== "object" || Array.isArray(image)) {
    errors.push(`${field}: オブジェクトまたはnull`);
    return;
  }
  if (!isHttps(image.url)) errors.push(`${field}.url: httpsのURLが必要です`);
  if (!isHttps(image.pageUrl)) errors.push(`${field}.pageUrl: 出典のページ（https）が必要です`);
  if (typeof image.credit !== "string" || image.credit.length === 0) errors.push(`${field}.credit: 出典の名前が必要です`);
  if (typeof image.checkedAt !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(image.checkedAt)) errors.push(`${field}.checkedAt: 取得日（YYYY-MM-DD）が必要です`);
}

// GoogleマップのURL（結果カードのリンク）。Maps URL（https://www.google.com/maps/...）のみ
// 年間の学費（examination#986）。授業料・施設費など、毎年かかる費用の1年分。入学金など最初の費用は含めない。
// annualTotal: 円（整数）、year: 対象の年度、items: 含めた費目の内訳、note: 含めなかった費目など
function validateCost(cost, errors) {
  if (cost === undefined || cost === null) return;
  if (typeof cost !== "object" || Array.isArray(cost)) {
    errors.push("cost: オブジェクトまたはnull");
    return;
  }
  const total = cost.annualTotal ?? null;
  if (total !== null && !(Number.isInteger(total) && total >= 0 && total <= 10000000)) errors.push("cost.annualTotal: 0〜1000万の整数（円）またはnull");
  for (const key of ["year", "items", "note"]) {
    if (!isNullOrString(cost[key] ?? null)) errors.push(`cost.${key}: 文字列またはnull`);
  }
  if (total !== null && !cost.year) errors.push("cost.year: 金額の対象の年度が必要です");
}

// 教育内容（examination#1121）。任意の項目。値のある領域には、確認できた内容（evidence）が要る。
// 値があるときは、出典（sources[].fields に education）が要る（validateCoverage）
function validateEducationDomain(key, value, errors) {
  if (value === null) return;
  if (typeof value !== "object" || Array.isArray(value)) {
    errors.push(`education.${key}: オブジェクトまたはnull`);
    return;
  }
  const level = value.level ?? null;
  if (level !== null && !EDUCATION_LEVELS.includes(level)) errors.push(`education.${key}.level: ${EDUCATION_LEVELS.join("/")} のいずれか、またはnull`);
  const evidence = value.evidence ?? null;
  if (evidence !== null && !(typeof evidence === "string" && evidence.trim() !== "" && evidence.length <= MAX_EVIDENCE_LENGTH)) {
    errors.push(`education.${key}.evidence: 1〜${MAX_EVIDENCE_LENGTH}文字の文字列またはnull`);
  }
  if (level !== null && evidence === null) errors.push(`education.${key}.evidence: level があるときは、確認できた内容が必要です`);
}

function validateEducation(education, errors) {
  if (education === undefined || education === null) return;
  if (typeof education !== "object" || Array.isArray(education)) {
    errors.push("education: オブジェクトまたはnull");
    return;
  }
  for (const key of Object.keys(education)) if (!EDUCATION_DOMAINS.includes(key)) errors.push(`education.${key}: 未知の領域です`);
  for (const key of EDUCATION_DOMAINS) validateEducationDomain(key, education[key] ?? null, errors);
}

const hasEducationValue = (education) => EDUCATION_DOMAINS.some((key) => education?.[key] != null);

function validateMapUrl(mapUrl, errors) {
  if (mapUrl === undefined || mapUrl === null) return;
  if (typeof mapUrl !== "string" || mapUrl.length > 500 || !/^https:\/\/www\.google\.com\/maps\/[^\s]*$/.test(mapUrl)) {
    errors.push("mapUrl: https://www.google.com/maps/ で始まるURL（500文字以内）またはnull");
  }
}

// Googleマップの place_id（examination#949）。写真は、place_idから、その場で取る（画像・URLは保存しない）
function validatePlaceId(placeId, errors) {
  if (placeId === undefined || placeId === null) return;
  if (typeof placeId !== "string" || !/^[A-Za-z0-9_-]{10,200}$/.test(placeId)) errors.push("placeId: Googleマップのplace_id（英数字・_・-、10〜200文字）またはnull");
}

function validateCoverage(school, covered, errors) {
  for (const group of GROUPS) {
    const missing = school[group] && groupHasValue(school[group]) && !covered.has(group);
    if (missing) errors.push(`${group}: 値があるのに、裏付ける出典（sources[].fields）がありません`);
  }
  if (hasEducationValue(school.education) && !covered.has("education")) errors.push("education: 値があるのに、裏付ける出典（sources[].fields に education）がありません");
  if (school.cost?.annualTotal != null && !covered.has("cost")) errors.push("cost: 金額があるのに、裏付ける出典（sources[].fields に cost）がありません");
}

// 学校1件を検証し、エラーメッセージの配列を返す（空なら正常）
function validateSchool(school) {
  if (!school || typeof school !== "object") return ["学校データがオブジェクトではありません"];
  const errors = [];
  validateHeader(school, errors);
  validateGroups(school, errors);
  validateImageLike(school.image, errors, "image");
  validateImageLike(school.emblem, errors, "emblem");
  validatePlaceId(school.placeId, errors);
  validateMapUrl(school.mapUrl, errors);
  validateCost(school.cost, errors);
  validateEducation(school.education, errors);
  validateCoverage(school, new Set(validateSources(school.sources, errors)), errors);
  return errors;
}

module.exports = {
  validateSchool,
  ESTABLISHMENTS,
  COEDUCATION,
  LUNCH_TYPES,
  UNIFORM,
  INTERNAL_RATE_SCOPES,
  EXAMS,
  SOURCE_STATUSES,
  GROUPS,
  PHILOSOPHY_TAGS,
  EDUCATION_DOMAINS,
  EDUCATION_LEVELS,
  MAX_SUMMARY_LENGTH,
  FORBIDDEN_KEYS,
};
