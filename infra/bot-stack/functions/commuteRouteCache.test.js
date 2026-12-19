import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { COMMUTE_ROUTE_CACHE_TABLE, TTL_SECONDS, get, put } from "./commuteRouteCache.js";

// 駅×学校ごとの所要時間キャッシュ（examination#884）の単体テスト（#1229）。
// Routes APIの費用を抑える永続化のため、取得・保存・TTL失効の形を固定する。

const ddbMock = mockClient(DynamoDBClient);

beforeEach(() => ddbMock.reset());

describe("commuteRouteCache.get", () => {
  it("保存済みの分と路線を数値・文字列で返す", async () => {
    ddbMock.on(GetItemCommand).resolves({ Item: { minutes: { N: "42" }, route: { S: "山手線" } } });
    expect(await get("東京駅:school-1")).toEqual({ minutes: 42, route: "山手線" });
    const input = ddbMock.commandCalls(GetItemCommand)[0].args[0].input;
    expect(input.TableName).toBe(COMMUTE_ROUTE_CACHE_TABLE);
    expect(input.Key).toEqual({ routeKey: { S: "東京駅:school-1" } });
  });

  it("未保存・分が無い項目はnullを返し、取り直しに回す", async () => {
    ddbMock.on(GetItemCommand).resolves({});
    expect(await get("k")).toBeNull();
    ddbMock.reset();
    ddbMock.on(GetItemCommand).resolves({ Item: { route: { S: "山手線" } } });
    expect(await get("k")).toBeNull();
  });

  it("路線が無い項目は空文字列で返す", async () => {
    ddbMock.on(GetItemCommand).resolves({ Item: { minutes: { N: "10" } } });
    expect(await get("k")).toEqual({ minutes: 10, route: "" });
  });
});

describe("commuteRouteCache.put", () => {
  it("分・路線・計算日時と、180日後の失効時刻を保存する", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    const before = Math.floor(Date.now() / 1000);
    await put("東京駅:school-1", { minutes: 42, route: "山手線" });
    const input = ddbMock.commandCalls(PutItemCommand)[0].args[0].input;
    expect(input.TableName).toBe(COMMUTE_ROUTE_CACHE_TABLE);
    expect(input.Item.routeKey).toEqual({ S: "東京駅:school-1" });
    expect(input.Item.minutes).toEqual({ N: "42" });
    expect(input.Item.route).toEqual({ S: "山手線" });
    expect(Number.isNaN(Date.parse(input.Item.computedAt.S))).toBe(false);
    const expiresAt = Number(input.Item.expiresAt.N);
    expect(expiresAt).toBeGreaterThanOrEqual(before + TTL_SECONDS);
    expect(expiresAt).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) + TTL_SECONDS);
    expect(TTL_SECONDS).toBe(60 * 60 * 24 * 180);
  });

  it("路線が未指定の場合は空文字列で保存する", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    await put("k", { minutes: 5 });
    const input = ddbMock.commandCalls(PutItemCommand)[0].args[0].input;
    expect(input.Item.route).toEqual({ S: "" });
  });
});
