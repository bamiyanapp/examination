import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, PutItemCommand, QueryCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { IO_LOG_TABLE, MAX_FIELD_LENGTH, jstDate, recordIo, listIoLog } = require("./ioLog");

const ddbMock = mockClient(DynamoDBClient);
beforeEach(() => ddbMock.reset());

describe("jstDate", () => {
  it("日本時間の日付にする（UTC 15時で、翌日になる）", () => {
    expect(jstDate(new Date("2026-12-06T14:59:59.000Z"))).toBe("2026-12-06");
    expect(jstDate(new Date("2026-12-06T15:00:00.000Z"))).toBe("2026-12-07");
  });
});

describe("recordIo", () => {
  it("アカウント・日時・入力・出力・経路を保存する", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    const ok = await recordIo({ account: "a@example.com", channel: "line", input: "こんにちは", output: "はい", now: new Date("2026-12-06T03:00:00.000Z") });
    expect(ok).toBe(true);
    const { TableName, Item } = ddbMock.commandCalls(PutItemCommand)[0].args[0].input;
    expect(TableName).toBe(IO_LOG_TABLE);
    expect(Item.logDate.S).toBe("2026-12-06");
    expect(Item.at.S).toMatch(/^2026-12-06T03:00:00\.000Z#[0-9a-f]{6}$/);
    expect(Item.account.S).toBe("a@example.com");
    expect(Item.channel.S).toBe("line");
    expect(Item.input.S).toBe("こんにちは");
    expect(Item.output.S).toBe("はい");
  });

  it("長すぎる値は、切り詰める", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    await recordIo({ account: "a", channel: "voice", input: "あ".repeat(MAX_FIELD_LENGTH + 500), output: "x" });
    const { Item } = ddbMock.commandCalls(PutItemCommand)[0].args[0].input;
    expect(Item.input.S.length).toBeLessThan(MAX_FIELD_LENGTH + 30);
    expect(Item.input.S).toContain("以降は省略");
  });

  it("保存に失敗しても、例外にせず false を返す（本来の返信を止めない）", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    ddbMock.on(PutItemCommand).rejects(new Error("boom"));
    await expect(recordIo({ account: "a", channel: "line", input: "i", output: "o" })).resolves.toBe(false);
  });

  it("未知の経路は、保存しない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await recordIo({ account: "a", channel: "web", input: "i", output: "o" })).toBe(false);
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
  });
});

describe("listIoLog", () => {
  const item = (at, account) => ({ at: { S: `${at}#abc` }, account: { S: account }, channel: { S: "line" }, input: { S: "i" }, output: { S: "o" } });

  it("1日分を、新しい順に取得し、日時の乱数を除く", async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [item("2026-12-06T03:00:00.000Z", "a@example.com")] });
    const r = await listIoLog({ date: "2026-12-06" });
    const input = ddbMock.commandCalls(QueryCommand)[0].args[0].input;
    expect(input.ScanIndexForward).toBe(false);
    expect(input.ExpressionAttributeValues[":d"].S).toBe("2026-12-06");
    expect(r.items).toEqual([{ at: "2026-12-06T03:00:00.000Z", account: "a@example.com", channel: "line", input: "i", output: "o" }]);
    expect(r.nextCursor).toBeNull();
  });

  it("続きがあれば、カーソルを返し、そのカーソルで続きを取る。件数は、上限内にする", async () => {
    const key = { logDate: { S: "2026-12-06" }, at: { S: "2026-12-06T01:00:00.000Z#abc" } };
    ddbMock.on(QueryCommand).resolvesOnce({ Items: [], LastEvaluatedKey: key }).resolvesOnce({ Items: [] });
    const first = await listIoLog({ date: "2026-12-06", limit: 9999 });
    expect(first.nextCursor).toBeTruthy();
    expect(ddbMock.commandCalls(QueryCommand)[0].args[0].input.Limit).toBe(200);
    await listIoLog({ date: "2026-12-06", cursor: first.nextCursor });
    expect(ddbMock.commandCalls(QueryCommand)[1].args[0].input.ExclusiveStartKey).toEqual(key);
  });

  it("他の日のカーソルや、壊れたカーソルは、無視する", async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [] });
    const other = Buffer.from(JSON.stringify({ logDate: { S: "2026-01-01" }, at: { S: "x" } })).toString("base64url");
    await listIoLog({ date: "2026-12-06", cursor: other });
    await listIoLog({ date: "2026-12-06", cursor: "%%%" });
    for (const call of ddbMock.commandCalls(QueryCommand)) expect(call.args[0].input.ExclusiveStartKey).toBeUndefined();
  });
});
