import { describe, it, expect, vi } from "vitest";
import {
  BATCH_SIZE,
  selectTargets,
  buildEstimatePrompt,
  parseEstimateReply,
  mergeEstimates,
  estimateCommutes,
  MAPS_COMPUTED,
  ESTIMATED,
} from "./commuteEstimate.js";

const school = (id, over = {}) => ({
  id,
  name: `${id}小学校`,
  area: "東京都世田谷区",
  access: { stations: [{ station: "成城学園前", line: "小田急小田原線", walkMinutes: 10 }], schoolBus: { available: true, stations: ["国領"] } },
  ...over,
});
const many = (n) => Array.from({ length: n }, (_, i) => school(`s${i}`));

describe("selectTargets", () => {
  it("値のある学校（確認済み・概算・地図で算出）は対象外。未設定と、未取得（AIが分からなかった）は対象", () => {
    const commute = {
      a: { minutes: 30, route: "", status: "確認済" },
      b: { minutes: 40, route: "", status: "概算" },
      d: { minutes: 25, route: "", status: "地図で算出" },
      e: { minutes: null, route: "", status: "未取得" },
    };
    const { targets } = selectTargets({ schools: [school("a"), school("b"), school("c"), school("d"), school("e")], commute });
    expect(targets.map((s) => s.id)).toEqual(["c", "e"]);
  });

  it("まだ試していない学校を先に、未取得を後にする（繰り返すと、先へ進める）", () => {
    const commute = { s0: { minutes: null, route: "", status: "未取得" }, s1: { minutes: null, route: "", status: "未取得" } };
    const { targets } = selectTargets({ schools: many(4), commute });
    expect(targets.map((s) => s.id)).toEqual(["s2", "s3", "s0", "s1"]);
  });

  it("概算を繰り返すと、全校が処理され、残りが無くなる（同じ学校を繰り返さない）", () => {
    const schools = many(BATCH_SIZE * 2 + 5);
    let commute = {};
    const seen = [];
    for (let round = 0; round < 5; round += 1) {
      const { targets, remaining } = selectTargets({ schools, commute });
      if (targets.length === 0) break;
      seen.push(...targets.map((s) => s.id));
      // AIが、偶数番号の学校は答え、奇数番号の学校は「分からない」と答えた場合
      const estimates = targets.map((s) => ({ id: s.id, minutes: Number(s.id.slice(1)) % 2 === 0 ? 30 : null, route: "" }));
      commute = mergeEstimates(commute, estimates).commute;
      if (round === 0) expect(remaining).toBe(schools.length - BATCH_SIZE);
    }
    expect(new Set(seen.slice(0, schools.length)).size).toBe(schools.length);
  });

  it("schoolIdsを指定すると、概算済みの学校も、取り直す（確認済みは除く）", () => {
    const commute = { s0: { minutes: 20, route: "", status: "概算" }, s1: { minutes: 20, route: "", status: "確認済" } };
    const { targets } = selectTargets({ schools: many(3), commute, schoolIds: ["s0", "s1"] });
    expect(targets.map((s) => s.id)).toEqual(["s0"]);
  });

  it("1回の呼び出しは、BATCH_SIZE校まで。残りの数を返す", () => {
    const { targets, remaining } = selectTargets({ schools: many(BATCH_SIZE + 3), commute: {} });
    expect(targets).toHaveLength(BATCH_SIZE);
    expect(remaining).toBe(3);
  });

  it("schoolIdsを指定すると、その学校だけを対象にする（確認済みは除く）", () => {
    const commute = { s1: { minutes: 20, route: "", status: "確認済" } };
    const { targets } = selectTargets({ schools: many(4), commute, schoolIds: ["s1", "s2", "unknown"] });
    expect(targets.map((s) => s.id)).toEqual(["s2"]);
  });

  it("commuteが未定義でも動く", () => {
    expect(selectTargets({ schools: many(2), commute: undefined }).targets).toHaveLength(2);
  });
});

describe("buildEstimatePrompt", () => {
  it("出発駅・学校のid・校名・最寄駅・スクールバス発着駅を含み、分からなければnullにする指示を含む", () => {
    const prompt = buildEstimatePrompt({ nearestStation: "喜多見", schools: [school("seijo")] });
    expect(prompt).toContain("出発駅: 喜多見");
    expect(prompt).toContain("id: seijo");
    expect(prompt).toContain("校名: seijo小学校");
    expect(prompt).toContain("最寄駅: 成城学園前駅（小田急小田原線）");
    expect(prompt).toContain("スクールバス発着: 国領");
    expect(prompt).toContain("minutes を null にする");
    expect(prompt).toContain("JSON形式のみ");
  });

  it("最寄駅やバスが不明な学校でも、プロンプトを作れる", () => {
    const bare = school("x", { area: null, access: { stations: null, schoolBus: null } });
    const prompt = buildEstimatePrompt({ nearestStation: "喜多見", schools: [bare] });
    expect(prompt).toContain("- id: x / 校名: x小学校");
    expect(prompt).not.toContain("最寄駅:");
    expect(prompt).not.toContain("スクールバス発着");
  });

  it("家族の情報（住所・メール等）を含めない。駅名と学校の情報だけ", () => {
    const prompt = buildEstimatePrompt({ nearestStation: "喜多見", schools: [school("a")] });
    expect(prompt).not.toMatch(/@|familySlug|住所:/);
  });
});

describe("parseEstimateReply", () => {
  const ids = ["a", "b"];

  it("JSONから、依頼した学校の概算を取り出す（分は整数に丸める）", () => {
    const raw = '説明です {"results": [{"id": "a", "minutes": 44.6, "route": "小田急線で成城学園前、バス"}, {"id": "b", "minutes": null, "route": "x"}]}';
    expect(parseEstimateReply(raw, ids)).toEqual([
      { id: "a", minutes: 45, route: "小田急線で成城学園前、バス" },
      { id: "b", minutes: null, route: "" },
    ]);
  });

  it("依頼していないid・重複・範囲外の分・形式不備は、取り除くか、null にする", () => {
    const raw = JSON.stringify({
      results: [
        { id: "zzz", minutes: 10, route: "x" },
        { id: "a", minutes: 999, route: "長すぎる" },
        { id: "a", minutes: 20, route: "重複" },
        { id: "b", minutes: "30", route: 5 },
        null,
      ],
    });
    expect(parseEstimateReply(raw, ids)).toEqual([
      { id: "a", minutes: null, route: "" },
      { id: "b", minutes: null, route: "" },
    ]);
  });

  it("経路は、前後の空白を除き、200文字に切る", () => {
    const raw = JSON.stringify({ results: [{ id: "a", minutes: 30, route: ` ${"あ".repeat(250)} ` }] });
    expect(parseEstimateReply(raw, ids)[0].route).toHaveLength(200);
  });

  it("壊れた返答・想定外の形は、空配列にする（例外にしない）", () => {
    expect(parseEstimateReply("{broken", ids)).toEqual([]);
    expect(parseEstimateReply("JSONなし", ids)).toEqual([]);
    expect(parseEstimateReply('{"results": "x"}', ids)).toEqual([]);
    expect(parseEstimateReply(undefined, ids)).toEqual([]);
  });
});

describe("mergeEstimates", () => {
  it("概算を「概算」として足し、確認済みは変えない", () => {
    const commute = { a: { minutes: 30, route: "家庭が確認", status: "確認済" } };
    const { commute: merged, estimatedIds } = mergeEstimates(commute, [
      { id: "a", minutes: 99, route: "AI" },
      { id: "b", minutes: 40, route: "AI" },
    ]);
    expect(merged.a).toEqual(commute.a);
    expect(merged.b).toEqual({ minutes: 40, route: "AI", status: "概算" });
    expect(estimatedIds).toEqual(["b"]);
  });

  it("概算済みの値は、新しい概算で置き換える", () => {
    const commute = { a: { minutes: 30, route: "古い", status: "概算" } };
    expect(mergeEstimates(commute, [{ id: "a", minutes: 35, route: "新しい" }]).commute.a.minutes).toBe(35);
  });

  it("分からない（null）は、unknownとして返す。既存の値は消さない。値が無い学校は、「未取得」として残す", () => {
    const commute = { a: { minutes: 30, route: "", status: "概算" } };
    const result = mergeEstimates(commute, [{ id: "a", minutes: null, route: "" }, { id: "b", minutes: null, route: "" }]);
    expect(result.commute).toEqual({ a: { minutes: 30, route: "", status: "概算" }, b: { minutes: null, route: "", status: "未取得" } });
    expect(result.unknownIds).toEqual(["a", "b"]);
  });

  it("入力を書き換えない。commuteが未定義でも動く", () => {
    const commute = { a: { minutes: 30, route: "", status: "概算" } };
    const snapshot = JSON.stringify(commute);
    mergeEstimates(commute, [{ id: "b", minutes: 10, route: "" }]);
    expect(JSON.stringify(commute)).toBe(snapshot);
    expect(mergeEstimates(undefined, []).commute).toEqual({});
  });
});

describe("estimateCommutes", () => {
  it("プロンプトでAIを1回だけ呼び、返答から概算を取り出す", async () => {
    const calls = [];
    const callModel = async (prompt) => {
      calls.push(prompt);
      return '{"results": [{"id": "a", "minutes": 50, "route": "r"}]}';
    };
    const estimates = await estimateCommutes({ nearestStation: "喜多見", schools: [school("a")], callModel });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("出発駅: 喜多見");
    expect(estimates).toEqual([{ id: "a", minutes: 50, route: "r" }]);
  });

  it("AIの呼び出しが失敗したら、そのまま投げる", async () => {
    await expect(estimateCommutes({ nearestStation: "x", schools: [school("a")], callModel: async () => Promise.reject(new Error("down")) })).rejects.toThrow("down");
  });
});

// examination#884: 地図（Routes API）で計算し、できなかった学校だけAIで概算する
describe("estimateCommutes: 地図 → AI", () => {
  const schools = [{ id: "a", name: "a小学校", access: {} }, { id: "b", name: "b小学校", access: {} }];
  const ai = (results) => vi.fn(async () => JSON.stringify({ results }));

  it("地図で全校計算できれば、AIを呼ばない", async () => {
    const callModel = ai([]);
    const mapsResolver = async () => schools.map((s) => ({ id: s.id, minutes: 30, route: "JR", source: "maps" }));
    const out = await estimateCommutes({ nearestStation: "立川", schools, callModel, mapsResolver });
    expect(out).toHaveLength(2);
    expect(callModel).not.toHaveBeenCalled();
  });

  it("地図で計算できなかった学校だけ、AIに概算させる", async () => {
    const callModel = ai([{ id: "b", minutes: 50, route: "京王線" }]);
    const mapsResolver = async () => [{ id: "a", minutes: 30, route: "JR", source: "maps" }, { id: "b", minutes: null, route: "", source: "maps" }];
    const out = await estimateCommutes({ nearestStation: "立川", schools, callModel, mapsResolver });
    expect(out.map((r) => [r.id, r.minutes])).toEqual([["a", 30], ["b", 50]]);
    expect(callModel.mock.calls[0][0]).toContain("id: b");
    expect(callModel.mock.calls[0][0]).not.toContain("id: a");
  });

  it("地図の結果があるときは、AIの失敗で、地図の結果を捨てない。地図もなければ、例外", async () => {
    const failing = vi.fn(async () => {
      throw new Error("ai down");
    });
    const partial = async () => [{ id: "a", minutes: 30, route: "JR", source: "maps" }, { id: "b", minutes: null, route: "", source: "maps" }];
    expect(await estimateCommutes({ nearestStation: "立川", schools, callModel: failing, mapsResolver: partial })).toHaveLength(1);
    const none = async () => schools.map((s) => ({ id: s.id, minutes: null, route: "", source: "maps" }));
    await expect(estimateCommutes({ nearestStation: "立川", schools, callModel: failing, mapsResolver: none })).rejects.toThrow("ai down");
  });

  it("mapsResolver が無ければ、従来どおり、AIだけ", async () => {
    const callModel = ai([{ id: "a", minutes: 40, route: "" }, { id: "b", minutes: 45, route: "" }]);
    expect(await estimateCommutes({ nearestStation: "立川", schools, callModel })).toHaveLength(2);
  });

  it("保存するとき、地図の値は「地図で算出」、AIの値は「概算」。確認済みは変えない", () => {
    const merged = mergeEstimates(
      { c: { minutes: 10, route: "", status: "確認済" } },
      [{ id: "a", minutes: 30, route: "JR", source: "maps" }, { id: "b", minutes: 50, route: "" }, { id: "c", minutes: 99, route: "", source: "maps" }],
    );
    expect(merged.commute.a.status).toBe(MAPS_COMPUTED);
    expect(merged.commute.b.status).toBe(ESTIMATED);
    expect(merged.commute.c).toEqual({ minutes: 10, route: "", status: "確認済" });
  });
});
