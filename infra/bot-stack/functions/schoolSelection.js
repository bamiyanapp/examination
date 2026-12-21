"use strict";

const crypto = require("node:crypto");
const { DynamoDBClient, GetItemCommand, PutItemCommand, UpdateItemCommand } = require("@aws-sdk/client-dynamodb");
const { normalizeConditions } = require("./schoolData/scoring");
const { loadSchools } = require("./schoolData");
const { ValuesError, buildParentValues } = require("./schoolData/valuesProfile");
const { DiagnosisError, buildDiagnosis } = require("./schoolData/valuesDiagnosis");

const SCHOOL_SELECTION_TABLE = "examination-school-selection";
const MAX_STATION_LENGTH = 30;
const MAX_CONDITIONS = 30;
const MAX_CONDITION_PARAMS_LENGTH = 1000;
const MAX_COMMUTE_ENTRIES = 100;
const MAX_ROUTE_LENGTH = 200;
const MAX_COMMUTE_MINUTES = 300;
// 候補の学校（examination#1348）。家族ごとに、学校の idだけを保存する。上限は10校
const MAX_CANDIDATES = 10;
// 「結果」の履歴（examination#919）。新しい順に、直近の数回分だけ残す
const MAX_RESULTS = 5;
const GENDERS = ["女子", "男子"];
// 未取得: AIが分からなかった学校（minutes は null）。概算を繰り返したとき、先へ進めるため、試したことを残す
const COMMUTE_STATUSES = ["概算", "地図で算出", "直線距離", "確認済", "未取得"];

const ddb = new DynamoDBClient({ region: "us-east-1" });

// 入力の不正。APIは400で返し、messageを利用者に見せてよい（内部の情報を含めない）
class ValidationError extends Error {}

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// 最寄駅は、駅名だけを保存する。住所は保存しない（自宅の特定を避ける。examination#825）。
// 数字や「丁目」「番地」を含む入力は、住所とみなして、受け付けない
function validateStation(value) {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value !== "string") throw new ValidationError("最寄駅は文字列で入力してください");
  const station = value.trim();
  if (station.length > MAX_STATION_LENGTH) throw new ValidationError(`最寄駅は${MAX_STATION_LENGTH}文字以内で入力してください`);
  if (/[0-9０-９]|丁目|番地/.test(station)) throw new ValidationError("駅名だけを入力してください（住所は保存しません）");
  return station;
}

// 候補の学校。登録済みの学校の idだけを受け付け、重複は除く。上限を超えたら、400
function validateCandidates(value) {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) throw new ValidationError("候補は、学校の一覧（配列）で渡してください");
  const known = new Set(loadSchools().map((school) => school.id));
  const ids = [...new Set(value)];
  if (ids.some((id) => typeof id !== "string" || !known.has(id))) throw new ValidationError("候補に、登録されていない学校が含まれています");
  if (ids.length > MAX_CANDIDATES) throw new ValidationError(`候補は、${MAX_CANDIDATES}校までです`);
  return ids;
}

// 保存済みの候補。壊れていても、例外にせず、既知の学校の idだけを残す
function readCandidates(text) {
  const saved = parseJson(text, []);
  if (!Array.isArray(saved)) return [];
  const known = new Set(loadSchools().map((school) => school.id));
  return [...new Set(saved)].filter((id) => typeof id === "string" && known.has(id)).slice(0, MAX_CANDIDATES);
}

function validateGender(value) {
  if (value === null || value === undefined || value === "") return null;
  if (!GENDERS.includes(value)) throw new ValidationError(`子どもの性別は ${GENDERS.join("・")} のいずれかです`);
  return value;
}

// 条件は、点数計算（schoolData/scoring.js）と同じ検証を通し、保存する形（label無し）にそろえる
function validateConditions(value) {
  if (!Array.isArray(value)) throw new ValidationError("conditions は配列で渡してください");
  if (value.length > MAX_CONDITIONS) throw new ValidationError(`条件は${MAX_CONDITIONS}件までです`);
  for (const c of value) {
    if (JSON.stringify(c?.params ?? {}).length > MAX_CONDITION_PARAMS_LENGTH) throw new ValidationError("条件の内容が長すぎます");
  }
  let normalized;
  try {
    normalized = normalizeConditions(value);
  } catch (error) {
    throw new ValidationError(error.message);
  }
  const keys = normalized.map((c) => c.key);
  if (new Set(keys).size !== keys.length) throw new ValidationError("同じ条件を2回指定できません");
  return normalized.map(({ key, kind, params, weight }) => ({ key, kind, params, weight }));
}

function validateCommuteEntry(schoolId, entry) {
  if (!isPlainObject(entry)) throw new ValidationError(`通学時間（${schoolId}）の形式が不正です`);
  const { minutes = null, route = "", status } = entry;
  const minutesOk = minutes === null || (Number.isFinite(minutes) && minutes >= 0 && minutes <= MAX_COMMUTE_MINUTES);
  if (!minutesOk) throw new ValidationError(`通学時間（${schoolId}）は、0〜${MAX_COMMUTE_MINUTES}分で入力してください`);
  if (!COMMUTE_STATUSES.includes(status)) throw new ValidationError(`通学時間（${schoolId}）の状態は ${COMMUTE_STATUSES.join("・")} のいずれかです`);
  if (route !== null && (typeof route !== "string" || route.length > MAX_ROUTE_LENGTH)) {
    throw new ValidationError(`経路（${schoolId}）は${MAX_ROUTE_LENGTH}文字以内で入力してください`);
  }
  return { minutes, route: route ?? "", status };
}

// 通学時間は、学校idごとの {minutes, route, status}。概算（AIの下書き）か、地図で算出か、家庭が確認済みかを残す
function validateCommute(value) {
  if (!isPlainObject(value)) throw new ValidationError("commute はオブジェクトで渡してください");
  const ids = Object.keys(value);
  if (ids.length > MAX_COMMUTE_ENTRIES) throw new ValidationError(`通学時間は${MAX_COMMUTE_ENTRIES}校までです`);
  return Object.fromEntries(
    ids.map((id) => {
      if (!/^[a-z0-9-]{1,100}$/.test(id)) throw new ValidationError("学校idの形式が不正です");
      return [id, validateCommuteEntry(id, value[id])];
    }),
  );
}

// 価値観診断（examination#940）。保護者の回答・Must/Want/Avoidを検証し、プロフィールはサーバー側で導出する。
// 子ども側（child）は、将来のために空けておく（クライアントからは、書けない）。parent が渡されなければ、保存済みを保つ
function nextParentValues(input, saved) {
  if (input === undefined) return saved;
  return input === null ? null : buildParentValues(input);
}

// 誘導つきの診断（examination#996）。回答・反応を検証して保存し、プロフィールは、サーバー側で導出する。
// 診断が無い（まだ始めていない）ときは、項目自体を持たない。diagnosis: null で、消せる
function nextDiagnosis(input, saved) {
  if (input === undefined) return saved;
  return input === null ? null : buildDiagnosis(input);
}

function validateValues(value, previous) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new ValidationError("values はオブジェクトで渡してください");
  try {
    const next = { parent: nextParentValues(value.parent, previous?.parent ?? null), child: previous?.child ?? null };
    const diagnosis = nextDiagnosis(value.diagnosis, previous?.diagnosis ?? null);
    return diagnosis === null ? next : { ...next, diagnosis };
  } catch (error) {
    if (error instanceof ValuesError || error instanceof DiagnosisError) throw new ValidationError(error.message);
    throw error;
  }
}

// 渡された項目だけを検証して置き換え、渡されなかった項目は、保存済みの値を保つ。
// botと画面が、別々の項目を更新しても、上書きし合わないようにするため
const VALIDATORS = {
  nearestStation: (v) => validateStation(v),
  gender: (v) => validateGender(v),
  conditions: (v) => validateConditions(v),
  commute: (v) => validateCommute(v),
  candidates: (v) => validateCandidates(v),
  values: (v, previous) => validateValues(v, previous),
};

function applyChanges(current, payload) {
  const next = { ...current };
  for (const [field, validate] of Object.entries(VALIDATORS)) {
    if (field in payload) next[field] = validate(payload[field], current[field]);
  }
  return next;
}

const EMPTY_SELECTION = () => ({ nearestStation: "", gender: null, conditions: [], commute: {}, candidates: [], results: [], values: { parent: null, child: null }, updatedAt: "" });

function parseJson(text, fallback) {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

// 個人別の記録のキー。メール自体は、キーに入れない（ハッシュにする。examination#1024）
function personalKey(familySlug, email) {
  const hash = crypto.createHash("sha256").update(String(email).trim().toLowerCase()).digest("hex").slice(0, 16);
  return `${familySlug}#${hash}`;
}

async function getItem(key) {
  const result = await ddb.send(new GetItemCommand({ TableName: SCHOOL_SELECTION_TABLE, Key: { familySlug: { S: key } } }));
  return result.Item ?? null;
}

// 条件・価値観・おすすめの履歴は、個人別。保存値が壊れていても、例外にせず、その項目だけ既定値に戻す
function readPersonalFields(item) {
  return {
    conditions: parseJson(item.conditionsJson?.S, []),
    results: parseJson(item.resultsJson?.S, []),
    values: { parent: null, child: null, ...parseJson(item.valuesJson?.S, {}) },
  };
}

// 家族共通（最寄駅・性別・通学時間）は、家族の項目から。個人別は、本人の項目から読む。
// 本人の項目がまだ無いときは、家族の項目に残る従来の記録を、コピーして始める（移行。誰のデータも失わない）。
// email が無いときは、従来どおり、家族の項目だけを読む
async function getSchoolSelection(familySlug, email) {
  const shared = await getItem(familySlug);
  if (!shared) return EMPTY_SELECTION();
  const personalItem = email ? await getItem(personalKey(familySlug, email)) : null;
  return {
    nearestStation: shared.nearestStation?.S || "",
    gender: GENDERS.includes(shared.gender?.S) ? shared.gender.S : null,
    commute: parseJson(shared.commuteJson?.S, {}),
    candidates: readCandidates(shared.candidatesJson?.S),
    ...readPersonalFields(personalItem ?? shared),
    updatedAt: (personalItem ?? shared).updatedAt?.S || "",
  };
}

// 家族共通の項目だけを更新する。従来の個人別の項目（条件・価値観・履歴）は、移行元として、そのまま残す
async function saveSharedFields({ familySlug, nearestStation, gender, commute, candidates, updatedBy, updatedAt }) {
  await ddb.send(
    new UpdateItemCommand({
      TableName: SCHOOL_SELECTION_TABLE,
      Key: { familySlug: { S: familySlug } },
      UpdateExpression: "SET nearestStation = :station, gender = :gender, commuteJson = :commute, candidatesJson = :candidates, updatedBy = :by, updatedAt = :at",
      ExpressionAttributeValues: {
        ":station": { S: nearestStation || "" },
        ":gender": { S: gender || "" },
        ":commute": { S: JSON.stringify(commute ?? {}) },
        ":candidates": { S: JSON.stringify(candidates ?? []) },
        ":by": { S: updatedBy || "" },
        ":at": { S: updatedAt },
      },
    }),
  );
}

async function savePersonalFields({ familySlug, email, conditions, results, values, updatedAt }) {
  await ddb.send(
    new PutItemCommand({
      TableName: SCHOOL_SELECTION_TABLE,
      Item: {
        familySlug: { S: personalKey(familySlug, email) },
        conditionsJson: { S: JSON.stringify(conditions ?? []) },
        resultsJson: { S: JSON.stringify(results ?? []) },
        valuesJson: { S: JSON.stringify(values ?? { parent: null, child: null }) },
        updatedAt: { S: updatedAt },
      },
    }),
  );
}

// email が無いときの、従来どおりの保存（家族の項目へ、全項目を書く）
async function saveWholeFamilyItem({ familySlug, nearestStation, gender, conditions, commute, candidates, results, values, updatedBy, updatedAt }) {
  await ddb.send(
    new PutItemCommand({
      TableName: SCHOOL_SELECTION_TABLE,
      Item: {
        familySlug: { S: familySlug },
        nearestStation: { S: nearestStation || "" },
        gender: { S: gender || "" },
        conditionsJson: { S: JSON.stringify(conditions ?? []) },
        commuteJson: { S: JSON.stringify(commute ?? {}) },
        candidatesJson: { S: JSON.stringify(candidates ?? []) },
        resultsJson: { S: JSON.stringify(results ?? []) },
        valuesJson: { S: JSON.stringify(values ?? { parent: null, child: null }) },
        updatedBy: { S: updatedBy || "" },
        updatedAt: { S: updatedAt },
      },
    }),
  );
}

// email があれば、個人別の項目も、本人の項目へ保存する。無ければ、従来どおり、家族の項目へ全項目を書く
async function saveSchoolSelection({ familySlug, email, ...fields }) {
  const updatedAt = new Date().toISOString();
  if (email) {
    await saveSharedFields({ familySlug, ...fields, updatedAt });
    await savePersonalFields({ familySlug, email, ...fields, updatedAt });
  } else {
    await saveWholeFamilyItem({ familySlug, ...fields, updatedAt });
  }
  return updatedAt;
}

// 結果の履歴の先頭へ、新しい結果を足す。直近のMAX_RESULTS件だけ残す（古いものは押し出す）
function prependResult(results, snapshot) {
  return [snapshot, ...(Array.isArray(results) ? results : [])].slice(0, MAX_RESULTS);
}

// 点数計算（schoolData/scoring.js）へ渡す、学校id → 通学時間（分）
function toCommuteMinutes(commute) {
  return Object.fromEntries(Object.entries(commute ?? {}).map(([id, entry]) => [id, entry.minutes ?? null]));
}

module.exports = {
  SCHOOL_SELECTION_TABLE,
  personalKey,
  ValidationError,
  validateStation,
  validateGender,
  validateConditions,
  validateCommute,
  validateCandidates,
  MAX_CANDIDATES,
  applyChanges,
  getSchoolSelection,
  saveSchoolSelection,
  toCommuteMinutes,
  prependResult,
  MAX_RESULTS,
};
