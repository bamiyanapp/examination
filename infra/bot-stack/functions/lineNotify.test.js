import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, ScanCommand } from "@aws-sdk/client-dynamodb";
import { findLineUserIdByEmail } from "./lineNotify.js";

// 管理者通知（opsAlertToLine・notifyFamilyCreated）が使う、メールアドレスから
// LINEユーザーIDを引く処理の直接テスト（#1229の品質強化）。
// examination-line-linksはlineUserIdが主キーのため、emailではScan＋
// FilterExpressionで引く。ここが壊れると運用アラームがLINEへ届かない。
const ddbMock = mockClient(DynamoDBClient);

beforeEach(() => {
  ddbMock.reset();
});

describe("findLineUserIdByEmail", () => {
  it("emailでScanし、一致したlineUserIdを返す", async () => {
    ddbMock.on(ScanCommand).resolves({
      Items: [{ lineUserId: { S: "U123" }, email: { S: "admin@example.com" } }],
    });
    await expect(findLineUserIdByEmail("admin@example.com")).resolves.toBe("U123");
    const input = ddbMock.commandCalls(ScanCommand)[0].args[0].input;
    expect(input.TableName).toBe("examination-line-links");
    expect(input.FilterExpression).toBe("email = :email");
    expect(input.ExpressionAttributeValues).toEqual({ ":email": { S: "admin@example.com" } });
  });

  it("一致する連携が無ければnullを返す", async () => {
    ddbMock.on(ScanCommand).resolves({ Items: [] });
    await expect(findLineUserIdByEmail("nobody@example.com")).resolves.toBeNull();
  });

  it("lineUserIdが欠けた項目しか無ければnullを返す", async () => {
    ddbMock.on(ScanCommand).resolves({
      Items: [{ email: { S: "admin@example.com" } }, { lineUserId: {}, email: { S: "admin@example.com" } }],
    });
    await expect(findLineUserIdByEmail("admin@example.com")).resolves.toBeNull();
  });

  it("Scanの続きページにある一致も拾う", async () => {
    ddbMock
      .on(ScanCommand)
      .resolvesOnce({ Items: [], LastEvaluatedKey: { lineUserId: { S: "U999" } } })
      .resolvesOnce({ Items: [{ lineUserId: { S: "U123" }, email: { S: "admin@example.com" } }] });
    await expect(findLineUserIdByEmail("admin@example.com")).resolves.toBe("U123");
    const calls = ddbMock.commandCalls(ScanCommand).map((c) => c.args[0].input);
    expect(calls).toHaveLength(2);
    expect(calls[1].ExclusiveStartKey).toEqual({ lineUserId: { S: "U999" } });
  });
});
