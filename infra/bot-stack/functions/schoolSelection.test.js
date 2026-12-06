import { describe, it, expect, beforeEach } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, PutItemCommand } from "@aws-sdk/client-dynamodb";
import {
  ValidationError,
  validateStation,
  validateGender,
  validateConditions,
  validateCommute,
  getSchoolSelection,
  saveSchoolSelection,
  prependResult,
  MAX_RESULTS,
  toCommuteMinutes,
} from "./schoolSelection.js";

const ddbMock = mockClient(DynamoDBClient);

beforeEach(() => {
  ddbMock.reset();
});

describe("validateStation（駅名だけを保存する）", () => {
  it("駅名を、前後の空白を除いて返す。空は空文字", () => {
    expect(validateStation("  成城学園前 ")).toBe("成城学園前");
    expect(validateStation("")).toBe("");
    expect(validateStation(null)).toBe("");
    expect(validateStation(undefined)).toBe("");
  });

  it("数字や丁目・番地を含む入力は、住所とみなして、受け付けない", () => {
    for (const value of ["世田谷区祖師谷1-2-3", "祖師谷３丁目", "喜多見番地", "駅から5分"]) {
      expect(() => validateStation(value), value).toThrow("住所は保存しません");
    }
  });

  it("長すぎる入力・文字列でない入力は、受け付けない", () => {
    expect(() => validateStation("あ".repeat(31))).toThrow("30文字以内");
    expect(() => validateStation(123)).toThrow(ValidationError);
  });
});

describe("validateGender", () => {
  it("女子・男子・空（null）だけを受け付ける", () => {
    expect(validateGender("女子")).toBe("女子");
    expect(validateGender("男子")).toBe("男子");
    expect(validateGender("")).toBeNull();
    expect(validateGender(null)).toBeNull();
    expect(() => validateGender("その他")).toThrow(ValidationError);
  });
});

describe("validateConditions", () => {
  it("点数計算と同じ検証を通し、保存する形（label無し）にそろえ、既定の重みを補う", () => {
    expect(validateConditions([{ key: "schoolBus", kind: "want" }])).toEqual([
      { key: "schoolBus", kind: "want", params: {}, weight: 3 },
    ]);
  });

  it("不正な条件は、ValidationErrorにする", () => {
    expect(() => validateConditions("x")).toThrow("配列");
    expect(() => validateConditions([{ key: "unknown", kind: "want" }])).toThrow(ValidationError);
    expect(() => validateConditions([{ key: "schoolBus", kind: "want", weight: 9 }])).toThrow("weight");
  });

  it("同じ条件を2回指定できない", () => {
    expect(() =>
      validateConditions([
        { key: "schoolBus", kind: "want" },
        { key: "schoolBus", kind: "must" },
      ]),
    ).toThrow("2回");
  });

  it("件数と内容の大きさに上限がある", () => {
    const many = Array.from({ length: 31 }, () => ({ key: "schoolBus", kind: "want" }));
    expect(() => validateConditions(many)).toThrow("30件");
    const huge = [{ key: "establishment", kind: "want", params: { anyOf: ["私立".repeat(600)] } }];
    expect(() => validateConditions(huge)).toThrow("長すぎ");
  });
});

describe("validateCommute", () => {
  const entry = { minutes: 45, route: "小田急線で乗換1回", status: "概算" };

  it("学校idごとの通学時間を、検証して返す。経路の省略・分のnullを許す", () => {
    expect(validateCommute({ "a-school": entry, "b-school": { minutes: null, status: "概算" } })).toEqual({
      "a-school": entry,
      "b-school": { minutes: null, route: "", status: "概算" },
    });
  });

  it("不正な形式は、ValidationErrorにする", () => {
    expect(() => validateCommute([])).toThrow("オブジェクト");
    expect(() => validateCommute({ "Bad Id": entry })).toThrow("学校id");
    expect(() => validateCommute({ a: "x" })).toThrow("形式が不正");
    expect(() => validateCommute({ a: { ...entry, minutes: 301 } })).toThrow("0〜300分");
    expect(() => validateCommute({ a: { ...entry, minutes: -1 } })).toThrow("0〜300分");
    expect(() => validateCommute({ a: { ...entry, status: "不明" } })).toThrow("状態");
    expect(() => validateCommute({ a: { ...entry, route: "あ".repeat(201) } })).toThrow("200文字以内");
  });

  it("学校数に上限がある", () => {
    const many = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`s${i}`, entry]));
    expect(() => validateCommute(many)).toThrow("100校");
  });
});

describe("getSchoolSelection", () => {
  it("未保存なら、空の既定値を返す", async () => {
    ddbMock.on(GetItemCommand).resolves({});
    expect(await getSchoolSelection("tanaka")).toEqual({ nearestStation: "", gender: null, conditions: [], commute: {}, results: [], updatedAt: "" });
  });

  it("保存済みの値を返す", async () => {
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection", Key: { familySlug: { S: "tanaka" } } }).resolves({
      Item: {
        nearestStation: { S: "成城学園前" },
        gender: { S: "女子" },
        conditionsJson: { S: JSON.stringify([{ key: "schoolBus", kind: "want", params: {}, weight: 3 }]) },
        commuteJson: { S: JSON.stringify({ a: { minutes: 30, route: "", status: "確認済" } }) },
        updatedAt: { S: "2026-12-06T00:00:00.000Z" },
      },
    });
    const selection = await getSchoolSelection("tanaka");
    expect(selection.nearestStation).toBe("成城学園前");
    expect(selection.gender).toBe("女子");
    expect(selection.conditions).toHaveLength(1);
    expect(selection.commute.a.minutes).toBe(30);
    expect(selection.updatedAt).toBe("2026-12-06T00:00:00.000Z");
  });

  it("保存値のJSONが壊れていても、例外にせず、その項目だけ既定値に戻す", async () => {
    ddbMock.on(GetItemCommand).resolves({
      Item: { nearestStation: { S: "喜多見" }, conditionsJson: { S: "{broken" }, commuteJson: { S: "" }, gender: { S: "不明" } },
    });
    expect(await getSchoolSelection("tanaka")).toEqual({ nearestStation: "喜多見", gender: null, conditions: [], commute: {}, results: [], updatedAt: "" });
  });
});

describe("saveSchoolSelection", () => {
  it("家族単位で1件を保存し、更新者と更新日時を残す", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    const updatedAt = await saveSchoolSelection({
      familySlug: "tanaka",
      nearestStation: "喜多見",
      gender: "男子",
      conditions: [{ key: "schoolBus", kind: "want", params: {}, weight: 3 }],
      commute: { a: { minutes: 20, route: "", status: "概算" } },
      updatedBy: "family@example.com",
    });
    const item = ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item;
    expect(ddbMock.commandCalls(PutItemCommand)[0].args[0].input.TableName).toBe("examination-school-selection");
    expect(item.familySlug.S).toBe("tanaka");
    expect(item.nearestStation.S).toBe("喜多見");
    expect(item.gender.S).toBe("男子");
    expect(JSON.parse(item.conditionsJson.S)).toHaveLength(1);
    expect(JSON.parse(item.commuteJson.S).a.minutes).toBe(20);
    expect(item.updatedBy.S).toBe("family@example.com");
    expect(item.updatedAt.S).toBe(updatedAt);
  });

  it("未指定の項目は、空の値で保存する", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    await saveSchoolSelection({ familySlug: "tanaka" });
    const item = ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item;
    expect(item.nearestStation.S).toBe("");
    expect(item.gender.S).toBe("");
    expect(item.conditionsJson.S).toBe("[]");
    expect(item.commuteJson.S).toBe("{}");
    expect(item.resultsJson.S).toBe("[]");
  });

  it("結果の履歴を、他の項目の更新でも、引き継いで保存する（履歴が消えない。examination#919）", async () => {
    ddbMock.on(PutItemCommand).resolves({});
    const results = [{ computedAt: "2026-12-06T00:00:00.000Z", top3: [] }];
    await saveSchoolSelection({ familySlug: "tanaka", nearestStation: "喜多見", results });
    const item = ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item;
    expect(JSON.parse(item.resultsJson.S)).toEqual(results);
  });
});

describe("結果の履歴", () => {
  it("読み込みで、保存済みの履歴を返す。壊れていれば、空にする", async () => {
    const results = [{ computedAt: "2026-12-06T00:00:00.000Z", top3: [] }];
    ddbMock
      .on(GetItemCommand)
      .resolvesOnce({ Item: { resultsJson: { S: JSON.stringify(results) } } })
      .resolvesOnce({ Item: { resultsJson: { S: "{broken" } } });
    expect((await getSchoolSelection("tanaka")).results).toEqual(results);
    expect((await getSchoolSelection("tanaka")).results).toEqual([]);
  });

  it("新しい結果を先頭へ足し、直近の件数だけ残す（古いものは押し出す）", () => {
    const old = Array.from({ length: MAX_RESULTS }, (_, i) => ({ n: i }));
    const next = prependResult(old, { n: "new" });
    expect(next).toHaveLength(MAX_RESULTS);
    expect(next[0]).toEqual({ n: "new" });
    expect(next[MAX_RESULTS - 1]).toEqual({ n: MAX_RESULTS - 2 });
    expect(prependResult(undefined, { n: 1 })).toEqual([{ n: 1 }]);
  });
});

describe("toCommuteMinutes", () => {
  it("学校idごとの分だけを取り出す（点数計算への入力）。未設定は null", () => {
    expect(toCommuteMinutes({ a: { minutes: 30, route: "x", status: "概算" }, b: { minutes: null, route: "", status: "概算" } })).toEqual({
      a: 30,
      b: null,
    });
    expect(toCommuteMinutes(undefined)).toEqual({});
  });
});
