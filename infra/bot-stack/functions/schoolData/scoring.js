"use strict";

// 小学校選びサポート（examination#825・#831）の絞り込みと点数計算。
// AIも外部通信も使わない純粋関数。同じ入力なら、必ず同じ結果になる。
//
// - 条件は「必須」と「希望」に分ける。必須を満たさない学校は、候補から外す。希望は、重みつきの
//   適合度（0〜1）で、点数（100点満点）にする
// - 学校データに無い項目（null）は「未確認」。0点にはしない（誤って不利にしない）。
//   必須で未確認の学校は、外さずに、未確認として残す。希望で未確認の条件は、分母に入れない
// - 家庭ごとの通学時間・子どもの性別は、呼び出し側が入力として渡す（学校データには入れない）

const DEFAULT_WEIGHT = 3;
const MIN_WEIGHT = 1;
const MAX_WEIGHT = 5;
const TOP_COUNT = 3;
// 通学時間が上限を超えたとき、適合度が0になる超過の割合（上限の50%超過で0）
const COMMUTE_FALLOFF = 0.5;
// 年間の学費が、上限を超えたとき、上限の何割超で、適合度が0になるか（examination#986）
const COST_FALLOFF = 0.5;

const UNKNOWN = { fit: null, met: null };
const result = (fit, met) => ({ fit, met });
const binary = (ok) => result(ok ? 1 : 0, ok);

// 条件の定義。evaluate は {fit: 0〜1 | null, met: boolean | null} を返す（null は未確認）
const CONDITIONS = {
  commuteTime: {
    label: "通学時間",
    validate: (p) => Number.isFinite(p.maxMinutes) && p.maxMinutes > 0,
    evaluate: (school, ctx, { maxMinutes }) => {
      const minutes = ctx.commuteMinutes?.[school.id] ?? null;
      if (minutes === null) return UNKNOWN;
      if (minutes <= maxMinutes) return result(1, true);
      return result(Math.max(0, 1 - (minutes - maxMinutes) / (maxMinutes * COMMUTE_FALLOFF)), false);
    },
  },
  schoolBus: {
    label: "スクールバス",
    validate: () => true,
    evaluate: (school, ctx, { wanted = true }) => {
      const v = school.access.schoolBus?.available ?? null;
      return v === null ? UNKNOWN : binary(v === wanted);
    },
  },
  // 年間の学費の上限（examination#986）。授業料・施設費など、毎年かかる費用の1年分（入学金など最初の費用は除く）。調べていない学校は、未確認
  annualCost: {
    label: "年間の学費",
    validate: (p) => Number.isFinite(p.maxYen) && p.maxYen > 0,
    evaluate: (school, ctx, { maxYen }) => {
      const total = school.cost?.annualTotal ?? null;
      if (total === null) return UNKNOWN;
      if (total <= maxYen) return result(1, true);
      return result(Math.max(0, 1 - (total - maxYen) / (maxYen * COST_FALLOFF)), false);
    },
  },
  // 給食の有無（examination#982）。学校が提供する「給食」だけを、ありとする。注文制（お弁当の注文）・なしは、なし。調べていない学校は、未確認
  lunch: {
    label: "給食",
    validate: () => true,
    evaluate: (school, ctx, { wanted = true }) => {
      const type = school.life?.lunch?.type ?? null;
      return type === null ? UNKNOWN : binary((type === "給食") === wanted);
    },
  },
  establishment: {
    label: "設置形態",
    validate: (p) => Array.isArray(p.anyOf) && p.anyOf.length > 0,
    evaluate: (school, ctx, { anyOf }) => {
      const v = school.basic.establishment;
      return v === null ? UNKNOWN : binary(anyOf.includes(v));
    },
  },
  coeducation: {
    label: "共学・別学",
    validate: (p) => Array.isArray(p.anyOf) && p.anyOf.length > 0,
    evaluate: (school, ctx, { anyOf }) => {
      const v = school.basic.coeducation;
      return v === null ? UNKNOWN : binary(anyOf.includes(v));
    },
  },
  religion: {
    label: "宗教",
    validate: (p) => Array.isArray(p.anyOf) && p.anyOf.length > 0,
    evaluate: (school, ctx, { anyOf }) => {
      const v = school.basic.religion;
      return v === null ? UNKNOWN : binary(anyOf.includes(v));
    },
  },
  philosophyTags: {
    label: "教育理念",
    validate: (p) => Array.isArray(p.anyOf) && p.anyOf.length > 0,
    evaluate: (school, ctx, { anyOf }) => {
      const tags = school.philosophy.tags;
      if (tags === null) return UNKNOWN;
      const matched = anyOf.filter((t) => tags.includes(t)).length;
      return result(matched / anyOf.length, matched > 0);
    },
  },
  internalRate: {
    label: "内部進学",
    validate: (p) => Number.isFinite(p.minPercent) && p.minPercent > 0 && p.minPercent <= 100,
    evaluate: (school, ctx, { minPercent }) => {
      const { internalRate, internalRateScope: scope } = school.progression;
      if (scope !== null) {
        // 内部進学が、特定の性別だけの学校。子どもの性別が分からなければ、判定できない
        if (!ctx.gender) return UNKNOWN;
        if ((scope === "女子のみ" && ctx.gender !== "女子") || (scope === "男子のみ" && ctx.gender !== "男子")) {
          return result(0, false);
        }
      }
      if (internalRate === null) return UNKNOWN;
      return result(Math.min(1, internalRate / minPercent), internalRate >= minPercent);
    },
  },
  juniorHighExamSupport: {
    label: "中学受験サポート",
    validate: () => true,
    evaluate: (school, ctx, { wanted = true }) => {
      const v = school.progression.juniorHighExamSupport;
      return v === null ? UNKNOWN : binary(v === wanted);
    },
  },
  examsExclude: {
    label: "避けたい考査",
    validate: (p) => Array.isArray(p.exams) && p.exams.length > 0,
    evaluate: (school, ctx, { exams }) => {
      const actual = school.admission.exams;
      return actual === null ? UNKNOWN : binary(!actual.some((e) => exams.includes(e)));
    },
  },
  parentInterview: {
    label: "親子（保護者）面接",
    validate: () => true,
    evaluate: (school, ctx, { wanted = true }) => {
      const v = school.admission.parentInterview;
      return v === null ? UNKNOWN : binary(v === wanted);
    },
  },
};

const CONDITION_KEYS = Object.keys(CONDITIONS);

// 条件を検証し、既定値（重み）を補う。不正なら、どの条件かを示して例外にする
function normalizeConditions(conditions) {
  if (!Array.isArray(conditions)) throw new Error("conditions は配列で渡してください");
  return conditions.map((c, i) => {
    const at = `conditions[${i}]`;
    const def = CONDITIONS[c?.key];
    if (!def) throw new Error(`${at}: 未知の条件です（${c?.key}）。使えるのは ${CONDITION_KEYS.join("/")}`);
    if (c.kind !== "must" && c.kind !== "want") throw new Error(`${at}: kind は must か want`);
    const params = c.params ?? {};
    if (!def.validate(params)) throw new Error(`${at}(${c.key}): params が不正です`);
    const weight = c.weight ?? DEFAULT_WEIGHT;
    if (!Number.isInteger(weight) || weight < MIN_WEIGHT || weight > MAX_WEIGHT) {
      throw new Error(`${at}: weight は ${MIN_WEIGHT}〜${MAX_WEIGHT} の整数`);
    }
    return { key: c.key, kind: c.kind, params, weight, label: def.label };
  });
}

const round1 = (n) => Math.round(n * 10) / 10;

function statusOf({ fit, met }) {
  if (fit === null) return "unknown";
  if (met) return "met";
  return fit > 0 ? "partial" : "unmet";
}

function evaluateSchool(school, conditions, ctx) {
  return conditions.map((c) => {
    const { fit, met } = CONDITIONS[c.key].evaluate(school, ctx, c.params);
    return { key: c.key, label: c.label, kind: c.kind, weight: c.weight, fit, met, status: statusOf({ fit, met }), points: 0 };
  });
}

// 希望の条件の点数: Σ(重み×適合度) ÷ Σ(重み) × 100（未確認の条件は、分母に入れない）。
// 各条件の points は、点数への寄与（合計が score に一致する）
function scoreWants(breakdown) {
  const wants = breakdown.filter((b) => b.kind === "want");
  const known = wants.filter((b) => b.fit !== null);
  const knownWeight = known.reduce((sum, b) => sum + b.weight, 0);
  const totalWeight = wants.reduce((sum, b) => sum + b.weight, 0);
  if (knownWeight === 0) return { score: null, coverage: totalWeight === 0 ? 1 : 0 };
  for (const b of known) b.points = round1((b.fit * b.weight * 100) / knownWeight);
  const score = round1(known.reduce((sum, b) => sum + (b.fit * b.weight * 100) / knownWeight, 0));
  return { score, coverage: round1(knownWeight / totalWeight) };
}

const byRanking = (a, b) => {
  if (a.score === null || b.score === null) {
    if (a.score !== b.score) return a.score === null ? 1 : -1;
  } else if (a.score !== b.score) {
    return b.score - a.score;
  }
  if (a.coverage !== b.coverage) return b.coverage - a.coverage;
  return a.name.localeCompare(b.name, "ja");
};

/**
 * 学校を絞り込み、点数で並べる。
 * @param {object} input
 * @param {object[]} input.schools 学校データ（schoolData/schema.js の形）
 * @param {{key:string, kind:"must"|"want", weight?:number, params?:object}[]} input.conditions
 * @param {Object<string, number|null>} [input.commuteMinutes] 学校id → 通学時間（分）。家庭ごとの入力値。無ければ未確認
 * @param {"女子"|"男子"|null} [input.gender] 子どもの性別（内部進学の対象かの判定に使う）
 * @param {boolean} [input.withExcludedBreakdown] 条件外の学校にも、条件ごとの照合（breakdown）を付ける（学校一覧の詳細。examination#1083）。保存する結果には付けない
 * @returns {{ranked: object[], top3: object[], excluded: object[]}}
 */
function scoreSchools({ schools, conditions, commuteMinutes = {}, gender = null, withExcludedBreakdown = false }) {
  const normalized = normalizeConditions(conditions);
  const ctx = { commuteMinutes, gender };
  const ranked = [];
  const excluded = [];
  for (const school of schools) {
    const breakdown = evaluateSchool(school, normalized, ctx);
    const failed = breakdown.filter((b) => b.kind === "must" && b.met === false);
    if (failed.length > 0) {
      excluded.push({ schoolId: school.id, name: school.name, reasons: failed.map(({ key, label }) => ({ key, label })), ...(withExcludedBreakdown ? { breakdown } : {}) });
      continue;
    }
    const { score, coverage } = scoreWants(breakdown);
    const unknownMust = breakdown.filter((b) => b.kind === "must" && b.fit === null).map((b) => b.key);
    ranked.push({ schoolId: school.id, name: school.name, score, coverage, unknownMust, breakdown });
  }
  ranked.sort(byRanking);
  return { ranked, top3: ranked.slice(0, TOP_COUNT), excluded };
}

module.exports = { scoreSchools, normalizeConditions, CONDITION_KEYS, DEFAULT_WEIGHT, MIN_WEIGHT, MAX_WEIGHT, TOP_COUNT };
