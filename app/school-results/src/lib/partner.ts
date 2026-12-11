// パートナーの選択（examination#1024 段階2）。読み取り専用で、条件・価値観の要約・前回の上位3校を見せる。
// 診断の回答や子どもの様子の自由入力は、サーバー側で返さない
export interface PartnerCondition {
  key: string;
  kind: string;
  weight: number | null;
  text: string;
}

export interface Partner {
  label: string;
  updatedAt: string;
  conditions: PartnerCondition[];
  values: { importance: Record<string, number | null>; confidence: Record<string, string>; answered: number } | null;
  latestResult: { computedAt: string | null; top3: { schoolId: string; name: string; score: number }[] } | null;
  // 価値観の比較（サーバー側。examination#997）。一致・違う点（差の大きい順）・まだ比べられない点。比べられなければ null
  comparison?: { agree: string[]; differ: { label: string; self: string; partner: string }[]; unknown: string[] } | null;
}

export const CATEGORY_LABELS: Record<string, string> = {
  stem: "STEM・探究教育",
  english: "英語・国際教育",
  academics: "学力・進学実績",
  arts: "芸術・表現教育",
  nature: "自然・体験教育",
  social: "社会性・協働教育",
  autonomy: "自主性・主体性",
  discipline: "規律・礼儀・人間教育",
  sports: "体育・身体能力",
  safety: "心理的安全性・個性尊重",
};

const HIGH_IMPORTANCE = 65;

// 重視度が高く、確信度が「中」以上の領域だけを、見せる（確信が低い領域は、決めつけない）
export function topCategories(values: Partner["values"]): string[] {
  if (!values) return [];
  return Object.entries(values.importance)
    .filter(([key, v]) => v !== null && v >= HIGH_IMPORTANCE && ["mid", "high"].includes(values.confidence[key]))
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([key]) => CATEGORY_LABELS[key] ?? key);
}

// 比較（examination#1024 段階3）。話し合いのポイントを、3つに分ける
export interface Comparison {
  onlyMine: string[];
  onlyPartner: string[];
  differentWeight: string[];
  valueGaps: { label: string; mine: number; partner: number }[];
  commonTop: string[];
}

const GAP_THRESHOLD = 30;
const isConfident = (confidence: string | undefined) => confidence === "mid" || confidence === "high";

function compareConditions(mine: Partner, partner: Partner) {
  const byKey = (list: PartnerCondition[]) => new Map(list.map((c) => [c.key, c]));
  const a = byKey(mine.conditions);
  const b = byKey(partner.conditions);
  return {
    onlyMine: [...a.values()].filter((c) => !b.has(c.key)).map((c) => c.text),
    onlyPartner: [...b.values()].filter((c) => !a.has(c.key)).map((c) => c.text),
    differentWeight: [...a.values()].filter((c) => b.has(c.key) && (b.get(c.key)?.kind !== c.kind || b.get(c.key)?.weight !== c.weight)).map((c) => c.text),
  };
}

// 重視度の差が大きく、両方とも確信度が「中」以上の領域だけ（確信が低い領域は、違いと決めつけない）
function compareValues(mine: Partner["values"], partner: Partner["values"]) {
  if (!mine || !partner) return [];
  return Object.keys(CATEGORY_LABELS).flatMap((key) => {
    const m = mine.importance[key];
    const p = partner.importance[key];
    const gap = m !== null && m !== undefined && p !== null && p !== undefined && Math.abs(m - p) >= GAP_THRESHOLD;
    return gap && isConfident(mine.confidence[key]) && isConfident(partner.confidence[key]) ? [{ label: CATEGORY_LABELS[key], mine: m, partner: p }] : [];
  });
}

function compareTop(mine: Partner, partner: Partner): string[] {
  const partnerIds = new Set((partner.latestResult?.top3 ?? []).map((s) => s.schoolId));
  return (mine.latestResult?.top3 ?? []).filter((s) => partnerIds.has(s.schoolId)).map((s) => s.name);
}

export function compare(mine: Partner, partner: Partner): Comparison {
  return { ...compareConditions(mine, partner), valueGaps: compareValues(mine.values, partner.values), commonTop: compareTop(mine, partner) };
}

export const hasAnyDifference = (c: Comparison) => c.onlyMine.length + c.onlyPartner.length + c.differentWeight.length + c.valueGaps.length > 0;
