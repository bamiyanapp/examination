import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { handler, rankOf } = require("./schoolMapApi.js");
const placeLocations = require("./placeLocations.js");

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
    expect(body.schools[0]).toMatchObject({ lat: null, lng: null, rank: null, score: null, excludedReasons: null, distanceKm: null });
    expect(body.home).toBeNull();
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

  it("最寄駅が設定済みで、位置が引ければ、自宅側の駅と、学校ごとの直線距離を付ける（examination#1345）", async () => {
    authorize();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({
      Item: { nearestStation: { S: "調布" }, gender: { S: "" }, conditionsJson: { S: "[]" }, commuteJson: { S: "{}" } },
    });
    const station = vi.spyOn(placeLocations, "resolveStationLocation").mockResolvedValue({ lat: 35.65, lng: 139.54 });
    vi.spyOn(placeLocations, "resolvePlaceLocations").mockImplementation(async ({ schools }) => new Map(schools.map((s, i) => [s.id, { lat: 35.65 + i * 0.001, lng: 139.54 }])));
    const body = JSON.parse((await handler(request, {})).body);
    expect(station).toHaveBeenCalledWith({ station: "調布" });
    expect(body.home).toEqual({ station: "調布", lat: 35.65, lng: 139.54 });
    expect(body.schools[0].distanceKm).toBe(0);
    expect(body.schools[body.schools.length - 1].distanceKm).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });

  it("最寄駅が未設定なら、駅の位置を引かず、距離は null（これまでどおり）", async () => {
    authorize();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({
      Item: { nearestStation: { S: "" }, gender: { S: "" }, conditionsJson: { S: "[]" }, commuteJson: { S: "{}" } },
    });
    const station = vi.spyOn(placeLocations, "resolveStationLocation");
    vi.spyOn(placeLocations, "resolvePlaceLocations").mockResolvedValue(new Map([["toin-gakuen-shogakko", { lat: 35.6, lng: 139.7 }]]));
    const body = JSON.parse((await handler(request, {})).body);
    expect(station).not.toHaveBeenCalled();
    expect(body.home).toBeNull();
    expect(body.schools.every((s) => s.distanceKm === null)).toBe(true);
    vi.restoreAllMocks();
  });

  it("候補の学校に、isCandidate を付け、候補の一覧も返す（examination#1348）", async () => {
    authorize();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({
      Item: { nearestStation: { S: "" }, gender: { S: "" }, conditionsJson: { S: "[]" }, commuteJson: { S: "{}" }, candidatesJson: { S: JSON.stringify(["toin-gakuen-shogakko"]) } },
    });
    delete process.env.GOOGLE_MAPS_API_KEY;
    const body = JSON.parse((await handler(request, {})).body);
    expect(body.candidates).toEqual(["toin-gakuen-shogakko"]);
    expect(body.schools.find((s) => s.id === "toin-gakuen-shogakko").isCandidate).toBe(true);
    expect(body.schools.filter((s) => s.isCandidate)).toHaveLength(1);
  });
});
