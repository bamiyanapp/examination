"use strict";

// LINE botのリッチメニュー（トーク画面の下に、常に出る3つのボタン。examination#860・#893）を登録する。
// 2つは、開始キーワードを送るボタン（面接練習・学校選び）。3つ目は、LINEミニアプリ（おうち受験ラボ）を開くボタン。
// 「質問を登録」は、ボタンにしない（キーワードを送る操作は、残る）
// GitHub Actionsの手動実行（.github/workflows/register-line-rich-menu.yml）から呼ぶ。
// 何度実行しても同じ結果になる: 同じ名前の古いメニューを削除し、作り直して、全員の既定にする。
// 画像（line-rich-menu.png。2500×843。3つのボタン）と、ボタンの文言・URLは、functions/lineMenu.jsと同じ
const fs = require("node:fs");
const path = require("node:path");
const { MENU_ITEMS, MINI_APP_URL, MINI_APP_LABEL } = require("../functions/lineMenu");

const MENU_NAME = "examination-main-menu";
const CHAT_BAR_TEXT = "メニュー";
const SIZE = { width: 2500, height: 843 };
const IMAGE_PATH = path.join(__dirname, "line-rich-menu.png");
// 左から順に並べる。画像（line-rich-menu.png）の並びと、同じにすること
const BUTTONS = [
  ...MENU_ITEMS.map(({ label, text }) => ({ type: "message", label, text })),
  { type: "uri", label: MINI_APP_LABEL, uri: MINI_APP_URL },
];

const API = "https://api.line.me";
const API_DATA = "https://api-data.line.me";

// ボタンを、横に均等に並べる（端数は、最後のボタンに足す）
function buildRichMenu(buttons = BUTTONS, size = SIZE) {
  const width = Math.floor(size.width / buttons.length);
  return {
    size,
    selected: true,
    name: MENU_NAME,
    chatBarText: CHAT_BAR_TEXT,
    areas: buttons.map((action, i) => ({
      bounds: {
        x: i * width,
        y: 0,
        width: i === buttons.length - 1 ? size.width - i * width : width,
        height: size.height,
      },
      action,
    })),
  };
}

// 削除する、同じ名前の古いメニューのID
function staleMenuIds(menus, name = MENU_NAME) {
  return menus.filter((m) => m.name === name).map((m) => m.richMenuId);
}

async function call(token, method, url, { json, body, contentType } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  if (json !== undefined) headers["Content-Type"] = "application/json";
  if (contentType) headers["Content-Type"] = contentType;
  // 実行は、GitHub Actions（Node 24）のみ。eslintの対応範囲（Node 20以上）では、fetchが実験扱いになる
  // eslint-disable-next-line n/no-unsupported-features/node-builtins
  const res = await fetch(url, { method, headers, body: json !== undefined ? JSON.stringify(json) : body });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} が失敗しました（${res.status}）: ${text}`);
  return text ? JSON.parse(text) : {};
}

async function register(token, { image = fs.readFileSync(IMAGE_PATH) } = {}) {
  const { richmenus } = await call(token, "GET", `${API}/v2/bot/richmenu/list`);
  // 先に新しいメニューを作って既定にし、そのあとで古いものを消す（途中で失敗しても、メニューが消えない）
  const { richMenuId } = await call(token, "POST", `${API}/v2/bot/richmenu`, { json: buildRichMenu() });
  await call(token, "POST", `${API_DATA}/v2/bot/richmenu/${richMenuId}/content`, { body: image, contentType: "image/png" });
  await call(token, "POST", `${API}/v2/bot/user/all/richmenu/${richMenuId}`);
  const removed = staleMenuIds(richmenus || []);
  for (const id of removed) await call(token, "DELETE", `${API}/v2/bot/richmenu/${id}`);
  return { richMenuId, removed };
}

async function main() {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) throw new Error("LINE_CHANNEL_ACCESS_TOKEN が未設定です");
  const { richMenuId, removed } = await register(token);
  const summary = `### LINE リッチメニューを登録しました\n\n- 新しいメニューID: \`${richMenuId}\`\n- 置き換えた古いメニュー: ${removed.length}件\n`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { MENU_NAME, BUTTONS, buildRichMenu, staleMenuIds, register };
