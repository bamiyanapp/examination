import { useCallback, useEffect, useState } from "react";
import { API_BASE_URL } from "../components/apiBase.ts";

// ユーザーの入出力の履歴（examination#930）。管理者だけが、全量を見られる。
// 管理者でないアカウントには、API（403）が拒否するため、欄そのものを出さない。1日分ずつ、さかのぼれる
const IO_LOG_API_URL = `${API_BASE_URL}/io-log`;

interface Entry {
  at: string;
  account: string;
  channel: string;
  input: string;
  output: string;
}
interface Page {
  date: string;
  items: Entry[];
  nextCursor: string | null;
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const CHANNEL_LABEL: Record<string, string> = { line: "LINE", voice: "音声" };

const toJstDate = (date: Date) => new Date(date.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);

function shiftDate(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Date(date.getTime() + JST_OFFSET_MS).toISOString().slice(11, 19);
}

async function issueToken(): Promise<string> {
  const res = await fetch("/_voice-token", { method: "POST" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `トークンの発行に失敗しました（${res.status}）`);
  return data.token;
}

export default function IoLogSection() {
  const [status, setStatus] = useState<"loading" | "forbidden" | "ok" | "error">("loading");
  const [today] = useState(() => toJstDate(new Date()));
  const [date, setDate] = useState(today);
  const [items, setItems] = useState<Entry[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (targetDate: string, cursor: string | null) => {
    const token = await issueToken();
    const query = new URLSearchParams({ date: targetDate, ...(cursor ? { cursor } : {}) });
    const res = await fetch(`${IO_LOG_API_URL}?${query}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 403) return null;
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `履歴の取得に失敗しました（${res.status}）`);
    return data as Page;
  }, []);

  useEffect(() => {
    let cancelled = false;
    load(date, null)
      .then((page) => {
        if (cancelled) return;
        if (!page) return setStatus("forbidden");
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setError("");
        setStatus("ok");
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [date, load]);

  async function handleMore() {
    if (!nextCursor) return;
    setIsLoadingMore(true);
    try {
      const page = await load(date, nextCursor);
      if (page) {
        setItems((prev) => [...prev, ...page.items]);
        setNextCursor(page.nextCursor);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsLoadingMore(false);
    }
  }

  if (status === "forbidden") return null;

  return (
    <section className="mt-5" aria-labelledby="io-log-heading">
      <h2 id="io-log-heading" className="h5 fw-bold">
        入出力履歴（管理者のみ）
      </h2>
      <p className="small text-muted">LINE botと音声面接練習の、利用者の入力と出力です。1日分ずつ、新しい順に表示します。</p>
      <div className="d-flex align-items-center gap-2 mb-3">
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setDate(shiftDate(date, -1))}>
          前の日
        </button>
        <input type="date" aria-label="履歴の日付" className="form-control form-control-sm w-auto" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button type="button" className="btn btn-outline-secondary btn-sm" disabled={date >= today} onClick={() => setDate(shiftDate(date, 1))}>
          次の日
        </button>
      </div>
      {status === "loading" && <p className="small text-muted">読み込み中...</p>}
      {error && (
        <div role="alert" className="alert alert-danger">
          {error}
        </div>
      )}
      {status === "ok" && items.length === 0 && <p className="small text-muted">この日の履歴は、ありません。</p>}
      <ul className="list-unstyled d-flex flex-column gap-2">
        {items.map((item, i) => (
          <li key={`${item.at}-${i}`} className="card">
            <div className="card-body py-2 small">
              <div className="text-muted">
                {formatTime(item.at)}・{item.account}・<span className="badge text-bg-secondary">{CHANNEL_LABEL[item.channel] ?? item.channel}</span>
              </div>
              <div className="mt-1" style={{ whiteSpace: "pre-wrap" }}>
                <strong>入力</strong>: {item.input}
              </div>
              <div className="mt-1" style={{ whiteSpace: "pre-wrap" }}>
                <strong>出力</strong>: {item.output}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {nextCursor && (
        <button type="button" className="btn btn-outline-primary btn-sm" disabled={isLoadingMore} onClick={handleMore}>
          続きを読む
        </button>
      )}
    </section>
  );
}
