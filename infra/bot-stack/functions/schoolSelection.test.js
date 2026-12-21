import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, PutItemCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import {
  ValidationError,
  validateStation,
  validateGender,
  validateConditions,
  validateCommute,
  validateCandidates,
  MAX_CANDIDATES,
  getSchoolSelection,
  personalKey,
  saveSchoolSelection,
  prependResult,
  MAX_RESULTS,
  applyChanges,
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
    expect(await getSchoolSelection("tanaka")).toEqual({ nearestStation: "", gender: null, conditions: [], commute: {}, candidates: [], results: [], values: { parent: null, child: null }, updatedAt: "" });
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
    expect(await getSchoolSelection("tanaka")).toEqual({ nearestStation: "喜多見", gender: null, conditions: [], commute: {}, candidates: [], results: [], values: { parent: null, child: null }, updatedAt: "" });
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

describe("誘導つきの診断の保存（examination#996）", () => {
  const empty = { nearestStation: "", gender: null, conditions: [], commute: {}, results: [], values: { parent: null, child: null } };
  const input = { answers: { "s-home": "a", "s-exam": "unknown" }, rephrased: { "s-exam": true }, order: ["s-home", "s-exam"], reactions: { "c-arts": "love" }, profile: { importance: { stem: 999 } } };

  it("回答・反応を検証し、プロフィールは、サーバー側で導出して保存する形にする。診断が無いときは、項目を持たない", () => {
    expect(applyChanges(empty, { nearestStation: "喜多見" }).values).toEqual({ parent: null, child: null });
    const next = applyChanges(empty, { values: { diagnosis: input } });
    expect(next.values.diagnosis.answers).toEqual({ "s-home": "a", "s-exam": "unknown" });
    expect(next.values.diagnosis.profile.importance.stem).toBeLessThanOrEqual(100);
    expect(next.values.diagnosis.profile.confidence.arts).toBe("mid");
    expect(next.values.parent).toBeNull();
  });

  it("diagnosisを渡さなければ、保存済みを保つ（parentだけの更新で、消えない）。nullを渡すと、消す", () => {
    const saved = applyChanges(empty, { values: { diagnosis: input } });
    expect(applyChanges(saved, { values: { parent: null } }).values.diagnosis).toEqual(saved.values.diagnosis);
    expect(applyChanges(saved, { nearestStation: "喜多見" }).values.diagnosis).toEqual(saved.values.diagnosis);
    expect(applyChanges(saved, { values: { diagnosis: null } }).values).toEqual({ parent: null, child: null });
  });

  it("不正な診断は、ValidationError（APIは400）", () => {
    expect(() => applyChanges(empty, { values: { diagnosis: { answers: { "s-home": "z" } } } })).toThrow(ValidationError);
    expect(() => applyChanges(empty, { values: { diagnosis: [] } })).toThrow(ValidationError);
  });
});

describe("価値観診断の保存（examination#940）", () => {
  const empty = { nearestStation: "", gender: null, conditions: [], commute: {}, results: [], values: { parent: null, child: null } };

  it("保護者の回答を検証し、プロフィールを、サーバー側で導出して保存する形にする", () => {
    const next = applyChanges(empty, { values: { parent: { answers: { q3: "q3-think" }, levels: { stem: "must" } } } });
    expect(next.values.parent.answers).toEqual({ q3: "q3-think" });
    expect(next.values.parent.levels).toEqual({ stem: "must" });
    expect(next.values.parent.profile.importance.stem).toBeGreaterThan(0);
    expect(next.values.parent.answeredAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(next.values.child).toBeNull();
  });

  it("クライアントが送ったプロフィール・子ども側は、使わない（導出・書き込みは、サーバーだけ）", () => {
    const withChild = { ...empty, values: { parent: null, child: { note: "既存の子ども側" } } };
    const next = applyChanges(withChild, { values: { parent: { answers: { q3: "q3-think" }, profile: { importance: { stem: 999 } } }, child: { note: "上書きの試み" } } });
    expect(next.values.parent.profile.importance.stem).toBeLessThanOrEqual(100);
    expect(next.values.child).toEqual({ note: "既存の子ども側" });
  });

  it("parentを渡さなければ、保存済みを保つ。nullを渡すと、消す", () => {
    const saved = applyChanges(empty, { values: { parent: { answers: { q3: "q3-think" } } } });
    expect(applyChanges(saved, { values: {} }).values.parent).toEqual(saved.values.parent);
    expect(applyChanges(saved, { values: { parent: null } }).values.parent).toBeNull();
  });

  it("valuesを渡さない更新（条件・最寄駅など）では、価値観が、そのまま残る", () => {
    const saved = applyChanges(empty, { values: { parent: { answers: { q3: "q3-think" } } } });
    expect(applyChanges(saved, { nearestStation: "喜多見" }).values).toEqual(saved.values);
  });

  it("不正な回答は、ValidationError（APIは400）", () => {
    expect(() => applyChanges(empty, { values: { parent: { answers: { q99: "x" } } } })).toThrow(ValidationError);
    expect(() => applyChanges(empty, { values: "x" })).toThrow(ValidationError);
    expect(() => applyChanges(empty, { values: { parent: { answers: { q1: "q1-solve" } } } })).toThrow("配列で渡してください");
  });

  it("読み込みで、保存済みの価値観を返す。壊れていれば、空にする。保存で、引き継いで書く", async () => {
    const values = { parent: { answers: { q3: "q3-think" } }, child: null };
    ddbMock
      .on(GetItemCommand)
      .resolvesOnce({ Item: { valuesJson: { S: JSON.stringify(values) } } })
      .resolvesOnce({ Item: { valuesJson: { S: "{broken" } } });
    expect((await getSchoolSelection("tanaka")).values).toEqual(values);
    expect((await getSchoolSelection("tanaka")).values).toEqual({ parent: null, child: null });
    ddbMock.on(PutItemCommand).resolves({});
    await saveSchoolSelection({ familySlug: "tanaka", values });
    expect(JSON.parse(ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item.valuesJson.S)).toEqual(values);
    await saveSchoolSelection({ familySlug: "tanaka" });
    expect(JSON.parse(ddbMock.commandCalls(PutItemCommand)[1].args[0].input.Item.valuesJson.S)).toEqual({ parent: null, child: null });
  });
});

describe("個人別の保存（examination#1024）", () => {
  const T = "examination-school-selection";
  const sharedItem = {
    nearestStation: { S: "喜多見" },
    gender: { S: "女子" },
    commuteJson: { S: "{}" },
    conditionsJson: { S: JSON.stringify([{ key: "schoolBus", kind: "want", params: {}, weight: 3 }]) },
    updatedAt: { S: "2026-12-01T00:00:00.000Z" },
  };

  it("個人のキーは、メールの大文字小文字・前後の空白によらず同じで、メール自体を含まない", () => {
    const key = personalKey("tanaka", " Mama@Example.com ");
    expect(key).toBe(personalKey("tanaka", "mama@example.com"));
    expect(key).toMatch(/^tanaka#[0-9a-f]{16}$/);
    expect(key).not.toContain("mama");
    expect(key).not.toBe(personalKey("tanaka", "papa@example.com"));
  });

  it("本人の記録が無いときは、家族の従来の記録（条件・価値観・履歴）をコピーして始める", async () => {
    ddbMock.on(GetItemCommand, { TableName: T, Key: { familySlug: { S: "tanaka" } } }).resolves({ Item: sharedItem });
    ddbMock.on(GetItemCommand, { TableName: T, Key: { familySlug: { S: personalKey("tanaka", "mama@example.com") } } }).resolves({});
    const selection = await getSchoolSelection("tanaka", "mama@example.com");
    expect(selection.conditions).toHaveLength(1);
    expect(selection.nearestStation).toBe("喜多見");
  });

  it("本人の記録があれば、条件・価値観・履歴は本人のものを返し、共通の項目は家族のものを返す", async () => {
    ddbMock.on(GetItemCommand, { TableName: T, Key: { familySlug: { S: "tanaka" } } }).resolves({ Item: sharedItem });
    ddbMock.on(GetItemCommand, { TableName: T, Key: { familySlug: { S: personalKey("tanaka", "papa@example.com") } } }).resolves({
      Item: { conditionsJson: { S: "[]" }, resultsJson: { S: "[{\"computedAt\":\"x\"}]" }, updatedAt: { S: "2026-12-07T00:00:00.000Z" } },
    });
    const selection = await getSchoolSelection("tanaka", "papa@example.com");
    expect(selection.conditions).toEqual([]);
    expect(selection.results).toHaveLength(1);
    expect(selection.gender).toBe("女子");
    expect(selection.updatedAt).toBe("2026-12-07T00:00:00.000Z");
  });

  it("保存は、共通の項目を家族の項目へ（部分更新）、個人別の項目を本人の項目へ書く。従来の項目は消さない", async () => {
    ddbMock.on(UpdateItemCommand).resolves({});
    ddbMock.on(PutItemCommand).resolves({});
    await saveSchoolSelection({
      familySlug: "tanaka",
      email: "mama@example.com",
      nearestStation: "喜多見",
      gender: "女子",
      conditions: [],
      commute: {},
      results: [],
      values: { parent: null, child: null },
      updatedBy: "mama@example.com",
    });
    const update = ddbMock.commandCalls(UpdateItemCommand)[0].args[0].input;
    expect(update.Key.familySlug.S).toBe("tanaka");
    expect(update.UpdateExpression).not.toContain("conditionsJson");
    const put = ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item;
    expect(put.familySlug.S).toBe(personalKey("tanaka", "mama@example.com"));
    expect(put.updatedBy).toBeUndefined();
  });
});

describe("候補の学校（家族ごと。examination#1348）", () => {
  // 登録済みの学校の id（実データから、ふたつ取る）
  const { loadSchools } = createRequire(import.meta.url)("./schoolData");
  const [a, b, c] = loadSchools().map((school) => school.id);

  it("validateCandidates: 登録済みの学校の idだけを、重複を除いて返す。未指定は空", () => {
    expect(validateCandidates([a, b, a])).toEqual([a, b]);
    expect(validateCandidates(null)).toEqual([]);
    expect(validateCandidates(undefined)).toEqual([]);
    expect(validateCandidates([])).toEqual([]);
  });

  it("validateCandidates: 配列でない・登録されていない・文字列でない・上限超えは、400相当のエラー", () => {
    expect(() => validateCandidates("x")).toThrow(ValidationError);
    expect(() => validateCandidates([a, "no-such-school"])).toThrow(/登録されていない/);
    expect(() => validateCandidates([a, 1])).toThrow(ValidationError);
    const many = loadSchools().slice(0, MAX_CANDIDATES + 1).map((school) => school.id);
    expect(() => validateCandidates(many)).toThrow(/までです/);
    expect(validateCandidates(many.slice(0, MAX_CANDIDATES))).toHaveLength(MAX_CANDIDATES);
  });

  it("applyChanges: candidates だけを渡すと、候補だけが変わり、ほかの項目は保たれる", () => {
    const current = { nearestStation: "調布", gender: null, conditions: [], commute: {}, candidates: [a], results: [], values: { parent: null, child: null } };
    const next = applyChanges(current, { candidates: [b, c] });
    expect(next.candidates).toEqual([b, c]);
    expect(next.nearestStation).toBe("調布");
    expect(applyChanges(current, { nearestStation: "三鷹" }).candidates).toEqual([a]);
  });

  it("getSchoolSelection: 家族の項目から、候補を読む。壊れた値・登録されていない学校は、除く", async () => {
    ddbMock.on(GetItemCommand).resolves({ Item: { nearestStation: { S: "" }, candidatesJson: { S: JSON.stringify([a, "no-such-school", a, 5]) } } });
    expect((await getSchoolSelection("tanaka")).candidates).toEqual([a]);
    ddbMock.reset();
    ddbMock.on(GetItemCommand).resolves({ Item: { nearestStation: { S: "" }, candidatesJson: { S: "{broken" } } });
    expect((await getSchoolSelection("tanaka")).candidates).toEqual([]);
  });

  it("saveSchoolSelection: 本人の項目があるときは、家族の項目へ候補を書く（夫婦で共有）。従来の保存にも書く", async () => {
    ddbMock.on(UpdateItemCommand).resolves({});
    ddbMock.on(PutItemCommand).resolves({});
    await saveSchoolSelection({ familySlug: "tanaka", email: "family@example.com", candidates: [a, b] });
    const update = ddbMock.commandCalls(UpdateItemCommand)[0].args[0].input;
    expect(update.Key.familySlug.S).toBe("tanaka");
    expect(update.UpdateExpression).toContain("candidatesJson = :candidates");
    expect(JSON.parse(update.ExpressionAttributeValues[":candidates"].S)).toEqual([a, b]);
    ddbMock.reset();
    ddbMock.on(PutItemCommand).resolves({});
    await saveSchoolSelection({ familySlug: "tanaka", candidates: [a] });
    expect(JSON.parse(ddbMock.commandCalls(PutItemCommand)[0].args[0].input.Item.candidatesJson.S)).toEqual([a]);
  });
});
