"use strict";

// 受験や学校についての、自由な質問への応答（examination#1017。段階1: 1問1答・文脈なし）。
// LINE botで、コマンド・会話中の状態に当てはまらない発言を、自由な質問として扱う。
// 学校についての答えは、リポジトリの学校データ（出典・取得日・確認状況つき）を根拠にする。
// AI・DynamoDBへの依存は、引数で受け取る（テストで差し替える）

const MAX_INPUT_CHARS = 400;
const MAX_MENTIONED_SCHOOLS = 3;
const MIN_NAME_CHARS = 2;
const MAX_REPLY_CHARS = 700;

// 校名の別の呼び名（examination#1201）。質問では、正式な校名より短い呼び名（帝京・帝京小学校など）が使われやすい。
// 1) 校名の末尾の「小学校」等を除く（帝京大学小学校 → 帝京大学）
// 2) さらに、末尾の「大学・学園・学院・付属」などを、順に除く（帝京大学 → 帝京。文教大学付属 → 文教大学 → 文教）
// 3) 短くした呼び名に「小学校」を付けた形も足す（帝京小学校・成城小学校）
const NAME_SUFFIXES = ["小学校", "初等学校", "初等科", "初等部", "小学部", "学部"].sort((x, y) => y.length - x.length);
const INSTITUTION_TAILS = ["女子大学", "大学", "女学院", "女子学院", "学園", "学院", "学校", "付属", "附属"].sort((x, y) => y.length - x.length);
// 呼び名にしない、一般的すぎることば（国立学園 → 「国立」は、国立・私立の「国立」と区別できない）
const GENERIC_NAMES = new Set(["国立", "私立", "公立", "日本", "東京", "大学", "学園", "学院", "学校", "小学校"]);

function shortenedForms(base) {
  const forms = [];
  let current = base;
  for (let guard = 0; guard < 3; guard += 1) {
    const tail = INSTITUTION_TAILS.find((t) => current.endsWith(t) && current.length - t.length >= MIN_NAME_CHARS);
    if (!tail) break;
    current = current.slice(0, -tail.length);
    forms.push(current);
  }
  return forms;
}

function nameVariants(school) {
  const names = [school.name, ...(school.aliases ?? [])];
  // 末尾に当てはまる呼び名のうち、最も長いものだけを除く（玉川学園小学部 → 玉川学園。「学部」まで除いて、「玉川学園小」にしない）
  const bases = names.flatMap((name) => {
    const suffix = NAME_SUFFIXES.find((s) => name.endsWith(s));
    return suffix ? [name.slice(0, -suffix.length)] : [];
  });
  const cores = [...new Set(bases.flatMap((base) => [base, ...shortenedForms(base)]))];
  const withSchool = cores.filter((core) => !GENERIC_NAMES.has(core)).map((core) => `${core}小学校`);
  const all = [...names, ...cores.filter((core) => !GENERIC_NAMES.has(core)), ...withSchool];
  return [...new Set(all)].filter((n) => n.length >= MIN_NAME_CHARS);
}

// 質問に出てきた学校を探す（校名・別名・短い呼び名）。長い呼び名で一致したものを先に、最大3校。
// - 別の学校の正式な校名・別名と同じ呼び名（明星学園の「明星小学校」は、明星小学校の正式な校名）は、その学校のものにしない
// - 拾った学校の呼び名が出てくる範囲は、ほかの学校の判定から除く（「立教女学院小学校」の中の「立教」で、立教小学校も拾わない）。
//   同じ呼び名に当たる学校は、どれも拾う（「明星」は、明星学園と明星の両方）（examination#1201）
function findMentionedSchools(text, schools, max = MAX_MENTIONED_SCHOOLS) {
  const official = (school) => [school.name, ...(school.aliases ?? [])];
  const officialNames = new Set(schools.flatMap(official));
  const variantsOf = (school) => nameVariants(school).filter((n) => official(school).includes(n) || !officialNames.has(n));
  const pending = schools.map((school) => ({ school, variants: variantsOf(school) }));
  const found = [];
  let remaining = String(text ?? "");
  while (found.length < max) {
    const matches = pending
      .map((entry) => ({ entry, matched: entry.variants.filter((n) => remaining.includes(n)).sort((x, y) => y.length - x.length)[0] }))
      .filter((m) => m.matched);
    if (matches.length === 0) break;
    const longest = matches.reduce((best, m) => (m.matched.length > best.matched.length ? m : best));
    const same = matches.filter((m) => m.matched === longest.matched);
    for (const m of same) {
      if (found.length < max) found.push(m.entry.school);
      pending.splice(pending.indexOf(m.entry), 1);
    }
    remaining = remaining.split(longest.matched).join("　");
  }
  return found;
}

const show = (value, fallback = "未確認") => (value === null || value === undefined || value === "" ? fallback : value);
// 真偽が不明（null）なら「未確認」。AIが、不明を「なし」と取り違えないようにする
const triState = (value, yes, no) => {
  if (value === true) return yes;
  if (value === false) return no;
  return "未確認";
};

function latestSource(school) {
  const dates = (school.sources ?? []).map((s) => s.retrievedOn).filter(Boolean).sort();
  return dates.length > 0 ? dates[dates.length - 1] : null;
}

function stationLabel(s) {
  const line = s.line ? `（${s.line}）` : "";
  let walk = "";
  if (s.walkMinutes) walk = ` 徒歩${s.walkMinutes}分`;
  else if (s.note) walk = ` ${s.note}`;
  return `${s.station}駅${line}${walk}`;
}

function accessLine(access) {
  const stations = (access.stations ?? []).map(stationLabel);
  const bus = triState(access.schoolBus?.available, "あり", "なし");
  return `最寄駅: ${stations.length > 0 ? stations.join("、") : "未確認"}／スクールバス: ${bus}`;
}

function progressionLine(prog) {
  const rate = typeof prog.internalRate === "number" ? `約${prog.internalRate}%` : "率は未確認";
  const attitude = prog.attitude ? `（${prog.attitude}）` : "";
  return `内部進学: ${rate}${attitude}`;
}

function admissionLine(adm) {
  const fee = adm.fee ? `${adm.fee}円` : "未確認";
  const exams = (adm.exams ?? []).join("・") || "未確認";
  const interview = triState(adm.parentInterview, "あり", "なし");
  return `入試（${show(adm.year)}）: 募集 ${show(adm.capacity)}／検定料 ${fee}／考査 ${exams}／保護者面接 ${interview}／日程 ${show(adm.schedule)}`;
}

function costLine(cost) {
  if (!cost?.annualTotal) return "年間の学費: 未確認";
  return `年間の学費（${cost.year}）: 約${cost.annualTotal}円（${cost.items}）`;
}

// 学校1校の根拠データ（AIへ渡す）。未確認の項目は、「未確認」と明示し、AIが推測で埋めないようにする
function buildSchoolContext(school) {
  const basic = school.basic ?? {};
  return [
    `■${school.name}（${show(school.area)}）`,
    `設置・共学別学: ${show(basic.establishment)}／${show(basic.coeducation)}／宗教: ${show(basic.religion, "なし、または未確認")}`,
    `理念: ${show(school.philosophy?.summary)}`,
    accessLine(school.access ?? {}),
    progressionLine(school.progression ?? {}),
    admissionLine(school.admission ?? {}),
    costLine(school.cost),
    `データの取得日: ${show(latestSource(school), "不明")}（出典は、学校の公式サイト・学校情報サイトなど。最新は公式サイトで確認が必要）`,
  ].join("\n");
}

// 直近の学校選びの結果（examination#1318）。条件ごとの照合を、AIへ渡す文にする。点数・状況は、結果に残した値だけを使う
const STATUS_TEXT = { met: "満たす", partial: "一部満たす", unmet: "満たさない", unknown: "未確認" };
const KIND_TEXT = { must: "必須", want: "希望" };
function buildResultContext(entry) {
  const items = (entry.breakdown ?? []).map((b) => {
    const points = b.kind === "want" && b.status !== "unknown" && typeof b.points === "number" ? ` ${b.points}点` : "";
    return `${b.label}（${KIND_TEXT[b.kind] ?? "条件"}）: ${STATUS_TEXT[b.status] ?? "未確認"}${points}`;
  });
  const score = typeof entry.score === "number" ? `${entry.score}点` : "点数なし";
  return `  条件との照合（直近の学校選びの結果。${score}）: ${items.join("／") || "照合した項目なし"}`;
}

// 学校名を出さずに、直近の結果の学校を指す質問か。「この学校」「上位」「おすすめ」「弱み」「比べ」など
const RESULT_REFERENCE = /(この学校|その学校|上位|おすすめ|オススメ|[1-3１-３]位|一番|結果|弱み|デメリット|心配|比べ|違い|どれ)/;

function buildSystemPrompt({ schools, resultById = new Map() }) {
  const base = [
    "あなたは、小学校受験（お受験）を考える家族を、LINEで支える、親切で落ち着いた相談相手です。",
    "回答は、日本語で、300字程度に収めます（LINEで読みやすい短さ）。箇条書きは、多くても3〜4項目にします。",
    "守ること:",
    "- 学校についての事実は、下の「学校のデータ」に書かれたことだけを根拠にする。書かれていないことは、「データにありません。公式サイトで確認してください」と答える。推測で断定しない",
    "- 入試の日程・費用・募集人員など、変わる情報は、データの取得日・年度を添える。最新は、学校の公式サイトで確認するよう促す",
    "- 受験や学校についての、一般的な質問（スケジュール・面接で見られること・前日の過ごし方など）は、一般的な知識で答えてよい。ただし、断定せず、学校ごとに違うので、公式の情報で確認するよう添える",
    "- 合否の見込み・「この学校に入れる」といった保証、医療・法律の助言は、しない",
    "- 受験や学校に関係のない話題は、短く受け止めて、受験や学校の話へ戻す。深追いしない",
    "- 住所・氏名・子どもの個人情報は、聞かない。入力に含まれていても、繰り返さない",
    "- 学校どうしを比べるときは、優劣をつけず、データに基づく違いだけを述べる。決めるのは、ご家庭だと伝える",
    "- 「条件との照合」は、ご家庭の条件に、その学校がどれだけ合うかの、直近の結果。点数や、合う・合わないの話は、これに書かれたことだけを根拠にし、書かれていなければ、「結果にありません」と答える",
  ];
  if (schools.length > 0) {
    base.push("", "学校のデータ（質問に出てきた学校）:", ...schools.flatMap((school) => (resultById.has(school.id) ? [buildSchoolContext(school), buildResultContext(resultById.get(school.id))] : [buildSchoolContext(school)])));
  } else {
    base.push("", "質問に、データのある学校の名前は出ていません。学校についての具体的な事実は、答えず、学校名を教えてもらうか、公式サイトで確認するよう案内してください。");
  }
  return base.join("\n");
}

function clamp(text) {
  const trimmed = String(text).trim();
  return trimmed.length > MAX_REPLY_CHARS ? `${trimmed.slice(0, MAX_REPLY_CHARS)}…` : trimmed;
}

const MAX_HISTORY_TURNS = 3;

// 直近の往復（{ q, a }）を、最大3往復に整える。壊れた形・長すぎる文は、捨てる／切り詰める（examination#1175）
function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter((turn) => turn && typeof turn.q === "string" && typeof turn.a === "string")
    .map((turn) => ({ q: turn.q.slice(0, MAX_INPUT_CHARS), a: turn.a.slice(0, MAX_REPLY_CHARS) }))
    .slice(-MAX_HISTORY_TURNS);
}

// 新しい往復を足した、直近の往復
function nextHistory(history, question, answer) {
  return normalizeHistory([...normalizeHistory(history), { q: question.slice(0, MAX_INPUT_CHARS), a: answer }]);
}

// 自由な質問に答える。戻り値: { text, ok, history } または null（入力が空）。
// ok が true のときだけ、往復を、文脈として残す（上限・エラーの文は、残さない）
// deps: { schools, callGemini(messages), checkLimit(email) → boolean, dailyLimit }
async function askFreeQuestion({ text, email, history = [], latestResult = null }, { schools, callGemini, checkLimit, dailyLimit }) {
  const question = String(text ?? "").trim().slice(0, MAX_INPUT_CHARS);
  if (question === "") return null;
  const past = normalizeHistory(history);
  if (!(await checkLimit(email))) {
    return { text: `本日のAI応答生成の上限（${dailyLimit}回）に達しました。日付が変わってからお試しください。`, ok: false, history: past };
  }
  // 学校は、直近の往復に出た学校も、根拠に含める（「そこは、どう？」のような続きの質問のため）
  let mentioned = findMentionedSchools([...past.map((turn) => turn.q), question].join("\n"), schools);
  // 直近の結果の上位3校と、条件ごとの照合（examination#1318）。学校名が無く、結果を指すことばがあれば、上位3校を対象にする
  const top3 = Array.isArray(latestResult?.top3) ? latestResult.top3 : [];
  const resultById = new Map(top3.filter((entry) => entry?.schoolId).map((entry) => [entry.schoolId, entry]));
  if (mentioned.length === 0 && resultById.size > 0 && RESULT_REFERENCE.test(question)) {
    mentioned = schools.filter((school) => resultById.has(school.id));
  }
  const messages = [{ role: "system", content: buildSystemPrompt({ schools: mentioned, resultById }) }];
  for (const turn of past) messages.push({ role: "user", content: turn.q }, { role: "assistant", content: turn.a });
  messages.push({ role: "user", content: question });
  let reply;
  try {
    reply = await callGemini(messages);
  } catch (error) {
    console.error("Gemini call failed (free question)", error.message);
    return { text: "回答の生成に失敗しました。もう一度お試しください。", ok: false, history: past };
  }
  const answer = clamp(reply);
  return { text: answer, ok: true, history: nextHistory(past, question, answer) };
}

// 文脈なしの、1問1答（段階1）。戻り値は、返信の文だけ。入力が空なら null
async function answerFreeQuestion(input, deps) {
  const result = await askFreeQuestion({ ...input, history: [] }, deps);
  return result ? result.text : null;
}

// 学校・受験の話題か（examination#1201）。学校名を含む、または、受験・学校の話題のことばを含む発言を、質問とみなす。
// どちらにも当てはまらない発言（あいさつ・独り言など）は、したいことが読み取れないものとして、選択肢を出す（AIを呼ばない）
const TOPIC_WORDS = [
  "学校", "受験", "入試", "入学", "考査", "面接", "願書", "出願", "倍率", "学費", "授業料", "通学", "説明会", "校風", "教育",
  "附属", "付属", "国立", "私立", "共学", "別学", "内部進学", "スクールバス", "給食", "行事", "偏差値", "合格", "志望", "併願", "兄弟", "きょうだい",
];
function looksLikeSchoolQuestion(text, schools) {
  const input = String(text ?? "").trim();
  if (!input) return false;
  return TOPIC_WORDS.some((word) => input.includes(word)) || findMentionedSchools(input, schools).length > 0;
}

module.exports = {
  looksLikeSchoolQuestion, findMentionedSchools, buildSchoolContext, buildResultContext, buildSystemPrompt, answerFreeQuestion, askFreeQuestion, normalizeHistory, nextHistory, nameVariants, MAX_INPUT_CHARS, MAX_REPLY_CHARS, MAX_HISTORY_TURNS };
