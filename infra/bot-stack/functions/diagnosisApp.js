"use strict";

// アプリの画面から、価値観診断に答えるための、サーバー側の処理（examination#1155。#942 の段階5b）。
// 記録・検証は、LINEの診断と同じ（schoolData/valuesDiagnosis.js）。質問・カードの重み（weights）は、返さない。
// 設計: docs/values-diagnosis-design.md

const d = require("./schoolData/valuesDiagnosis");

const toState = (saved) => ({ ...d.emptyDiagnosis(), ...(saved ?? {}) });

// 保存する形（プロフィール・更新日時は、サーバー側で導出する）
const toInput = (state) => ({
  childNote: state.childNote,
  answers: state.answers,
  rephrased: state.rephrased,
  order: state.order,
  reactions: state.reactions,
  reactionOrder: state.reactionOrder,
  schoolReactions: state.schoolReactions,
  adjust: state.adjust,
  levels: state.levels,
});

// 場面の質問を、表示用にする。聞き直し（rephrase）は、場面を変えた文言・選択肢の言い換えを使う
function describeScenario(scenario, { rephrase = false } = {}) {
  const re = rephrase ? scenario.rephrase : null;
  return {
    id: scenario.id,
    prompt: re?.prompt ?? scenario.prompt,
    options: scenario.options.map((o) => ({ id: o.id, label: re?.labels?.[o.id] ?? o.label })),
    rephrase,
  };
}

const describeCard = (card) => ({ id: card.id, title: card.title, text: card.text });

// 次にすること。kind は、scenario（場面の質問）・card（学校像カード）・done（終了）
function describeStep(state) {
  const step = d.nextStep(state);
  const profile = d.computeProfile(state);
  const progress = { answered: state.order.length, reacted: state.reactionOrder.length };
  if (step.kind === "scenario") return { kind: "scenario", scenario: describeScenario(step.scenario), progress };
  if (step.kind === "rephrase") return { kind: "scenario", scenario: describeScenario(step.scenario, { rephrase: true }), progress };
  if (step.kind === "card") return { kind: "card", card: describeCard(step.card), progress };
  if (step.kind === "suggest-cards") {
    const card = d.nextCard(state);
    return card ? { kind: "card", card: describeCard(card), progress } : { kind: "done", profile, progress };
  }
  return { kind: "done", profile, progress };
}

const currentStep = (saved) => describeStep(toState(saved));

// 回答・反応・確定した扱い（Must/Want/Avoid）を足した、保存する入力と、状態。
// body: { kind: "scenario"|"card", id, value, rephrase? }、{ kind: "levels", levels: { 領域: "must"|"want"|"avoid" } }、{ kind: "childNote", value: 文字列|null }
function applyAnswer(saved, body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw new d.DiagnosisError("JSONオブジェクトで渡してください");
  const state = toState(saved);
  let next;
  if (body.kind === "scenario") next = d.recordAnswer(state, String(body.id), body.value, { rephrase: body.rephrase === true });
  else if (body.kind === "card") next = d.recordReaction(state, String(body.id), body.value);
  else if (body.kind === "levels") next = d.recordLevels(state, body.levels);
  else if (body.kind === "childNote") next = d.recordChildNote(state, body.value);
  else throw new d.DiagnosisError("kind は scenario・card・levels・childNote のいずれかで指定してください");
  return { input: toInput(next), state: next };
}

module.exports = { describeStep, currentStep, applyAnswer, toState };
