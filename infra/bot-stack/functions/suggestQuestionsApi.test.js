import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { handler } from "./suggestQuestionsApi.js";

// AIの呼び出し（geminiConversation.js経由でhttpsを直接requireする）は、CommonJSで
// 読み込まれるモジュールをvi.mockで差し替えられない制約（voiceChat.test.js参照）の
// ため対象外とする。AIの手前までの分岐（認証・入力・記録の有無・1日の上限）を検証する。
// 案の生成そのものは、suggestQuestions.test.jsで検証する
const ddbMock = mockClient(DynamoDBClient);
const SESSION_ID = "1700000000000-abcd1234";

beforeEach(() => {
  ddbMock.reset();
  const validExpiresAt = Math.floor(Date.now() / 1000) + 3600;
  ddbMock
    .on(GetItemCommand, { TableName: "examination-voice-tokens" })
    .resolves({ Item: { email: { S: "family@example.com" }, expiresAt: { N: String(validExpiresAt) } } });
  ddbMock
    .on(GetItemCommand, { TableName: "examination-allowed-emails" })
    .resolves({ Item: { familySlug: { S: "tanaka" } } });
});

function event(method, { authorization = "Bearer valid-token", body } = {}) {
  return {
    requestContext: { http: { method } },
    headers: authorization ? { authorization } : {},
    body,
  };
}

describe("suggestQuestionsApi handler", () => {
  it("POST以外は405", async () => {
    expect((await handler(event("GET"))).statusCode).toBe(405);
  });

  it("認証できなければ403", async () => {
    expect((await handler(event("POST", { authorization: null }))).statusCode).toBe(403);
  });

  it("JSONが壊れていれば400", async () => {
    expect((await handler(event("POST", { body: "{invalid" }))).statusCode).toBe(400);
  });

  it("sessionIdが無い・形式が違えば400。記録の取得には進まない", async () => {
    for (const body of [{}, { sessionId: 123 }, { sessionId: "../etc" }, { sessionId: "abc" }]) {
      const response = await handler(event("POST", { body: JSON.stringify(body) }));
      expect(response.statusCode).toBe(400);
    }
    const tables = ddbMock.commandCalls(GetItemCommand).map((call) => call.args[0].input.TableName);
    expect(tables).not.toContain("examination-mock-interviews");
  });

  it("記録が無ければ404。AIの利用回数は、数えない", async () => {
    ddbMock.on(GetItemCommand, { TableName: "examination-mock-interviews" }).resolves({});
    const response = await handler(event("POST", { body: JSON.stringify({ sessionId: SESSION_ID }) }));
    expect(response.statusCode).toBe(404);
    expect(ddbMock.commandCalls(UpdateItemCommand)).toHaveLength(0);
  });

  it("自分の家族の記録だけを取る（キーに、認証で決まったfamilySlugを使う）", async () => {
    ddbMock.on(GetItemCommand, { TableName: "examination-mock-interviews" }).resolves({});
    await handler(event("POST", { body: JSON.stringify({ sessionId: SESSION_ID }) }));
    const call = ddbMock
      .commandCalls(GetItemCommand)
      .find((c) => c.args[0].input.TableName === "examination-mock-interviews");
    expect(call.args[0].input.Key).toEqual({ familySlug: { S: "tanaka" }, sessionId: { S: SESSION_ID } });
  });

  it("1日のAI利用の上限に達していれば429。AIは呼ばない", async () => {
    ddbMock.on(GetItemCommand, { TableName: "examination-mock-interviews" }).resolves({
      Item: { familySlug: { S: "tanaka" }, sessionId: { S: SESSION_ID }, role: { S: "母" }, summary: { S: "要点" } },
    });
    const error = new Error("conditional check failed");
    error.name = "ConditionalCheckFailedException";
    ddbMock.on(UpdateItemCommand).rejects(error);

    const response = await handler(event("POST", { body: JSON.stringify({ sessionId: SESSION_ID }) }));

    expect(response.statusCode).toBe(429);
    expect(JSON.parse(response.body).error).toContain("上限");
  });
});
