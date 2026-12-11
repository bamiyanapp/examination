import { useState } from "react";
import { API_BASE_URL } from "../components/apiBase.ts";

// 学校・受験についての、自由な質問（examination#1177。#1017 の段階3）。
// サーバー（POST /free-question）が、学校データを根拠に答える。直近の往復（最大3往復）を、画面が持ち、次の質問と一緒に送る
const FREE_QUESTION_API_URL = `${API_BASE_URL}/free-question`;
const MAX_INPUT_CHARS = 400;

interface Turn {
  q: string;
  a: string;
}

export default function FreeQuestion({ getToken }: { getToken: () => Promise<string> }) {
  const [text, setText] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [lastAnswer, setLastAnswer] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const token = await getToken();
      const res = await fetch(FREE_QUESTION_API_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ text: question, history }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `質問の処理に失敗しました（${res.status}）`);
      if (data.ok) {
        setHistory(data.history);
        setLastAnswer(data.answer);
        setText("");
      } else {
        // 上限・AIのエラー。履歴は変わらない。質問の文は、残す
        setNotice(data.answer);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "質問の処理に失敗しました。もう一度お試しください。");
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setHistory([]);
    setLastAnswer(null);
    setNotice(null);
    setError(null);
  }

  return (
    <section className="mt-5" aria-labelledby="free-question-title">
      <h2 id="free-question-title" className="h5 fw-bold">
        💬 学校について質問する
      </h2>
      <p className="small text-muted">
        学校のデータ（出典つき）を根拠に答えます。データに無いことは、一般的な話として答え、公式での確認を案内します。直近の3往復までは、続けて質問できます。
      </p>
      {history.length > 0 && (
        <ul className="list-unstyled small mb-3">
          {history.map((turn, i) => (
            <li key={`${i}-${turn.q}`} className="mb-3">
              <div className="fw-bold">🙋 {turn.q}</div>
              <div style={{ whiteSpace: "pre-wrap" }}>💡 {i === history.length - 1 && lastAnswer ? lastAnswer : turn.a}</div>
            </li>
          ))}
        </ul>
      )}
      <label htmlFor="free-question-input" className="form-label small">
        質問（{MAX_INPUT_CHARS}字まで）
      </label>
      <textarea
        id="free-question-input"
        className="form-control"
        rows={3}
        maxLength={MAX_INPUT_CHARS}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        placeholder="例: 成城学園初等学校の、内部進学の様子は？"
      />
      {notice && (
        <output className="alert alert-warning small mt-2 mb-0 d-block">
          {notice}
        </output>
      )}
      {error && (
        <div role="alert" className="alert alert-danger small mt-2 mb-0">
          {error}
        </div>
      )}
      <div className="d-flex gap-2 mt-2">
        <button type="button" className="btn btn-primary" disabled={busy || !text.trim()} onClick={ask}>
          {busy ? "考えています…" : "質問する"}
        </button>
        {history.length > 0 && (
          <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={clear}>
            会話を消す
          </button>
        )}
      </div>
    </section>
  );
}
