import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, QueryCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { handler, isAdmin } = require("./ioLogApi");

const ddbMock = mockClient(DynamoDBClient);
const ADMIN = "test-admin@example.com"; // package.jsonのpretestが生成するconfigのダミー値と一致させる

const event = (query = {}, method = "GET") => ({
  requestContext: { http: { method } },
  headers: { authorization: "Bearer token-1" },
  queryStringParameters: query,
});

function asUser(email) {
  ddbMock.on(GetItemCommand, { TableName: "examination-voice-tokens" }).resolves({ Item: { email: { S: email }, expiresAt: { N: String(Math.floor(Date.now() / 1000) + 600) } } });
  ddbMock.on(GetItemCommand, { TableName: "examination-allowed-emails" }).resolves({ Item: { familySlug: { S: "f" } } });
}

beforeEach(() => ddbMock.reset());

describe("isAdmin", () => {
  it("設定の管理者だけが、管理者。大文字小文字・前後の空白は、無視する", () => {
    expect(isAdmin(ADMIN)).toBe(true);
    expect(isAdmin(`  ${ADMIN.toUpperCase()} `)).toBe(true);
    expect(isAdmin("someone@example.com")).toBe(false);
    expect(isAdmin("")).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
  });
});

describe("ioLogApi", () => {
  it("GET以外は、405", async () => {
    expect((await handler(event({}, "POST"))).statusCode).toBe(405);
  });

  it("管理者でないアカウントは、403（履歴を読まない）", async () => {
    asUser("family@example.com");
    expect((await handler(event())).statusCode).toBe(403);
    expect(ddbMock.commandCalls(QueryCommand)).toHaveLength(0);
  });

  it("認証できなければ、403", async () => {
    ddbMock.on(GetItemCommand).resolves({});
    expect((await handler(event())).statusCode).toBe(403);
  });

  it("管理者は、指定した日の履歴を読める", async () => {
    asUser(ADMIN);
    ddbMock.on(QueryCommand).resolves({ Items: [{ at: { S: "2026-12-06T03:00:00.000Z#a" }, account: { S: "x@example.com" }, channel: { S: "line" }, input: { S: "i" }, output: { S: "o" } }] });
    const res = await handler(event({ date: "2026-12-06" }));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.date).toBe("2026-12-06");
    expect(body.items[0].account).toBe("x@example.com");
  });

  it("日付が不正なら、400。省略すれば、今日（日本時間）", async () => {
    asUser(ADMIN);
    expect((await handler(event({ date: "昨日" }))).statusCode).toBe(400);
    ddbMock.on(QueryCommand).resolves({ Items: [] });
    const res = await handler(event());
    expect(JSON.parse(res.body).date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
