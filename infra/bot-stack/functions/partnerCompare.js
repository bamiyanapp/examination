"use strict";

// 夫婦（2人の保護者）の価値観を比べ、一致する点と、違う点（話し合いのポイント）を出す（examination#997。段階7）。
// 比べるのは、領域ごとの重視度の「強い・ふつう・弱い」。確信度が「中」以上の領域だけ（確信が低い領域は、決めつけない）。
// 診断の回答・反応・子どもの様子の自由入力は、使わない（要約の重視度・確信度だけ。#1024 の方針と同じ）

const { CATEGORIES } = require("./schoolData/valuesQuestions");

const STRONG = 65;
const WEAK = 35;
const CONFIDENT = ["mid", "high"];

function levelOf(value) {
  if (value >= STRONG) return "強い";
  return value <= WEAK ? "弱い" : "ふつう";
}
// NaN・文字列などの壊れた重視度は、levelOfで「ふつう」に倒れて
// 一致・違いを誤って出すため、有限の数値でなければ比べられない扱いにする。
const isKnown = (values, key) =>
  Number.isFinite(values?.importance?.[key]) && CONFIDENT.includes(values.confidence?.[key]);

/**
 * @param {{importance: object, confidence: object}|null} self 自分の要約
 * @param {{importance: object, confidence: object}|null} partner パートナーの要約
 * @returns {{agree: string[], differ: {label: string, self: string, partner: string}[], unknown: string[]}|null} どちらかが診断前なら null
 */
function compareValues(self, partner) {
  if (!self || !partner) return null;
  const agree = [];
  const differ = [];
  const unknown = [];
  for (const { key, label } of CATEGORIES) {
    if (!isKnown(self, key) || !isKnown(partner, key)) {
      unknown.push(label);
      continue;
    }
    const mine = levelOf(self.importance[key]);
    const theirs = levelOf(partner.importance[key]);
    if (mine === theirs) agree.push(label);
    else differ.push({ label, self: mine, partner: theirs });
  }
  return { agree, differ, unknown };
}

// 「違う点」を、差の大きい順に並べる（強い⇔弱い を先に）。話し合いの優先順位の目安
function byGap(differ) {
  const rank = { 弱い: 0, ふつう: 1, 強い: 2 };
  return [...differ].sort((a, b) => Math.abs(rank[b.self] - rank[b.partner]) - Math.abs(rank[a.self] - rank[a.partner]));
}

module.exports = { compareValues, byGap, levelOf };
