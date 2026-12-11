import { compare, hasAnyDifference, type Partner } from "../lib/partner.ts";

// 自分とパートナーの違い（話し合いのポイント）と、両方の上位に入った学校（examination#1024 段階3）
function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mb-2">
      <div className="fw-bold">{title}</div>
      <ul className="mb-0">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export default function PartnerCompare({ mine, partner }: { mine: Partner | null; partner: Partner }) {
  if (!mine) return <p className="small text-muted mt-2 mb-0">自分の条件を設定すると、違いを比べられます。</p>;
  const result = compare(mine, partner);
  return (
    <div className="mt-3 small">
      <div className="fw-bold text-primary">自分との比較</div>
      <List title="両方の上位に入った学校" items={result.commonTop} />
      <List title="自分だけの条件" items={result.onlyMine} />
      <List title="パートナーだけの条件" items={result.onlyPartner} />
      <List title="重みが違う条件" items={result.differentWeight} />
      {partner.comparison ? (
        <>
          <List title="価値観で、一致している領域" items={partner.comparison.agree} />
          <List title="価値観で、違う領域（話し合いのポイント。差の大きい順）" items={partner.comparison.differ.map((d) => `${d.label}（自分: ${d.self}／パートナー: ${d.partner}）`)} />
          <List title="価値観で、まだ比べられない領域" items={partner.comparison.unknown} />
        </>
      ) : (
        <List title="価値観で、重視度が違う領域（話し合いのポイント）" items={result.valueGaps.map((g) => `${g.label}（自分 ${g.mine}／パートナー ${g.partner}）`)} />
      )}
      {!hasAnyDifference(result) && result.commonTop.length === 0 && !partner.comparison && <p className="text-muted mb-0">違いも、共通の候補も、まだ見つかっていません。</p>}
    </div>
  );
}
