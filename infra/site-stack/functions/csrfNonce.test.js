import { describe, it, expect, vi } from "vitest";
import { createCsrfNonce } from "./csrfNonce.js";

class PutItemCommand {
  constructor(input) {
    this.input = input;
    this.kind = "put";
  }
}
class DeleteItemCommand {
  constructor(input) {
    this.input = input;
    this.kind = "delete";
  }
}

const make = (send, now = () => 1_000_000_000) =>
  createCsrfNonce({
    ddb: { send },
    PutItemCommand,
    DeleteItemCommand,
    tableName: "csrf-table",
    ttlSeconds: 300,
    now,
    randomHex: () => "abc123",
  });

describe("createCsrfNonce（ログインCSRF対策のnonce。examination#1285）", () => {
  it("issue: nonceを保存し、有効期限（現在+ttl秒）つきで返す", async () => {
    const send = vi.fn().mockResolvedValue({});
    const nonce = await make(send).issueCsrfNonce();
    expect(nonce).toBe("abc123");
    const cmd = send.mock.calls[0][0];
    expect(cmd.kind).toBe("put");
    expect(cmd.input.TableName).toBe("csrf-table");
    expect(cmd.input.Item.nonce).toEqual({ S: "abc123" });
    expect(cmd.input.Item.expiresAt).toEqual({ N: String(1_000_000 + 300) });
  });

  it("consume: 未使用・期限内なら、削除してtrueを返す（検証と削除を同時に行う）", async () => {
    const send = vi.fn().mockResolvedValue({});
    await expect(make(send).consumeCsrfNonce("abc123")).resolves.toBe(true);
    const cmd = send.mock.calls[0][0];
    expect(cmd.kind).toBe("delete");
    expect(cmd.input.Key).toEqual({ nonce: { S: "abc123" } });
    expect(cmd.input.ConditionExpression).toContain("attribute_exists");
    expect(cmd.input.ConditionExpression).toContain("expiresAt > :now");
    expect(cmd.input.ExpressionAttributeValues[":now"]).toEqual({ N: "1000000" });
  });

  it("consume: 使用済み・期限切れ・存在しない（条件違反）ならfalse", async () => {
    const send = vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "ConditionalCheckFailedException" }));
    await expect(make(send).consumeCsrfNonce("abc123")).resolves.toBe(false);
  });

  it("consume: nonceが空なら、DynamoDBを呼ばずにfalse", async () => {
    const send = vi.fn();
    await expect(make(send).consumeCsrfNonce("")).resolves.toBe(false);
    await expect(make(send).consumeCsrfNonce(undefined)).resolves.toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("consume: 条件違反以外のエラーは、握りつぶさず投げる", async () => {
    const send = vi.fn().mockRejectedValue(Object.assign(new Error("boom"), { name: "InternalServerError" }));
    await expect(make(send).consumeCsrfNonce("abc123")).rejects.toThrow("boom");
  });
});
