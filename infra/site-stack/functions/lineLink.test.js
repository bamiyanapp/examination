"use strict";

import { describe, it, expect, vi } from "vitest";
import { createLineLink } from "./lineLink";

// examination#708: checkAuth.jsから抽出したLINE連携の回帰テスト。
class Cmd {
  constructor(input) {
    this.input = input;
  }
}
class GetItemCommand extends Cmd {}
class PutItemCommand extends Cmd {}

function setup({ linkItem, payload, allowed = true } = {}) {
  const ddb = {
    send: vi.fn(async (command) => {
      if (command instanceof GetItemCommand) return linkItem ? { Item: linkItem } : {};
      return {};
    }),
  };
  const api = createLineLink({
    ddb,
    GetItemCommand,
    PutItemCommand,
    linksTableName: "line-links",
    codesTableName: "line-link-codes",
    codeTtlSeconds: 600,
    parseCookies: () => ({ id_token: "token" }),
    cognitoTokens: { verifyIdToken: vi.fn(async () => payload) },
    isAllowedEmail: vi.fn(async () => allowed),
    forbiddenResponse: () => ({ status: "403" }),
    jsonResponse: (status, _description, body) => ({ status: String(status), body: JSON.stringify(body) }),
  });
  return { api, ddb };
}

const linePayload = {
  identities: [{ providerName: "LINE", userId: "line-1" }],
};

describe("lineLink (examination#708)", () => {
  it("emailがあるトークンはそのまま返す", async () => {
    const { api, ddb } = setup();
    const payload = { email: "me@example.com" };
    await expect(api.resolveLinePayload(payload)).resolves.toBe(payload);
    expect(ddb.send).not.toHaveBeenCalled();
  });

  it("LINEログインは連携済みメールを小文字で補う", async () => {
    const { api } = setup({ linkItem: { email: { S: "Me@Example.com" } } });
    await expect(api.resolveLinePayload(linePayload)).resolves.toMatchObject({
      email: "me@example.com",
    });
  });

  it("未連携LINEはlineUnlinkedになり、Cookie検証では未認証になる", async () => {
    const { api } = setup({ payload: linePayload });
    await expect(api.resolveLinePayload(linePayload)).resolves.toMatchObject({ lineUnlinked: true });
    await expect(api.verifyIdTokenFromCookie({ headers: {} })).resolves.toBeNull();
    expect(api.lineUnlinkedResponse().status).toBe("403");
  });

  it("連携コード発行は6桁コードを保存して返す", async () => {
    const { api, ddb } = setup({ payload: { email: "me@example.com" } });
    const result = await api.handleLinkLineApi({ method: "POST", headers: {} });
    expect(result.status).toBe("200");
    const body = JSON.parse(result.body);
    expect(body.code).toMatch(/^\d{6}$/);
    expect(body.expiresInSeconds).toBe(600);
    const put = ddb.send.mock.calls.map((c) => c[0]).find((c) => c instanceof PutItemCommand);
    expect(put.input.TableName).toBe("line-link-codes");
    expect(put.input.Item.email.S).toBe("me@example.com");
  });

  it("許可されていないユーザーはコードを発行できない", async () => {
    const { api, ddb } = setup({ payload: { email: "me@example.com" }, allowed: false });
    const result = await api.handleLinkLineApi({ method: "POST", headers: {} });
    expect(result.status).toBe("403");
    expect(ddb.send).not.toHaveBeenCalled();
  });
});
