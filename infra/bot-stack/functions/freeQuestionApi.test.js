import { describe, it, expect, vi } from "vitest";
import { createHandler } from "./freeQuestionApi.js";

// アプリの画面からの質問API（examination#1177。#1017 の段階3）

const school = { id: "kunimoto", name: "国本小学校", area: "東京都世田谷区", basic: {}, access: {}, progression: {}, admission: {}, sources: [{ type: "web", retrievedOn: "2026-12-10" }] };

function make(over = {}) {
  const deps = {
    verify: vi.fn().mockResolvedValue({ email: "a@example.com", familySlug: "tanaka" }),
    loadSchools: () => [school],
    callGemini: vi.fn().mockResolvedValue("国本小学校についての答えです"),
    checkLimit: vi.fn().mockResolvedValue(true),
    ...over,
  };
  return { deps, handler: createHandler(deps) };
}
const post = (body) => ({ requestContext: { http: { method: "POST" } }, headers: {}, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("POST /free-question", () => {
  it("答えと、更新した履歴を返す", async () => {
    const { handler } = make();
    const res = await handler(post({ text: "国本小学校について教えて" }));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(true);
    expect(body.answer).toContain("国本小学校");
    expect(body.history).toEqual([{ q: "国本小学校について教えて", a: body.answer }]);
  });

  it("履歴を、AIへの入力に足す", async () => {
    const { handler, deps } = make();
    await handler(post({ text: "そこは、どう？", history: [{ q: "国本小学校について", a: "前の答え" }] }));
    const messages = deps.callGemini.mock.calls[0][0];
    expect(messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
  });

  it("上限に達したときは、履歴を変えず、ok:false で返す", async () => {
    const { handler } = make({ checkLimit: vi.fn().mockResolvedValue(false) });
    const history = [{ q: "前の質問", a: "前の答え" }];
    const res = await handler(post({ text: "質問", history }));
    const body = JSON.parse(res.body);
    expect(res.statusCode).toBe(200);
    expect(body.ok).toBe(false);
    expect(body.history).toEqual(history);
  });

  it("認証なしは403", async () => {
    const { handler, deps } = make({ verify: vi.fn().mockResolvedValue(null) });
    expect((await handler(post({ text: "質問" }))).statusCode).toBe(403);
    expect(deps.callGemini).not.toHaveBeenCalled();
  });

  it("POST以外は405", async () => {
    const { handler } = make();
    expect((await handler({ requestContext: { http: { method: "GET" } }, headers: {} })).statusCode).toBe(405);
  });

  it.each([["不正なJSON", "{"], ["textが無い", {}], ["textが文字列でない", { text: 1 }], ["textが空", { text: "  " }]])("%s は400", async (_n, body) => {
    const { handler, deps } = make();
    expect((await handler(post(body))).statusCode).toBe(400);
    expect(deps.callGemini).not.toHaveBeenCalled();
  });

  it("長すぎる質問は400", async () => {
    const { handler } = make();
    const res = await handler(post({ text: "あ".repeat(401) }));
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).error).toContain("400字");
  });

  it("不正な履歴は、無視して答える", async () => {
    const { handler } = make();
    const res = await handler(post({ text: "質問", history: "壊れた" }));
    expect(res.statusCode).toBe(200);
  });
});
