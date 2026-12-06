import { useEffect, useState, type FormEvent } from "react";
import SchoolResults, { type SchoolResult } from "./SchoolResults.tsx";

// 小学校選びサポート（examination#825・#836）の、最寄駅・子どもの性別・条件の編集欄。
// LINE botと同じ /school-selection API を読み書きする（保存先は1つ。二重管理にしない）
const SCHOOL_SELECTION_API_URL = "https://0yqos9utye.execute-api.us-east-1.amazonaws.com/school-selection";

type Kind = "off" | "must" | "want";
type Params = Record<string, unknown>;
interface Condition {
  key: string;
  kind: "must" | "want";
  weight?: number;
  params?: Params;
}
interface Selection {
  nearestStation?: string;
  gender?: string | null;
  conditions?: Condition[];
  results?: SchoolResult[];
  updatedAt?: string;
}
interface Draft {
  kind: Kind;
  weight: number;
  params: Params;
}

type Editor = { type: "minutes" } | { type: "bool" } | { type: "options"; options: string[] } | { type: "percent" };

const DEFAULT_WEIGHT = 3;
const DEFAULT_MINUTES = 45;
const DEFAULT_PERCENT = 50;

const CONDITION_DEFS: { key: string; label: string; editor: Editor }[] = [
  { key: "commuteTime", label: "通学時間", editor: { type: "minutes" } },
  { key: "schoolBus", label: "スクールバス", editor: { type: "bool" } },
  { key: "establishment", label: "設置形態", editor: { type: "options", options: ["国立", "私立", "公立"] } },
  { key: "coeducation", label: "共学・別学", editor: { type: "options", options: ["共学", "男子校", "女子校"] } },
  { key: "religion", label: "宗教", editor: { type: "options", options: ["なし", "カトリック", "プロテスタント", "仏教"] } },
  {
    key: "philosophyTags",
    label: "教育理念",
    editor: {
      type: "options",
      options: [
        "個性尊重",
        "自然・体験",
        "探究・科学",
        "表現・芸術",
        "情操・心の教育",
        "少人数",
        "国際・語学",
        "宗教教育",
        "規律・礼儀",
        "自主・自立",
      ],
    },
  },
  { key: "internalRate", label: "内部進学", editor: { type: "percent" } },
  { key: "juniorHighExamSupport", label: "中学受験サポート", editor: { type: "bool" } },
  {
    key: "examsExclude",
    label: "避けたい考査",
    editor: { type: "options", options: ["面接", "ペーパー", "知能テスト", "行動観察", "運動", "絵画・制作", "口頭試問"] },
  },
  { key: "parentInterview", label: "親子（保護者）面接", editor: { type: "bool" } },
];

function defaultParams(editor: Editor): Params {
  if (editor.type === "minutes") return { maxMinutes: DEFAULT_MINUTES };
  if (editor.type === "percent") return { minPercent: DEFAULT_PERCENT };
  if (editor.type === "bool") return { wanted: true };
  return {};
}

function toDrafts(conditions: Condition[] = []): Record<string, Draft> {
  const drafts: Record<string, Draft> = {};
  for (const def of CONDITION_DEFS) {
    const found = conditions.find((c) => c.key === def.key);
    drafts[def.key] = found
      ? { kind: found.kind, weight: found.weight ?? DEFAULT_WEIGHT, params: { ...defaultParams(def.editor), ...found.params } }
      : { kind: "off", weight: DEFAULT_WEIGHT, params: defaultParams(def.editor) };
  }
  return drafts;
}

// 画面の状態を、APIへ送る形にする。「どちらでもよい」の条件は送らない。選択肢が空の条件は、検証で弾かれるので外す
function toConditions(drafts: Record<string, Draft>): Condition[] {
  const result: Condition[] = [];
  for (const def of CONDITION_DEFS) {
    const d = drafts[def.key];
    if (d.kind === "off") continue;
    if (def.editor.type === "options" && !(d.params.anyOf as string[] | undefined)?.length) continue;
    if (def.editor.type === "options" && def.key === "examsExclude") {
      result.push({ key: def.key, kind: d.kind, weight: d.weight, params: { exams: d.params.anyOf } });
      continue;
    }
    result.push({ key: def.key, kind: d.kind, weight: d.weight, params: d.params });
  }
  return result;
}

async function request(token: string, init?: RequestInit): Promise<Selection> {
  const res = await fetch(SCHOOL_SELECTION_API_URL, {
    ...init,
    headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `小学校選びの条件の処理に失敗しました（${res.status}）`);
  return data;
}

function ParamsEditor(props: { def: (typeof CONDITION_DEFS)[number]; draft: Draft; onChange: (params: Params) => void }) {
  const { def, draft, onChange } = props;
  const { editor } = def;
  if (editor.type === "minutes" || editor.type === "percent") {
    const field = editor.type === "minutes" ? "maxMinutes" : "minPercent";
    return (
      <input
        type="number"
        min={1}
        max={editor.type === "minutes" ? 300 : 100}
        aria-label={`${def.label}の${editor.type === "minutes" ? "上限（分）" : "下限（%）"}`}
        className="form-control form-control-sm"
        value={String(draft.params[field] ?? "")}
        onChange={(e) => onChange({ [field]: Number(e.target.value) })}
      />
    );
  }
  if (editor.type === "bool") {
    return (
      <select
        aria-label={`${def.label}の希望`}
        className="form-select form-select-sm"
        value={draft.params.wanted === false ? "no" : "yes"}
        onChange={(e) => onChange({ wanted: e.target.value === "yes" })}
      >
        <option value="yes">あり</option>
        <option value="no">なし</option>
      </select>
    );
  }
  const selected = (draft.params.anyOf as string[] | undefined) ?? [];
  return (
    <div className="d-flex flex-wrap gap-2">
      {editor.options.map((option) => (
        <label key={option} className="form-check-label small">
          <input
            type="checkbox"
            className="form-check-input me-1"
            checked={selected.includes(option)}
            onChange={(e) => onChange({ anyOf: e.target.checked ? [...selected, option] : selected.filter((o) => o !== option) })}
          />
          {option}
        </label>
      ))}
    </div>
  );
}

export default function SchoolSelectionSection({ getToken }: { getToken: () => Promise<string> }) {
  const [status, setStatus] = useState("loading");
  const [station, setStation] = useState("");
  const [gender, setGender] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => toDrafts());
  const [results, setResults] = useState<SchoolResult[]>([]);
  const [isRecommending, setIsRecommending] = useState(false);
  const [recommendError, setRecommendError] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  function apply(selection: Selection) {
    setStation(selection.nearestStation || "");
    setGender(selection.gender || "");
    setDrafts(toDrafts(selection.conditions));
    setResults(Array.isArray(selection.results) ? selection.results : []);
  }

  useEffect(() => {
    let cancelled = false;
    getToken()
      .then((token) => request(token))
      .then((selection) => {
        if (cancelled) return;
        apply(selection);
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

  // 保存済みの条件で、おすすめを出して保存する（examination#936）。結果は、応答をそのまま画面へ出す
  async function handleRecommend() {
    setIsRecommending(true);
    setRecommendError("");
    try {
      const token = await getToken();
      const res = await fetch(`${SCHOOL_SELECTION_API_URL}/recommend`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `おすすめの計算に失敗しました（${res.status}）`);
      setResults(Array.isArray(data.results) ? data.results : []);
    } catch (e) {
      setRecommendError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsRecommending(false);
    }
  }

  function updateDraft(key: string, patch: Partial<Draft>) {
    setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setMessage("");
    setError("");
    try {
      const token = await getToken();
      const saved = await request(token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nearestStation: station, gender: gender || null, conditions: toConditions(drafts) }),
      });
      apply(saved);
      setMessage("保存しました。");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="mt-5" aria-labelledby="school-selection-heading">
      <h2 id="school-selection-heading" className="h4 fw-bold">
        小学校選びの条件
      </h2>
      <p className="text-muted small">
        LINE botの「学校選び」で入力した内容と共通です。ここで変更すると、botの次の結果に反映されます。住所は保存しません（駅名だけ）。
      </p>
      {status === "loading" && <div className="text-muted">読み込み中...</div>}
      {status === "error" && (
        <div role="alert" className="alert alert-danger">
          {error}
        </div>
      )}
      {status === "loaded" && (
        <form onSubmit={handleSave} className="card">
          <div className="card-body d-flex flex-column gap-3">
            <div>
              <label htmlFor="school-station" className="form-label fw-medium">
                最寄駅（駅名のみ）:
              </label>
              <input
                id="school-station"
                type="text"
                value={station}
                onChange={(e) => setStation(e.target.value)}
                placeholder="例: 立川"
                className="form-control"
              />
            </div>
            <div>
              <label htmlFor="school-gender" className="form-label fw-medium">
                お子さんの性別:
              </label>
              <select id="school-gender" value={gender} onChange={(e) => setGender(e.target.value)} className="form-select">
                <option value="">未設定</option>
                <option value="女子">女子</option>
                <option value="男子">男子</option>
              </select>
            </div>
            {CONDITION_DEFS.map((def) => {
              const draft = drafts[def.key];
              return (
                <fieldset key={def.key} className="border rounded p-2">
                  <legend className="float-none w-auto px-1 fs-6 fw-medium">{def.label}</legend>
                  <div className="d-flex flex-column gap-2">
                    <select
                      aria-label={`${def.label}の扱い`}
                      className="form-select form-select-sm"
                      value={draft.kind}
                      onChange={(e) => updateDraft(def.key, { kind: e.target.value as Kind })}
                    >
                      <option value="off">どちらでもよい</option>
                      <option value="must">必須</option>
                      <option value="want">希望</option>
                    </select>
                    {draft.kind !== "off" && (
                      <>
                        <ParamsEditor def={def} draft={draft} onChange={(params) => updateDraft(def.key, { params: { ...draft.params, ...params } })} />
                        {draft.kind === "want" && (
                          <select
                            aria-label={`${def.label}の重み`}
                            className="form-select form-select-sm"
                            value={draft.weight}
                            onChange={(e) => updateDraft(def.key, { weight: Number(e.target.value) })}
                          >
                            {[1, 2, 3, 4, 5].map((w) => (
                              <option key={w} value={w}>
                                重み {w}
                              </option>
                            ))}
                          </select>
                        )}
                      </>
                    )}
                  </div>
                </fieldset>
              );
            })}
            <div className="d-flex align-items-center gap-3">
              <button type="submit" disabled={isSaving} className="btn btn-primary">
                条件を保存する
              </button>
              {message && <span className="small text-success">{message}</span>}
            </div>
            {error && (
              <div role="alert" className="alert alert-danger mb-0">
                {error}
              </div>
            )}
          </div>
        </form>
      )}
      {status === "loaded" && <SchoolResults results={results} onRecommend={handleRecommend} isRecommending={isRecommending} error={recommendError} />}
    </section>
  );
}
