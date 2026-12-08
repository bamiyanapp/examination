import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const cache = require("./placeLocationCache.js");

const ddbMock = mockClient(DynamoDBClient);
beforeEach(() => ddbMock.reset());

describe("placeLocationCache", () => {
  it("キー先頭「座標#」で、30日のTTLつきで保存する", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    await cache.put("ChIJabcdefghij", { lat: 35.6, lng: 139.7 });
    const item = ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item;
    expect(item.routeKey.S).toBe("座標#ChIJabcdefghij");
    expect(item.location.S).toBe("35.6,139.7");
    expect(Number(item.expiresAt.N) - Math.floor(Date.now() / 1000)).toBeGreaterThan(cache.TTL_SECONDS - 60);
  });

  it("保存済みの位置を読む。無い・壊れた値は null", async () => {
    ddbMock.on(GetItemCommand).resolves({ Item: { location: { S: "35.6,139.7" } } });
    expect(await cache.get("ChIJabcdefghij")).toEqual({ lat: 35.6, lng: 139.7 });
    ddbMock.on(GetItemCommand).resolves({});
    expect(await cache.get("ChIJabcdefghij")).toBeNull();
    ddbMock.on(GetItemCommand).resolves({ Item: { location: { S: "x,y" } } });
    expect(await cache.get("ChIJabcdefghij")).toBeNull();
  });
});
