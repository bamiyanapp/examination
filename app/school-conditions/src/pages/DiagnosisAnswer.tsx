import { useState } from "react";
import { API_BASE_URL } from "../components/apiBase.ts";

// アプリから、価値観診断に答える（examination#1158。#942 の段階5c）。
// サーバー側（GET・POST /school-selection/diagnosis。examination#1155）が、次の質問を決める。LINEの診断と同じ規則・同じ保存先
const DIAGNOSIS_API_URL = `${API_BASE_URL}/school-selection/diagnosis`;

interface Option {
  id: string;
  label: string;
}
interface Progress {
  answered: number;
  reacted: number;
}
type Step =
  | { kind: "scenario"; scenario: { id: string; prompt: string; options: Option[]; rephrase: boolean }; progress: Progress }
  | { kind: "card"; card: { id: string; title: string; text: string }; progress: Progress }
  | { kind: "done"; progress: Progress };

// 学校像カードへの反応（サーバー側の値: love・maybe・no・unknown）
const REACTIONS: { value: string; label: string }[] = [
  { value: "love", label: "◎ いい" },
  { value: "maybe", label: "△ まあまあ" },
  { value: "no", label: "× 違う" },
  { value: "unknown", label: "? わからない" },
];

async function call(token: string, init?: RequestInit): Promise<Step> {
  const res = await fetch(DIAGNOSIS_API_URL, {
    ...init,
    headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${token}`, ...(init?.body ? { "Content-Type": "application/json" } : {}) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `診断の処理に失敗しました（${res.status}）`);
  return data as Step;
}

export default function DiagnosisAnswer({ getToken, hasDiagnosis, onChanged }: { getToken: () => Promise<string>; hasDiagnosis: boolean; onChanged: () => void }) {
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: (token: string) => Promise<Step>) {
    setBusy(true);
    setError(null);
    try {
      const next = await action(await getToken());
      setStep(next);
      if (next.kind === "done") onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const start = () => run((token) => call(token));
  const answer = (body: Record<string, unknown>) => run((token) => call(token, { method: "POST", body: JSON.stringify(body) }));
  const stop = () => {
    setStep(null);
    onChanged();
  };

  return (
    <div className="my-3">
      {error && (
        <p className="text-danger" role="alert">
          {error}
        </p>
      )}
      {step === null && (
        <button type="button" className="btn btn-primary" onClick={start} disabled={busy}>
          {hasDiagnosis ? "診断の続きに答える" : "診断を始める"}
        </button>
      )}
      {step?.kind === "scenario" && (
        <div className="card">
          <div className="card-body">
            <p className="text-muted small mb-1">{step.scenario.rephrase ? "場面を変えて、もう一度" : `質問 ${step.progress.answered + 1}`}</p>
            <p className="fw-bold">{step.scenario.prompt}</p>
            <div className="d-grid gap-2">
              {step.scenario.options.map((option) => (
                <button key={option.id} type="button" className="btn btn-outline-primary text-start" disabled={busy} onClick={() => answer({ kind: "scenario", id: step.scenario.id, value: option.id, rephrase: step.scenario.rephrase })}>
                  {option.label}
                </button>
              ))}
              <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={() => answer({ kind: "scenario", id: step.scenario.id, value: "both", rephrase: step.scenario.rephrase })}>
                どれも同じくらい
              </button>
              <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={() => answer({ kind: "scenario", id: step.scenario.id, value: "unknown", rephrase: step.scenario.rephrase })}>
                わからない
              </button>
            </div>
            <button type="button" className="btn btn-link mt-2 p-0" onClick={stop}>
              ここまでで、やめる（続きから再開できます）
            </button>
          </div>
        </div>
      )}
      {step?.kind === "card" && (
        <div className="card">
          <div className="card-body">
            <p className="text-muted small mb-1">こんな学校は、どうですか？</p>
            <p className="fw-bold mb-1">{step.card.title}</p>
            <p>{step.card.text}</p>
            <div className="d-grid gap-2">
              {REACTIONS.map((reaction) => (
                <button key={reaction.value} type="button" className="btn btn-outline-primary" disabled={busy} onClick={() => answer({ kind: "card", id: step.card.id, value: reaction.value })}>
                  {reaction.label}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-link mt-2 p-0" onClick={stop}>
              ここまでで、やめる（続きから再開できます）
            </button>
          </div>
        </div>
      )}
      {step?.kind === "done" && (
        <div className="alert alert-success" aria-live="polite">
          診断が、ひと通り終わりました。結果は、下に反映しました。
          <button type="button" className="btn btn-link p-0 ms-2" onClick={() => setStep(null)}>
            閉じる
          </button>
        </div>
      )}
    </div>
  );
}
