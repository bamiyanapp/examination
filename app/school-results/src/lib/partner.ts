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
