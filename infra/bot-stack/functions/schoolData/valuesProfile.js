"use strict";

// 価値観診断（examination#939・#940）の、回答の検証と、プロフィールの導出。DB・AIなしの、純粋な関数。
// 回答（answers）の形:
//   単一選択: { q3: "q3-think" } / 複数選択: { q1: ["q1-solve", "q1-voice"] }
//   対立軸:   { q4: { "q4-grade": "A" | "B" | "BOTH", ... } }（BOTH = どちらも同程度）
// 未回答の質問があってよい（段階的に聞くため）。導出したプロフィールは、保存する（回答から、いつでも作り直せる）

const { CATEGORIES, CATEGORY_KEYS, QUESTIONS, maxPointsPerCategory } = require("./valuesQuestions");

const LEVELS = ["must", "want", "avoid"];
const PAIR_CHOICES = ["A", "B", "BOTH"];
const HIGH_IMPORTANCE = 60;
const MAX_IDEAL_LINES = 6;

class ValuesError extends Error {}

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const questionById = new Map(QUESTIONS.map((q) => [q.id, q]));

function validateSingle(question, value) {
  if (typeof value !== "string" || !question.options.some((o) => o.id === value)) throw new ValuesError(`${question.id}: 選択肢が不正です`);
  return value;
}

function validateMulti(question, value) {
  if (!Array.isArray(value)) throw new ValuesError(`${question.id}: 配列で渡してください`);
  const unique = [...new Set(value)];
  if (unique.length > question.maxPicks) throw new ValuesError(`${question.id}: 選べるのは${question.maxPicks}つまでです`);
  for (const id of unique) if (!question.options.some((o) => o.id === id)) throw new ValuesError(`${question.id}: 選択肢が不正です`);
  return unique;
}

function validatePairs(question, value) {
  if (!isPlainObject(value)) throw new ValuesError(`${question.id}: オブジェクトで渡してください`);
  const result = {};
  for (const [pairId, choice] of Object.entries(value)) {
    if (!question.pairs.some((p) => p.id === pairId) || !PAIR_CHOICES.includes(choice)) throw new ValuesError(`${question.id}: 回答が不正です`);
    result[pairId] = choice;
  }
  return result;
}

const VALIDATE_BY_TYPE = { single: validateSingle, multi: validateMulti, pairs: validatePairs };

/** 回答を検証し、正規化して返す。未知の質問・選択肢・選びすぎは、ValuesError。空の回答は、取り除く */
function validateAnswers(answers) {
  if (!isPlainObject(answers)) throw new ValuesError("answers はオブジェクトで渡してください");
  const result = {};
  for (const [questionId, value] of Object.entries(answers)) {
    const question = questionById.get(questionId);
    if (!question) throw new ValuesError(`未知の質問です: ${questionId}`);
    const normalized = VALIDATE_BY_TYPE[question.type](question, value);
    const empty = Array.isArray(normalized) ? normalized.length === 0 : isPlainObject(normalized) && Object.keys(normalized).length === 0;
    if (!empty) result[questionId] = normalized;
  }
  return result;
}

/** 領域ごとの Must / Want / Avoid。領域は、10領域のみ。値が null や空なら、外す */
function validateLevels(levels) {
  if (levels === undefined || levels === null) return {};
  if (!isPlainObject(levels)) throw new ValuesError("levels はオブジェクトで渡してください");
  const result = {};
  for (const [key, level] of Object.entries(levels)) {
    if (!CATEGORY_KEYS.includes(key)) throw new ValuesError(`未知の領域です: ${key}`);
    if (level === null || level === "") continue;
    if (!LEVELS.includes(level)) throw new ValuesError(`${key}: must / want / avoid のいずれかです`);
    result[key] = level;
  }
  return result;
}

function addWeights(raw, weights) {
  for (const [key, points] of Object.entries(weights)) raw[key] += points;
}

// 1つの質問の回答が、足す重み（の配列）。BOTH は、どちらの側にも足さない（同程度＝偏りなし）
function weightsOf(question, answer) {
  if (question.type === "pairs") {
    const sides = { A: (pair) => pair.a, B: (pair) => pair.b };
    return question.pairs.flatMap((pair) => (sides[answer[pair.id]] ? [sides[answer[pair.id]](pair).weights] : []));
  }
  const picked = question.type === "multi" ? answer : [answer];
  return picked.map((id) => question.options.find((o) => o.id === id).weights);
}

// 回答の点を、領域ごとに足す
function rawScores(answers) {
  const raw = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0]));
  for (const question of QUESTIONS.filter((q) => answers[q.id] !== undefined)) {
    for (const weights of weightsOf(question, answers[question.id])) addWeights(raw, weights);
  }
  return raw;
}

// 領域ごとの重視度（0〜100）。1問も答えていなければ、すべて null（推測しない）
function importanceOf(answers) {
  if (Object.keys(answers).length === 0) return Object.fromEntries(CATEGORY_KEYS.map((k) => [k, null]));
  const raw = rawScores(answers);
  const caps = maxPointsPerCategory(Object.keys(answers));
  return Object.fromEntries(CATEGORY_KEYS.map((k) => [k, caps[k] > 0 ? Math.min(100, Math.round((100 * raw[k]) / caps[k])) : 0]));
}

const WANT_BY_CATEGORY = {
  stem: "探究型・プロジェクト型の学習や、科学・プログラミングに力を入れている",
  english: "英語教育・国際交流に力を入れている",
  academics: "学力を確実に伸ばし、進学の実績がある",
  arts: "音楽・美術・演劇など、表現教育に力を入れている",
  nature: "自然体験・野外活動など、実体験を通した学びがある",
  social: "協力して学ぶ場面が多く、社会性を育てる",
  autonomy: "自主性を尊重し、子どもの挑戦を支援する",
  discipline: "挨拶・礼儀・責任感など、人間教育を大切にしている",
  sports: "体育・スポーツに力を入れている",
  safety: "個性を尊重し、失敗しても安心できる環境がある",
};

// 対立軸の回答から、選んだ側の「望むこと（want）」と「避けたいこと（avoid）」を集める。
// BOTH（同程度）は、どちらにも偏らないため、何も足さない
function pairLines(answers) {
  const want = [];
  const avoid = [];
  for (const question of QUESTIONS.filter((q) => q.type === "pairs")) {
    for (const pair of question.pairs) {
      const chosen = { A: pair.a, B: pair.b }[answers[question.id]?.[pair.id]];
      if (!chosen) continue;
      want.push(chosen.want);
      avoid.push(chosen.avoid);
    }
  }
  return { want, avoid };
}

/**
 * 重視度の高い領域と対立軸の回答から、希望する学校像（自然言語）を作る。
 * @returns {{want: string[], avoid: string[]}}
 */
function describeIdealSchool({ importance, answers }) {
  const fromCategories = CATEGORIES.filter((c) => (importance[c.key] ?? 0) >= HIGH_IMPORTANCE)
    .sort((a, b) => importance[b.key] - importance[a.key])
    .map((c) => WANT_BY_CATEGORY[c.key]);
  const fromPairs = pairLines(answers);
  const unique = (lines) => [...new Set(lines)].slice(0, MAX_IDEAL_LINES);
  return { want: unique([...fromCategories, ...fromPairs.want]), avoid: unique(fromPairs.avoid) };
}

/** 回答から、保存するプロフィール（重視度・希望する学校像）を作る */
function deriveProfile(answers) {
  const importance = importanceOf(answers);
  return { importance, ideal: describeIdealSchool({ importance, answers }) };
}

/**
 * 保護者の価値観を、検証して、保存する形にする。プロフィールは、回答から必ずサーバー側で導出する（クライアントの値は、信用しない）。
 * @param {{answers: object, levels?: object}} input
 * @param {Date} [now]
 */
function buildParentValues(input, now = new Date()) {
  if (!isPlainObject(input)) throw new ValuesError("parent はオブジェクトで渡してください");
  const answers = validateAnswers(input.answers ?? {});
  return { answers, levels: validateLevels(input.levels), profile: deriveProfile(answers), answeredAt: now.toISOString() };
}

/** 次に聞く質問（段階的に出す）。STEP 1 → 2 → 3 の順に、未回答の質問を1つ返す。すべて答え済みなら null */
function nextQuestion(answers) {
  return [...QUESTIONS].sort((a, b) => a.step - b.step).find((q) => answers[q.id] === undefined) ?? null;
}

module.exports = { LEVELS, ValuesError, validateAnswers, validateLevels, deriveProfile, describeIdealSchool, buildParentValues, nextQuestion };
