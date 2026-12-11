import { useState } from "react";

// 小学校選びの「結果」（LINE botで「結果」を出したときに保存された、上位3校）の表示（examination#919）。
// 保存済みの値を読むだけで、再計算しない。直近5回の履歴を、切り替えて見られる
export interface BreakdownItem {
  label: string;
  kind: "must" | "want";
  status: "met" | "partial" | "unmet" | "unknown";
  points: number | null;
}
export interface ResultSchool {
  schoolId: string;
  name: string;
  score: number | null;
  coverage: number;
  unknownMust: string[];
  commute: { minutes: number; status?: string } | null;
  values?: { score: number | null; fits: string[]; conflicts: string[]; unknown: string[] } | null;
  // 子どもの様子と学校の特色の結びつけ（examination#1196）。無ければ null・未指定
  childHint?: { words: string[]; fits: string[] } | null;
  stations?: { station: string; line: string | null; walkMinutes: number | null; note: string | null }[];
  image?: { url: string; pageUrl: string; credit: string } | null;
  sourceUrl?: string | null;
  mapUrl?: string | null;
  breakdown: BreakdownItem[];
}
export interface SchoolResult {
  computedAt: string;
  nearestStation: string;
  conditions: string[];
  top3: ResultSchool[];
  excluded: { name: string; reasons: string[] }[];
}

const STATUS_MARK: Record<BreakdownItem["status"], string> = { met: "◎", partial: "△", unmet: "×", unknown: "？" };

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// 学校への反応（LINEの結果カードと同じ。サーバー側の値: love・no・unknown）
const REACTIONS: { value: string; label: string }[] = [
  { value: "love", label: "◎ いい" },
  { value: "no", label: "× 違う" },
  { value: "unknown", label: "? わからない" },
];

// 反応のボタン。押すと、傾向を更新し、サーバーの案内の文を出す
function ReactionRow({ schoolId, onReact }: { schoolId: string; onReact: (schoolId: string, value: string) => Promise<string> }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function react(value: string) {
    setBusy(true);
    setFailed(false);
    try {
      setMessage(await onReact(schoolId, value));
    } catch (e) {
      setFailed(true);
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <div className="d-flex gap-2 flex-wrap">
        {REACTIONS.map((reaction) => (
          <button key={reaction.value} type="button" className="btn btn-outline-primary btn-sm" disabled={busy} onClick={() => react(reaction.value)}>
            {reaction.label}
          </button>
        ))}
      </div>
      {message && (
        <p className={`small mb-0 mt-1 ${failed ? "text-danger" : "text-muted"}`} role={failed ? "alert" : undefined} style={{ whiteSpace: "pre-line" }}>
          {message}
        </p>
      )}
    </div>
  );
}

function SchoolCard({ school, rank, onReact }: { school: ResultSchool; rank: number; onReact?: (schoolId: string, value: string) => Promise<string> }) {
  return (
    <div className="card mb-2">
      {school.image && (
        <a href={school.image.pageUrl} target="_blank" rel="noreferrer">
          <img src={school.image.url} alt={`${school.name}の紹介画像`} loading="lazy" className="card-img-top" style={{ aspectRatio: "20 / 13", objectFit: "cover" }} />
        </a>
      )}
      <div className="card-body py-2">
        <div className="fw-bold">
          {rank}位 {school.name}
          <span className="ms-2 small text-muted">{school.score === null ? "点数なし" : `${school.score}点`}</span>
        </div>
        {school.score !== null && <div className="small text-muted">確認できた希望: {Math.round(school.coverage * 100)}%</div>}
        {school.commute && (
          <div className="small">
            通学時間: 約{school.commute.minutes}分{school.commute.status ? `（${school.commute.status}）` : ""}
          </div>
        )}
        {school.stations && school.stations.length > 0 && (
          <div className="small">最寄駅: {school.stations.map(stationLabel).join(" / ")}</div>
        )}
        {school.values && (
          <div className="small mt-1">
            <div>価値観との相性: {school.values.score === null ? "評価できる項目がまだありません" : `${school.values.score}点`}</div>
            {school.values.fits.length > 0 && <div>合う点: {school.values.fits.join("・")}</div>}
            {school.values.conflicts.length > 0 && <div className="text-danger">合わない点: {school.values.conflicts.join("・")}</div>}
            {school.values.unknown.length > 0 && <div className="text-warning-emphasis">要確認（学校のデータが不足）: {school.values.unknown.join("・")}</div>}
          </div>
        )}
        {school.childHint && (
          <div className="small mt-1 text-success-emphasis">
            お子さんの様子（{school.childHint.words.join("・")}）から、{school.childHint.fits.join("・")}に力を入れる学校が合うかもしれません
          </div>
        )}
        <ul className="list-unstyled small mb-0 mt-1">
          {school.breakdown.map((b, i) => (
            <li key={i}>
              {STATUS_MARK[b.status]} {b.label}
              {b.status !== "unknown" && b.kind !== "must" && b.points !== null ? ` ${b.points}点` : ""}
              {b.status === "unknown" ? "（未確認）" : ""}
            </li>
          ))}
        </ul>
        {school.unknownMust.length > 0 && <div className="small text-warning-emphasis mt-1">※必須のうち未確認: {school.unknownMust.join("・")}</div>}
        {(school.mapUrl || school.image?.pageUrl || school.sourceUrl) && (
          <div className="small mt-1 d-flex flex-wrap gap-3">
            {school.mapUrl && (
              <a href={school.mapUrl} target="_blank" rel="noreferrer">
                Googleマップ
              </a>
            )}
            {(school.image?.pageUrl || school.sourceUrl) && (
              <a href={school.image?.pageUrl || school.sourceUrl || undefined} target="_blank" rel="noreferrer">
                出典を見る
              </a>
            )}
            {school.image && <span className="text-muted">画像: {school.image.credit}</span>}
          </div>
        )}
        {onReact && <ReactionRow schoolId={school.schoolId} onReact={onReact} />}
      </div>
    </div>
  );
}

function stationLabel(st: NonNullable<ResultSchool["stations"]>[number]): string {
  const name = `${st.station}駅${st.line ? `（${st.line}）` : ""}`;
  if (st.walkMinutes !== null) return `${name} 徒歩約${st.walkMinutes}分`;
  return st.note ? `${name} ${st.note}` : name;
}

interface Props {
  results: SchoolResult[];
  // 今の条件で、おすすめを出して保存する（examination#936）。画面から、結果を出せるようにする
  onRecommend: () => void;
  isRecommending: boolean;
  error?: string;
  // 学校への反応（◎・×・?）を送る。返す文は、サーバーの案内（examination#1170）
  onReact?: (schoolId: string, value: string) => Promise<string>;
}

export default function SchoolResults({ results, onRecommend, isRecommending, error, onReact }: Props) {
  const [index, setIndex] = useState(0);
  const current = results[index] ?? results[0];

  return (
    <section className="mt-4" aria-label="おすすめの学校の結果">
      {!current ? (
        <p className="small text-muted">
          まだ結果がありません。下のボタンで、今の条件に合う上位3校を出せます。LINE botで「学校選び」→「結果」と送った分も、ここに残ります。
          （LINEの履歴の保存は、2026年12月6日から始まったため、それより前に出した結果は、残っていません）
        </p>
      ) : (
        <>
          {results.length > 1 && (
            <div className="mb-2">
              <label className="form-label small mb-1" htmlFor="school-results-history">
                過去の結果:
              </label>
              <select id="school-results-history" className="form-select form-select-sm" value={index} onChange={(e) => setIndex(Number(e.target.value))}>
                {results.map((r, i) => (
                  <option key={r.computedAt} value={i}>
                    {formatDate(r.computedAt)}
                    {i === 0 ? "（最新）" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          <p className="small text-muted mb-2">
            {formatDate(current.computedAt)}の結果{current.nearestStation ? `（最寄駅: ${current.nearestStation}）` : ""}
          </p>
          <details className="small mb-2">
            <summary>このときの条件（{current.conditions.length}件）</summary>
            <ul className="mb-0">
              {current.conditions.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </details>
          {current.top3.length === 0 ? (
            <p className="small">必須の条件を満たす学校が、見つかりませんでした。</p>
          ) : (
            current.top3.map((school, i) => <SchoolCard key={school.schoolId} school={school} rank={i + 1} onReact={index === 0 ? onReact : undefined} />)
          )}
          {current.excluded.length > 0 && (
            <p className="small text-muted">
              必須を満たさず、候補から外れた学校: {current.excluded.map((e) => `${e.name}（${e.reasons.join("・")}）`).join("、")}
            </p>
          )}
          <p className="small text-muted mb-0">◎満たす △一部 ×満たさない ？未確認。点数は、確認できた条件だけで計算しています。データは、最新の公式情報で確認してください。</p>
        </>
      )}
      <div className="mt-3">
        <button type="button" className="btn btn-outline-primary btn-sm" disabled={isRecommending} onClick={onRecommend}>
          {isRecommending ? "計算中..." : "今の条件でおすすめを出す"}
        </button>
        <span className="small text-muted ms-2">上の条件（保存済み）で、上位3校を出して、履歴に残します</span>
      </div>
      {error && (
        <div role="alert" className="alert alert-danger mt-2 mb-0">
          {error}
        </div>
      )}
    </section>
  );
}
