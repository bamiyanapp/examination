import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { handler, rankOf } = require("./schoolMapApi.js");

const ddbMock = mockClient(DynamoDBClient);
beforeEach(() => {
  ddbMock.reset();
  delete process.env.GOOGLE_MAPS_BROWSER_API_KEY;
});

function authorize() {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  ddbMock.on(GetItemCommand, { TableName: "examination-voice-tokens" }).resolves({ Item: { email: { S: "family@example.com" }, expiresAt: { N: String(expiresAt) } } });
  ddbMock.on(GetItemCommand, { TableName: "examination-allowed-emails" }).resolves({ Item: { familySlug: { S: "tanaka" } } });
}
const request = { requestContext: { http: { method: "GET" } }, headers: { authorization: "Bearer valid-token" } };

describe("rankOf", () => {
  it("前回の結果の上位校を、順位（1〜）にする。結果が無ければ空", () => {
    expect(rankOf({ results: [{ top3: [{ schoolId: "a" }, { schoolId: "b" }] }] })).toEqual(new Map([["a", 1], ["b", 2]]));
    expect(rankOf({ results: [] }).size).toBe(0);
  });
});

describe("schoolMapApi", () => {
  it("認証が無ければ403", async () => {
    expect((await handler({ requestContext: { http: { method: "GET" } }, headers: {} }, {})).statusCode).toBe(403);
  });

  it("認証済みなら、全校を返す。キーが無ければ、位置は null・ブラウザ用のキーも null", async () => {
    authorize();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({});
    const original = process.env.GOOGLE_MAPS_API_KEY;
    delete process.env.GOOGLE_MAPS_API_KEY;
    const res = await handler(request, { awsRequestId: "x" });
    if (original) process.env.GOOGLE_MAPS_API_KEY = original;
    const body = JSON.parse(res.body);
    expect(res.statusCode).toBe(200);
    expect(body.schools.length).toBeGreaterThanOrEqual(26);
    expect(body.schools[0]).toMatchObject({ lat: null, lng: null, rank: null, score: null, excludedReasons: null });
    expect(body.mapsApiKey).toBeNull();
    expect(body.resultAt).toBeNull();
  });

  it("ブラウザ用のキーがあれば、渡す。前回の結果があれば、順位と日時を付ける", async () => {
    authorize();
    process.env.GOOGLE_MAPS_BROWSER_API_KEY = "browser-key";
    const top3 = [{ schoolId: "toin-gakuen-shogakko" }];
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({
      Item: { nearestStation: { S: "" }, gender: { S: "" }, conditionsJson: { S: "[]" }, commuteJson: { S: "{}" }, resultsJson: { S: JSON.stringify([{ computedAt: "2026-12-08T00:00:00.000Z", top3 }]) } },
    });
    delete process.env.GOOGLE_MAPS_API_KEY;
    const body = JSON.parse((await handler(request, {})).body);
    expect(body.mapsApiKey).toBe("browser-key");
    expect(body.resultAt).toBe("2026-12-08T00:00:00.000Z");
    expect(body.schools.find((s) => s.id === "toin-gakuen-shogakko").rank).toBe(1);
    vi.restoreAllMocks();
  });

  it("条件があれば、現在の条件での点数と、外れた理由を付ける（examination#1187）", async () => {
    authorize();
    // 必須の条件: 設置形態が「国立」の学校だけ（登録済みの私立は、すべて外れる）
    const conditions = [{ key: "establishment", kind: "must", params: { anyOf: ["国立"] }, weight: 3 }];
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({
      Item: { nearestStation: { S: "" }, gender: { S: "" }, conditionsJson: { S: JSON.stringify(conditions) }, commuteJson: { S: "{}" } },
    });
    delete process.env.GOOGLE_MAPS_API_KEY;
    const body = JSON.parse((await handler(request, {})).body);
    const excluded = body.schools.filter((s) => Array.isArray(s.excludedReasons));
    expect(excluded.length).toBeGreaterThan(0);
    for (const school of excluded) {
      expect(school.score).toBeNull();
      expect(school.excludedReasons.length).toBeGreaterThan(0);
    }
  });
});
