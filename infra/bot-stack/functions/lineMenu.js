"use strict";

// LINE botのメニュー（examination#860）。ボタン（クイックリプライ）を押すと、そのキーワードが
// ユーザーの発言として送られ、各機能が始まる。LINEのAPIも会話状態も使わない純粋な部品
// 並びは、左から（クイックリプライ・リッチメニューとも）「アプリを開く」「学校選び」「面接練習」
const MENU_ITEMS = [
  { label: "学校選び", text: "学校選び" },
  { label: "面接練習", text: "面接練習" },
];
// クイックリプライだけに足すボタン。リッチメニュー（画像の領域が3つ。scripts/line-rich-menu.js）は、MENU_ITEMSから作るため、含めない（examination#1201）
const QUICK_REPLY_ONLY_ITEMS = [{ label: "学校について質問する", text: "学校について質問する" }];

// LINEミニアプリ（おうち受験ラボ。examination#893）。LIFF IDは、公開されている値（秘密ではない）。
// リッチメニュー（scripts/line-rich-menu.js）と、クイックリプライの「アプリを開く」ボタンが、同じURLを開く
const MINI_APP_LIFF_ID = "2013017173-Q3eHRcdF";
const MINI_APP_URL = `https://miniapp.line.me/${MINI_APP_LIFF_ID}`;
const MINI_APP_LABEL = "アプリを開く";

// 面接練習の「誰向けか」の選択肢（クイックリプライ。examination#926）。lineWebhook.jsのROLE_ALIASESの正規の呼び名と同じ
const PRACTICE_ROLE_CHOICES = Object.freeze(["本人", "父", "母"]);

const MENU_KEYWORD = "メニュー";
const MENU_TEXT = "始めたいものを、下のボタンから選んでください。";

// handleTextMessageが返す「ボタンつきの返信」の印。文字列だけの返信と、見分ける
const MENU_REPLY = Object.freeze({ text: MENU_TEXT, menu: true });

function menuQuickReply() {
  return {
    items: [
      { type: "action", action: { type: "uri", label: MINI_APP_LABEL, uri: MINI_APP_URL } },
      ...[...MENU_ITEMS, ...QUICK_REPLY_ONLY_ITEMS].map(({ label, text }) => ({ type: "action", action: { type: "message", label, text } })),
    ],
  };
}

// 選択肢（ボタンの文言＝送られる言葉）から、クイックリプライを作る。LINEの制約: 最大13個・ラベル20文字まで
const MAX_QUICK_REPLY_ITEMS = 13;
const MAX_QUICK_REPLY_LABEL = 20;
function choicesQuickReply(choices) {
  return {
    items: choices.slice(0, MAX_QUICK_REPLY_ITEMS).map((text) => ({
      type: "action",
      action: { type: "message", label: text.slice(0, MAX_QUICK_REPLY_LABEL), text },
    })),
  };
}

// 返信の値（文字列、MENU_REPLY、または{text, choices}）から、LINEのメッセージオブジェクトを作る
function toMessage(reply) {
  if (typeof reply === "string") return { type: "text", text: reply };
  if (Array.isArray(reply.choices) && reply.choices.length > 0) {
    return { type: "text", text: reply.text, quickReply: choicesQuickReply(reply.choices) };
  }
  return { type: "text", text: reply.text, ...(reply.menu ? { quickReply: menuQuickReply() } : {}) };
}

// 返信の値から、LINEへ送るメッセージの配列を作る。カード（flex）があれば、カードを先に、文面（とボタン）を後に送る
function toMessages(reply) {
  const message = toMessage(reply);
  if (typeof reply === "object" && reply.flex) return [reply.flex, message];
  return [message];
}

module.exports = {
  PRACTICE_ROLE_CHOICES,
  toMessages, MENU_ITEMS, MINI_APP_URL, MINI_APP_LABEL, MENU_KEYWORD, MENU_TEXT, MENU_REPLY, menuQuickReply, toMessage };
