"use strict";

import { describe, it, expect, vi } from "vitest";
import { createUserSessionApi } from "./userSessionApi";

// examination#708: checkAuth.jsから抽出したユーザー情報・短期トークンの回帰テスト。
class PutItemCommand {
  constructor(input) {
    this.input = input;
  }
}
class UpdateItemCommand {
  constructor(input) {
    this.input = input;
  }
}

function setup({ payload, allowed = true, withinLimit = true } = {}) {
  const ddb = { send: vi.fn(async () => ({})) };
  const incrementAndCheckDailyLimit = vi.fn(async () => withinLimit);
  const api = createUserSessionApi({
    ddb,
    PutItemCommand,
    UpdateItemCommand,
    incrementAndCheckDailyLimit,
    voiceTokensTableName: "voice-tokens",
    voiceTokenTtlSeconds: 3600,
    issuanceTableName: "voice-token-issuance",
    dailyLimit: 1000,
    e2eDailyLimit: 20000,
    e2eTestUserEmail: "e2e-test@example.com",
    verifyIdTokenFromCookie: vi.fn(async () => payload),
    isAllowedEmail: vi.fn(async () => allowed),
    forbiddenResponse: () => ({ status: "403" }),
    jsonResponse: (status, _description, body) => ({ status: String(status), body: JSON.stringify(body) }),
  });
  return { api, ddb, incrementAndCheckDailyLimit };
}

describe("userSessionApi (examination#708)", () => {
  it("発行上限はE2Eテストユーザーだけ緩い", () => {
    const { api } = setup();
    expect(api.voiceTokenDailyLimit("me@example.com")).toBe(1000);
    expect(api.voiceTokenDailyLimit("e2e-test@example.com")).toBe(20000);
  });

  it("handleMeApiはログイン中ユーザー情報を返す", async () => {
    const { api } = setup({ payload: { email: "me@example.com", name: "私" } });
    const result = await api.handleMeApi({ method: "GET", headers: {} });
    expect(result.status).toBe("200");
    expect(JSON.parse(result.body)).toEqual({ email: "me@example.com", name: "私", picture: "" });
  });

  it("handleVoiceTokenApiは上限内ならトークンを保存して返す", async () => {
    const { api, ddb, incrementAndCheckDailyLimit } = setup({
      payload: { email: "Me@Example.com" },
    });
    const result = await api.handleVoiceTokenApi({ method: "POST", headers: {} });
    expect(result.status).toBe("200");
    const body = JSON.parse(result.body);
    expect(body.token).toMatch(/^[0-9a-f]{64}$/);
    expect(body.expiresInSeconds).toBe(3600);
    expect(incrementAndCheckDailyLimit).toHaveBeenCalledWith(
      expect.objectContaining({ identifier: "me@example.com", limit: 1000 })
    );
    expect(ddb.send.mock.calls[0][0].input.TableName).toBe("voice-tokens");
  });

  it("上限到達時は429でトークンを保存しない", async () => {
    const { api, ddb } = setup({ payload: { email: "me@example.com" }, withinLimit: false });
    const result = await api.handleVoiceTokenApi({ method: "POST", headers: {} });
    expect(result.status).toBe("429");
    expect(ddb.send).not.toHaveBeenCalled();
  });

  it("未認証・未許可は403", async () => {
    const unauthenticated = setup({ payload: null });
    await expect(
      unauthenticated.api.handleVoiceTokenApi({ method: "POST", headers: {} })
    ).resolves.toMatchObject({ status: "403" });
    const notAllowed = setup({ payload: { email: "me@example.com" }, allowed: false });
    await expect(
      notAllowed.api.handleMeApi({ method: "GET", headers: {} })
    ).resolves.toMatchObject({ status: "403" });
  });
});
