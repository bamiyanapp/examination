import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { handler, toListItem, rankItems, markCandidates } = require("./schoolListApi.js");

const ddbMock = mockClient(DynamoDBClient);

beforeEach(() => {
  ddbMock.reset();
});

function authorize() {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  ddbMock.on(GetItemCommand, { TableName: "examination-voice-tokens" }).resolves({ Item: { email: { S: "family@example.com" }, expiresAt: { N: String(expiresAt) } } });
  ddbMock.on(GetItemCommand, { TableName: "examination-allowed-emails" }).resolves({ Item: { familySlug: { S: "tanaka" } } });
}

describe("schoolListApi", () => {
  it("認証が無ければ403", async () => {
    const res = await handler({ requestContext: { http: { method: "GET" } }, headers: {} });
    expect(res.statusCode).toBe(403);
  });

  it("認証済みなら、登録済みの全校を、一覧用の項目で返す", async () => {
    authorize();
    // Lambdaは、第2引数に context を渡す（#976: これを関数として呼んで、500になった）
    const res = await handler({ requestContext: { http: { method: "GET" } }, headers: { authorization: "Bearer valid-token" } }, { awsRequestId: "x" });
    expect(res.statusCode).toBe(200);
    const { schools } = JSON.parse(res.body);
    expect(schools.length).toBeGreaterThanOrEqual(26);
    expect(schools[0]).toHaveProperty("name");
    expect(schools[0]).not.toHaveProperty("admission");
  });
});

describe("toListItem", () => {
  it("欠けた項目は、null・空配列にし、https以外の出典は使わない", () => {
    const item = toListItem({ id: "a", name: "A", sources: [{ type: "web", url: "http://x.example/" }, { type: "web", url: "https://y.example/" }] });
    expect(item).toMatchObject({ id: "a", area: null, tags: [], stations: [], schoolBus: false, exams: [], sourceUrl: "https://y.example/" });
  });
});

describe("rankItems（条件に合う順。examination#1037）", () => {
  const school = (id, over = {}) => ({ id, name: id, basic: { establishment: "私立" }, access: {}, ...over });
  const sel = (conditions) => ({ conditions, commute: {}, gender: null });
  const want = (key, params, weight = 3) => ({ key, kind: "want", params, weight });

  it("条件が未設定なら、並べ替えず、点数も付けない", () => {
    const { items, ranked } = rankItems([school("a"), school("b")], sel([]));
    expect(ranked).toBe(false);
    expect(items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(items[0].score).toBeNull();
  });

  it("点数の高い順に並べ、必須条件で外れた学校は最後に、理由つきで出す", () => {
    const schools = [
      school("pub", { basic: { establishment: "公立" } }),
      school("low", { access: { schoolBus: { available: false } } }),
      school("high", { access: { schoolBus: { available: true } } }),
    ];
    const conditions = [{ key: "establishment", kind: "must", params: { anyOf: ["私立"] }, weight: 3 }, want("schoolBus", { wanted: true })];
    const { items, ranked } = rankItems(schools, sel(conditions));
    expect(ranked).toBe(true);
    expect(items.map((i) => i.id)).toEqual(["high", "low", "pub"]);
    expect(items[0].score).toBeGreaterThan(items[1].score);
    expect(items[2].score).toBeNull();
    expect(items[2].excludedReasons.length).toBeGreaterThan(0);
  });

  it("条件ごとの照合（matches）を付ける。条件外の学校にも、満たさない条件を付ける（examination#1083）", () => {
    const schools = [school("pub", { basic: { establishment: "公立" } }), school("high", { access: { schoolBus: { available: true } } })];
    const conditions = [{ key: "establishment", kind: "must", params: { anyOf: ["私立"] }, weight: 3 }, want("schoolBus", { wanted: true })];
    const { items } = rankItems(schools, sel(conditions));
    const high = items.find((i) => i.id === "high");
    expect(high.matches.map((m) => [m.key, m.kind, m.status])).toEqual([["establishment", "must", "met"], ["schoolBus", "want", "met"]]);
    expect(high.matches[1].points).toBeGreaterThan(0);
    const pub = items.find((i) => i.id === "pub");
    expect(pub.matches.find((m) => m.key === "establishment").status).toBe("unmet");
  });

  it("条件が未設定なら、matches は null", () => {
    expect(rankItems([school("a")], sel([])).items[0].matches).toBeNull();
  });

  it("校章は、サムネイル用に、url・出典だけを返す（紹介写真のimageは、返さない）", () => {
    const item = toListItem({ id: "a", name: "A", image: { url: "https://i.example/photo.jpg" }, emblem: { url: "https://i.example/a.png", pageUrl: "https://p.example/", credit: "A学園", checkedAt: "2026-12-09" } });
    expect(item.emblem).toEqual({ url: "https://i.example/a.png", pageUrl: "https://p.example/", credit: "A学園" });
    expect(item).not.toHaveProperty("image");
    expect(toListItem({ id: "b", name: "B" }).emblem).toBeNull();
  });
});

describe("markCandidates（候補の印。examination#1348）", () => {
  it("候補の学校に isCandidate: true を付ける。選択が無い・候補が空なら、すべて false", () => {
    const items = [{ id: "a" }, { id: "b" }];
    expect(markCandidates(items, { candidates: ["b"] }).map((i) => i.isCandidate)).toEqual([false, true]);
    expect(markCandidates(items, null).map((i) => i.isCandidate)).toEqual([false, false]);
    expect(markCandidates(items, { candidates: [] }).map((i) => i.isCandidate)).toEqual([false, false]);
  });
});
