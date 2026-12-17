"use strict";

import { describe, it, expect, vi } from "vitest";
import { createAllowedEmails } from "./allowedEmails";

// examination#708: checkAuth.jsから抽出した許可メール処理の回帰テスト。
class Cmd {
  constructor(input) {
    this.input = input;
  }
}
class GetItemCommand extends Cmd {}
class PutItemCommand extends Cmd {}
class DeleteItemCommand extends Cmd {}
class ScanCommand extends Cmd {}

function setup(sendImpl) {
  const ddb = { send: vi.fn(sendImpl) };
  const collectItems = vi.fn(async () => [
    { email: { S: "b@example.com" }, addedBy: { S: "a@example.com" }, addedAt: { S: "2026-01-01" } },
    { email: { S: "a@example.com" } },
  ]);
  const api = createAllowedEmails({
    ddb,
    GetItemCommand,
    PutItemCommand,
    DeleteItemCommand,
    ScanCommand,
    collectItems,
    tableName: "allowed",
  });
  return { api, ddb, collectItems };
}

describe("allowedEmails (examination#708)", () => {
  it("許可済みメールはfamilySlugを返し、キャッシュで2回目のGetItemを省く", async () => {
    const { api, ddb } = setup(async () => ({ Item: { familySlug: { S: "fam1" } } }));
    expect(await api.getAllowedEmailRecord("A@Example.com")).toEqual({ familySlug: "fam1" });
    expect(await api.isAllowedEmail("a@example.com")).toBe(true);
    expect(ddb.send).toHaveBeenCalledTimes(1);
    expect(ddb.send.mock.calls[0][0].input.Key).toEqual({ email: { S: "a@example.com" } });
  });

  it("未許可・DynamoDBエラーは許可しない", async () => {
    const { api } = setup(async () => ({}));
    expect(await api.isAllowedEmail("x@example.com")).toBe(false);
    const failing = setup(async () => {
      throw new Error("ddb down");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await failing.api.isAllowedEmail("y@example.com")).toBe(false);
  });

  it("listAllowedEmailsはfamilySlugで絞り込み、メール順に返す", async () => {
    const { api, collectItems } = setup(async () => ({}));
    const list = await api.listAllowedEmails("fam1");
    expect(list.map((e) => e.email)).toEqual(["a@example.com", "b@example.com"]);
    expect(collectItems.mock.calls[0][2].ExpressionAttributeValues).toEqual({ ":slug": { S: "fam1" } });
  });

  it("add/removeは小文字化して書き込み、キャッシュを無効化する", async () => {
    const { api, ddb } = setup(async (cmd) =>
      cmd instanceof GetItemCommand ? { Item: {} } : {}
    );
    expect(await api.isAllowedEmail("a@example.com")).toBe(true);
    await api.addAllowedEmail("A@Example.com", "me@example.com", "fam1");
    const put = ddb.send.mock.calls.find((c) => c[0] instanceof PutItemCommand)[0];
    expect(put.input.Item.email).toEqual({ S: "a@example.com" });
    expect(put.input.Item.familySlug).toEqual({ S: "fam1" });
    await api.isAllowedEmail("a@example.com");
    const gets = ddb.send.mock.calls.filter((c) => c[0] instanceof GetItemCommand);
    expect(gets).toHaveLength(2); // 無効化後の再取得
    await api.removeAllowedEmail("a@example.com");
    expect(ddb.send.mock.calls.some((c) => c[0] instanceof DeleteItemCommand)).toBe(true);
  });
});
