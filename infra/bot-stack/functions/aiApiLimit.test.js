import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { AI_API_DAILY_LIMIT, E2E_AI_API_DAILY_LIMIT, aiApiDailyLimit, incrementAndCheckAiApiUsage } from "./aiApiLimit.js";

const ddbMock = mockClient(DynamoDBClient);

beforeEach(() => {
  ddbMock.reset();
});

describe("incrementAndCheckAiApiUsage", () => {
  it("returns true and increments examination-ai-api-issuance when under the daily limit", async () => {
    ddbMock.on(UpdateItemCommand).resolves({});

    const allowed = await incrementAndCheckAiApiUsage("family@example.com");

    expect(allowed).toBe(true);
    const call = ddbMock.commandCalls(UpdateItemCommand)[0];
    expect(call.args[0].input).toMatchObject({
      TableName: "examination-ai-api-issuance",
      ExpressionAttributeValues: expect.objectContaining({ ":limit": { N: String(AI_API_DAILY_LIMIT) } }),
    });
  });

  it("returns false when the daily limit has been reached (ConditionalCheckFailedException)", async () => {
    const error = new Error("conditional check failed");
    error.name = "ConditionalCheckFailedException";
    ddbMock.on(UpdateItemCommand).rejects(error);

    const allowed = await incrementAndCheckAiApiUsage("family@example.com");

    expect(allowed).toBe(false);
  });
});

// examination#124の続き: 共有E2Eテストユーザーだけ上限を大きくする。家族の実アカウントは、元のまま
describe("aiApiDailyLimit", () => {
  it("uses the larger limit only for the shared E2E test user", () => {
    expect(aiApiDailyLimit("e2e-test@example.com")).toBe(E2E_AI_API_DAILY_LIMIT);
    expect(aiApiDailyLimit("E2E-Test@Example.com")).toBe(E2E_AI_API_DAILY_LIMIT);
    expect(E2E_AI_API_DAILY_LIMIT).toBeGreaterThan(AI_API_DAILY_LIMIT);
  });

  it("keeps the normal limit for family accounts", () => {
    expect(aiApiDailyLimit("family@example.com")).toBe(AI_API_DAILY_LIMIT);
  });

  it("passes the E2E limit to the counter for the E2E test user", async () => {
    ddbMock.on(UpdateItemCommand).resolves({});
    await incrementAndCheckAiApiUsage("e2e-test@example.com");
    const call = ddbMock.commandCalls(UpdateItemCommand)[0];
    expect(call.args[0].input.ExpressionAttributeValues[":limit"]).toEqual({ N: String(E2E_AI_API_DAILY_LIMIT) });
  });

  it("大文字・空白付きのメールでも同じカウンタキーとE2E上限を使う", async () => {
    ddbMock.on(UpdateItemCommand).resolves({});
    await incrementAndCheckAiApiUsage("  E2E-Test@Example.com ");
    const call = ddbMock.commandCalls(UpdateItemCommand)[0];
    expect(call.args[0].input.Key.emailDate.S).toMatch(/^e2e-test@example\.com#/);
    expect(call.args[0].input.ExpressionAttributeValues[":limit"]).toEqual({
      N: String(E2E_AI_API_DAILY_LIMIT),
    });
    expect(aiApiDailyLimit(" FAMILY@example.com ")).toBe(AI_API_DAILY_LIMIT);
  });
});
