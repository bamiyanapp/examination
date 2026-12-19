import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, ScanCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { listPartnerSummaries } = require("./partnerSummary");
const { personalKey } = require("./schoolSelection");

const ddbMock = mockClient(DynamoDBClient);

beforeEach(() => ddbMock.reset());

const item = (key, fields = {}) => ({
  familySlug: { S: key },
  updatedAt: { S: "2026-12-19T00:00:00.000Z" },
  conditionsJson: { S: "[]" },
  valuesJson: { S: "{}" },
  resultsJson: { S: "[]" },
  ...fields,
});

const valuesJson = (importance) =>
  JSON.stringify({
    diagnosis: {
      profile: {
        importance,
        confidence: Object.fromEntries(Object.keys(importance).map((k) => [k, "high"])),
        answered: Object.keys(importance).length,
      },
      levels: null,
    },
  });

// パートナーの要約取得（examination#1024・#1229の品質強化）。
// 自分とパートナーの振り分け、表示名、見せない情報の除外を固定する。
describe("listPartnerSummaries", () => {
  it("自分は「自分」、他メンバーはキー順に「パートナー」「パートナー2」と振り分ける", async () => {
    const own = personalKey("fam", "self@example.com");
    ddbMock.on(ScanCommand).resolves({
      Items: [item("fam#zzzz"), item(own), item("fam#aaaa")],
    });
    const { self, partners } = await listPartnerSummaries({ familySlug: "fam", email: "self@example.com" });
    expect(self.label).toBe("自分");
    expect(partners.map((p) => p.label)).toEqual(["パートナー", "パートナー2"]);
    // 個人キーのプレフィックスで引くこと（メールはキーに入れない）
    const input = ddbMock.commandCalls(ScanCommand)[0].args[0].input;
    expect(input.ExpressionAttributeValues[":prefix"]).toEqual({ S: "fam#" });
  });

  it("自分の記録が無ければselfはnullで、比較もnullになる", async () => {
    ddbMock.on(ScanCommand).resolves({
      Items: [item("fam#aaaa", { valuesJson: { S: valuesJson({ stem: 80 }) } })],
    });
    const { self, partners } = await listPartnerSummaries({ familySlug: "fam", email: "self@example.com" });
    expect(self).toBeNull();
    expect(partners).toHaveLength(1);
    expect(partners[0].comparison).toBeNull();
    expect(partners[0].values.importance).toEqual({ stem: 80 });
  });

  it("条件は説明文付きで返し、結果は最新分の上位3校だけに絞る", async () => {
    const own = personalKey("fam", "self@example.com");
    const conditions = [{ key: "commuteTime", kind: "must", params: { maxMinutes: 60 }, weight: 3 }];
    const results = [
      {
        computedAt: "2026-12-18T00:00:00.000Z",
        top3: [1, 2, 3, 4].map((n) => ({ schoolId: `s${n}`, name: `学校${n}`, score: 100 - n, secret: "出さない" })),
      },
    ];
    ddbMock.on(ScanCommand).resolves({
      Items: [
        item(own),
        item("fam#aaaa", {
          conditionsJson: { S: JSON.stringify(conditions) },
          resultsJson: { S: JSON.stringify(results) },
        }),
      ],
    });
    const { partners } = await listPartnerSummaries({ familySlug: "fam", email: "self@example.com" });
    expect(partners[0].conditions).toHaveLength(1);
    expect(partners[0].conditions[0]).toMatchObject({ key: "commuteTime", kind: "must", weight: 3 });
    expect(partners[0].conditions[0].text).toContain("必須");
    expect(partners[0].latestResult.top3.map((s) => s.schoolId)).toEqual(["s1", "s2", "s3"]);
    expect(partners[0].latestResult.top3[0]).not.toHaveProperty("secret");
  });

  it("壊れたJSONは空として扱い、診断前はvaluesがnullになる", async () => {
    ddbMock.on(ScanCommand).resolves({
      Items: [
        item("fam#aaaa", {
          conditionsJson: { S: "{壊れている" },
          valuesJson: { S: "{壊れている" },
          resultsJson: { S: "{壊れている" },
        }),
      ],
    });
    const { partners } = await listPartnerSummaries({ familySlug: "fam", email: "self@example.com" });
    expect(partners[0].conditions).toEqual([]);
    expect(partners[0].values).toBeNull();
    expect(partners[0].latestResult).toBeNull();
  });

  it("パートナーは最大10人までしか返さない", async () => {
    const items = Array.from({ length: 12 }, (_, i) => item(`fam#${String(i).padStart(4, "0")}`));
    ddbMock.on(ScanCommand).resolves({ Items: items });
    const { partners } = await listPartnerSummaries({ familySlug: "fam", email: "self@example.com" });
    expect(partners).toHaveLength(10);
    expect(partners[9].label).toBe("パートナー10");
  });
});
