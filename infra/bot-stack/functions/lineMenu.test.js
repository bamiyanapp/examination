import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { MENU_ITEMS, MENU_REPLY, menuQuickReply, toMessage } = require("./lineMenu");

describe("lineMenu", () => {
  it("文字列の返信は、ボタンなしのテキストメッセージにする", () => {
    expect(toMessage("こんにちは")).toEqual({ type: "text", text: "こんにちは" });
  });

  it("メニューの返信は、3つのボタンを持つ", () => {
    const message = toMessage(MENU_REPLY);
    expect(message.type).toBe("text");
    expect(message.quickReply.items.map((i) => i.action.label)).toEqual(["面接練習", "質問を登録", "学校選び", "アプリを開く"]);
  });

  it("ボタンを押すと、各機能の開始キーワードが送られる", () => {
    for (const item of menuQuickReply().items.slice(0, 3)) {
      expect(item.action).toMatchObject({ type: "message" });
      expect(MENU_ITEMS.map((m) => m.text)).toContain(item.action.text);
    }
  });

  it("ボタンのラベルは、LINEの上限（20文字）以内", () => {
    for (const item of menuQuickReply().items) expect(item.action.label.length).toBeLessThanOrEqual(20);
  });
});
