import { useEffect, useState } from "react";
import { API_BASE_URL } from "../components/apiBase.ts";

// 学校情報の一覧画面（examination#973）。登録済みの学校を、条件に合う順に、サムネイル付きの最小限の行で並べ、タップで詳細を開く（examination#1037）。
// データは、bot-stackの GET /schools（短期トークンで認証）
const SCHOOLS_API_URL = `${API_BASE_URL}/schools`;

interface Station {
  station: string;
  line?: string | null;
  walkMinutes?: number | null;
  note?: string | null;
}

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

function Details({ school }: { school: SchoolItem }) {
  return (
    <div className="px-3 pb-3 small">
      {school.excludedReasons && <div className="text-danger mb-1">条件に合いません: {school.excludedReasons.join("・")}</div>}
      {school.summary && <div className="mb-1">{school.summary}</div>}
      {school.stations.length > 0 && <div>最寄駅: {school.stations.map(stationLabel).join(" / ")}</div>}
      <div>
        {[school.schoolBus && "スクールバスあり", school.lunch && `昼食: ${school.lunch}`, typeof school.annualCost === "number" && `年間の学費 約${Math.round(school.annualCost / 10000)}万円（${school.costYear}）`, school.internalRate !== null && `内部進学 約${school.internalRate}%`, school.capacity && `募集: ${school.capacity}`]
          .filter(Boolean)
          .join(" / ")}
      </div>
      {school.exams.length > 0 && <div>考査: {school.exams.join("・")}</div>}
      {(school.mapUrl || school.sourceUrl) && (
        <div className="mt-1 d-flex gap-3">
          {school.mapUrl && (
            <a href={school.mapUrl} target="_blank" rel="noreferrer">
              Googleマップ
            </a>
          )}
          {school.sourceUrl && (
            <a href={school.sourceUrl} target="_blank" rel="noreferrer">
              出典を見る
            </a>
          )}
        </div>
      )}
      {school.emblem && (
        <div className="text-muted mt-1">
          校章の出典: <a href={school.emblem.pageUrl} target="_blank" rel="noreferrer">{school.emblem.credit}</a>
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
          <span className="d-block fw-bold text-truncate">{school.name}</span>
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
          {schools.map((s) => (
            <SchoolRow key={s.id} school={s} open={openId === s.id} onToggle={() => setOpenId(openId === s.id ? null : s.id)} />
          ))}
        </>
      )}
    </main>
  );
}
