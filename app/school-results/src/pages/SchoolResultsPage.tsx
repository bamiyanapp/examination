import { useCallback, useEffect, useRef, useState } from "react";
import SchoolResults, { type SchoolResult } from "./SchoolResults.tsx";
import PartnerSummary from "./PartnerSummary.tsx";
import FreeQuestion from "./FreeQuestion.tsx";
import type { Partner } from "../lib/partner.ts";
import { API_BASE_URL } from "../components/apiBase.ts";

// 「おすすめの学校」の画面（examination#958）。LINE botの「結果」と、この画面のボタンで、保存された履歴を見る。
// データは、bot-stackの /school-selection（履歴は results）と /school-selection/recommend（今の条件で、おすすめを出して保存）
const SCHOOL_SELECTION_API_URL = `${API_BASE_URL}/school-selection`;

async function issueVoiceToken(): Promise<string> {
  const res = await fetch("/_voice-token", { method: "POST" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `トークンの発行に失敗しました（${res.status}）`);
  return data.token;
}

async function request(token: string, path: string, init?: RequestInit): Promise<{ results?: SchoolResult[]; partners?: Partner[]; self?: Partner | null; message?: string }> {
  const res = await fetch(`${SCHOOL_SELECTION_API_URL}${path}`, { ...init, headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${token}` } });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `おすすめの学校の処理に失敗しました（${res.status}）`);
  return data;
}

export default function SchoolResultsPage() {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [results, setResults] = useState<SchoolResult[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [mine, setMine] = useState<Partner | null>(null);
  const [error, setError] = useState("");
  const [isRecommending, setIsRecommending] = useState(false);
  const [recommendError, setRecommendError] = useState("");
  const tokenRef = useRef<string | null>(null);

  const getToken = useCallback(async () => {
    tokenRef.current = tokenRef.current || (await issueVoiceToken());
    return tokenRef.current;
  }, []);

  useEffect(() => {
    let cancelled = false;
    getToken()
      .then((token) => request(token, ""))
      .then((data) => {
        if (cancelled) return;
        setResults(Array.isArray(data.results) ? data.results : []);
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
  }, [getToken]);

  // パートナーの要約は、補足の表示。取れなくても、自分の結果の表示は、妨げない
  useEffect(() => {
    if (status !== "loaded") return;
    let cancelled = false;
    getToken()
      .then((token) => request(token, "/family"))
      .then((data) => {
        if (cancelled) return;
        setPartners(Array.isArray(data.partners) ? data.partners : []);
        setMine(data.self ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status, getToken]);

  // 保存済みの条件で、おすすめを出して保存する。結果は、応答をそのまま画面へ出す
  async function handleRecommend() {
    setIsRecommending(true);
    setRecommendError("");
    try {
      const data = await request(await getToken(), "/recommend", { method: "POST" });
      setResults(Array.isArray(data.results) ? data.results : []);
    } catch (e) {
      setRecommendError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsRecommending(false);
    }
  }

  // 結果カードの反応ボタン（examination#1170）。LINEと同じ処理で、傾向を更新する。案内の文を返し、結果を読み直す
  async function handleReact(schoolId: string, value: string): Promise<string> {
    const token = await getToken();
    const data = await request(token, "/reaction", { method: "POST", body: JSON.stringify({ schoolId, value }), headers: { "Content-Type": "application/json" } });
    try {
      const fresh = await request(token, "");
      setResults(Array.isArray(fresh.results) ? fresh.results : []);
    } catch {
      // 読み直しに失敗しても、反応の保存は済んでいる
    }
    return data.message ?? "";
  }

  return (
    <main className="container py-5" style={{ maxWidth: "42rem" }}>
      <h1 className="h3 fw-bold">おすすめの学校</h1>
      <p className="mt-2 text-muted">
        条件に合う上位3校を、点数と内訳つきで見られます。LINE botで「学校選び」→「結果」と送った分も、ここに残ります（直近5回）。条件は、
        <a href="/settings/school-conditions/">小学校選びの条件</a>で変えられます。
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
      {status === "loaded" && <SchoolResults results={results} onRecommend={handleRecommend} isRecommending={isRecommending} error={recommendError} onReact={handleReact} />}
      {status === "loaded" && <PartnerSummary partners={partners} mine={mine} />}
      {status === "loaded" && <FreeQuestion getToken={getToken} />}
    </main>
  );
}
