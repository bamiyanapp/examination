import { useEffect, useState } from "react";
import { API_BASE_URL } from "../components/apiBase.ts";
import DiagnosisAnswer from "./DiagnosisAnswer.tsx";

// 価値観診断の結果（examination#1120・#942の段階5a）。読み取り専用。
// LINE botの診断と同じ /school-selection API の values.diagnosis を読む。自分の回答だけを出す（#1024）。
// 回答は、LINEの「診断」で行う（画面からの回答は、段階5b）
const SCHOOL_SELECTION_API_URL = `${API_BASE_URL}/school-selection`;

// 領域（10領域）の表示名。サーバー側（valuesQuestions.js）と、同じ並び・同じ名前にする
const CATEGORIES = [
  { key: "stem", label: "STEM・探究教育", emoji: "🔬" },
  { key: "english", label: "英語・国際教育", emoji: "🌏" },
  { key: "academics", label: "学力・進学実績", emoji: "📚" },
  { key: "arts", label: "芸術・表現教育", emoji: "🎨" },
  { key: "nature", label: "自然・体験教育", emoji: "🌳" },
  { key: "social", label: "社会性・協働教育", emoji: "🤝" },
  { key: "autonomy", label: "自主性・主体性", emoji: "🧭" },
  { key: "discipline", label: "規律・礼儀・人間教育", emoji: "🙇" },
  { key: "sports", label: "体育・身体能力", emoji: "🏃" },
  { key: "safety", label: "心理的安全性・個性尊重", emoji: "🛟" },
] as const;

// 重視度の言葉と閾値は、サーバー側（valuesBot.js の STRONG・WEAK）と揃える
const STRONG = 65;
const WEAK = 35;
const MUST_AT = 80;
const AVOID_AT = 25;

type Confidence = "high" | "mid" | "low";
interface Profile {
  importance: Record<string, number | null>;
  confidence: Record<string, Confidence>;
  answered?: number;
  reacted?: number;
}
type Level = "must" | "want" | "avoid";
interface Diagnosis {
  childNote?: string | null;
  profile?: Profile;
  levels?: Record<string, Level>;
}

function levelWord(value: number): string {
  if (value >= STRONG) return "強い";
  return value <= WEAK ? "弱い" : "ふつう";
}

// サーバー側の proposeMustAvoid と同じ。確信度が「高」の領域だけを、Must・Avoidの候補にする
function proposeMustAvoid(profile: Profile): { must: string[]; avoid: string[] } {
  const must: string[] = [];
  const avoid: string[] = [];
  for (const { key } of CATEGORIES) {
    const value = profile.importance[key];
    if (profile.confidence[key] !== "high" || value === null || value === undefined) continue;
    if (value >= MUST_AT) must.push(key);
    if (value <= AVOID_AT) avoid.push(key);
  }
  return { must, avoid };
}

const labelOf = (key: string) => CATEGORIES.find((c) => c.key === key)?.label ?? key;

const LEVEL_OPTIONS: { value: "" | Level; label: string; strict: boolean }[] = [
  { value: "", label: "指定しない", strict: false },
  { value: "must", label: "Must（必ず）", strict: true },
  { value: "want", label: "Want（できれば）", strict: false },
  { value: "avoid", label: "Avoid（避けたい）", strict: true },
];

// 領域ごとの、Must・Want・Avoidの選択。Must・Avoidは、確信度が高い領域だけ（サーバー側でも守る）
function Rows({ profile, levels, disabled, onLevel }: { profile: Profile; levels: Record<string, Level>; disabled: boolean; onLevel: (key: string, level: "" | Level) => void }) {
  return (
    <ul className="list-group mb-3">
      {CATEGORIES.map(({ key, label, emoji }) => {
        const value = profile.importance[key];
        const known = value !== null && value !== undefined;
        return (
          <li key={key} className="list-group-item d-flex justify-content-between align-items-center">
            <span>
              {emoji} {label}
            </span>
            <span className="d-flex align-items-center gap-2">
              {known ? (
                <span>
                  <strong>{levelWord(value)}</strong>
                  {profile.confidence[key] === "high" ? "" : <span className="text-muted small">（仮）</span>}
                </span>
              ) : (
                <span className="text-muted">未確認</span>
              )}
              <select className="form-select form-select-sm w-auto" aria-label={`${label}の扱い`} value={levels[key] ?? ""} disabled={disabled} onChange={(e) => onLevel(key, e.target.value as "" | Level)}>
                {LEVEL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value} disabled={option.strict && profile.confidence[key] !== "high" && levels[key] !== option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Summary({ profile }: { profile: Profile }) {
  const strong = CATEGORIES.filter(({ key }) => (profile.importance[key] ?? 0) >= STRONG).map((c) => c.label);
  const { must, avoid } = proposeMustAvoid(profile);
  return (
    <>
      <p className="mb-1">
        <strong>🎯 希望する学校像:</strong> {strong.length > 0 ? strong.join("・") : "まだ、はっきりした傾向はありません"}
      </p>
      <p className="mb-1">
        <strong>⭐ Mustの提案:</strong> {must.length > 0 ? must.map(labelOf).join("・") : "なし"}
      </p>
      <p className="mb-3">
        <strong>🚫 Avoidの提案:</strong> {avoid.length > 0 ? avoid.map(labelOf).join("・") : "なし"}
      </p>
    </>
  );
}

const MAX_NOTE_LENGTH = 300;

// 子どもの様子（最近夢中になっていること・好きなこと）の入力。空にして保存すると、消える
function ChildNote({ saved, disabled, onSave }: { saved: string; disabled: boolean; onSave: (note: string) => void }) {
  const [text, setText] = useState(saved);
  const changed = text.trim() !== saved;
  return (
    <div className="mb-3">
      <label htmlFor="child-note" className="form-label fw-bold">
        👶 子どもの様子
      </label>
      <textarea id="child-note" className="form-control" rows={2} maxLength={MAX_NOTE_LENGTH} value={text} disabled={disabled} placeholder="最近夢中になっていること・好きなこと（例: 電車が大好き）" onChange={(e) => setText(e.target.value)} />
      <div className="d-flex justify-content-between align-items-center mt-1">
        <span className="text-muted small">
          {text.length}/{MAX_NOTE_LENGTH}文字。診断の質問の参考にします
        </span>
        <button type="button" className="btn btn-sm btn-outline-primary" disabled={disabled || !changed} onClick={() => onSave(text.trim())}>
          保存
        </button>
      </div>
    </div>
  );
}

export default function ValuesDiagnosisSection({ getToken }: { getToken: () => Promise<string> }) {
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; message: string } | { status: "ready"; diagnosis: Diagnosis | null }>({ status: "loading" });

  // 診断に答えたあと、結果を読み直す
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // 診断の保存（領域ごとの扱い・子どもの様子）。保存したら、結果を読み直す
  async function saveDiagnosis(body: Record<string, unknown>) {
    setSaving(true);
    setSaveError(null);
    try {
      const token = await getToken();
      const res = await fetch(`${SCHOOL_SELECTION_API_URL}/diagnosis`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `保存に失敗しました（${res.status}）`);
      setReloadKey((n) => n + 1);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    getToken()
      .then((token) => fetch(SCHOOL_SELECTION_API_URL, { headers: { Authorization: `Bearer ${token}` } }))
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `取得に失敗しました（${res.status}）`);
        if (!cancelled) setState({ status: "ready", diagnosis: data?.values?.diagnosis ?? null });
      })
      .catch((error: Error) => {
        if (!cancelled) setState({ status: "error", message: error.message });
      });
    return () => {
      cancelled = true;
    };
  }, [getToken, reloadKey]);

  // 領域ごとのMust・Want・Avoidを保存する（全領域の扱いを、まとめて送る）
  function changeLevel(current: Record<string, Level>, key: string, level: "" | Level) {
    const next = { ...current };
    if (level === "") delete next[key];
    else next[key] = level;
    return saveDiagnosis({ kind: "levels", levels: next });
  }

  return (
    <section className="mt-5" aria-labelledby="values-diagnosis-heading">
      <h2 id="values-diagnosis-heading" className="h5 fw-bold">
        🧭 価値観診断
      </h2>
      {state.status === "loading" && <p className="text-muted">読み込み中…</p>}
      {state.status === "error" && (
        <p className="text-danger" role="alert">
          {state.message}
        </p>
      )}
      {state.status === "ready" && !state.diagnosis?.profile && <p className="text-muted">まだ診断していません。ここから、または、LINEで「診断」と送って、始められます。</p>}
      {state.status === "ready" && <ChildNote key={state.diagnosis?.childNote ?? ""} saved={state.diagnosis?.childNote ?? ""} disabled={saving} onSave={(note) => saveDiagnosis({ kind: "childNote", value: note === "" ? null : note })} />}
      {state.status === "ready" && <DiagnosisAnswer getToken={getToken} hasDiagnosis={Boolean(state.diagnosis?.profile)} onChanged={() => setReloadKey((n) => n + 1)} />}
      {state.status === "ready" && state.diagnosis?.profile && (
        <>
          <Summary profile={state.diagnosis.profile} />
          <Rows profile={state.diagnosis.profile} levels={state.diagnosis.levels ?? {}} disabled={saving} onLevel={(key, level) => changeLevel(state.diagnosis?.levels ?? {}, key, level)} />
          {saveError && (
            <p className="text-danger" role="alert">
              {saveError}
            </p>
          )}
          <p className="text-muted small mb-0">（仮）は、確信が弱い項目です。続きは、ここか、LINEの「診断」で行えます。回答は、あなた自身のものだけを表示しています。</p>
        </>
      )}
    </section>
  );
}
