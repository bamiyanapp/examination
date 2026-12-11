import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, PutItemCommand, ScanCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { handler } from "./schoolSelectionApi.js";
import { personalKey } from "./schoolSelection.js";

const ddbMock = mockClient(DynamoDBClient);

beforeEach(() => {
  ddbMock.reset();
});

function authorizedRequest(familySlug = "tanaka") {
  const validExpiresAt = Math.floor(Date.now() / 1000) + 3600;
  ddbMock
    .on(GetItemCommand, { TableName: "examination-voice-tokens" })
    .resolves({ Item: { email: { S: "family@example.com" }, expiresAt: { N: String(validExpiresAt) } } });
  ddbMock.on(GetItemCommand, { TableName: "examination-allowed-emails" }).resolves({ Item: { familySlug: { S: familySlug } } });
}

function event(method, { authorization = "Bearer valid-token", body, rawPath = "/school-selection" } = {}) {
  return { rawPath, requestContext: { http: { method } }, headers: authorization ? { authorization } : {}, body };
}

const savedItem = (over = {}) => ({
  nearestStation: { S: "成城学園前" },
  gender: { S: "女子" },
  conditionsJson: { S: JSON.stringify([{ key: "schoolBus", kind: "want", params: {}, weight: 3 }]) },
  commuteJson: { S: "{}" },
  updatedAt: { S: "2026-12-06T00:00:00.000Z" },
  ...over,
});

describe("GET /school-selection/family（パートナーの要約。examination#1024）", () => {
  const partnerItem = {
    familySlug: { S: "tanaka#partner" },
    conditionsJson: { S: JSON.stringify([{ key: "schoolBus", kind: "want", params: { wanted: true }, weight: 3 }]) },
    valuesJson: {
      S: JSON.stringify({
        parent: null,
        child: null,
        diagnosis: { answers: { "s-home": "x" }, childNote: "内緒の自由入力", profile: { importance: { inquiry: 80 }, confidence: { inquiry: "high" }, answered: 5, reacted: 2 } },
      }),
    },
    resultsJson: { S: JSON.stringify([{ computedAt: "2026-12-07T00:00:00.000Z", top3: [{ schoolId: "a", name: "A小", score: 80, extra: "x" }] }]) },
    updatedAt: { S: "2026-12-07T00:00:00.000Z" },
  };

  it("自分以外の個人別の記録を、要約だけで返す（診断の回答・子どもの様子は含めない）", async () => {
    authorizedRequest("tanaka");
    const own = { familySlug: { S: personalKey("tanaka", "family@example.com") }, conditionsJson: { S: "[]" } };
    ddbMock.on(ScanCommand, { TableName: "examination-school-selection" }).resolves({ Items: [own, partnerItem] });
    const response = await handler(event("GET", { rawPath: "/school-selection/family" }));
    expect(response.statusCode).toBe(200);
    const { partners, self } = JSON.parse(response.body);
    expect(self.label).toBe("自分");
    expect(partners).toHaveLength(1);
    expect(partners[0].label).toBe("パートナー");
    expect(partners[0].conditions[0].key).toBe("schoolBus");
    expect(partners[0].values.importance.inquiry).toBe(80);
    expect(partners[0].latestResult.top3).toEqual([{ schoolId: "a", name: "A小", score: 80 }]);
    expect(response.body).not.toContain("内緒の自由入力");
    expect(response.body).not.toContain("s-home");
  });

  it("書き込みはできない（POSTは通常の保存）。認証が無ければ403", async () => {
    expect((await handler(event("GET", { authorization: null, rawPath: "/school-selection/family" }))).statusCode).toBe(403);
  });
});

describe("schoolSelectionApi handler", () => {
  it("認証されていなければ403", async () => {
    expect((await handler(event("GET", { authorization: null }))).statusCode).toBe(403);
  });

  it("GET: 認証結果の家族の保存内容を返す", async () => {
    authorizedRequest("tanaka");
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem() });
    const response = await handler(event("GET"));
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).nearestStation).toBe("成城学園前");
    const read = ddbMock.commandCalls(GetItemCommand).find((c) => c.args[0].input.TableName === "examination-school-selection");
    expect(read.args[0].input.Key).toEqual({ familySlug: { S: "tanaka" } });
  });

  it("GET: 他の家族のslugを指定する手段が無い（常に認証結果のslugで読む）", async () => {
    authorizedRequest("suzuki");
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({});
    await handler({ ...event("GET"), queryStringParameters: { familySlug: "tanaka" } });
    const read = ddbMock.commandCalls(GetItemCommand).find((c) => c.args[0].input.TableName === "examination-school-selection");
    expect(read.args[0].input.Key).toEqual({ familySlug: { S: "suzuki" } });
  });

  it("POST: 渡した項目だけを置き換え、渡さなかった項目は保存済みの値を保つ", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem() });
    ddbMock.on(PutItemCommand).resolves({});
    ddbMock.on(UpdateItemCommand).resolves({});
    const response = await handler(event("POST", { body: JSON.stringify({ nearestStation: "喜多見" }) }));
    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.nearestStation).toBe("喜多見");
    expect(body.gender).toBe("女子");
    expect(body.conditions).toHaveLength(1);
    const update = ddbMock.commandCalls(UpdateItemCommand)[0].args[0].input;
    expect(update.Key.familySlug.S).toBe("tanaka");
    expect(update.ExpressionAttributeValues[":by"].S).toBe("family@example.com");
    expect(ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item.familySlug.S).toMatch(/^tanaka#[0-9a-f]{16}$/);
  });

  it("POST: 条件・通学時間・性別を保存できる", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({});
    ddbMock.on(PutItemCommand).resolves({});
    ddbMock.on(UpdateItemCommand).resolves({});
    const payload = {
      gender: "男子",
      conditions: [{ key: "commuteTime", kind: "must", params: { maxMinutes: 60 }, weight: 5 }],
      commute: { "kunimoto-shogakko": { minutes: 40, route: "", status: "概算" } },
    };
    const response = await handler(event("POST", { body: JSON.stringify(payload) }));
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).commute["kunimoto-shogakko"].minutes).toBe(40);
  });

  it("POST: 住所のような最寄駅は400（保存しない）", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({});
    const response = await handler(event("POST", { body: JSON.stringify({ nearestStation: "世田谷区祖師谷1-2-3" }) }));
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body).error).toContain("住所は保存しません");
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
  });

  it("POST: 不正な条件は400", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({});
    const response = await handler(event("POST", { body: JSON.stringify({ conditions: [{ key: "x", kind: "want" }] }) }));
    expect(response.statusCode).toBe(400);
  });

  it("POST: JSONでない・オブジェクトでない本文は400", async () => {
    authorizedRequest();
    expect((await handler(event("POST", { body: "{broken" }))).statusCode).toBe(400);
    expect((await handler(event("POST", { body: "[]" }))).statusCode).toBe(400);
    expect((await handler(event("POST", { body: "null" }))).statusCode).toBe(400);
  });

  it("POST: 保存時の想定外のエラーは、そのまま投げる（監視のアラームで検知する）", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({});
    ddbMock.on(PutItemCommand).rejects(new Error("DynamoDB down"));
    await expect(handler(event("POST", { body: JSON.stringify({ nearestStation: "喜多見" }) }))).rejects.toThrow("DynamoDB down");
  });

  it("対応しないメソッドは405", async () => {
    authorizedRequest();
    expect((await handler(event("DELETE"))).statusCode).toBe(405);
  });

  describe("POST /school-selection/recommend（examination#936）", () => {
    const recommendEvent = () => ({ ...event("POST"), rawPath: "/school-selection/recommend" });

    it("保存済みの条件で、おすすめを計算し、履歴へ保存して返す", async () => {
      authorizedRequest("tanaka");
      const conditions = [{ key: "establishment", kind: "must", params: { anyOf: ["私立"] }, weight: 3 }];
      ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem({ conditionsJson: { S: JSON.stringify(conditions) } }) });
      ddbMock.on(PutItemCommand).resolves({});
    ddbMock.on(UpdateItemCommand).resolves({});
      const res = await handler(recommendEvent());
      expect(res.statusCode).toBe(200);
      const { results } = JSON.parse(res.body);
      expect(results).toHaveLength(1);
      expect(results[0].computedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(results[0].top3.length).toBeGreaterThan(0);
      const put = ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item;
      expect(JSON.parse(put.resultsJson.S)).toEqual(results);
      expect(put.familySlug.S).toMatch(/^tanaka#[0-9a-f]{16}$/);
    });

    it("すでにある履歴の先頭へ足す（古いものは、残す）", async () => {
      authorizedRequest();
      const conditions = [{ key: "establishment", kind: "must", params: { anyOf: ["私立"] }, weight: 3 }];
      const old = { computedAt: "2026-12-01T00:00:00.000Z", top3: [], excluded: [] };
      ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({
        Item: savedItem({ conditionsJson: { S: JSON.stringify(conditions) }, resultsJson: { S: JSON.stringify([old]) } }),
      });
      ddbMock.on(PutItemCommand).resolves({});
    ddbMock.on(UpdateItemCommand).resolves({});
      const { results } = JSON.parse((await handler(recommendEvent())).body);
      expect(results).toHaveLength(2);
      expect(results[1]).toEqual(old);
    });

    it("条件が未設定なら、400（保存しない）", async () => {
      authorizedRequest();
      ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem({ conditionsJson: { S: "[]" } }) });
      const res = await handler(recommendEvent());
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).error).toContain("条件が未設定");
      expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
    });

    it("認証されていなければ403", async () => {
      expect((await handler({ ...recommendEvent(), headers: {} })).statusCode).toBe(403);
    });
  });

  describe("価値観診断（examination#940）", () => {
    it("POST: 保護者の回答を保存し、導出したプロフィールを返す。他の項目の保存済みの値は、保つ", async () => {
      authorizedRequest("tanaka");
      ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem() });
      ddbMock.on(PutItemCommand).resolves({});
    ddbMock.on(UpdateItemCommand).resolves({});
      const res = await handler(event("POST", { body: JSON.stringify({ values: { parent: { answers: { q3: "q3-think" }, levels: { stem: "must" } } } }) }));
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.values.parent.profile.importance.stem).toBeGreaterThan(0);
      expect(body.nearestStation).toBe("成城学園前");
      const put = ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item;
      expect(JSON.parse(put.valuesJson.S).parent.answers).toEqual({ q3: "q3-think" });
    });

    it("POST: 不正な回答は400で、保存しない", async () => {
      authorizedRequest();
      ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem() });
      const res = await handler(event("POST", { body: JSON.stringify({ values: { parent: { answers: { q99: "x" } } } }) }));
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).error).toContain("未知の質問");
      expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
    });

    it("GET: 保存済みの価値観を返す", async () => {
      authorizedRequest();
      const values = { parent: { answers: { q3: "q3-think" } }, child: null };
      ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem({ valuesJson: { S: JSON.stringify(values) } }) });
      expect(JSON.parse((await handler(event("GET"))).body).values).toEqual(values);
    });
  });
});

describe("GET・POST /school-selection/diagnosis（アプリから診断に答える。examination#1155）", () => {
  const path = "/school-selection/diagnosis";

  it("GET: 診断が無ければ、最初の質問を返す（重みは返さない）", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({});
    const res = await handler(event("GET", { rawPath: path }));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.kind).toBe("scenario");
    expect(res.body).not.toContain("weights");
  });

  it("POST: 回答を記録して保存し、次にすることを返す。保存先は、ログイン本人の記録", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem() });
    ddbMock.on(PutItemCommand).resolves({});
    ddbMock.on(UpdateItemCommand).resolves({});
    const first = JSON.parse((await handler(event("GET", { rawPath: path }))).body).scenario;
    const res = await handler(event("POST", { rawPath: path, body: JSON.stringify({ kind: "scenario", id: first.id, value: first.options[0].id }) }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).progress.answered).toBe(1);
    expect(ddbMock.commandCalls(PutItemCommand).length + ddbMock.commandCalls(UpdateItemCommand).length).toBeGreaterThan(0);
  });

  it("POST: 不正な入力・JSONでない本文は400。その他のメソッドは405。認証なしは403", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({});
    const bad = await handler(event("POST", { rawPath: path, body: JSON.stringify({ kind: "scenario", id: "ghost", value: "a" }) }));
    expect(bad.statusCode).toBe(400);
    const notJson = await handler(event("POST", { rawPath: path, body: "{" }));
    expect(notJson.statusCode).toBe(400);
    const method = await handler(event("DELETE", { rawPath: path }));
    expect(method.statusCode).toBe(405);
    const unauth = await handler(event("GET", { rawPath: path, authorization: null }));
    expect(unauth.statusCode).toBe(403);
  });
});

describe("POST /school-selection/reaction（結果カードの反応ボタン。examination#1170）", () => {
  const path = "/school-selection/reaction";

  it("反応を記録して保存し、LINEと同じ案内の文を返す", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem() });
    ddbMock.on(PutItemCommand).resolves({});
    ddbMock.on(UpdateItemCommand).resolves({});
    const res = await handler(event("POST", { rawPath: path, body: JSON.stringify({ schoolId: "keio-yochisha", value: "love" }) }));
    expect(res.statusCode).toBe(200);
    const { message } = JSON.parse(res.body);
    expect(message).toContain("への反応を、◎（いい）として記録しました。");
    expect(ddbMock.commandCalls(PutItemCommand).length + ddbMock.commandCalls(UpdateItemCommand).length).toBeGreaterThan(0);
  });

  it("知らない学校は、保存せず、案内の文を返す", async () => {
    authorizedRequest();
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: savedItem() });
    const res = await handler(event("POST", { rawPath: path, body: JSON.stringify({ schoolId: "ghost", value: "love" }) }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).message).toContain("この学校が見つかりませんでした");
    expect(ddbMock.commandCalls(PutItemCommand).length + ddbMock.commandCalls(UpdateItemCommand).length).toBe(0);
  });

  it("不正な入力（schoolId・value）・JSONでない本文は400。その他のメソッドは405。認証なしは403", async () => {
    authorizedRequest();
    expect((await handler(event("POST", { rawPath: path, body: JSON.stringify({ schoolId: "keio-yochisha", value: "meh" }) }))).statusCode).toBe(400);
    expect((await handler(event("POST", { rawPath: path, body: JSON.stringify({ value: "love" }) }))).statusCode).toBe(400);
    expect((await handler(event("POST", { rawPath: path, body: "{" }))).statusCode).toBe(400);
    expect((await handler(event("GET", { rawPath: path }))).statusCode).toBe(405);
    expect((await handler(event("POST", { rawPath: path, authorization: null, body: "{}" }))).statusCode).toBe(403);
  });
});
