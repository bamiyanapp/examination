"use strict";

import { describe, it, expect, vi } from "vitest";
import { createFamilies } from "./families";

// examination#708: checkAuth.jsから抽出した家族作成・削除の回帰テスト。
class Cmd {
  constructor(input) {
    this.input = input;
  }
}
class PutItemCommand extends Cmd {}
class DeleteItemCommand extends Cmd {}

// https.requestの最小モック。statusCodeを返して即座にコールバックする。
function fakeHttps(statusCode = 200) {
  const requests = [];
  return {
    requests,
    request: vi.fn((options, callback) => {
      const req = {
        on: vi.fn(),
        destroy: vi.fn(),
        end: vi.fn((body) => {
          requests.push({ options, body });
          callback({ statusCode, resume: vi.fn() });
        }),
      };
      return req;
    }),
  };
}

function setup({ allowed = false, httpsStatus = 200 } = {}) {
  const ddb = { send: vi.fn(async () => ({})) };
  const https = fakeHttps(httpsStatus);
  const deps = {
    isAllowedEmail: vi.fn(async () => allowed),
    addAllowedEmail: vi.fn(async () => {}),
    removeAllowedEmail: vi.fn(async () => {}),
  };
  const api = createFamilies({
    ddb,
    PutItemCommand,
    DeleteItemCommand,
    tableName: "families",
    https,
    botApiHostname: "bot.example.com",
    internalApiSecret: "secret",
    ...deps,
  });
  return { api, ddb, https, deps };
}

describe("families (examination#708)", () => {
  it("isFamilyCreatePathは家族新規作成ページだけを許可する", () => {
    const { api } = setup();
    expect(api.isFamilyCreatePath("/family-create")).toBe(true);
    expect(api.isFamilyCreatePath("/family-create/")).toBe(true);
    expect(api.isFamilyCreatePath("/family-create/index.html")).toBe(true);
    expect(api.isFamilyCreatePath("/family-createx/")).toBe(false);
    expect(api.isFamilyCreatePath("/")).toBe(false);
  });

  it("createFamilyは家族行と作成者メンバーを作り、botへ通知する", async () => {
    const { api, ddb, https, deps } = setup();
    const result = await api.createFamily({
      email: "me@example.com",
      situation: "  小学校受験  ",
      isE2ETest: false,
    });
    expect(result.slug).toMatch(/^[0-9a-f]{12}$/);
    expect(result.situation).toBe("小学校受験");
    const put = ddb.send.mock.calls[0][0];
    expect(put).toBeInstanceOf(PutItemCommand);
    expect(put.input.TableName).toBe("families");
    expect(put.input.ConditionExpression).toBe("attribute_not_exists(slug)");
    expect(deps.addAllowedEmail).toHaveBeenCalledWith("me@example.com", "me@example.com", result.slug);
    expect(https.requests).toHaveLength(1);
    expect(https.requests[0].options.path).toBe("/internal/notify-family-created");
    expect(https.requests[0].options.headers["X-Internal-Secret"]).toBe("secret");
    expect(JSON.parse(https.requests[0].body)).toEqual({
      email: "me@example.com",
      situation: "小学校受験",
      familySlug: result.slug,
    });
  });

  it("既に家族に所属している・シチュエーション空は400で何も書かない", async () => {
    const allowedSetup = setup({ allowed: true });
    expect(
      await allowedSetup.api.createFamily({ email: "me@example.com", situation: "x", isE2ETest: false })
    ).toEqual({ status: 400, error: "既に家族に所属しています" });
    expect(allowedSetup.ddb.send).not.toHaveBeenCalled();

    const emptySetup = setup();
    expect(
      await emptySetup.api.createFamily({ email: "me@example.com", situation: "  ", isE2ETest: false })
    ).toEqual({ status: 400, error: "シチュエーションを入力してください" });
    expect(emptySetup.ddb.send).not.toHaveBeenCalled();
  });

  it("E2Eテスト時は合成メンバーで作成してその場で削除し、通知しない", async () => {
    const { api, ddb, https, deps } = setup({ allowed: true });
    const result = await api.createFamily({
      email: "e2e-test@example.com",
      situation: "テスト",
      isE2ETest: true,
    });
    const memberEmail = `e2e-test-family-create-${result.slug}@example.com`;
    expect(deps.addAllowedEmail).toHaveBeenCalledWith(memberEmail, memberEmail, result.slug);
    expect(deps.removeAllowedEmail).toHaveBeenCalledWith(memberEmail);
    expect(ddb.send.mock.calls.some((c) => c[0] instanceof DeleteItemCommand)).toBe(true);
    expect(https.requests).toHaveLength(0);
  });

  it("deleteFamilyDataRemoteは成否をbooleanで返す", async () => {
    const ok = setup({ httpsStatus: 200 });
    expect(await ok.api.deleteFamilyDataRemote("fam1", "me@example.com")).toBe(true);
    expect(ok.https.requests[0].options.path).toBe("/internal/delete-family-data");
    const ng = setup({ httpsStatus: 500 });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await ng.api.deleteFamilyDataRemote("fam1", "me@example.com")).toBe(false);
  });
});
