"use strict";

// 受験や学校についての、自由な質問への応答（examination#1017。段階1: 1問1答・文脈なし）。
// LINE botで、コマンド・会話中の状態に当てはまらない発言を、自由な質問として扱う。
// 学校についての答えは、リポジトリの学校データ（出典・取得日・確認状況つき）を根拠にする。
// AI・DynamoDBへの依存は、引数で受け取る（テストで差し替える）

const MAX_INPUT_CHARS = 400;
const MAX_MENTIONED_SCHOOLS = 3;
const MIN_NAME_CHARS = 2;
const MAX_REPLY_CHARS = 700;

// 校名の末尾の「小学校」等を除いた短い呼び名（例: 成城学園初等学校 → 成城学園）。質問では、短い呼び名が使われやすい
const NAME_SUFFIXES = ["小学校", "初等学校", "初等科", "初等部", "小学部", "学部"];

function nameVariants(school) {
  const names = [school.name, ...(school.aliases ?? [])];
  const shorts = names.flatMap((name) => NAME_SUFFIXES.filter((s) => name.endsWith(s)).map((s) => name.slice(0, -s.length)));
  return [...new Set([...names, ...shorts])].filter((n) => n.length >= MIN_NAME_CHARS);
}

// 質問に出てきた学校を探す（校名・別名・短い呼び名）。長い呼び名で一致したものを先に、最大3校
function findMentionedSchools(text, schools, max = MAX_MENTIONED_SCHOOLS) {
  const hits = [];
  for (const school of schools) {
    const matched = nameVariants(school)
      .filter((n) => text.includes(n))
      .sort((a, b) => b.length - a.length)[0];
    if (matched) hits.push({ school, length: matched.length });
  }
  return hits.sort((a, b) => b.length - a.length).slice(0, max).map((h) => h.school);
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

function buildSystemPrompt({ schools }) {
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
  ];
  if (schools.length > 0) {
    base.push("", "学校のデータ（質問に出てきた学校）:", ...schools.map(buildSchoolContext));
  } else {
    base.push("", "質問に、データのある学校の名前は出ていません。学校についての具体的な事実は、答えず、学校名を教えてもらうか、公式サイトで確認するよう案内してください。");
  }
  return base.join("\n");
}

function clamp(text) {
  const trimmed = String(text).trim();
  return trimmed.length > MAX_REPLY_CHARS ? `${trimmed.slice(0, MAX_REPLY_CHARS)}…` : trimmed;
}

// deps: { schools, callGemini(messages), checkLimit(email) → boolean, dailyLimit }
async function answerFreeQuestion({ text, email }, { schools, callGemini, checkLimit, dailyLimit }) {
  const question = String(text ?? "").trim().slice(0, MAX_INPUT_CHARS);
  if (question === "") return null;
  if (!(await checkLimit(email))) {
    return `本日のAI応答生成の上限（${dailyLimit}回）に達しました。日付が変わってからお試しください。`;
  }
  const mentioned = findMentionedSchools(question, schools);
  let reply;
  try {
    reply = await callGemini([
      { role: "system", content: buildSystemPrompt({ schools: mentioned }) },
      { role: "user", content: question },
    ]);
  } catch (error) {
    console.error("Gemini call failed (free question)", error.message);
    return "回答の生成に失敗しました。もう一度お試しください。";
  }
  return clamp(reply);
}

module.exports = { findMentionedSchools, buildSchoolContext, buildSystemPrompt, answerFreeQuestion, nameVariants, MAX_INPUT_CHARS, MAX_REPLY_CHARS };
