import { describe, it, expect, vi, afterEach } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { MENU_NAME, BUTTONS, buildRichMenu, staleMenuIds, register } = require("./line-rich-menu");
const { MENU_ITEMS, MINI_APP_URL, menuQuickReply } = require("../functions/lineMenu");

afterEach(() => vi.unstubAllGlobals());

describe("buildRichMenu", () => {
  it("3つのボタンを、隙間なく横に並べる", () => {
    const menu = buildRichMenu();
    expect(menu.areas).toHaveLength(3);
    expect(menu.size).toEqual({ width: 2500, height: 843 });
    const widths = menu.areas.map((a) => a.bounds.width);
    expect(widths.reduce((a, b) => a + b, 0)).toBe(2500);
    menu.areas.forEach((area, i) => {
      expect(area.bounds.x).toBe(menu.areas.slice(0, i).reduce((s, a) => s + a.bounds.width, 0));
      expect(area.bounds.height).toBe(843);
    });
  });

  it("左から、アプリを開く・学校選び・面接練習の順。後ろの2つは、クイックリプライと同じ開始キーワードを送る。質問を登録は、ボタンにしない", () => {
    const actions = buildRichMenu().areas.map((a) => a.action);
    expect(actions[0]).toEqual({ type: "uri", label: "アプリを開く", uri: MINI_APP_URL });
    expect(actions.slice(1).map((a) => [a.type, a.text])).toEqual(MENU_ITEMS.map((m) => ["message", m.text]));
    expect(actions.slice(1).map((a) => a.text)).toEqual(["学校選び", "面接練習"]);
    expect(actions).toEqual(BUTTONS);
    expect(actions.some((a) => a.text === "質問を登録")).toBe(false);
  });

  it("ミニアプリのURLは、LIFF IDのURLで、クイックリプライの「アプリを開く」も、同じURLを開く", () => {
    expect(MINI_APP_URL).toBe("https://miniapp.line.me/2013017173-Q3eHRcdF");
    const first = menuQuickReply().items[0];
    expect(first.action).toEqual({ type: "uri", label: "アプリを開く", uri: MINI_APP_URL });
  });

  it("LINEの上限（ラベル20文字・チャットバー14文字・領域20個）以内。URIは、1000文字以内", () => {
    const menu = buildRichMenu();
    expect(menu.chatBarText.length).toBeLessThanOrEqual(14);
    expect(menu.areas.length).toBeLessThanOrEqual(20);
    for (const a of menu.areas) expect(a.action.label.length).toBeLessThanOrEqual(20);
    for (const a of menu.areas) if (a.action.type === "uri") expect(a.action.uri.length).toBeLessThanOrEqual(1000);
  });
});

describe("staleMenuIds", () => {
  it("同じ名前のメニューだけを、削除の対象にする", () => {
    const menus = [
      { richMenuId: "a", name: MENU_NAME },
      { richMenuId: "b", name: "other" },
      { richMenuId: "c", name: MENU_NAME },
    ];
    expect(staleMenuIds(menus)).toEqual(["a", "c"]);
  });
});

describe("register", () => {
  it("新しいメニューを作って既定にしてから、古いメニューを消す", async () => {
    const calls = [];
    vi.stubGlobal("fetch", async (url, init) => {
      calls.push(`${init.method} ${url}`);
      let body = {};
      if (url.endsWith("/richmenu/list")) body = { richmenus: [{ richMenuId: "old", name: MENU_NAME }] };
      if (init.method === "POST" && url.endsWith("/v2/bot/richmenu")) body = { richMenuId: "new" };
      return { ok: true, status: 200, text: async () => JSON.stringify(body) };
    });
    const result = await register("token", { image: Buffer.from("png") });
    expect(result).toEqual({ richMenuId: "new", removed: ["old"] });
    expect(calls).toEqual([
      "GET https://api.line.me/v2/bot/richmenu/list",
      "POST https://api.line.me/v2/bot/richmenu",
      "POST https://api-data.line.me/v2/bot/richmenu/new/content",
      "POST https://api.line.me/v2/bot/user/all/richmenu/new",
      "DELETE https://api.line.me/v2/bot/richmenu/old",
    ]);
  });

  it("APIが失敗したら、どの呼び出しかを示して例外にする。古いメニューは消さない", async () => {
    const calls = [];
    vi.stubGlobal("fetch", async (url, init) => {
      calls.push(`${init.method} ${url}`);
      if (url.endsWith("/richmenu/list")) return { ok: true, status: 200, text: async () => JSON.stringify({ richmenus: [{ richMenuId: "old", name: MENU_NAME }] }) };
      return { ok: false, status: 400, text: async () => "bad request" };
    });
    await expect(register("token", { image: Buffer.from("png") })).rejects.toThrow(/POST .*\/v2\/bot\/richmenu が失敗しました（400）/);
    expect(calls.some((c) => c.startsWith("DELETE"))).toBe(false);
  });
});
