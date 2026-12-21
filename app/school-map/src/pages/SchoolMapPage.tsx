import { useEffect, useState } from "react";
import SchoolMap, { type HomeStation, type MapSchool } from "./SchoolMap.tsx";
import { API_BASE_URL } from "../components/apiBase.ts";

// 学校の地図の画面（examination#1020）。データは、bot-stackの GET /school-map（短期トークンで認証）
const SCHOOL_MAP_API_URL = `${API_BASE_URL}/school-map`;

interface MapData {
  home: HomeStation | null;
  schools: MapSchool[];
  mapsApiKey: string | null;
  resultAt: string | null;
}

// 自宅側の最寄駅。形が合わなければ、null（地図に出さない）
function toHome(value: unknown): HomeStation | null {
  const v = value as Partial<HomeStation> | null;
  return v && typeof v.station === "string" && Number.isFinite(v.lat) && Number.isFinite(v.lng) ? { station: v.station, lat: v.lat as number, lng: v.lng as number } : null;
}

async function issueVoiceToken(): Promise<string> {
  const res = await fetch("/_voice-token", { method: "POST" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `トークンの発行に失敗しました（${res.status}）`);
  return data.token;
}

// 候補の一覧を、家族ごとに保存する（POST /school-selection。条件・最寄駅と同じ保存先。examination#1348）
async function saveCandidates(ids: string[]): Promise<void> {
  const token = await issueVoiceToken();
  const res = await fetch(`${API_BASE_URL}/school-selection`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ candidates: ids }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `候補の保存に失敗しました（${res.status}）`);
  }
}

async function fetchMapData(): Promise<MapData> {
  const token = await issueVoiceToken();
  const res = await fetch(SCHOOL_MAP_API_URL, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `学校の地図の取得に失敗しました（${res.status}）`);
  return { home: toHome(data.home), schools: Array.isArray(data.schools) ? data.schools : [], mapsApiKey: typeof data.mapsApiKey === "string" ? data.mapsApiKey : null, resultAt: data.resultAt ?? null };
}

export default function SchoolMapPage() {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [data, setData] = useState<MapData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchMapData()
      .then((loaded) => {
        if (cancelled) return;
        setData(loaded);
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
    <main className="container py-4" style={{ maxWidth: "42rem" }}>
      <h1 className="h3 fw-bold">学校の地図</h1>
      <p className="mt-2 text-muted small">
        学校の位置を、地図で見られます。前回の結果の上位3校は、順位つきの色で出ます。マーカーをタップすると、概要が出ます。一覧は<a href="/education/school-list/">学校情報一覧</a>、条件に合う学校は
        <a href="/education/school-results/">おすすめの学校</a>で見られます。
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
      {status === "loaded" && data && <SchoolMap schools={data.schools} mapsApiKey={data.mapsApiKey} home={data.home} onSaveCandidates={saveCandidates} />}
    </main>
  );
}
