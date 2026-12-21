import { useEffect, useState } from "react";
import { API_BASE_URL } from "../components/apiBase.ts";

// 学校情報の一覧画面（examination#973）。登録済みの学校を、条件に合う順に、サムネイル付きの最小限の行で並べ、タップで詳細を開く（examination#1037）。
// データは、bot-stackの GET /schools（短期トークンで認証）
const SCHOOLS_API_URL = `${API_BASE_URL}/schools`;
// 学校についての質問は、LINE botで受け付ける（examination#1201）。LINEのURLスキームで、「〇〇について教えてください」を
// 入力済みにして、トークを開く（送るのは、利用者本人）。LINE公式アカウントのID（公開されている値。app/top/のLINE_BOT_IDと同じ）
const LINE_BOT_ID = "@206epxcr";
const askOnLineUrl = (schoolName: string) => `https://line.me/R/oaMessage/${LINE_BOT_ID}/?${encodeURIComponent(`${schoolName}について教えてください`)}`;

interface Station {
  station: string;
  line?: string | null;
  walkMinutes?: number | null;
  note?: string | null;
}

// 条件ごとの照合（examination#1083）。LINEの結果と同じ値・マーク
interface Match {
  key: string;
  label: string;
  kind: "must" | "want";
  status: "met" | "partial" | "unmet" | "unknown";
  points: number;
}

const STATUS_MARK: Record<Match["status"], string> = { met: "◎", partial: "△", unmet: "×", unknown: "？" };
// 何の項目か分かるよう、条件の頭に付ける絵文字
const CONDITION_EMOJI: Record<string, string> = {
  commuteTime: "🚃",
  schoolBus: "🚌",
  annualCost: "💴",
  lunch: "🍱",
  establishment: "🏫",
  coeducation: "👫",
  religion: "⛪",
  philosophyTags: "💡",
  internalRate: "🎓",
  juniorHighExamSupport: "📚",
  examsExclude: "🙅",
  parentInterview: "👪",
};

interface SchoolItem {
  id: string;
  name: string;
  area: string | null;
  establishment: string | null;
  coeducation: string | null;
  religion: string | null;
  summary: string | null;
  tags: string[];
  stations: Station[];
  schoolBus: boolean;
  lunch: string | null;
  annualCost: number | null;
  costYear: string | null;
  costNote: string | null;
  internalRate: number | null;
  capacity: string | null;
  exams: string[];
  emblem: { url: string; pageUrl: string; credit: string } | null;
  mapUrl: string | null;
  sourceUrl: string | null;
  score?: number | null;
  excludedReasons?: string[] | null;
  // 地図で、候補に入れた学校（家族ごと。examination#1348）
  isCandidate?: boolean;
  matches?: Match[] | null;
}

async function issueVoiceToken(): Promise<string> {
  const res = await fetch("/_voice-token", { method: "POST" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `トークンの発行に失敗しました（${res.status}）`);
  return data.token;
}

async function fetchSchools(): Promise<{ schools: SchoolItem[]; ranked: boolean }> {
  const token = await issueVoiceToken();
  const res = await fetch(SCHOOLS_API_URL, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `学校情報の取得に失敗しました（${res.status}）`);
  return { schools: Array.isArray(data.schools) ? data.schools : [], ranked: data.ranked === true };
}

function stationLabel(st: Station): string {
  const line = st.line ? `（${st.line}）` : "";
  const detail = st.walkMinutes === null || st.walkMinutes === undefined ? st.note || "" : `徒歩約${st.walkMinutes}分`;
  return `${st.station}駅${line} ${detail}`.trim();
}

// サムネイルは、校章。無い・読み込みに失敗したときは、頭文字にする（examination#1041）。
// 公式サイトの画像を直接参照する。参照元の制限（リファラ）を避けるため、リファラは送らない
function Thumbnail({ school }: { school: SchoolItem }) {
  const [failed, setFailed] = useState(false);
  const box = { width: "3.5rem", height: "3.5rem", flex: "none" } as const;
  if (school.emblem && !failed) {
    return (
      <span className="rounded border bg-white d-flex align-items-center justify-content-center p-1" style={box}>
        <img src={school.emblem.url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
      </span>
    );
  }
  return (
    <span className="rounded bg-secondary-subtle text-secondary d-flex align-items-center justify-content-center fw-bold" style={box} aria-hidden="true">
      {school.name.slice(0, 1)}
    </span>
  );
}

function ScoreBadge({ school }: { school: SchoolItem }) {
  if (school.excludedReasons) return <span className="badge text-bg-secondary">条件外</span>;
  if (typeof school.score === "number") return <span className="badge text-bg-primary">{school.score}点</span>;
  return null;
}

function MatchList({ matches }: { matches: Match[] }) {
  return (
    <div className="mt-2">
      <div className="fw-bold">📋 条件との照合</div>
      <ul className="list-unstyled mb-1">
        {matches.map((m) => (
          <li key={m.key}>
            {STATUS_MARK[m.status]} {CONDITION_EMOJI[m.key] ?? "▫️"} {m.label}
            {m.kind === "must" && <span className="badge text-bg-light border ms-1">必須</span>}
            {m.status === "unknown" ? "（未確認）" : m.kind === "want" ? ` ${m.points}点` : ""}
          </li>
        ))}
      </ul>
      <div className="text-muted">◎満たす △一部 ×満たさない ？未確認。点数は、確認できた条件だけで計算しています。</div>
    </div>
  );
}

// 候補の比較表（examination#1351）。行は項目、列は学校。値が無い項目は「—」
const NONE = "—";
const COMPARE_ROWS: { label: string; value: (s: SchoolItem) => string }[] = [
  { label: "📊 点数", value: (s) => (s.excludedReasons ? "条件外" : typeof s.score === "number" ? `${s.score}点` : NONE) },
  { label: "🏫 設置・共学", value: (s) => [s.establishment, s.coeducation].filter(Boolean).join(" / ") || NONE },
  { label: "🚃 最寄駅", value: (s) => s.stations.map(stationLabel).join(" / ") || NONE },
  { label: "🚌 スクールバス", value: (s) => (s.schoolBus ? "あり" : NONE) },
  { label: "🍱 昼食", value: (s) => s.lunch ?? NONE },
  { label: "💴 年間の学費", value: (s) => (typeof s.annualCost === "number" ? `約${Math.round(s.annualCost / 10000)}万円（${s.costYear}）` : NONE) },
  { label: "🎓 内部進学", value: (s) => (s.internalRate !== null ? `約${s.internalRate}%` : NONE) },
  { label: "👥 募集", value: (s) => s.capacity ?? NONE },
  { label: "✏️ 考査", value: (s) => s.exams.join("・") || NONE },
];

function CompareTable({ schools }: { schools: SchoolItem[] }) {
  return (
    <div className="table-responsive mb-3">
      <table className="table table-sm table-bordered small align-top mb-1">
        <caption className="small text-muted caption-top">候補の比較（横にスクロールできます）</caption>
        <thead>
          <tr>
            <th scope="col" className="bg-body position-sticky start-0">項目</th>
            {schools.map((s) => (
              <th key={s.id} scope="col" style={{ minWidth: "9rem" }}>
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARE_ROWS.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="bg-body position-sticky start-0 text-nowrap">
                {row.label}
              </th>
              {schools.map((s) => (
                <td key={s.id}>{row.value(s)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Details({ school }: { school: SchoolItem }) {
  const facts = [
    school.schoolBus && "🚌 スクールバスあり",
    school.lunch && `🍱 昼食: ${school.lunch}`,
    typeof school.annualCost === "number" && `💴 年間の学費 約${Math.round(school.annualCost / 10000)}万円（${school.costYear}）`,
    school.internalRate !== null && `🎓 内部進学 約${school.internalRate}%`,
    school.capacity && `👥 募集: ${school.capacity}`,
  ].filter(Boolean) as string[];
  return (
    <div className="px-3 pb-3 small">
      {school.excludedReasons && <div className="text-danger mb-1">🚫 条件に合いません: {school.excludedReasons.join("・")}</div>}
      {school.summary && <div className="mb-1">💡 {school.summary}</div>}
      {school.stations.length > 0 && <div>🚃 最寄駅: {school.stations.map(stationLabel).join(" / ")}</div>}
      {facts.map((fact) => (
        <div key={fact}>{fact}</div>
      ))}
      {school.exams.length > 0 && <div>✏️ 考査: {school.exams.join("・")}</div>}
      {school.matches && school.matches.length > 0 && <MatchList matches={school.matches} />}
      <div className="mt-2">
        <a href={askOnLineUrl(school.name)} target="_blank" rel="noreferrer">
          💬 この学校についてLINEで質問
        </a>
      </div>
      {(school.mapUrl || school.sourceUrl) && (
        <div className="mt-2 d-flex gap-3">
          {school.mapUrl && (
            <a href={school.mapUrl} target="_blank" rel="noreferrer">
              🗺️ Googleマップ
            </a>
          )}
          {school.sourceUrl && (
            <a href={school.sourceUrl} target="_blank" rel="noreferrer">
              🔗 出典を見る
            </a>
          )}
        </div>
      )}
      {school.emblem && (
        <div className="text-muted mt-1">
          🏷️ 校章の出典: <a href={school.emblem.pageUrl} target="_blank" rel="noreferrer">{school.emblem.credit}</a>
        </div>
      )}
    </div>
  );
}

// 一覧の行は、サムネイル・学校名・1行・点数だけ。タップで、詳細を開閉する
function SchoolRow({ school, open, onToggle }: { school: SchoolItem; open: boolean; onToggle: () => void }) {
  return (
    <div className={`card mb-2${school.excludedReasons ? " opacity-75" : ""}`}>
      <button type="button" className="btn text-start d-flex align-items-center gap-3 p-2" aria-expanded={open} onClick={onToggle}>
        <Thumbnail school={school} />
        <span className="flex-grow-1" style={{ minWidth: 0 }}>
          <span className="d-block fw-bold text-truncate">
            {school.isCandidate && <span className="badge text-bg-warning me-1">★候補</span>}
            {school.name}
          </span>
          <span className="d-block small text-muted text-truncate">{[school.area, school.establishment].filter(Boolean).join(" / ")}</span>
        </span>
        <ScoreBadge school={school} />
      </button>
      {open && <Details school={school} />}
    </div>
  );
}

export default function SchoolListPage() {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [ranked, setRanked] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [onlyCandidates, setOnlyCandidates] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchSchools()
      .then((data) => {
        if (cancelled) return;
        setSchools(data.schools);
        setRanked(data.ranked);
        setStatus("loaded");
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const candidates = schools.filter((s) => s.isCandidate);
  const shown = onlyCandidates ? candidates : schools;

  return (
    <main className="container py-5" style={{ maxWidth: "42rem" }}>
      <h1 className="h3 fw-bold">学校情報一覧</h1>
      <p className="mt-2 text-muted">
        登録済みの学校を、あなたの条件に合う順に並べています。タップすると、詳細が開きます。条件は<a href="/settings/school-conditions/">小学校選びの条件</a>で変えられます。
      </p>
      {status === "loading" && (
        <p className="small text-muted d-flex align-items-center gap-2">
          <span className="spinner-border spinner-border-sm" role="status" />
          読み込み中...
        </p>
      )}
      {status === "error" && (
        <div role="alert" className="alert alert-danger">
          {error}
        </div>
      )}
      {status === "loaded" && (
        <>
          <p className="small text-muted">{ranked ? `${schools.length}校（条件に合う順）` : `${schools.length}校（条件が未設定のため、並べ替えていません）`}</p>
          {candidates.length > 0 && (
            <fieldset className="btn-group mb-3">
              <legend className="visually-hidden">表示する学校</legend>
              <button type="button" className={`btn btn-sm ${onlyCandidates ? "btn-outline-primary" : "btn-primary"}`} aria-pressed={!onlyCandidates} onClick={() => setOnlyCandidates(false)}>
                すべて
              </button>
              <button type="button" className={`btn btn-sm ${onlyCandidates ? "btn-primary" : "btn-outline-primary"}`} aria-pressed={onlyCandidates} onClick={() => setOnlyCandidates(true)}>
                ★候補だけ（{candidates.length}校）
              </button>
            </fieldset>
          )}
          {onlyCandidates && candidates.length >= 2 && <CompareTable schools={candidates} />}
          {onlyCandidates && candidates.length === 1 && <p className="small text-muted">候補が2校以上になると、比較の表が出ます（地図で、候補に入れられます）。</p>}
          {shown.map((s) => (
            <SchoolRow key={s.id} school={s} open={openId === s.id} onToggle={() => setOpenId(openId === s.id ? null : s.id)} />
          ))}
        </>
      )}
    </main>
  );
}
