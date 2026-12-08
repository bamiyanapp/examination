import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { claimEvent, replyOrPush } = require("./lineReliability.js");

const ddb = new DynamoDBClient({ region: "us-east-1" });
const ddbMock = mockClient(ddb);

beforeEach(() => {
  ddbMock.reset();
});

describe("claimEvent（同じイベントを、2回処理しない）", () => {
  it("初めてなら true。イベントidをキーに、条件つき（存在しなければ）で、TTLつきで書く", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    expect(await claimEvent({ ddb, table: "t", eventId: "E1", now: 1_700_000_000_000 })).toBe(true);
    const input = ddbMock.commandCalls(PutItemCommand)[0].args[0].input;
    expect(input.Item.lineUserId.S).toBe("event#E1");
    expect(input.ConditionExpression).toBe("attribute_not_exists(lineUserId)");
    expect(input.Item.expiresAt.N).toBe(String(1_700_000_000 + 86400));
  });

  it("処理済みなら false", async () => {
    ddbMock.on(PutItemCommand).rejects(Object.assign(new Error("exists"), { name: "ConditionalCheckFailedException" }));
    expect(await claimEvent({ ddb, table: "t", eventId: "E1" })).toBe(false);
  });

  it("イベントidが無い・DynamoDBが失敗したときは、処理を止めない（true）", async () => {
    expect(await claimEvent({ ddb, table: "t", eventId: undefined })).toBe(true);
    expect(await claimEvent({ ddb, table: "t", eventId: "" })).toBe(true);
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
    ddbMock.on(PutItemCommand).rejects(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await claimEvent({ ddb, table: "t", eventId: "E2" })).toBe(true);
  });
});

describe("replyOrPush（返信用トークンが使えないとき、プッシュにする）", () => {
  it("返信できれば、プッシュしない", async () => {
    const reply = vi.fn().mockResolvedValue({});
    const push = vi.fn();
    expect(await replyOrPush({ reply, push })).toBe("reply");
    expect(push).not.toHaveBeenCalled();
  });

  it("Invalid reply token のときだけ、プッシュに切り替える", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const reply = vi.fn().mockRejectedValue(new Error('request to api.line.me/v2/bot/message/reply returned 400: {"message":"Invalid reply token"}'));
    const push = vi.fn().mockResolvedValue({});
    expect(await replyOrPush({ reply, push })).toBe("push");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("ほかの失敗は、そのまま投げる（プッシュしない）。プッシュの失敗も、投げる", async () => {
    const other = vi.fn().mockRejectedValue(new Error("returned 500"));
    const push = vi.fn();
    await expect(replyOrPush({ reply: other, push })).rejects.toThrow("500");
    expect(push).not.toHaveBeenCalled();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const invalid = vi.fn().mockRejectedValue(new Error("Invalid reply token"));
    await expect(replyOrPush({ reply: invalid, push: vi.fn().mockRejectedValue(new Error("push failed")) })).rejects.toThrow("push failed");
  });
});
