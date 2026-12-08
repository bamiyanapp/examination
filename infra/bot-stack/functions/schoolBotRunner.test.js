import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, PutItemCommand, ScanCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { runSchoolConversation, formatEstimateReply, SCHOOL_BOT_KEYWORD } from "./schoolBotRunner.js";

const ddbMock = mockClient(DynamoDBClient);

const GROUPS = {
  basic: { establishment: null, coeducation: null, religion: null },
  philosophy: { summary: null, tags: null },
  access: { stations: null, schoolBus: null },
  life: { afterSchool: null, lunch: null, uniform: null },
  progression: { internalRate: null, internalRateScope: null, attitude: null, juniorHighExamSupport: null, note: null },
  admission: { year: null, capacity: null, fee: null, exams: null, parentInterview: null, competition: null, schedule: null, note: null },
};
const school = (id, over = {}) => ({
  id,
  name: `${id}小学校`,
  area: null,
  ...Object.fromEntries(Object.entries(GROUPS).map(([g, v]) => [g, { ...v, ...(over[g] ?? {}) }])),
});
const SCHOOLS = [school("a", { basic: { establishment: "私立" } }), school("b", { basic: { establishment: "公立" } })];
const idle = { step: "menu", condIndex: 0, pending: null, skipped: [] };

const savedItem = (over = {}) => ({
  nearestStation: { S: "喜多見" },
  gender: { S: "" },
  conditionsJson: { S: "[]" },
  commuteJson: { S: "{}" },
  ...over,
});
const withSelection = (item) => ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves(item ? { Item: item } : {});
const putItem = () => ddbMock.commandCalls(PutItemCommand)[0]?.args[0].input.Item;
const sharedUpdate = () => ddbMock.commandCalls(UpdateItemCommand).map((c) => c.args[0].input).find((i) => i.TableName === "examination-school-selection");
const run = (text, state, extra = {}) =>
  runSchoolConversation({ text, state, email: "family@example.com", familySlug: "tanaka", schools: SCHOOLS, callModel: async () => "{}", ...extra });

beforeEach(() => {
  ddbMock.reset();
  ddbMock.on(PutItemCommand).resolves({});
  ddbMock.on(UpdateItemCommand).resolves({});
});

describe("runSchoolConversation: 会話と保存", () => {
  it("キーワードは「学校選び」", () => {
    expect(SCHOOL_BOT_KEYWORD).toBe("学校選び");
  });

  it("最寄駅の答えを、検証して保存する（家族単位・更新者つき）", async () => {
    withSelection(null);
    const r = await run("成城学園前", { ...idle, step: "station" });
    expect(r.state.step).toBe("gender");
    expect(r.reply).toContain("登録しました");
    const update = sharedUpdate();
    expect(update.Key.familySlug.S).toBe("tanaka");
    expect(update.ExpressionAttributeValues[":station"].S).toBe("成城学園前");
    expect(update.ExpressionAttributeValues[":by"].S).toBe("family@example.com");
    expect(putItem().familySlug.S).toMatch(/^tanaka#[0-9a-f]{16}$/);
  });

  it("保存するとき、保存済みの他の項目（条件・通学時間）を保つ", async () => {
    const conditions = [{ key: "schoolBus", kind: "want", params: { wanted: true }, weight: 3 }];
    const commute = { a: { minutes: 30, route: "", status: "確認済" } };
    withSelection(savedItem({ conditionsJson: { S: JSON.stringify(conditions) }, commuteJson: { S: JSON.stringify(commute) } }));
    await run("女子", { ...idle, step: "gender" });
    const values = sharedUpdate().ExpressionAttributeValues;
    expect(values[":gender"].S).toBe("女子");
    expect(JSON.parse(values[":commute"].S)).toEqual(commute);
    expect(JSON.parse(putItem().conditionsJson.S)).toEqual(conditions);
  });

  it("条件を答えると、保存する。変更の無い質問では、保存しない", async () => {
    withSelection(savedItem());
    const asked = await run("60", { ...idle, step: "cond_params", condIndex: 0 });
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
    const saved = await run("必須", asked.state);
    expect(JSON.parse(putItem().conditionsJson.S)).toEqual([{ key: "commuteTime", kind: "must", params: { maxMinutes: 60 }, weight: 3 }]);
    expect(saved.reply).toContain("保存しました");
  });

  it("「結果」: 保存済みの条件で、学校を絞り込み、結果を履歴へ保存する（examination#919）", async () => {
    const conditions = [{ key: "establishment", kind: "must", params: { anyOf: ["私立"] }, weight: 3 }];
    withSelection(savedItem({ conditionsJson: { S: JSON.stringify(conditions) } }));
    const r = await run("結果", idle);
    expect(r.reply).toContain("必須を満たさず");
    expect(r.reply).toContain("b小学校（設置形態）");
    // 上位校は、カード（Flexメッセージ）で出す
    expect(r.flex.contents.contents).toHaveLength(1);
    expect(JSON.stringify(r.flex)).toContain("a小学校");
    const puts = ddbMock.commandCalls(PutItemCommand);
    expect(puts).toHaveLength(1);
    const results = JSON.parse(puts[0].args[0].input.Item.resultsJson.S);
    expect(results).toHaveLength(1);
    expect(results[0].top3[0].name).toBe("a小学校");
    expect(results[0].excluded[0].name).toBe("b小学校");
    expect(results[0].computedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("「結果」: 条件が未設定のときは、保存しない", async () => {
    withSelection(savedItem());
    await run("結果", idle);
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
  });

  it("開始: 履歴があれば、前回の結果をカードで出す。保存はしない（examination#925）", async () => {
    const previous = {
      computedAt: "2026-12-06T03:05:00.000Z",
      nearestStation: "喜多見",
      conditions: [],
      top3: [{ schoolId: "a", name: "前回の学校", score: 50, coverage: 1, unknownMust: [], commute: null, image: null, sourceUrl: null, breakdown: [] }],
      excluded: [],
    };
    withSelection(savedItem({ resultsJson: { S: JSON.stringify([previous]) } }));
    const r = await run("学校選び", null);
    expect(r.reply).toContain("前回の選定結果（12/6 12:05）");
    expect(JSON.stringify(r.flex)).toContain("前回の学校");
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
  });

  it("「終了」: 状態を null にする（呼び出し側が、セッションを消す）", async () => {
    withSelection(savedItem());
    expect((await run("終了", idle)).state).toBeNull();
  });

  it("開始時（状態なし）: 最寄駅が未登録なら、最寄駅を聞く", async () => {
    withSelection(null);
    const r = await run("学校選び", null);
    expect(r.state.step).toBe("station");
  });

  it("実データでも動く（学校データを渡さない場合）", async () => {
    const conditions = [{ key: "establishment", kind: "must", params: { anyOf: ["私立"] }, weight: 3 }];
    withSelection(savedItem({ conditionsJson: { S: JSON.stringify(conditions) } }));
    const r = await runSchoolConversation({ text: "結果", state: idle, email: "e", familySlug: "tanaka", callModel: async () => "{}" });
    expect(r.reply).toContain("【上位3校は、上のカードです】");
    expect(r.flex.contents.contents).toHaveLength(3);
  });
});

describe("runSchoolConversation: 通学時間の概算", () => {
  const model = (results) => async () => JSON.stringify({ results });

  it("概算して保存し、結果を返す。AIには、駅名と学校の情報だけを送る", async () => {
    withSelection(savedItem());
    const prompts = [];
    const r = await run("概算", idle, {
      callModel: async (prompt) => {
        prompts.push(prompt);
        return JSON.stringify({ results: [{ id: "a", minutes: 45, route: "小田急線" }, { id: "b", minutes: null, route: "" }] });
      },
    });
    expect(r.reply).toContain("a小学校: 約45分（小田急線）");
    expect(r.reply).toContain("b小学校: 分かりませんでした");
    expect(r.reply).toContain("AIの概算を含みます");
    expect(JSON.parse(sharedUpdate().ExpressionAttributeValues[":commute"].S).a).toEqual({ minutes: 45, route: "小田急線", status: "概算" });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("出発駅: 喜多見");
    expect(prompts[0]).not.toContain("tanaka");
  });

  it("確認済みは変えない。すべて確認済みなら、AIを呼ばない", async () => {
    const commute = Object.fromEntries(SCHOOLS.map((s) => [s.id, { minutes: 20, route: "", status: "確認済" }]));
    withSelection(savedItem({ commuteJson: { S: JSON.stringify(commute) } }));
    let called = false;
    const r = await run("概算", idle, { callModel: async () => (called = true) });
    expect(r.reply).toContain("すべて確認済み");
    expect(called).toBe(false);
  });

  it("上限を超えていたら、上限を知らせる（AIを呼ばない）", async () => {
    withSelection(savedItem());
    const error = new Error("limit");
    error.name = "ConditionalCheckFailedException";
    ddbMock.on(UpdateItemCommand).rejects(error);
    let called = false;
    const r = await run("概算", idle, { callModel: async () => (called = true) });
    expect(r.reply).toContain("上限");
    expect(called).toBe(false);
  });

  it("AIの呼び出しに失敗したら、やり直しを案内する（保存しない）", async () => {
    withSelection(savedItem());
    const r = await run("概算", idle, { callModel: async () => Promise.reject(new Error("down")) });
    expect(r.reply).toContain("失敗しました");
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
  });

  it("対象が多いと、残りの数を知らせて、続きの「概算」を案内する", async () => {
    withSelection(savedItem());
    const many = Array.from({ length: 12 }, (_, i) => school(`s${i}`));
    const r = await run("概算", idle, { schools: many, callModel: model([{ id: "s0", minutes: 30, route: "" }]) });
    expect(r.reply).toContain("残り2校");
    expect(r.reply).toContain("s0小学校: 約30分\n");
  });
});

describe("パートナー（examination#1024 段階4）", () => {
  const partnerItem = {
    familySlug: { S: "tanaka#partner" },
    conditionsJson: { S: JSON.stringify([{ key: "schoolBus", kind: "want", params: { wanted: true }, weight: 3 }]) },
    valuesJson: { S: JSON.stringify({ diagnosis: { childNote: "内緒", profile: { importance: { stem: 80 }, confidence: { stem: "high" }, answered: 5 } } }) },
    resultsJson: { S: JSON.stringify([{ top3: [{ schoolId: "a", name: "A小", score: 82 }] }]) },
    updatedAt: { S: "" },
  };

  it("「パートナー」で、相手の条件・重視・前回のおすすめを返す。診断の回答は出さない", async () => {
    withSelection(savedItem());
    ddbMock.on(ScanCommand, { TableName: "examination-school-selection" }).resolves({ Items: [partnerItem] });
    const r = await run("パートナー", { ...idle });
    expect(r.reply).toContain("【パートナー】");
    expect(r.reply).toContain("価値観で重視: STEM・探究教育");
    expect(r.reply).toContain("1位 A小（82点）");
    expect(r.reply).not.toContain("内緒");
    expect(r.state.step).toBe("menu");
  });

  it("相手の記録が無ければ、その旨を返す", async () => {
    withSelection(savedItem());
    ddbMock.on(ScanCommand).resolves({ Items: [] });
    const r = await run("パートナー", { ...idle });
    expect(r.reply).toContain("まだありません");
  });
});

describe("formatEstimateReply", () => {
  it("最寄駅が未登録なら、最寄駅の登録を案内する", () => {
    expect(formatEstimateReply({ status: "no_station" }, SCHOOLS)).toContain("最寄駅を登録");
  });

  it("学校データに無いidは、idをそのまま表示する", () => {
    const result = { status: "ok", commute: { zz: { minutes: 10, route: "", status: "概算" } }, estimated: ["zz"], unknown: [], remaining: 0 };
    expect(formatEstimateReply(result, SCHOOLS)).toContain("zz: 約10分");
  });
});
