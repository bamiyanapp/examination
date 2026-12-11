"use strict";

const { collectItems } = require("./ddbPages");
const { DynamoDBClient, ScanCommand } = require("@aws-sdk/client-dynamodb");
const { SCHOOL_SELECTION_TABLE, personalKey } = require("./schoolSelection");
const { describeCondition } = require("./schoolBot");
const { compareValues, byGap } = require("./partnerCompare");

// 家族のほかのメンバー（パートナー）の、条件・価値観の要約・前回の結果を返す（examination#1024 段階2）。読み取り専用。
// 見せない: 診断の回答・反応・子どもの様子の自由入力（要約の重視度と確信度だけを見せる）。
// メンバーは、個人別の記録（キー: familySlug#ハッシュ）から探す。メールは持たないため、表示名は「パートナー」「パートナー2」…
const ddb = new DynamoDBClient({ region: "us-east-1" });
const MAX_PARTNERS = 10;

function parseJson(text, fallback) {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

function summarizeValues(values) {
  const diagnosis = values?.diagnosis;
  if (!diagnosis?.profile) return null;
  const { importance, confidence, answered } = diagnosis.profile;
  return { importance, confidence, answered, levels: diagnosis.levels ?? null };
}

function summarizeResult(results) {
  const latest = Array.isArray(results) ? results[0] : null;
  if (!latest) return null;
  return { computedAt: latest.computedAt ?? null, top3: (latest.top3 ?? []).slice(0, 3).map((s) => ({ schoolId: s.schoolId, name: s.name, score: s.score })) };
}

function toSummary(item, index) {
  const conditions = parseJson(item.conditionsJson?.S, []);
  return {
    label: index === 0 ? "パートナー" : `パートナー${index + 1}`,
    updatedAt: item.updatedAt?.S || "",
    conditions: conditions.map((c) => ({ key: c.key, kind: c.kind, weight: c.weight, text: describeCondition(c) })),
    values: summarizeValues(parseJson(item.valuesJson?.S, {})),
    latestResult: summarizeResult(parseJson(item.resultsJson?.S, [])),
  };
}

function loadPersonalItems(familySlug) {
  return collectItems(ddb, ScanCommand, {
    TableName: SCHOOL_SELECTION_TABLE,
    FilterExpression: "begins_with(familySlug, :prefix)",
    ExpressionAttributeValues: { ":prefix": { S: `${familySlug}#` } },
  });
}

// partners: 自分以外。self: 自分の要約（比較に使う。未保存なら null）
async function listPartnerSummaries({ familySlug, email }) {
  const own = personalKey(familySlug, email);
  const all = await loadPersonalItems(familySlug);
  const selfItem = all.find((item) => item.familySlug.S === own);
  const items = all.filter((item) => item.familySlug.S !== own);
  // 表示の順（パートナー・パートナー2）を、保存のたびに入れ替えないよう、キーで並べる
  items.sort((a, b) => a.familySlug.S.localeCompare(b.familySlug.S));
  const self = selfItem ? { ...toSummary(selfItem, 0), label: "自分" } : null;
  // 夫婦の価値観の比較（一致・違う点。どちらかが診断前なら null。examination#997）
  const partners = items.slice(0, MAX_PARTNERS).map((item, index) => {
    const partner = toSummary(item, index);
    const comparison = compareValues(self?.values, partner.values);
    // 違う点は、差の大きい順にそろえる（LINEと、アプリで、同じ並びにする）
    return { ...partner, comparison: comparison ? { ...comparison, differ: byGap(comparison.differ) } : null };
  });
  return { self, partners };
}

const { CATEGORIES } = require("./schoolData/valuesQuestions");

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));

// 重視度が高く、確信度が「中」以上の領域（確信が低い領域は、決めつけない）
function topCategoryLabels(values) {
  if (!values) return [];
  return Object.entries(values.importance ?? {})
    .filter(([key, v]) => v !== null && v >= 65 && ["mid", "high"].includes(values.confidence?.[key]))
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => CATEGORY_LABELS[key] ?? key);
}

// 話し合いのポイント（examination#997）。比較できない（どちらかが診断前）ときは、出さない
function comparisonLines(comparison) {
  if (!comparison) return [];
  const lines = ["", "【話し合いのポイント】"];
  lines.push(comparison.agree.length === 0 ? "一致している点: まだ分かっていません" : `一致している点: ${comparison.agree.join("、")}`);
  if (comparison.differ.length === 0) {
    lines.push("違う点: 分かっている範囲では、ありません");
  } else {
    lines.push("違う点（差の大きい順）:");
    lines.push(...byGap(comparison.differ).map((d) => `・${d.label}（自分: ${d.self} ／ パートナー: ${d.partner}）`));
  }
  if (comparison.unknown.length > 0) lines.push(`まだ比べられない点: ${comparison.unknown.join("、")}`);
  return lines;
}

function formatPartner(partner, self) {
  const lines = [`【${partner.label}】`];
  lines.push(partner.conditions.length === 0 ? "条件: まだ設定していません" : "条件:\n" + partner.conditions.map((c) => `・${c.text}`).join("\n"));
  const categories = topCategoryLabels(partner.values);
  lines.push(categories.length === 0 ? "価値観: まだ分かっていません" : `価値観で重視: ${categories.join("、")}`);
  const top = partner.latestResult?.top3 ?? [];
  lines.push(top.length === 0 ? "前回のおすすめ: まだありません" : "前回のおすすめ:\n" + top.map((s, i) => `${i + 1}位 ${s.name}（${s.score}点）`).join("\n"));
  lines.push(...comparisonLines(partner.comparison));
  const mine = new Set((self?.latestResult?.top3 ?? []).map((s) => s.schoolId));
  const common = top.filter((s) => mine.has(s.schoolId)).map((s) => s.name);
  if (common.length > 0) lines.push(`両方の上位: ${common.join("、")}`);
  return lines.join("\n");
}

// LINEの「パートナー」の返信。見るだけ。診断の回答は、出さない（examination#1024 段階4）
function formatPartnerReply({ self, partners }) {
  if (partners.length === 0) return "パートナーの記録は、まだありません。パートナーが、条件の設定か診断を始めると、ここで見られます。";
  return partners.map((p) => formatPartner(p, self)).join("\n\n");
}

module.exports = { listPartnerSummaries, formatPartnerReply };
