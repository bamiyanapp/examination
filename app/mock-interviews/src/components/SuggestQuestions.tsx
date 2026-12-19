import { useState } from "react";
import { API_BASE_URL } from "./apiBase.ts";

// 模擬面接記録から、次の想定問答の案をAIで作り、確認・編集してから登録する（examination#645）。
// 案は自動では登録しない。「想定問答に登録」を押したものだけを、想定問答へ登録する
const SUGGEST_API_URL = `${API_BASE_URL}/mock-interviews/suggest-questions`;
const INTERVIEW_QUESTIONS_API_URL = `${API_BASE_URL}/interview-questions`;

interface Suggestion {
  key: number;
  targetPerson: string;
  question: string;
  answer: string;
  state: "idle" | "registering" | "registered";
  error: string;
}

async function postJson(url: string, token: string, body: unknown, failureMessage: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `${failureMessage}（${res.status}）`);
  }
  return data;
}

interface Props {
  sessionId: string;
  // 短期トークンを返す。呼び出し側が、ページを開いたときのトークンを使い回す
  getToken: () => Promise<string>;
}

export default function SuggestQuestions({ sessionId, getToken }: Props) {
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  async function generate() {
    setStatus("loading");
    setErrorMessage("");
    try {
      const token = await getToken();
      const data = await postJson(SUGGEST_API_URL, token, { sessionId }, "想定問答の案の生成に失敗しました");
      const items = (data.suggestions || []) as { targetPerson: string; question: string; answer: string }[];
      setSuggestions(items.map((s, i) => ({ ...s, key: i, state: "idle", error: "" })));
      setStatus("done");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
      setStatus("idle");
    }
  }

  function update(key: number, patch: Partial<Suggestion>) {
    setSuggestions((current) => current.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  }

  async function register(s: Suggestion) {
    update(s.key, { state: "registering", error: "" });
    try {
      const token = await getToken();
      await postJson(
        INTERVIEW_QUESTIONS_API_URL,
        token,
        { targetPerson: s.targetPerson, question: s.question, answer: s.answer },
        "想定問答の登録に失敗しました"
      );
      update(s.key, { state: "registered" });
    } catch (error) {
      update(s.key, { state: "idle", error: error instanceof Error ? error.message : String(error) });
    }
  }

  return (
    <div className="mt-3 border-top pt-3">
      <button type="button" className="btn btn-outline-primary btn-sm" onClick={generate} disabled={status === "loading"}>
        {status === "loading" ? "案を作っています..." : "次の想定問答の案を作る"}
      </button>
      {errorMessage && (
        <div role="alert" className="alert alert-danger mt-2 mb-0">
          {errorMessage}
        </div>
      )}
      {status === "done" && suggestions.length === 0 && (
        <p className="mt-2 mb-0 small text-muted">新しい案は出ませんでした。登録済みの質問で足りているか、振り返りの情報が少ない可能性があります。</p>
      )}
      {suggestions.length > 0 && (
        <div className="mt-3 d-flex flex-column gap-3">
          <p className="small text-muted mb-0">
            AIが作った案です。内容を確認して、必要なら直してから、登録してください。登録するまで、保存されません。
          </p>
          {suggestions.map((s) => (
            <div className="border rounded p-2" key={s.key}>
              {s.state === "registered" ? (
                <output className="d-block text-success">登録しました: {s.question}</output>
              ) : (
                <>
                  <label className="form-label small fw-semibold mb-1" htmlFor={`q-${sessionId}-${s.key}`}>
                    質問
                  </label>
                  <textarea
                    id={`q-${sessionId}-${s.key}`}
                    className="form-control form-control-sm"
                    rows={2}
                    value={s.question}
                    onChange={(e) => update(s.key, { question: e.target.value })}
                  />
                  <label className="form-label small fw-semibold mb-1 mt-2" htmlFor={`a-${sessionId}-${s.key}`}>
                    回答
                  </label>
                  <textarea
                    id={`a-${sessionId}-${s.key}`}
                    className="form-control form-control-sm"
                    rows={3}
                    value={s.answer}
                    placeholder="回答を入力してください"
                    onChange={(e) => update(s.key, { answer: e.target.value })}
                  />
                  {s.error && (
                    <div role="alert" className="alert alert-danger mt-2 mb-0 py-1 small">
                      {s.error}
                    </div>
                  )}
                  <div className="d-flex gap-2 mt-2">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={s.state === "registering" || !s.question.trim() || !s.answer.trim()}
                      onClick={() => register(s)}
                    >
                      {s.state === "registering" ? "登録しています..." : "想定問答に登録"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      disabled={s.state === "registering"}
                      onClick={() => setSuggestions((current) => current.filter((x) => x.key !== s.key))}
                    >
                      登録しない
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
