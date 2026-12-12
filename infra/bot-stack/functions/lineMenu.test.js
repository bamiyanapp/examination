import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { PRACTICE_ROLE_CHOICES, MENU_ITEMS, MENU_REPLY, menuQuickReply, toMessage } = require("./lineMenu");

describe("lineMenu", () => {
  it("文字列の返信は、ボタンなしのテキストメッセージにする", () => {
    expect(toMessage("こんにちは")).toEqual({ type: "text", text: "こんにちは" });
  });

  it("メニューの返信は、ボタンを持つ", () => {
    const message = toMessage(MENU_REPLY);
    expect(message.type).toBe("text");
    expect(message.quickReply.items.map((i) => i.action.label)).toEqual(["アプリを開く", "学校選び", "面接練習", "学校について質問する"]);
  });

  it("ボタンを押すと、各機能の開始キーワードが送られる", () => {
    for (const item of menuQuickReply().items.slice(1)) {
      expect(item.action).toMatchObject({ type: "message" });
      // 学校についての質問は、クイックリプライだけのボタン（リッチメニューには、領域が無い。examination#1201）
      expect([...MENU_ITEMS.map((m) => m.text), "学校について質問する"]).toContain(item.action.text);
    }
  });

  it("ボタンのラベルは、LINEの上限（20文字）以内", () => {
    for (const item of menuQuickReply().items) expect(item.action.label.length).toBeLessThanOrEqual(20);
  });

  it("選択肢つきの返信は、その選択肢をクイックリプライ（メッセージ送信）にする", () => {
    const message = toMessage({ text: "設置形態は？", choices: ["国立", "私立"] });
    expect(message.text).toBe("設置形態は？");
    expect(message.quickReply.items.map((i) => i.action)).toEqual([
      { type: "message", label: "国立", text: "国立" },
      { type: "message", label: "私立", text: "私立" },
    ]);
  });

  it("選択肢は、LINEの上限（13個）に切り詰め、ラベルは20文字までにする", () => {
    const choices = Array.from({ length: 20 }, (_, i) => `選択肢${i}`.padEnd(30, "あ"));
    const { items } = toMessage({ text: "x", choices }).quickReply;
    expect(items).toHaveLength(13);
    expect(items[0].action.label).toHaveLength(20);
    expect(items[0].action.text).toHaveLength(30);
  });

  it("面接練習の「誰向けか」は、本人・父・母のボタンになる（examination#926）", () => {
    expect(PRACTICE_ROLE_CHOICES).toEqual(["本人", "父", "母"]);
    const message = toMessage({ text: "誰の面接練習をしますか？", choices: PRACTICE_ROLE_CHOICES });
    expect(message.quickReply.items.map((i) => i.action.text)).toEqual(["本人", "父", "母"]);
  });
});
