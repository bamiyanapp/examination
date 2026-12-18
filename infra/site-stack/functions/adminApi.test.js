"use strict";

import { describe, it, expect, vi } from "vitest";
import { createAdminApi } from "./adminApi";

// examination#708: checkAuth.jsから抽出した管理API・家族作成APIの回帰テスト。
function setup(overrides = {}) {
  const deps = {
    verifyIdTokenFromCookie: vi.fn(async () => ({ email: "Me@Example.com" })),
    getAllowedEmailRecord: vi.fn(async () => ({ email: "me@example.com", familySlug: "fam" })),
    isAllowedEmail: vi.fn(async () => false),
    listAllowedEmails: vi.fn(async () => [{ email: "me@example.com" }]),
    addAllowedEmail: vi.fn(async () => {}),
    removeAllowedEmail: vi.fn(async () => {}),
    deleteFamily: vi.fn(async () => {}),
    deleteFamilyDataRemote: vi.fn(async () => true),
    createFamily: vi.fn(async () => ({ slug: "new-fam", situation: "" })),
    e2eTestUserEmail: "e2e-test@example.com",
    e2eTestHeader: "x-e2e-test",
    forbiddenResponse: () => ({ status: "403" }),
    jsonResponse: (status, _description, body) => ({ status: String(status), body: JSON.stringify(body) }),
    parseJsonBody: (request) => request.bodyObject || null,
    ...overrides,
  };
  return { api: createAdminApi(deps), deps };
}

describe("adminApi (examination#708)", () => {
  it("未ログインの管理APIは403", async () => {
    const { api } = setup({ verifyIdTokenFromCookie: vi.fn(async () => null) });
    const result = await api.handleAdminEmailsApi({ method: "GET", headers: {} });
    expect(result.status).toBe("403");
  });

  it("GETは自分の家族の許可メール一覧を返す", async () => {
    const { api, deps } = setup();
    const result = await api.handleAdminEmailsApi({ method: "GET", headers: {} });
    expect(result.status).toBe("200");
    expect(deps.listAllowedEmails).toHaveBeenCalledWith("fam");
    expect(JSON.parse(result.body).emails).toEqual([{ email: "me@example.com" }]);
  });

  it("不正なメールアドレスの追加は400", async () => {
    const { api, deps } = setup();
    const result = await api.handleAdminEmailsApi({
      method: "POST",
      headers: {},
      bodyObject: { email: "not-an-email", action: "add" },
    });
    expect(result.status).toBe("400");
    expect(deps.addAllowedEmail).not.toHaveBeenCalled();
  });

  it("既に所属しているメールアドレスの追加は400", async () => {
    const { api, deps } = setup({ isAllowedEmail: vi.fn(async () => true) });
    const result = await api.handleAdminEmailsApi({
      method: "POST",
      headers: {},
      bodyObject: { email: "other@example.com", action: "add" },
    });
    expect(result.status).toBe("400");
    expect(deps.addAllowedEmail).not.toHaveBeenCalled();
  });

  it("他家族のメンバー削除は404", async () => {
    const { api, deps } = setup();
    const result = await api.handleAdminEmailsApi({
      method: "POST",
      headers: {},
      bodyObject: { email: "stranger@example.com", action: "remove" },
    });
    expect(result.status).toBe("404");
    expect(deps.removeAllowedEmail).not.toHaveBeenCalled();
  });

  it("家族作成はログイン済みならslugを返し、E2E判定を渡す", async () => {
    const { api, deps } = setup({
      verifyIdTokenFromCookie: vi.fn(async () => ({ email: "e2e-test@example.com" })),
    });
    const result = await api.handleFamiliesApi({
      method: "POST",
      headers: { "x-e2e-test": [{ value: "1" }] },
      bodyObject: { situation: "s" },
    });
    expect(result.status).toBe("200");
    expect(JSON.parse(result.body)).toEqual({ slug: "new-fam", situation: "" });
    expect(deps.createFamily).toHaveBeenCalledWith({
      email: "e2e-test@example.com",
      situation: "s",
      isE2ETest: true,
    });
  });

  it("家族作成のGETは405", async () => {
    const { api } = setup();
    const result = await api.handleFamiliesApi({ method: "GET", headers: {} });
    expect(result.status).toBe("405");
  });
});
