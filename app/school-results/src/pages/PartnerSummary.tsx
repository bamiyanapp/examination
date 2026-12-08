import { topCategories, type Partner } from "../lib/partner.ts";
import PartnerCompare from "./PartnerCompare.tsx";

export default function PartnerSummary({ partners, mine }: { partners: Partner[]; mine: Partner | null }) {
  if (partners.length === 0) return null;
  return (
    <section className="mt-4" aria-label="パートナーの選択">
      <h2 className="h5 fw-bold">パートナーの選択</h2>
      <p className="small text-muted">見るだけです（変更はできません）。診断の回答そのものは、見えません。</p>
      {partners.map((partner) => {
        const categories = topCategories(partner.values);
        return (
          <details key={partner.label} className="card card-body mb-2">
            <summary className="fw-bold">{partner.label}</summary>
            <div className="mt-2 small">
              <div className="fw-bold">条件</div>
              {partner.conditions.length === 0 ? <div className="text-muted">まだ設定していません</div> : (
                <ul className="mb-2">
                  {partner.conditions.map((c) => (
                    <li key={c.key}>{c.text}</li>
                  ))}
                </ul>
              )}
              <div className="fw-bold">価値観で重視していること</div>
              {categories.length === 0 ? <div className="text-muted mb-2">まだ分かっていません</div> : <div className="mb-2">{categories.join("、")}</div>}
              <div className="fw-bold">前回のおすすめ</div>
              {partner.latestResult && partner.latestResult.top3.length > 0 ? (
                <ol className="mb-0">
                  {partner.latestResult.top3.map((s) => (
                    <li key={s.schoolId}>
                      {s.name}（{s.score}点）
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="text-muted">まだありません</div>
              )}
              <PartnerCompare mine={mine} partner={partner} />
            </div>
          </details>
        );
      })}
    </section>
  );
}
