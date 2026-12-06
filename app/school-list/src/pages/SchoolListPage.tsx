import { useEffect, useState } from "react";

// 学校情報の一覧画面（examination#973）。登録済みの学校を、絞り込みなしで一覧する。
// データは、bot-stackの GET /schools（短期トークンで認証）
const SCHOOLS_API_URL = "https://0yqos9utye.execute-api.us-east-1.amazonaws.com/schools";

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
  mapUrl: string | null;
  sourceUrl: string | null;
}

async function issueVoiceToken(): Promise<string> {
  const res = await fetch("/_voice-token", { method: "POST" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `トークンの発行に失敗しました（${res.status}）`);
  return data.token;
}

async function fetchSchools(): Promise<SchoolItem[]> {
  const token = await issueVoiceToken();
  const res = await fetch(SCHOOLS_API_URL, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `学校情報の取得に失敗しました（${res.status}）`);
  return Array.isArray(data.schools) ? data.schools : [];
}

function stationLabel(st: Station): string {
  const line = st.line ? `（${st.line}）` : "";
  const detail = st.walkMinutes === null || st.walkMinutes === undefined ? st.note || "" : `徒歩約${st.walkMinutes}分`;
  return `${st.station}駅${line} ${detail}`.trim();
}

function basicLabel(school: SchoolItem): string {
  return [school.establishment, school.coeducation, school.religion].filter(Boolean).join("・");
}

function SchoolCard({ school }: { school: SchoolItem }) {
  return (
    <div className="card mb-3">
      <div className="card-body py-2">
        <div className="fw-bold">{school.name}</div>
        <div className="small text-muted">{[school.area, basicLabel(school)].filter(Boolean).join(" / ")}</div>
        {school.summary && <div className="small mt-1">{school.summary}</div>}
        {school.stations.length > 0 && <div className="small mt-1">最寄駅: {school.stations.map(stationLabel).join(" / ")}</div>}
        <div className="small">
          {[school.schoolBus && "スクールバスあり", school.lunch && `昼食: ${school.lunch}`, typeof school.annualCost === "number" && `年間の学費 約${Math.round(school.annualCost / 10000)}万円（${school.costYear}）`, school.internalRate !== null && `内部進学 約${school.internalRate}%`, school.capacity && `募集: ${school.capacity}`]
            .filter(Boolean)
            .join(" / ")}
        </div>
        {school.exams.length > 0 && <div className="small">考査: {school.exams.join("・")}</div>}
        {(school.mapUrl || school.sourceUrl) && (
          <div className="small mt-1 d-flex gap-3">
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
      </div>
    </div>
  );
}

export default function SchoolListPage() {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchSchools()
      .then((list) => {
        if (cancelled) return;
        setSchools(list);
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
        登録済みの学校の、基本情報です。条件に合う学校は<a href="/education/school-results/">おすすめの学校</a>で見られます。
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
          <p className="small text-muted">{schools.length}校</p>
          {schools.map((s) => (
            <SchoolCard key={s.id} school={s} />
          ))}
        </>
      )}
    </main>
  );
}
