import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, QueryCommand, ScanCommand } from "@aws-sdk/client-dynamodb";
import { collectItems, MAX_PAGES } from "./ddbPages.js";

const ddbMock = mockClient(DynamoDBClient);
const ddb = new DynamoDBClient({ region: "us-east-1" });

beforeEach(() => ddbMock.reset());

describe("collectItems（examination#699）", () => {
  it("LastEvaluatedKeyが無ければ、1回だけ取得して、そのまま返す", async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [{ id: { S: "a" } }] });
    expect(await collectItems(ddb, QueryCommand, { TableName: "t" })).toEqual([{ id: { S: "a" } }]);
    expect(ddbMock.commandCalls(QueryCommand)).toHaveLength(1);
  });

  it("続きがあれば、ExclusiveStartKeyで、全ページを順に取得して、つなげて返す", async () => {
    ddbMock
      .on(ScanCommand)
      .resolvesOnce({ Items: [{ id: { S: "a" } }], LastEvaluatedKey: { id: { S: "a" } } })
      .resolvesOnce({ Items: [{ id: { S: "b" } }], LastEvaluatedKey: { id: { S: "b" } } })
      .resolvesOnce({ Items: [{ id: { S: "c" } }] });
    const items = await collectItems(ddb, ScanCommand, { TableName: "t", FilterExpression: "x = :x" });
    expect(items.map((i) => i.id.S)).toEqual(["a", "b", "c"]);
    const calls = ddbMock.commandCalls(ScanCommand).map((c) => c.args[0].input);
    expect(calls[0].ExclusiveStartKey).toBeUndefined();
    expect(calls[1].ExclusiveStartKey).toEqual({ id: { S: "a" } });
    expect(calls[2].ExclusiveStartKey).toEqual({ id: { S: "b" } });
    expect(calls[2].FilterExpression).toBe("x = :x");
  });

  it("Itemsが無い応答（フィルタで全て外れたページ）があっても、続きを取得する", async () => {
    ddbMock.on(ScanCommand).resolvesOnce({ LastEvaluatedKey: { id: { S: "a" } } }).resolvesOnce({ Items: [{ id: { S: "b" } }] });
    expect(await collectItems(ddb, ScanCommand, { TableName: "t" })).toEqual([{ id: { S: "b" } }]);
  });

  it("ページ数が上限を超えたら、黙って欠けさせず、例外にする", async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [], LastEvaluatedKey: { id: { S: "x" } } });
    await expect(collectItems(ddb, QueryCommand, { TableName: "t" })).rejects.toThrow(`${MAX_PAGES}ページ`);
  });
});
