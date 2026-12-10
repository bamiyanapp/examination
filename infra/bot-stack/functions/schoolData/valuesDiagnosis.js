"use strict";

// 価値観診断の、誘導つきのモデル（examination#939・#996。段階1b）。DB・AIなしの、純粋な部品。
// 保護者が、教育方針の答えを持っていない前提で、具体的な場面（STEP 1）と、名前を伏せた学校像（STEP 2）への反応から、
// 領域ごとの重視度と確信度を求める。「わからない」は、正式な答えで、無理に決めさせない（未確認にして、分母に入れない）。
// 設計: docs/values-diagnosis-design.md。既存の固定質問（valuesQuestions.js・valuesProfile.js）は、そのまま残す

const { CATEGORY_KEYS } = require("./valuesQuestions");

const MAX_SCENARIOS = 12;
const MAX_CARDS = 8;
const UNKNOWN_STREAK = 3;
const BOTH = "both";
const UNKNOWN = "unknown";
const MAX_NOTE_LENGTH = 300;

// 確信度。大きいほど、確からしい
const CONFIDENCE_RANK = { unknown: 0, low: 1, mid: 2, high: 3 };
const isConfident = (confidence) => CONFIDENCE_RANK[confidence] >= CONFIDENCE_RANK.mid;

const opt = (id, label, weights) => ({ id, label, weights });
// 場面の質問（STEP 1）。weights は、その選択が、どの領域を、どれだけ重視する方向か（負は、重視しない方向）。
// rephrase は、「わからない」のとき、場面を変えて、1回だけ聞き直す文言（選択肢の重みは同じ）
const SCENARIOS = [
  {
    id: "s-home",
    prompt: "帰宅した子が、嬉しそうに話してくれたら、どれが一番嬉しいですか？",
    options: [
      opt("a", "今日の実験・発見の話", { stem: 3 }),
      opt("b", "みんなで力を合わせてやり遂げた話", { social: 3 }),
      opt("c", "ほめられた作品や発表の話", { arts: 3 }),
      opt("d", "体を思い切り動かした話", { sports: 3 }),
    ],
    rephrase: { prompt: "先生からの連絡帳に書いてあって、嬉しいのは？", labels: { a: "自分で調べて工夫した", b: "友だちを助けた", c: "作品が展示された", d: "体育でがんばった" } },
  },
  {
    id: "s-homework",
    prompt: "宿題について、近いものは？",
    options: [opt("a", "毎日きちんと出て、習慣になる", { academics: 2, discipline: 2 }), opt("b", "少なめで、自由な時間が多い", { autonomy: 2, safety: 1, academics: -1 })],
    rephrase: { prompt: "放課後の過ごし方で、望ましいのは？", labels: { a: "家で復習して、力をつける", b: "遊びや習い事に、時間を使う" } },
  },
  {
    id: "s-failure",
    prompt: "子どもが失敗したとき、先生には、どうしてほしいですか？",
    options: [opt("a", "一緒に考え直させてほしい", { safety: 3, autonomy: 1 }), opt("b", "次はこうすると、はっきり教えてほしい", { discipline: 2, academics: 1 })],
    rephrase: { prompt: "テストで間違えたとき、先生には？", labels: { a: "なぜ間違えたか、本人に考えさせる", b: "正しいやり方を、すぐ示す" } },
  },
  {
    id: "s-holiday",
    prompt: "休日の過ごし方で、近いものは？",
    options: [
      opt("a", "自然の中で、体験する", { nature: 3 }),
      opt("b", "美術館や、発表・演奏に触れる", { arts: 3 }),
      opt("c", "体を動かす", { sports: 3 }),
      opt("d", "本や、学習", { academics: 2, stem: 1 }),
    ],
    rephrase: { prompt: "雨の日の休日、子どもが選んでほしいのは？", labels: { a: "生き物や植物の観察", b: "絵や工作、楽器", c: "室内で体を動かす遊び", d: "読書や、ドリル" } },
  },
  {
    id: "s-english",
    prompt: "英語について、どちらに近いですか？",
    options: [opt("a", "小学校から、日常で使えるようにしたい", { english: 3 }), opt("b", "中学からの本格的な学習で、よい", { english: -1, academics: 1 })],
    rephrase: { prompt: "将来、子どもに、海外の人と話せてほしいと思いますか？", labels: { a: "話せてほしい。早いうちから", b: "必要になってからでよい" } },
  },
  {
    id: "s-class",
    prompt: "クラスの雰囲気で、近いものは？",
    options: [opt("a", "全員で、一つのことをやり遂げる", { social: 3, discipline: 1 }), opt("b", "一人ひとりの個性が、尊重される", { safety: 3 })],
    rephrase: { prompt: "子どもが、クラスで居場所を感じるのは？", labels: { a: "みんなと同じことに、取り組むとき", b: "自分らしさを、認めてもらえたとき" } },
  },
  {
    id: "s-class-style",
    prompt: "授業のやり方で、近いものは？",
    options: [opt("a", "先生が丁寧に教え、基礎を固める", { academics: 2, discipline: 2 }), opt("b", "自分で問いを立てて、調べる探究", { stem: 2, autonomy: 3 })],
    rephrase: { prompt: "子どもが、夢中になるのは？", labels: { a: "教わったことを、繰り返して身につける", b: "疑問を、とことん調べる" } },
  },
  {
    id: "s-event",
    prompt: "学校行事で、力を入れてほしいのは？",
    options: [opt("a", "運動会など、体を動かす行事", { sports: 3 }), opt("b", "発表会や音楽会", { arts: 3, social: 1 })],
    rephrase: { prompt: "子どもが、目立つ場面は？", labels: { a: "かけっこや、体育の時間", b: "歌や、演技、発表の時間" } },
  },
  {
    id: "s-manners",
    prompt: "礼儀について、近いものは？",
    options: [opt("a", "挨拶や言葉遣いは、厳しめに指導してほしい", { discipline: 3 }), opt("b", "型にはめず、自然体でよい", { safety: 2, autonomy: 1, discipline: -1 })],
    rephrase: { prompt: "子どもが、年上の人に会ったとき、どうしてほしいですか？", labels: { a: "きちんと、挨拶できてほしい", b: "自分の言葉で、話せればよい" } },
  },
  {
    id: "s-exam",
    prompt: "中学受験について、近いものは？",
    options: [opt("a", "受験に向けた学力を、しっかり身につけたい", { academics: 3 }), opt("b", "受験にとらわれず、のびのび過ごさせたい", { safety: 1, nature: 1, academics: -2 })],
    rephrase: { prompt: "小学校の6年間で、一番大切にしたいのは？", labels: { a: "学力の土台", b: "子ども時代の、経験" } },
  },
  {
    id: "s-world",
    prompt: "人との出会いで、望ましいのは？",
    options: [opt("a", "外国の人と、交流する機会が多い", { english: 3, social: 1 }), opt("b", "地域や、日本の文化に、親しむ", { nature: 1, social: 1, discipline: 1 })],
    rephrase: { prompt: "子どもに、広げてほしいのは？", labels: { a: "世界への関心", b: "身近な地域への関心" } },
  },
  {
    id: "s-science",
    prompt: "理科や算数で、望ましいのは？",
    options: [opt("a", "実験や観察を、たくさんする", { stem: 3, nature: 1 }), opt("b", "必要な知識を、効率よく学ぶ", { academics: 2 })],
    rephrase: { prompt: "子どもが、虫や石を見つけたら？", labels: { a: "とことん調べさせたい", b: "名前や特徴を、手早く教えたい" } },
  },
];

const card = (id, title, text, weights) => ({ id, title, text, weights });
// 学校像カード（STEP 2）。学校の名前は、出さない（先入観を避ける）
const CARDS = [
  card("c-inquiry", "探究型", "教室の外へも出て、問いを立てて調べる授業が多い学校", { stem: 3, autonomy: 2, nature: 1 }),
  card("c-discipline", "規律・学力型", "基礎学力と礼儀を、毎日の積み重ねで身につける学校", { academics: 3, discipline: 3 }),
  card("c-free", "のびのび自由型", "一人ひとりの個性を尊重し、自由な発想を大切にする学校", { safety: 3, autonomy: 2, discipline: -1 }),
  card("c-global", "国際型", "英語や異文化に触れる授業が、日常にある学校", { english: 3, social: 1 }),
  card("c-arts", "芸術・表現型", "音楽・美術・演劇が、学びの中心にある学校", { arts: 3, safety: 1 }),
  card("c-nature", "自然・体験型", "畑・森・飼育など、体験を通して学ぶ学校", { nature: 3, sports: 1 }),
  card("c-together", "協働型", "グループ活動と、異年齢の交流が多い学校", { social: 3, autonomy: 1 }),
  card("c-body", "体育・心身型", "体づくりと、スポーツに力を入れる学校", { sports: 3, discipline: 1 }),
];

// 学校像への反応（◎いい・△気になる・×違う・?わからない）と、重みの倍率
const REACTION_FACTORS = { love: 1.5, maybe: 0.5, no: -1 };
const REACTIONS = [...Object.keys(REACTION_FACTORS), UNKNOWN];

class DiagnosisError extends Error {}

// adjust: 利用者が、要約を見て「強く／弱く」と直した量（領域ごとに -2〜2）。levels: 確定した Must / Want / Avoid
// schoolReactions: 実在の学校への反応（#1122）。学校id → { value, weights }。weights は、反応したときの、学校の特色の領域（領域 → 重み）の控え。
// 学校データが後で変わっても、反応の意味が変わらないよう、控えを持つ
const emptyDiagnosis = () => ({ childNote: null, answers: {}, rephrased: {}, order: [], reactions: {}, reactionOrder: [], schoolReactions: {}, adjust: {}, levels: {} });
const MAX_SCHOOL_REACTIONS = 60;
const MAX_SCHOOL_WEIGHT = 3;
const MAX_ADJUST = 2;
const ADJUST_STEP = 15;
const LEVELS = ["must", "want", "avoid"];

const scenarioOf = (id) => SCENARIOS.find((s) => s.id === id);
const cardOf = (id) => CARDS.find((c) => c.id === id);

function validateChoice(scenario, value) {
  const ok = value === BOTH || value === UNKNOWN || scenario.options.some((o) => o.id === value);
  if (!ok) throw new DiagnosisError(`${scenario.id}: 選択肢が不正です`);
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// 場面の質問への回答を足す（元の状態は、変えない）。同じ質問への回答は、置き換える。
// 「わからない」への、聞き直し済みの印は、聞き直しの回答（rephrase: true）で、付く
function recordAnswer(state, scenarioId, value, { rephrase = false } = {}) {
  const scenario = scenarioOf(scenarioId);
  if (!scenario) throw new DiagnosisError(`未知の質問です（${scenarioId}）`);
  validateChoice(scenario, value);
  const order = state.order.includes(scenarioId) ? state.order : [...state.order, scenarioId];
  const rephrased = rephrase || value === UNKNOWN ? { ...state.rephrased, [scenarioId]: rephrase || state.rephrased[scenarioId] === true } : state.rephrased;
  return { ...state, answers: { ...state.answers, [scenarioId]: value }, rephrased, order };
}

function recordReaction(state, cardId, value) {
  if (!cardOf(cardId)) throw new DiagnosisError(`未知の学校像です（${cardId}）`);
  if (!REACTIONS.includes(value)) throw new DiagnosisError(`${cardId}: 反応が不正です（${REACTIONS.join("/")}）`);
  const reactionOrder = state.reactionOrder.includes(cardId) ? state.reactionOrder : [...state.reactionOrder, cardId];
  return { ...state, reactions: { ...state.reactions, [cardId]: value }, reactionOrder };
}

// 学校（実在校）への反応を足す。同じ学校への反応は、置き換える。weights は、領域 → 重み（0〜3）。空でもよい（領域を求められない学校）
function recordSchoolReaction(state, schoolId, value, weights = {}) {
  if (typeof schoolId !== "string" || schoolId === "" || schoolId.length > 100) throw new DiagnosisError("学校のidが不正です");
  if (!REACTIONS.includes(value)) throw new DiagnosisError(`${schoolId}: 反応が不正です（${REACTIONS.join("/")}）`);
  if (!isRecord(weights)) throw new DiagnosisError(`${schoolId}: 領域の重みは、オブジェクトで渡してください`);
  const clean = {};
  for (const [key, weight] of Object.entries(weights)) {
    if (!CATEGORY_KEYS.includes(key)) throw new DiagnosisError(`${schoolId}: 未知の領域です（${key}）`);
    if (typeof weight !== "number" || !(weight >= 0 && weight <= MAX_SCHOOL_WEIGHT)) throw new DiagnosisError(`${schoolId}: 重みは、0〜${MAX_SCHOOL_WEIGHT}の数です`);
    clean[key] = weight;
  }
  const existing = state.schoolReactions ?? {};
  if (!(schoolId in existing) && Object.keys(existing).length >= MAX_SCHOOL_REACTIONS) throw new DiagnosisError(`学校への反応は、${MAX_SCHOOL_REACTIONS}校までです`);
  return { ...state, schoolReactions: { ...existing, [schoolId]: { value, weights: clean } } };
}

function recordChildNote(state, note) {
  if (note === null) return { ...state, childNote: null };
  if (typeof note !== "string" || note.trim() === "" || note.length > MAX_NOTE_LENGTH) {
    throw new DiagnosisError(`子どもの様子は、1〜${MAX_NOTE_LENGTH}文字の文字列で渡してください`);
  }
  return { ...state, childNote: note.trim() };
}

// 選ばなかった側にだけある領域は、弱い逆の根拠にする（選ばなかった側が重視する領域を、やや重視しない）
function passedOver(scenario, chosen, key) {
  const others = scenario.options.filter((o) => o.id !== chosen.id).reduce((sum, o) => sum + (o.weights[key] ?? 0), 0);
  return -0.5 * Math.sign(others);
}

// 要約を見た利用者の調整。「強く」は+1、「弱く」は-1。上限は、±2
function recordAdjust(state, key, delta) {
  if (!CATEGORY_KEYS.includes(key)) throw new DiagnosisError(`未知の領域です（${key}）`);
  if (delta !== 1 && delta !== -1) throw new DiagnosisError("調整は、強く（+1）か弱く（-1）です");
  const next = Math.max(-MAX_ADJUST, Math.min(MAX_ADJUST, (state.adjust[key] ?? 0) + delta));
  return { ...state, adjust: { ...state.adjust, [key]: next } };
}

// 領域ごとの、根拠（符号つきの数）を集める。「どちらも同程度」は、中立の根拠（0）。「わからない」は、根拠にしない
function evidenceByCategory(state) {
  const evidence = Object.fromEntries(CATEGORY_KEYS.map((key) => [key, []]));
  for (const [id, value] of Object.entries(state.answers)) {
    const scenario = scenarioOf(id);
    if (!scenario || value === UNKNOWN) continue;
    const touched = new Set(scenario.options.flatMap((o) => Object.keys(o.weights)));
    if (value === BOTH) {
      for (const key of touched) evidence[key].push(0);
      continue;
    }
    const chosen = scenario.options.find((o) => o.id === value);
    for (const key of touched) evidence[key].push(chosen.weights[key] ?? passedOver(scenario, chosen, key));
  }
  addCardReactionEvidence(evidence, state);
  addSchoolReactionEvidence(evidence, state);
  return evidence;
}

// 学校像カードへの反応。「わからない」は、根拠にしない
function addCardReactionEvidence(evidence, state) {
  for (const [id, value] of Object.entries(state.reactions)) {
    const found = cardOf(id);
    if (!found || value === UNKNOWN) continue;
    for (const [key, weight] of Object.entries(found.weights)) evidence[key].push(weight * REACTION_FACTORS[value]);
  }
}

// 実在の学校への反応（#1122）。学校の特色の領域に、反応の倍率をかける。「わからない」は、根拠にしない
function addSchoolReactionEvidence(evidence, state) {
  for (const { value, weights } of Object.values(state.schoolReactions ?? {})) {
    if (value === UNKNOWN) continue;
    for (const [key, weight] of Object.entries(weights ?? {})) if (evidence[key]) evidence[key].push(weight * REACTION_FACTORS[value]);
  }
}

function confidenceOf(list) {
  if (list.length === 0) return "unknown";
  const total = list.reduce((sum, v) => sum + v, 0);
  const absTotal = list.reduce((sum, v) => sum + Math.abs(v), 0);
  const consistency = absTotal === 0 ? 1 : Math.abs(total) / absTotal;
  if (list.length >= 3 && consistency >= 0.7) return "high";
  if (list.length >= 2 && consistency >= 0.5) return "mid";
  return "low";
}

const clampPercent = (n) => Math.max(0, Math.min(100, n));

// 領域ごとの、重視度（0〜100。根拠が無ければ null＝未確認）と確信度（unknown・low・mid・high）。
// 利用者が、要約を見て調整した領域は、自分で言った値のため、重視度をずらし、確信度を、少なくとも「中」にする
function computeProfile(state) {
  const evidence = evidenceByCategory(state);
  const importance = {};
  const confidence = {};
  for (const key of CATEGORY_KEYS) {
    const list = evidence[key];
    const adjust = state.adjust?.[key] ?? 0;
    const base = list.length === 0 ? null : 50 + 50 * Math.tanh(list.reduce((sum, v) => sum + v, 0) / 4);
    confidence[key] = adjust !== 0 && !isConfident(confidenceOf(list)) ? "mid" : confidenceOf(list);
    importance[key] = base === null && adjust === 0 ? null : clampPercent(Math.round((base ?? 50) + adjust * ADJUST_STEP));
  }
  return { importance, confidence, answered: state.order.length, reacted: state.reactionOrder.length };
}

const allConfident = (profile) => CATEGORY_KEYS.every((key) => isConfident(profile.confidence[key]));

// 次の質問・学校像を選ぶ。確信度が低い領域に関わるものを、先にする
function weakness(profile, keys) {
  return keys.reduce((sum, key) => sum + (3 - CONFIDENCE_RANK[profile.confidence[key]]), 0);
}

function pickMostInformative(items, profile, keysOf) {
  return items.reduce((best, item) => (best === null || weakness(profile, keysOf(item)) > weakness(profile, keysOf(best)) ? item : best), null);
}

const scenarioKeys = (scenario) => [...new Set(scenario.options.flatMap((o) => Object.keys(o.weights)))];

function lastUnknownStreak(state) {
  let streak = 0;
  for (let i = state.order.length - 1; i >= 0 && state.answers[state.order[i]] === UNKNOWN; i -= 1) streak += 1;
  return streak;
}

/**
 * 次にすること。kind は、次のいずれか。
 * - rephrase: 直前の「わからない」を、場面を変えて、1回だけ聞き直す（scenario）
 * - scenario: 場面の質問（scenario）
 * - suggest-cards: 「わからない」が続いたため、質問をやめて、学校像カードか、あとで再開を提案する
 * - card: 学校像カード（card）
 * - done: 確信度が足りた、または、上限に達した
 */
function nextStep(state) {
  const profile = computeProfile(state);
  const lastId = state.order[state.order.length - 1];
  if (lastId && state.answers[lastId] === UNKNOWN && !state.rephrased[lastId]) return { kind: "rephrase", scenario: scenarioOf(lastId) };
  const needMore = !allConfident(profile);
  const unanswered = SCENARIOS.filter((s) => !(s.id in state.answers));
  if (needMore && state.order.length < MAX_SCENARIOS && unanswered.length > 0) {
    if (lastUnknownStreak(state) >= UNKNOWN_STREAK && state.reactionOrder.length === 0) return { kind: "suggest-cards", profile };
    return { kind: "scenario", scenario: pickMostInformative(unanswered, profile, scenarioKeys) };
  }
  const unrated = CARDS.filter((c) => !(c.id in state.reactions));
  if (needMore && state.reactionOrder.length < MAX_CARDS && unrated.length > 0) {
    return { kind: "card", card: pickMostInformative(unrated, profile, (c) => Object.keys(c.weights)) };
  }
  return { kind: "done", profile };
}

// 学校像カードを、1枚選ぶ（「わからない」が続いたとき、質問をやめて、カードへ進むために使う）。出し尽くしたら null
function nextCard(state) {
  const unrated = CARDS.filter((c) => !(c.id in state.reactions));
  if (state.reactionOrder.length >= MAX_CARDS || unrated.length === 0) return null;
  return pickMostInformative(unrated, computeProfile(state), (c) => Object.keys(c.weights));
}

// Must / Avoid の提案。確信度が高い領域だけ。重視度が高ければ Must、低ければ Avoid
function proposeMustAvoid(profile) {
  const must = [];
  const avoid = [];
  for (const key of CATEGORY_KEYS) {
    if (profile.confidence[key] !== "high") continue;
    if (profile.importance[key] >= 80) must.push(key);
    if (profile.importance[key] <= 25) avoid.push(key);
  }
  return { must, avoid };
}

// 確定した Must / Want / Avoid。Must・Avoid にできるのは、確信度が「高」の領域だけ（サーバー側で守る）
function recordLevels(state, levels) {
  if (!isRecord(levels)) throw new DiagnosisError("levels はオブジェクトで渡してください");
  const profile = computeProfile(state);
  const next = {};
  for (const [key, level] of Object.entries(levels)) {
    if (!CATEGORY_KEYS.includes(key)) throw new DiagnosisError(`未知の領域です（${key}）`);
    if (!LEVELS.includes(level)) throw new DiagnosisError(`${key}: must / want / avoid のいずれかです`);
    if (level !== "want" && profile.confidence[key] !== "high") throw new DiagnosisError(`${key}: 確信度が高い領域だけ、Must・Avoidにできます`);
    next[key] = level;
  }
  return { ...state, levels: next };
}

// クライアントから渡された診断の状態を、検証して、正規化する。プロフィールは、サーバー側で導出する（クライアントの値は使わない）
function applyAnswers(state, input) {
  let next = state;
  for (const id of Array.isArray(input.order) ? input.order : Object.keys(input.answers ?? {})) {
    if (!isRecord(input.answers) || !(id in input.answers)) throw new DiagnosisError(`${id}: 回答がありません`);
    next = recordAnswer(next, id, input.answers[id], { rephrase: input.rephrased?.[id] === true });
  }
  return next;
}

function applyReactions(state, input) {
  let next = state;
  for (const id of Array.isArray(input.reactionOrder) ? input.reactionOrder : Object.keys(input.reactions ?? {})) {
    if (!isRecord(input.reactions) || !(id in input.reactions)) throw new DiagnosisError(`${id}: 反応がありません`);
    next = recordReaction(next, id, input.reactions[id]);
  }
  return next;
}

function applySchoolReactions(state, input) {
  let next = state;
  for (const [id, entry] of Object.entries(isRecord(input.schoolReactions) ? input.schoolReactions : {})) {
    if (!isRecord(entry)) throw new DiagnosisError(`${id}: 反応の形が不正です`);
    next = recordSchoolReaction(next, id, entry.value, entry.weights ?? {});
  }
  return next;
}

function applyAdjust(state, input) {
  let next = state;
  for (const [key, delta] of Object.entries(isRecord(input.adjust) ? input.adjust : {})) {
    const steps = Math.abs(delta);
    if (!Number.isInteger(delta) || steps > MAX_ADJUST) throw new DiagnosisError(`${key}: 調整は、-${MAX_ADJUST}〜${MAX_ADJUST}の整数です`);
    for (let i = 0; i < steps; i += 1) next = recordAdjust(next, key, Math.sign(delta));
  }
  return next;
}

function buildDiagnosis(input) {
  if (!isRecord(input)) throw new DiagnosisError("diagnosis はオブジェクトで渡してください");
  let state = emptyDiagnosis();
  if (input.childNote !== undefined) state = recordChildNote(state, input.childNote);
  state = applyAdjust(applySchoolReactions(applyReactions(applyAnswers(state, input), input), input), input);
  if (input.levels !== undefined) state = recordLevels(state, input.levels);
  return { ...state, profile: computeProfile(state), updatedAt: new Date().toISOString() };
}

module.exports = {
  MAX_SCENARIOS,
  MAX_CARDS,
  BOTH,
  UNKNOWN,
  REACTIONS,
  SCENARIOS,
  CARDS,
  DiagnosisError,
  emptyDiagnosis,
  recordAnswer,
  recordReaction,
  recordChildNote,
  recordSchoolReaction,
  recordAdjust,
  recordLevels,
  nextCard,
  computeProfile,
  nextStep,
  proposeMustAvoid,
  buildDiagnosis,
};
