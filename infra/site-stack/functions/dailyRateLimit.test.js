import { describe, it, expect, vi } from "vitest";
import { incrementAndCheckDailyLimit, rateLimitIdentifier, checkRateLimitFailOpen, createRateLimiter } from "./dailyRateLimit.js";

class UpdateItemCommand {
  constructor(input) {
    this.input = input;
  }
}
const conditionFailed = () => Object.assign(new Error("limit"), { name: "ConditionalCheckFailedException" });

describe("dailyRateLimit（1日の回数制限。examination#1285）", () => {
  describe("incrementAndCheckDailyLimit", () => {
    it("上限内なら、日付つきのキーで加算してtrue", async () => {
      const send = vi.fn().mockResolvedValue({});
      const ok = await incrementAndCheckDailyLimit({
        ddb: { send },
        UpdateItemCommand,
        tableName: "t",
        keyAttribute: "id",
        identifier: "who",
        limit: 5,
      });
      expect(ok).toBe(true);
      const { input } = send.mock.calls[0][0];
      expect(input.Key.id.S).toMatch(/^who#\d{4}-\d{2}-\d{2}$/);
      expect(input.ExpressionAttributeValues[":limit"]).toEqual({ N: "5" });
      expect(Number(input.ExpressionAttributeValues[":expiresAt"].N)).toBeGreaterThan(Date.now() / 1000);
    });
    it("上限に達したら（条件違反）false", async () => {
      const send = vi.fn().mockRejectedValue(conditionFailed());
      await expect(
        incrementAndCheckDailyLimit({ ddb: { send }, UpdateItemCommand, tableName: "t", keyAttribute: "id", identifier: "w", limit: 1 }),
      ).resolves.toBe(false);
    });
    it("条件違反以外のエラーは、投げる", async () => {
      const send = vi.fn().mockRejectedValue(new Error("boom"));
      await expect(
        incrementAndCheckDailyLimit({ ddb: { send }, UpdateItemCommand, tableName: "t", keyAttribute: "id", identifier: "w", limit: 1 }),
      ).rejects.toThrow("boom");
    });
  });

  describe("rateLimitIdentifier", () => {
    it("HTTP API（v2）の送信元IPを使う", () => {
      expect(rateLimitIdentifier({ requestContext: { http: { sourceIp: "192.0.2.1" } } }, "n")).toBe("n#192.0.2.1");
    });
    it("REST API（v1）の送信元IPを使う", () => {
      expect(rateLimitIdentifier({ requestContext: { identity: { sourceIp: "192.0.2.2" } } }, "n")).toBe("n#192.0.2.2");
    });
    it("IPを取れなければ、固定の識別子（例外を投げない）", () => {
      expect(rateLimitIdentifier({}, "n")).toBe("n#unknown");
      expect(rateLimitIdentifier(undefined, "n")).toBe("n#unknown");
    });
  });

  describe("checkRateLimitFailOpen", () => {
    const base = { UpdateItemCommand, tableName: "t", keyAttribute: "id", identifier: "w", limit: 1 };
    it("テーブルの障害は、記録してtrue（fail-open）", async () => {
      const onError = vi.fn();
      const ddb = { send: vi.fn().mockRejectedValue(new Error("down")) };
      await expect(checkRateLimitFailOpen({ ...base, ddb, onError })).resolves.toBe(true);
      expect(onError).toHaveBeenCalledOnce();
    });
    it("上限に達したときは、falseのまま（fail-openにしない）", async () => {
      const onError = vi.fn();
      const ddb = { send: vi.fn().mockRejectedValue(conditionFailed()) };
      await expect(checkRateLimitFailOpen({ ...base, ddb, onError })).resolves.toBe(false);
      expect(onError).not.toHaveBeenCalled();
    });
  });

  describe("createRateLimiter", () => {
    it("テーブル名が空なら、制限しない（DynamoDBを呼ばない）", async () => {
      const send = vi.fn();
      const rl = createRateLimiter({ ddb: { send }, UpdateItemCommand, tableName: "", keyAttribute: "id" });
      await expect(rl.isWithinIpLimit({}, { name: "n", ip: 1 })).resolves.toBe(true);
      expect(send).not.toHaveBeenCalled();
    });
    it("テーブル名は、呼び出し時に評価する関数でもよい", async () => {
      const send = vi.fn().mockResolvedValue({});
      const rl = createRateLimiter({ ddb: { send }, UpdateItemCommand, tableName: () => "late", keyAttribute: "id" });
      await rl.isWithinGlobalLimit({ name: "n", global: 10 });
      expect(send.mock.calls[0][0].input.TableName).toBe("late");
      expect(send.mock.calls[0][0].input.Key.id.S).toMatch(/^n#all#/);
    });
    it("IP単位は、IPごとの識別子と上限で数える", async () => {
      const send = vi.fn().mockResolvedValue({});
      const rl = createRateLimiter({ ddb: { send }, UpdateItemCommand, tableName: "t", keyAttribute: "id" });
      await rl.isWithinIpLimit({ requestContext: { http: { sourceIp: "192.0.2.3" } } }, { name: "n", ip: 3 });
      const { input } = send.mock.calls[0][0];
      expect(input.Key.id.S).toMatch(/^n#192\.0\.2\.3#/);
      expect(input.ExpressionAttributeValues[":limit"]).toEqual({ N: "3" });
    });
  });
});
