"use strict";

// 小学校選びサポート（examination#825・#833）の、LINE botの会話。
// 会話の状態遷移と、結果の文面を作る。DBもAIも使わない（呼び出し側が、保存・概算を行う）。
// 入力: 利用者の文面・今の会話の状態・保存済みの設定。出力: 返信・次の状態・保存する変更・呼び出し側が行う動作。
// 条件は、区分A→Dの順に、1つずつ聞く。途中で止めても、保存済みの条件は残り、続きから再開できる

const { ValidationError, validateStation, validateGender } = require("./schoolSelection");
const { PHILOSOPHY_TAGS, EXAMS } = require("./schoolData/schema");
const { startDiagnosis, handleDiagnosisMessage } = require("./schoolData/valuesBot");
const { applyAnswer } = require("./diagnosisApp");
const { CATEGORIES } = require("./schoolData/valuesQuestions");
const { computeProfile } = require("./schoolData/valuesDiagnosis");
const { matchValues } = require("./schoolData/valuesMatch");
const { childHintFor } = require("./schoolData/childNoteHints");
const { scoreSchools, DEFAULT_WEIGHT, MIN_WEIGHT, MAX_WEIGHT } = require("./schoolData/scoring");

// 条件を使わないときの答え。画面・ボタンでは「どちらでもよい」に統一する。以前の言い方（スキップ等）も、受け付ける
const ANY = "どちらでもよい";
const SKIP_PATTERN = /^(どちらでもよい|スキップ|skip|なし|不要|使わない)$/i;
// 「なし」「不要」を、答えとして使う質問（スクールバス・給食・親子面接）では、「どちらでもよい」（とスキップ）だけを、使わない答えとみなす
const STRICT_SKIP_PATTERN = /^(どちらでもよい|スキップ|skip)$/i;
const STRICT_SKIP_KEYS = new Set(["schoolBus", "lunch", "parentInterview"]);
const YES_PATTERN = /^(はい|ok|うん|ある|あり|必要)$/i;
const NO_PATTERN = /^(いいえ|ない|なし|不要)$/i;

const MENU =
  "小学校選びサポートです。次の言葉を送ってください。\n" +
  "・「診断」: 教育方針の価値観診断（答えが決まっていなくても大丈夫）\n" +
  "・「条件」: 条件を決める（途中で止めても、続きから再開できます）\n" +
  "・「結果」: 条件に合う上位3校を見る\n" +
  "・「概算」: 通学時間を概算する（最寄駅が必要です）\n" +
  "・「最寄駅」: 最寄駅を変える\n" +
  "・「パートナー」: パートナーの条件・価値観・前回の結果を見る（見るだけです）\n" +
  "・「設定」: 今の設定を見る\n" +
  "・「終了」: 学校選びを終える";

const normalize = (text) => String(text ?? "").normalize("NFKC").trim();

function parseNumber(text, min, max) {
  if (!/^\d{1,3}$/.test(text)) return null;
  const n = Number(text);
  return n >= min && n <= max ? n : null;
}

// 「1,3」「1 3」「1、3」のような番号の指定を、リストの要素へ変える。範囲外・不正なら null
function pickByNumbers(text, list) {
  const tokens = text.split(/[,、\s]+/).filter(Boolean);
  if (tokens.length === 0) return null;
  const picked = [];
  for (const token of tokens) {
    const n = parseNumber(token, 1, list.length);
    if (n === null) return null;
    if (!picked.includes(list[n - 1])) picked.push(list[n - 1]);
  }
  return picked;
}

const numbered = (list) => list.map((item, i) => `${i + 1}. ${item}`).join("\n");

// 条件の質問。parse は {params} / {skip: true} / {error} のいずれかを返す。上から順に聞く
const QUESTIONS = [
  {
    key: "commuteTime",
    ask: () => "通学時間（片道）の上限は、何分ですか？（例: 60）",
    parse: (text) => {
      const minutes = parseNumber(text, 1, 300);
      return minutes ? { params: { maxMinutes: minutes } } : { error: "1〜300の数字で送ってください。（例: 60）" };
    },
  },
  {
    key: "schoolBus",
    ask: () => "スクールバスのある学校がよいですか？（はい）",
    parse: (text) => (YES_PATTERN.test(text) ? { params: { wanted: true } } : { error: "「はい」か「どちらでもよい」を送ってください。" }),
  },
  {
    key: "annualCost",
    ask: () => "年間の学費の上限は、何万円ですか？（授業料・施設費など1年分。入学金など最初の費用は除きます。例: 100）",
    parse: (text) => {
      const man = parseNumber(text, 1, 1000);
      return man ? { params: { maxYen: man * 10000 } } : { error: "1〜1000の数字（万円）で送ってください。（例: 100）" };
    },
  },
  {
    key: "lunch",
    ask: () => "給食のある学校がよいですか？（はい）",
    parse: (text) => (YES_PATTERN.test(text) ? { params: { wanted: true } } : { error: "「はい」か「どちらでもよい」を送ってください。" }),
  },
  {
    key: "establishment",
    ask: () => "設置形態は、どれがよいですか？（国立・私立・公立。複数可。例: 私立）",
    parse: (text) => {
      const anyOf = ["国立", "私立", "公立"].filter((v) => text.includes(v));
      return anyOf.length > 0 ? { params: { anyOf } } : { error: "「国立」「私立」「公立」から選んで送ってください。" };
    },
  },
  {
    key: "coeducation",
    ask: () => "共学がよいですか、別学（男子校・女子校）がよいですか？（共学／別学）",
    parse: (text) => {
      if (text === "共学") return { params: { anyOf: ["共学"] } };
      if (text === "別学") return { params: { anyOf: ["男子校", "女子校"] } };
      return { error: "「共学」か「別学」を送ってください。" };
    },
  },
  {
    key: "philosophyTags",
    ask: () => `重視する教育の特色を、番号で選んでください。（複数可。例: 1,3）\n${numbered(PHILOSOPHY_TAGS)}`,
    parse: (text) => {
      const anyOf = pickByNumbers(text, PHILOSOPHY_TAGS);
      return anyOf ? { params: { anyOf } } : { error: `1〜${PHILOSOPHY_TAGS.length}の番号を、カンマ区切りで送ってください。（例: 1,3）` };
    },
  },
  {
    key: "internalRate",
    ask: () => "附属の中学への内部進学率は、何％以上がよいですか？（例: 80）",
    parse: (text) => {
      const percent = parseNumber(text, 1, 100);
      return percent ? { params: { minPercent: percent } } : { error: "1〜100の数字で送ってください。（例: 80）" };
    },
  },
  {
    key: "juniorHighExamSupport",
    ask: () => "中学受験のサポートがある学校がよいですか？（はい）",
    parse: (text) => (YES_PATTERN.test(text) ? { params: { wanted: true } } : { error: "「はい」か「どちらでもよい」を送ってください。" }),
  },
  {
    key: "examsExclude",
    ask: () => `避けたい考査を、番号で選んでください。（複数可。例: 1,2）\n${numbered(EXAMS)}`,
    parse: (text) => {
      const exams = pickByNumbers(text, EXAMS);
      return exams ? { params: { exams } } : { error: `1〜${EXAMS.length}の番号を、カンマ区切りで送ってください。（例: 1,2）` };
    },
  },
  {
    key: "parentInterview",
    ask: () => "親子（保護者）面接が、「ある」学校がよいですか、「ない」学校がよいですか？（ある／ない）",
    parse: (text) => {
      if (YES_PATTERN.test(text)) return { params: { wanted: true } };
      if (NO_PATTERN.test(text)) return { params: { wanted: false } };
      return { error: "「ある」か「ない」を送ってください。" };
    },
  },
];

const LABELS = {
  commuteTime: "通学時間",
  schoolBus: "スクールバス",
  annualCost: "年間の学費",
  lunch: "給食",
  establishment: "設置形態",
  coeducation: "共学・別学",
  philosophyTags: "教育の特色",
  internalRate: "内部進学",
  juniorHighExamSupport: "中学受験サポート",
  examsExclude: "避けたい考査",
  parentInterview: "親子面接",
  religion: "宗教",
};

function describeParams(key, params) {
  switch (key) {
    case "commuteTime":
      return `${params.maxMinutes}分以内`;
    case "establishment":
      return params.anyOf.join("・");
    case "coeducation":
      return params.anyOf.includes("共学") ? "共学" : "別学";
    case "philosophyTags":
      return params.anyOf.join("・");
    case "internalRate":
      return `${params.minPercent}%以上`;
    case "annualCost":
      return `${params.maxYen / 10000}万円以内`;
    case "examsExclude":
      return params.exams.join("・");
    case "parentInterview":
      return params.wanted === false ? "ない" : "ある";
    case "religion":
      return params.anyOf.join("・");
    default:
      return "あり";
  }
}

function describeCondition(c) {
  const level = c.kind === "must" ? "必須" : `希望${c.weight}`;
  return `${level} ${LABELS[c.key] ?? c.key}: ${describeParams(c.key, c.params ?? {})}`;
}

function formatSettings(selection) {
  const lines = [
    `最寄駅: ${selection.nearestStation || "未登録"}`,
    `子どもの性別: ${selection.gender || "未登録"}`,
    selection.conditions.length > 0
      ? "条件:\n" + selection.conditions.map((c) => "・" + describeCondition(c)).join("\n")
      : "条件: 未設定（「条件」と送ってください）",
  ];
  return lines.join("\n");
}

const STATUS_MARK = { met: "◎", partial: "△", unmet: "×", unknown: "？" };

function formatBreakdownLine(b) {
  const points = b.status === "unknown" || b.kind === "must" ? "" : ` ${b.points}点`;
  const note = b.status === "unknown" ? "（未確認）" : "";
  return `  ${STATUS_MARK[b.status]} ${b.label}${points}${note}`;
}

function formatSchool(entry, rank) {
  const score = entry.score === null ? "点数なし" : `${entry.score}点`;
  const head = `${rank}位 ${entry.name}（${score}）`;
  const coverage = entry.score === null ? "" : `\n  確認できた希望: ${Math.round(entry.coverage * 100)}%`;
  const must = entry.unknownMust.length > 0 ? `\n  ※必須のうち未確認: ${entry.unknownMust.map((k) => LABELS[k] ?? k).join("・")}` : "";
  return `${head}${coverage}\n${entry.breakdown.map(formatBreakdownLine).join("\n")}${must}`;
}

// 通学時間の値の出どころについての、注記。通学時間が条件にあるときだけ
function commuteNotes(selection) {
  if (!selection.conditions.some((c) => c.key === "commuteTime")) return [];
  const entries = Object.values(selection.commute ?? {}).filter((e) => e.minutes !== null && e.minutes !== undefined);
  if (entries.length === 0) return ["\n※通学時間が未登録です。「概算」と送ると、最寄駅と学校の直線距離（求められなければAI）で求めます。"];
  const has = (status) => entries.some((e) => e.status === status);
  return [
    has("概算") && "\n※通学時間は、AIの概算を含みます（目安です）。",
    has("直線距離") && "\n※通学時間は、最寄駅と学校の直線距離からの目安を含みます（乗換・本数は見ていません）。",
    has("地図で算出") && "\n※通学時間は、地図の経路検索（平日の朝に着く場合）による値を含みます。",
  ].filter(Boolean);
}

// 結果の文面。点数は、確認できた条件だけで計算している。データに無い項目は「未確認」と示す
function formatResults({ result, selection, compact = false }) {
  if (selection.conditions.length === 0) return "条件が未設定です。「条件」と送って、条件を決めてください。";
  const lines = [];
  if (result.top3.length === 0) {
    lines.push("必須の条件を満たす学校が、見つかりませんでした。");
  } else if (compact) {
    // カード（結果の上位校）を別のメッセージで出すため、ここでは、補足だけを出す
    lines.push(`【上位${result.top3.length}校は、上のカードです】`);
  } else {
    lines.push(`【条件に合う上位${result.top3.length}校】`, ...result.top3.map((e, i) => formatSchool(e, i + 1)));
  }
  if (result.excluded.length > 0) {
    const shown = result.excluded.slice(0, 5).map((e) => `${e.name}（${e.reasons.map((r) => r.label).join("・")}）`);
    const more = result.excluded.length > 5 ? ` ほか${result.excluded.length - 5}校` : "";
    lines.push(`\n必須を満たさず、候補から外れた学校: ${shown.join("、")}${more}`);
  }
  lines.push(...commuteNotes(selection));
  lines.push("\n◎満たす △一部 ×満たさない ？未確認。点数は、確認できた条件だけで計算しています。データは、最新の公式情報で確認してください。");
  return lines.join("\n");
}

// 「結果」を保存する形にする（examination#919）。アプリの画面は、これを読むだけで、再計算しない。
// 条件・最寄駅は、そのときの値を残す（後で条件を変えても、過去の結果の意味が分かるように）
function buildResultSnapshot({ result, selection, schools = [] }) {
  const byId = new Map(schools.map((school) => [school.id, school]));
  // 出典のリンク: 公式サイトの画像のページがあればそれ、無ければ、学校データの最初のweb出典
  const sourceUrlOf = (id) => byId.get(id)?.sources?.find((src) => src.type === "web" && /^https:\/\//.test(src.url ?? ""))?.url ?? null;
  const labelOf = (key) => LABELS[key] ?? key;
  const stationsOf = (id) => (byId.get(id)?.access?.stations ?? []).slice(0, 3).map((st) => ({ station: st.station, line: st.line ?? null, walkMinutes: st.walkMinutes ?? null, note: st.note ?? null }));
  const costOf = (id) => {
    const cost = byId.get(id)?.cost;
    return cost && typeof cost.annualTotal === "number" ? { annualTotal: cost.annualTotal, year: cost.year ?? null } : null;
  };
  const commuteOf = (id) => {
    const entry = selection.commute?.[id];
    return entry && entry.minutes !== null && entry.minutes !== undefined ? { minutes: entry.minutes, status: entry.status } : null;
  };
  return {
    nearestStation: selection.nearestStation || "",
    conditions: selection.conditions.map(describeCondition),
    top3: result.top3.map((e) => ({
      schoolId: e.schoolId,
      name: e.name,
      score: e.score,
      coverage: e.coverage,
      unknownMust: e.unknownMust.map(labelOf),
      commute: commuteOf(e.schoolId),
      stations: stationsOf(e.schoolId),
      image: byId.get(e.schoolId)?.image ?? null,
      placeId: byId.get(e.schoolId)?.placeId ?? null,
      mapUrl: byId.get(e.schoolId)?.mapUrl ?? null,
      sourceUrl: sourceUrlOf(e.schoolId),
      // 年間の学費（examination#986）。分からない学校は null
      cost: costOf(e.schoolId),
      // 価値観診断（examination#944）との相性。診断をしていなければ null
      values: byId.has(e.schoolId) ? matchValues(byId.get(e.schoolId), selection.values?.diagnosis) : null,
      // 子どもの様子と学校の特色の結びつけ（examination#1196）。拾った言葉と合う領域だけを残す。文の全体は、結果に残さない
      childHint: byId.has(e.schoolId) ? childHintFor(byId.get(e.schoolId), selection.values?.diagnosis?.childNote) : null,
      breakdown: e.breakdown.map((b) => ({ label: b.label, kind: b.kind, status: b.status, points: b.points ?? null })),
    })),
    excluded: result.excluded.slice(0, 10).map((e) => ({ name: e.name, reasons: e.reasons.map((r) => r.label) })),
  };
}

// 保存した日時（ISO）を、日本時間の「月/日 時:分」にする
function formatJst(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "日時不明";
  const parts = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")}`;
}

function computeResults({ selection, schools }) {
  const commuteMinutes = Object.fromEntries(Object.entries(selection.commute ?? {}).map(([id, e]) => [id, e.minutes ?? null]));
  return scoreSchools({ schools, conditions: selection.conditions, commuteMinutes, gender: selection.gender });
}

// 条件のリストへ、1つの条件を、置き換えて足す。level は、必須か希望かと重み
function upsertCondition(conditions, condition) {
  return [...conditions.filter((c) => c.key !== condition.key), condition];
}

function parseLevel(text) {
  if (text === "必須") return { kind: "must", weight: DEFAULT_WEIGHT };
  const match = /^希望\s*([1-5])?$/.exec(text);
  if (!match) return null;
  return { kind: "want", weight: match[1] ? Number(match[1]) : DEFAULT_WEIGHT };
}

const LEVEL_PROMPT = `「必須」か「希望」を送ってください。希望は、重みを${MIN_WEIGHT}〜${MAX_WEIGHT}で付けられます。（例: 希望4。数字なしは${DEFAULT_WEIGHT}）`;
const base = (state) => ({ step: "menu", condIndex: 0, pending: null, skipped: [], ...state });
const stay = (reply, state, extra = {}) => ({ reply, state, patch: null, action: null, snapshot: null, previous: null, ...extra });

// 次に聞く条件の位置を返す。保存済みの条件と、今回スキップした条件は、聞かない
function nextQuestionIndex(from, conditions, skipped) {
  const done = new Set([...conditions.map((c) => c.key), ...skipped]);
  for (let i = from; i < QUESTIONS.length; i += 1) if (!done.has(QUESTIONS[i].key)) return i;
  return -1;
}

function askNext(state, selection, prefix = "") {
  const index = nextQuestionIndex(state.condIndex, selection.conditions, state.skipped);
  if (index === -1) {
    return stay(`${prefix}条件がそろいました。「結果」と送ると、上位3校を表示します。`, base({ ...state, step: "menu", pending: null }));
  }
  const next = base({ ...state, step: "cond_params", condIndex: index, pending: null });
  return stay(`${prefix}【${index + 1}/${QUESTIONS.length}】${QUESTIONS[index].ask()}\n（こだわらない条件は「どちらでもよい」）`, next);
}

function startConditions(state, selection) {
  const fresh = base({ ...state, condIndex: 0, skipped: [] });
  return askNext(fresh, selection, "条件を決めます。");
}

// 1つの条件の質問への答え
function handleCondParams(text, state, selection) {
  const question = QUESTIONS[state.condIndex];
  const skipPattern = STRICT_SKIP_KEYS.has(question.key) ? STRICT_SKIP_PATTERN : SKIP_PATTERN;
  if (skipPattern.test(text)) return skipCondition(state, selection, question);
  const parsed = question.parse(text);
  if (parsed.error) return stay(parsed.error, state);
  return stay(`${describeParams(question.key, parsed.params)}ですね。\n${LEVEL_PROMPT}`, base({ ...state, step: "cond_level", pending: { key: question.key, params: parsed.params } }));
}

function skipCondition(state, selection, question) {
  const removed = selection.conditions.filter((c) => c.key !== question.key);
  const next = { ...selection, conditions: removed };
  // 1つの項目だけの見直し（examination#1204）。続きの質問へ進まず、終える
  if (state.single) {
    return { ...stay(`「${LABELS[question.key]}」は使わないことにしました。\n「結果」と送ると、条件に合う上位3校を選び直せます。`, base({ ...state, step: "menu", single: false, pending: null })), patch: removed.length === selection.conditions.length ? null : { conditions: removed } };
  }
  const result = askNext(base({ ...state, condIndex: state.condIndex + 1, skipped: [...state.skipped, question.key] }), next, `「${LABELS[question.key]}」は使いません。\n`);
  return { ...result, patch: removed.length === selection.conditions.length ? null : { conditions: removed } };
}

function handleCondLevel(text, state, selection) {
  const level = parseLevel(text);
  if (!level) return stay(LEVEL_PROMPT, state);
  const condition = { key: state.pending.key, kind: level.kind, params: state.pending.params, weight: level.weight };
  const conditions = upsertCondition(selection.conditions, condition);
  if (state.single) {
    return { ...stay(`保存しました。\n${describeCondition(condition)}\n「結果」と送ると、条件に合う上位3校を選び直せます。`, base({ ...state, step: "menu", single: false, pending: null })), patch: { conditions } };
  }
  const result = askNext(base({ ...state, condIndex: state.condIndex + 1, pending: null }), { ...selection, conditions }, "保存しました。\n");
  return { ...result, patch: { conditions } };
}

const GLOBAL_COMMANDS = new Set(["結果", "条件", "最寄駅", "概算", "設定", "終了", "メニュー", "診断", "パートナー"]);

function handleCommand(command, state, selection, schools) {
  switch (command) {
    case "終了":
      return stay("学校選びを終了しました。", null, { action: "exit" });
    case "メニュー":
      return stay(MENU, base({ ...state, step: "menu" }));
    case "設定":
      return stay(`${formatSettings(selection)}\n\n${MENU}`, base({ ...state, step: "menu" }));
    case "最寄駅":
      return stay("最寄駅の駅名だけを送ってください。（例: 成城学園前。住所は保存しません）", base({ ...state, step: "station" }));
    case "条件":
      return startConditions(state, selection);
    case "診断": {
      const turn = startDiagnosis({ saved: selection.values?.diagnosis ?? null });
      return stay(turn.reply, base({ ...state, step: "diag", diag: turn.diag }));
    }
    case "パートナー":
      return stay("パートナーの内容を確認します。", base({ ...state, step: "menu" }), { action: "partner" });
    case "概算":
      if (!selection.nearestStation) return stay("先に最寄駅を登録してください。「最寄駅」と送ってください。", base({ ...state, step: "station" }));
      return stay("通学時間を概算します。少し時間がかかります。", base({ ...state, step: "menu" }), { action: "estimate" });
    default: {
      const result = computeResults({ selection, schools });
      // 条件が未設定のときは、結果が無いので、保存しない
      const snapshot = selection.conditions.length > 0 ? buildResultSnapshot({ result, selection, schools }) : null;
      // 上位校があれば、カード（snapshot）を別に出すため、文面は、補足だけにする
      const compact = snapshot !== null && snapshot.top3.length > 0;
      return stay(formatResults({ result, selection, compact }), base({ ...state, step: "menu" }), { snapshot });
    }
  }
}

// 価値観診断（examination#941）。会話の中身は schoolData/valuesBot.js。保存する診断は、patch（values.diagnosis）で返す
function handleDiagnosis(text, state, selection) {
  const turn = handleDiagnosisMessage({ text, diag: state.diag, saved: selection.values?.diagnosis ?? null });
  const next = turn.exit ? base({ ...state, step: "menu", diag: null }) : base({ ...state, diag: turn.diag });
  return stay(turn.reply, next, { patch: turn.patch });
}

function handleStation(text, state, selection) {
  try {
    const nearestStation = validateStation(text);
    if (!nearestStation) return stay("最寄駅の駅名だけを送ってください。（例: 成城学園前）", state);
    const next = base({ ...state, step: "gender" });
    return stay(`最寄駅を「${nearestStation}」に登録しました。\n子どもの性別を教えてください。（女子／男子。内部進学の判定に使います。不要なら「どちらでもよい」）`, next, { patch: { nearestStation } });
  } catch (error) {
    if (error instanceof ValidationError) return stay(error.message, state);
    throw error;
  }
}

function handleGender(text, state, selection) {
  if (SKIP_PATTERN.test(text)) return askNext(base({ ...state, step: "menu" }), selection, "性別は登録しません。\n");
  try {
    const gender = validateGender(text);
    return { ...askNext(base({ ...state, step: "menu" }), selection, `子どもの性別を「${gender}」に登録しました。\n`), patch: { gender } };
  } catch (error) {
    if (error instanceof ValidationError) return stay("「女子」「男子」のどちらかを送ってください。（不要なら「どちらでもよい」）", state);
    throw error;
  }
}

/**
 * 学校選びの会話を、1通ぶん進める。
 * @param {object} input
 * @param {string} input.text 利用者の文面
 * @param {object|null} input.state 会話の状態（開始時は null）
 * @param {object} input.selection 保存済みの設定（schoolSelection.getSchoolSelection の形）
 * @param {object[]} input.schools 学校データ
 * @returns {{reply: string, state: object|null, patch: object|null, action: "estimate"|"exit"|"partner"|null}}
 */
// 1つの項目の見直し（examination#1204）。質問の会話のあと、条件とのずれが見つかった項目を、聞き直す。「条件を見直す:項目名」
const REVIEW_COMMAND = /^条件を見直す:(.+)$/;
const KEY_OF_LABEL = Object.fromEntries(Object.entries(LABELS).map(([key, label]) => [label, key]));
function reviewCondition(label, selection) {
  const key = KEY_OF_LABEL[label.trim()];
  const index = QUESTIONS.findIndex((q) => q.key === key);
  if (index === -1) return stay("その項目は、見つかりませんでした。「条件」と送ると、最初から決め直せます。", base());
  const current = selection.conditions.find((c) => c.key === key);
  const head = current ? `いまの設定: ${describeCondition(current)}\n` : "いまは、この項目を条件にしていません。\n";
  return stay(`【見直し】${head}${QUESTIONS[index].ask()}\n（こだわらない条件は「どちらでもよい」）`, base({ step: "cond_params", condIndex: index, skipped: [], single: true, pending: null }));
}

// 診断の志向の、1つの領域だけの見直し（examination#1210）。質問の会話の途中で、診断の志向とのずれが見つかったとき、その領域を聞き直す。
// 「志向を見直す:領域名」。必須・希望・避けたい・指定しない から選ぶ。確信度が高くない領域は、必須・避けたいを出さない（診断の規則と同じ）
const VALUE_REVIEW_COMMAND = /^志向を見直す:(.+)$/;
const VALUE_LEVEL_WORDS = { 必須: "must", 希望: "want", 避けたい: "avoid", 指定しない: null };
const LEVEL_NAME = { must: "必須", want: "希望", avoid: "避けたい" };
const VALUE_KEY_OF_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.label, c.key]));

function valueChoicesFor(diagnosis, key) {
  const high = computeProfile(diagnosis).confidence[key] === "high";
  return high ? ["必須", "希望", "避けたい", "指定しない"] : ["希望", "指定しない"];
}

function reviewValue(label, selection) {
  const diagnosis = selection.values?.diagnosis ?? null;
  const key = VALUE_KEY_OF_LABEL[label.trim()];
  if (!diagnosis) return stay("価値観診断が、まだありません。「診断」と送ると、始められます。", base());
  if (!key) return stay("その領域は、見つかりませんでした。「診断」と送ると、診断を見直せます。", base());
  const current = LEVEL_NAME[diagnosis.levels?.[key]] ?? "指定していません";
  const choices = valueChoicesFor(diagnosis, key);
  return stay(`【志向の見直し】「${label.trim()}」は、いまは「${current}」です。どれにしますか？\n（${choices.join("・")}）`, base({ step: "value_level", valueKey: key, valueChoices: choices }));
}

function handleValueLevel(text, state, selection) {
  const diagnosis = selection.values?.diagnosis ?? null;
  const choices = state.valueChoices ?? [];
  if (!diagnosis || !choices.includes(text)) return stay(`次から選んでください。（${choices.join("・")}）`, state);
  const levels = { ...(diagnosis.levels ?? {}) };
  if (VALUE_LEVEL_WORDS[text] === null) delete levels[state.valueKey];
  else levels[state.valueKey] = VALUE_LEVEL_WORDS[text];
  let input;
  try {
    ({ input } = applyAnswer(diagnosis, { kind: "levels", levels }));
  } catch (error) {
    return stay(`変えられませんでした。${error.message}`, base({ ...state, step: "menu", valueKey: null, valueChoices: null }));
  }
  const label = CATEGORIES.find((c) => c.key === state.valueKey)?.label ?? "";
  return { ...stay(`保存しました。「${label}」は「${text}」にしました。\n「結果」と送ると、条件に合う上位3校を選び直せます。`, base({ ...state, step: "menu", valueKey: null, valueChoices: null })), patch: { values: { diagnosis: input } } };
}

// 会話の始まり（state が無い）のとき。診断・パートナーは、最寄駅が無くても始められる。最寄駅が無ければ、先に聞く
function startSchoolConversation({ input, selection, schools }) {
  if (input === "診断" || input === "パートナー") return handleCommand(input, base(), selection, schools);
  if (!selection.nearestStation) {
    return stay("小学校選びサポートです。最初に、最寄駅の駅名だけを送ってください。（例: 成城学園前。住所は保存しません）", base({ step: "station" }));
  }
  // 過去に選定済みなら、最初に前回の結果（カード）を出す（examination#925）。再計算も保存もしない
  const previous = selection.results?.[0] ?? null;
  const head = previous ? `前回の選定結果（${formatJst(previous.computedAt)}）を、上のカードに出しました。\n選び直すときは「結果」、条件を変えるときは「条件」と送ってください。\n\n` : "";
  return stay(`${head}${formatSettings(selection)}\n\n${MENU}`, base(), { previous });
}

function handleSchoolMessage({ text, state, selection, schools }) {
  const input = normalize(text);
  const review = REVIEW_COMMAND.exec(input);
  if (review) return reviewCondition(review[1], selection);
  const valueReview = VALUE_REVIEW_COMMAND.exec(input);
  if (valueReview) return reviewValue(valueReview[1], selection);
  if (state === null || state === undefined) return startSchoolConversation({ input, selection, schools });
  const current = base(state);
  if (GLOBAL_COMMANDS.has(input)) return handleCommand(input, current, selection, schools);
  switch (current.step) {
    case "station":
      return handleStation(input, current, selection);
    case "gender":
      return handleGender(input, current, selection);
    case "cond_params":
      return handleCondParams(input, current, selection);
    case "cond_level":
      return handleCondLevel(input, current, selection);
    case "value_level":
      return handleValueLevel(input, current, selection);
    case "diag":
      return handleDiagnosis(input, current, selection);
    default:
      return stay(MENU, current);
  }
}

// クイックリプライ（選択肢ボタン）。質問ごとに、よく選ばれる答えを出す。LINEの制約（最大13個）を守る。
// 番号で選ぶ質問は、番号ボタン（1つずつ）。複数を選ぶときは、これまでどおり「1,3」と打つ
const numberChoices = (list) => list.map((_, i) => String(i + 1));
const CHOICES_BY_KEY = {
  commuteTime: ["30", "45", "60", "90"],
  schoolBus: ["はい"],
  annualCost: ["80", "100", "120", "150"],
  lunch: ["はい"],
  establishment: ["国立", "私立", "公立"],
  coeducation: ["共学", "別学"],
  philosophyTags: numberChoices(PHILOSOPHY_TAGS),
  internalRate: ["50", "70", "80", "90"],
  juniorHighExamSupport: ["はい"],
  examsExclude: numberChoices(EXAMS),
  parentInterview: ["ある", "ない"],
};
const MENU_CHOICES = ["診断", "条件", "結果", "パートナー", "概算", "最寄駅", "設定", "終了"];
const LEVEL_CHOICES = ["必須", ...Array.from({ length: MAX_WEIGHT - MIN_WEIGHT + 1 }, (_, i) => `希望${MIN_WEIGHT + i}`)];

/**
 * 会話の状態から、次の返信に付ける選択肢（ボタンの文言＝送られる言葉）を返す。自由入力の質問は、空。
 * @param {object|null} state 返信の後の状態
 * @returns {string[]}
 */
function quickReplyChoices(state) {
  if (!state) return [];
  switch (state.step) {
    case "station":
      return [];
    case "gender":
      return ["女子", "男子", ANY];
    case "cond_level":
      return [...LEVEL_CHOICES, "メニュー"];
    case "diag":
      return state.diag?.choices ?? [];
    case "value_level":
      return [...(state.valueChoices ?? []), "メニュー"];
    case "cond_params": {
      const question = QUESTIONS[state.condIndex];
      return question ? [...(CHOICES_BY_KEY[question.key] ?? []), ANY, "メニュー"] : [];
    }
    default:
      return MENU_CHOICES;
  }
}

module.exports = { LABELS, buildResultSnapshot, quickReplyChoices, handleSchoolMessage, formatResults, formatSettings, computeResults, describeCondition, QUESTIONS, MENU };
