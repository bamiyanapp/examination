import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, PutItemCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { createHandler } from "./schoolCommuteEstimateApi.js";
import { loadSchools } from "./schoolData/index.js";

const ddbMock = mockClient(DynamoDBClient);
const schools = loadSchools();
const [first, second] = schools;

beforeEach(() => {
  ddbMock.reset();
  const validExpiresAt = Math.floor(Date.now() / 1000) + 3600;
  ddbMock
    .on(GetItemCommand, { TableName: "examination-voice-tokens" })
    .resolves({ Item: { email: { S: "family@example.com" }, expiresAt: { N: String(validExpiresAt) } } });
  ddbMock.on(GetItemCommand, { TableName: "examination-allowed-emails" }).resolves({ Item: { familySlug: { S: "tanaka" } } });
  ddbMock.on(UpdateItemCommand).resolves({});
  ddbMock.on(PutItemCommand).resolves({});
});

const saved = (over = {}) => ({
  nearestStation: { S: "喜多見" },
  gender: { S: "" },
  conditionsJson: { S: "[]" },
  commuteJson: { S: "{}" },
  ...over,
});
const withSelection = (item) => ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves(item ? { Item: item } : {});
const event = (method, { authorization = "Bearer valid-token", body } = {}) => ({
  requestContext: { http: { method } },
  headers: authorization ? { authorization } : {},
  body,
});
const modelReturning = (results) => async () => JSON.stringify({ results });

describe("schoolCommuteEstimateApi handler", () => {
  it("POST以外は405", async () => {
    expect((await createHandler()(event("GET"))).statusCode).toBe(405);
  });

  it("認証されていなければ403（AIを呼ばない）", async () => {
    let called = false;
    const handler = createHandler({ callModel: async () => (called = true) });
    expect((await handler(event("POST", { authorization: null }))).statusCode).toBe(403);
    expect(called).toBe(false);
  });

  it("本文が不正なら400", async () => {
    const handler = createHandler({ callModel: modelReturning([]) });
    expect((await handler(event("POST", { body: "{broken" }))).statusCode).toBe(400);
    expect((await handler(event("POST", { body: "[]" }))).statusCode).toBe(400);
    expect((await handler(event("POST", { body: JSON.stringify({ schoolIds: "x" }) }))).statusCode).toBe(400);
    expect((await handler(event("POST", { body: JSON.stringify({ schoolIds: [1] }) }))).statusCode).toBe(400);
  });

  it("最寄駅が未登録なら400（AIを呼ばない）", async () => {
    withSelection(saved({ nearestStation: { S: "" } }));
    let called = false;
    const handler = createHandler({ callModel: async () => (called = true) });
    const response = await handler(event("POST"));
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error).toContain("最寄駅");
    expect(called).toBe(false);
  });

  it("1日のAI呼び出しの上限を超えていたら429（AIを呼ばない）", async () => {
    withSelection(saved());
    const error = new Error("limit");
    error.name = "ConditionalCheckFailedException";
    ddbMock.on(UpdateItemCommand).rejects(error);
    let called = false;
    const handler = createHandler({ callModel: async () => (called = true) });
    expect((await handler(event("POST"))).statusCode).toBe(429);
    expect(called).toBe(false);
  });

  it("概算して保存する。AIには、駅名と学校の情報だけを送る", async () => {
    withSelection(saved());
    const prompts = [];
    const handler = createHandler({
      callModel: async (prompt) => {
        prompts.push(prompt);
        return JSON.stringify({ results: [{ id: first.id, minutes: 45, route: "小田急線" }, { id: second.id, minutes: null, route: "" }] });
      },
    });
    const response = await handler(event("POST", { body: JSON.stringify({ schoolIds: [first.id, second.id] }) }));
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.commute[first.id]).toEqual({ minutes: 45, route: "小田急線", status: "概算" });
    expect(body.estimated).toEqual([first.id]);
    expect(body.unknown).toEqual([second.id]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("出発駅: 喜多見");
    expect(prompts[0]).not.toContain("tanaka");
    expect(prompts[0]).not.toContain("family@example.com");
    const update = ddbMock.commandCalls(UpdateItemCommand).map((c) => c.args[0].input).find((i) => i.TableName === "examination-school-selection");
    expect(update.Key.familySlug.S).toBe("tanaka");
    expect(JSON.parse(update.ExpressionAttributeValues[":commute"].S)[first.id].status).toBe("概算");
    expect(update.ExpressionAttributeValues[":by"].S).toBe("family@example.com");
  });

  it("確認済みの通学時間は、概算で上書きしない（対象にもしない）", async () => {
    const confirmed = { [first.id]: { minutes: 25, route: "家庭が確認", status: "確認済" } };
    withSelection(saved({ commuteJson: { S: JSON.stringify(confirmed) } }));
    const handler = createHandler({ callModel: modelReturning([{ id: first.id, minutes: 99, route: "AI" }]) });
    const response = await handler(event("POST", { body: JSON.stringify({ schoolIds: [first.id] }) }));
    expect(JSON.parse(response.body)).toMatchObject({ estimated: [], remaining: 0 });
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
    expect(JSON.parse(response.body).commute[first.id].minutes).toBe(25);
  });

  it("対象が全部確認済みなら、AIを呼ばず、上限も数えない", async () => {
    const confirmed = Object.fromEntries(schools.map((s) => [s.id, { minutes: 30, route: "", status: "確認済" }]));
    withSelection(saved({ commuteJson: { S: JSON.stringify(confirmed) } }));
    let called = false;
    const handler = createHandler({ callModel: async () => (called = true) });
    expect((await handler(event("POST"))).statusCode).toBe(200);
    expect(called).toBe(false);
    expect(ddbMock.commandCalls(UpdateItemCommand)).toHaveLength(0);
  });

  it("AIの呼び出しに失敗したら502（保存しない）", async () => {
    withSelection(saved());
    const handler = createHandler({ callModel: async () => Promise.reject(new Error("Gemini down")) });
    const response = await handler(event("POST"));
    expect(response.statusCode).toBe(502);
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
  });

  it("AIが壊れた返答をしても、概算は空で、200を返す（保存済みの値は消えない）", async () => {
    withSelection(saved());
    const handler = createHandler({ callModel: async () => "申し訳ありません" });
    const response = await handler(event("POST"));
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ estimated: [], unknown: [] });
  });
});
