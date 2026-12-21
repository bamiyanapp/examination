"use strict";

// 小学校選びの「結果」を、LINEのカード（Flexメッセージのカルーセル）にする（examination#922）。
// 学校ごとに1枚。画像（公式サイトの紹介画像。無ければ画像なし）・順位・学校名・点数・通学時間・条件の内訳・出典へのボタン。
// 保存した結果（schoolBot.js の buildResultSnapshot）だけを入力にする、純粋な関数

const { REACTION_BUTTONS, postbackData } = require("./schoolReaction");

const STATUS_MARK = { met: "◎", partial: "△", unmet: "×", unknown: "？" };
const STATUS_COLOR = { met: "#198754", partial: "#b58105", unmet: "#dc3545", unknown: "#6c757d" };
const MAX_BREAKDOWN_LINES = 8;
const MAX_ALT_TEXT = 400;

const text = (value, extra = {}) => ({ type: "text", text: String(value), wrap: true, ...extra });

function breakdownLine(b) {
  const points = b.status === "unknown" || b.kind === "must" || b.points === null || b.points === undefined ? "" : ` ${b.points}点`;
  const note = b.status === "unknown" ? "（未確認）" : "";
  return text(`${STATUS_MARK[b.status] ?? "？"} ${b.label}${points}${note}`, { size: "sm", color: STATUS_COLOR[b.status] ?? STATUS_COLOR.unknown });
}

function scoreLabel(school) {
  if (school.score === null) return "点数なし";
  const percent = Math.round((school.coverage ?? 0) * 100);
  return `${school.score}点（確認できた希望 ${percent}%）`;
}

function commuteLabel(commute) {
  const status = commute.status ? `（${commute.status}）` : "";
  return `通学時間 約${commute.minutes}分${status}`;
}

// 画像（公式サイトの紹介画像）。無ければ null
function heroOf(image) {
  if (!image?.url) return null;
  const action = image.pageUrl ? { action: { type: "uri", label: "公式サイト", uri: image.pageUrl } } : {};
  return { type: "image", url: image.url, size: "full", aspectRatio: "20:13", aspectMode: "cover", ...action };
}

// カード下部のボタン（Googleマップ・出典）。URLが無いボタンは、出さない。両方無ければ null
function stationLabel(st) {
  const lineLabel = st.line ? `（${st.line}）` : "";
  const name = `${st.station}駅${lineLabel}`;
  if (st.walkMinutes !== null && st.walkMinutes !== undefined) return `${name} 徒歩約${st.walkMinutes}分`;
  return st.note ? `${name} ${st.note}` : name;
}

function stationLines(stations) {
  if (!stations || stations.length === 0) return [];
  return [text(`最寄駅: ${stations.map(stationLabel).join(" / ")}`, { size: "xs", wrap: true })];
}

// 価値観診断との相性（examination#944）。点数は、評価できた領域だけ。データが無い領域は、「要確認」と示す
// 子どもの様子と学校の特色の結びつけ（examination#1196）。断定せず、「かもしれません」と言う
function childHintLines(hint) {
  if (!hint) return [];
  return [text(`お子さんの様子（${hint.words.join("・")}）から、${hint.fits.join("・")}に力を入れる学校が合うかもしれません`, { size: "xs", wrap: true, color: "#1f6f66" })];
}

function valuesLines(values) {
  if (!values) return [];
  const head = values.score === null ? "価値観との相性: 評価できる項目がまだありません" : `価値観との相性: ${values.score}点`;
  const lines = [text(head, { size: "sm", margin: "md" })];
  if (values.fits.length > 0) lines.push(text(`合う点: ${values.fits.join("・")}`, { size: "xs", wrap: true }));
  if (values.conflicts.length > 0) lines.push(text(`合わない点: ${values.conflicts.join("・")}`, { size: "xs", wrap: true, color: "#b54a05" }));
  if (values.unknown.length > 0) lines.push(text(`要確認（学校のデータが不足）: ${values.unknown.join("・")}`, { size: "xs", wrap: true, color: "#b58105" }));
  return lines;
}

// 反応のボタン（◎いい・×違う・?わからない）。押すと、postbackで、その学校への反応を記録する（examination#1122）。学校のidが無ければ出さない
function reactionRow(schoolId) {
  if (!schoolId) return null;
  const contents = REACTION_BUTTONS.map(({ value, label }) => ({
    type: "button",
    style: "secondary",
    height: "sm",
    flex: 1,
    // displayText は付けない。付けると、利用者の発言として、トークに表示され、自由な質問として、AIへ送られてしまう
    action: { type: "postback", label, data: postbackData(value, schoolId) },
  }));
  return { type: "box", layout: "horizontal", spacing: "sm", contents };
}

function footerOf({ mapUrl, sourceUrl, schoolId }) {
  const links = [
    mapUrl && { label: "Googleマップ", uri: mapUrl },
    sourceUrl && { label: "出典を見る", uri: sourceUrl },
  ].filter(Boolean);
  const row = reactionRow(schoolId);
  if (links.length === 0 && !row) return null;
  const contents = links.map(({ label, uri }) => ({ type: "button", style: "link", height: "sm", action: { type: "uri", label, uri } }));
  return { type: "box", layout: "vertical", spacing: "sm", contents: row ? [row, ...contents] : contents };
}

// 年間の学費（examination#986）。分からない学校は、出さない
function costLabel(cost) {
  if (!cost || typeof cost.annualTotal !== "number") return null;
  const man = Math.round(cost.annualTotal / 10000);
  const year = cost.year ? `（${cost.year}）` : "";
  return `💴 年間の学費 約${man}万円${year}`;
}

// 通学時間と年間の学費の行（分からないものは出さない）
function factLines(school) {
  const labels = [school.commute ? commuteLabel(school.commute) : null, costLabel(school.cost)];
  return labels.filter(Boolean).map((label) => text(label, { size: "sm" }));
}

// 順位の行。候補の学校（家族ごと。examination#1348）には、「★候補」の印を付ける
function rankLine(rank, isCandidate) {
  return text(isCandidate ? `${rank}位 ★候補` : `${rank}位`, { size: "xs", color: isCandidate ? "#b58105" : "#6c757d" });
}

function schoolBubble(school, rank, photo, isCandidate = false) {
  const body = [
    rankLine(rank, isCandidate),
    text(school.name, { weight: "bold", size: "lg" }),
    text(scoreLabel(school), { size: "sm", margin: "sm" }),
  ];
  body.push(...factLines(school));
  body.push(...stationLines(school.stations));
  body.push(...valuesLines(school.values));
  body.push(...childHintLines(school.childHint));
  const lines = (school.breakdown ?? []).slice(0, MAX_BREAKDOWN_LINES).map(breakdownLine);
  if (lines.length > 0) body.push({ type: "box", layout: "vertical", margin: "md", spacing: "xs", contents: lines });
  if ((school.breakdown ?? []).length > MAX_BREAKDOWN_LINES) body.push(text(`ほか${school.breakdown.length - MAX_BREAKDOWN_LINES}件`, { size: "xs", color: "#6c757d" }));
  if (school.unknownMust?.length > 0) body.push(text(`※必須のうち未確認: ${school.unknownMust.join("・")}`, { size: "xs", color: "#b58105", margin: "sm" }));
  const picture = photo ?? school.image;
  if (picture?.credit) body.push(text(`画像: ${picture.credit}`, { size: "xxs", color: "#999999", margin: "md" }));

  const bubble = { type: "bubble", size: "mega", body: { type: "box", layout: "vertical", spacing: "xs", contents: body } };
  const hero = heroOf(picture);
  if (hero) bubble.hero = hero;
  const footer = footerOf({ mapUrl: school.mapUrl, sourceUrl: picture?.pageUrl || school.sourceUrl, schoolId: school.schoolId });
  if (footer) bubble.footer = footer;
  return bubble;
}

/**
 * 保存する結果から、カルーセルのFlexメッセージを作る。上位校が無ければ null（文字だけの返信にする）
 * @param {{top3: object[]}} snapshot
 * @param {Map<string, {url: string, credit: string, pageUrl: string|null}>} [photos] Googleマップの写真（学校id → 写真）。あれば、公式サイトの画像より優先する
 * @param {string[]} [candidates] 候補の学校の id（家族ごと。examination#1348）。候補の学校には「★候補」の印を付ける
 */
function buildResultFlex(snapshot, photos = new Map(), candidates = []) {
  const top3 = snapshot?.top3 ?? [];
  if (top3.length === 0) return null;
  const names = top3.map((s, i) => `${i + 1}位 ${s.name}`).join("、");
  const altText = `おすすめの学校 上位${top3.length}校: ${names}`.slice(0, MAX_ALT_TEXT);
  return { type: "flex", altText, contents: { type: "carousel", contents: top3.map((school, i) => schoolBubble(school, i + 1, photos.get(school.schoolId), candidates.includes(school.schoolId))) } };
}

module.exports = { buildResultFlex };
