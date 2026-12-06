import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { normalizeStation, routeKey, nextWeekdayArrival, buildRoutesRequest, parseRoutesResponse, resolveWithMaps } = require("./commuteMaps");

const school = (id, name = `${id}小学校`, area = "東京都世田谷区") => ({ id, name, area });
const routes = (duration, lines = ["小田急線"]) => ({
  routes: [{ duration, legs: [{ steps: [{ travelMode: "WALK" }, ...lines.map((n) => ({ travelMode: "TRANSIT", transitDetails: { transitLine: { name: n } } }))] }] }],
});
const memoryCache = (initial = {}) => {
  const store = new Map(Object.entries(initial));
  return { store, get: vi.fn(async (k) => store.get(k) ?? null), put: vi.fn(async (k, v) => void store.set(k, v)) };
};

describe("駅名の正規化とキー", () => {
  it("全角半角・空白・末尾の「駅」の違いを吸収する", () => {
    expect(normalizeStation(" 立川駅 ")).toBe("立川");
    expect(normalizeStation("ＪＲ立川")).toBe("JR立川");
    expect(routeKey("立川駅", "a")).toBe(routeKey("立川", "a"));
    expect(routeKey("立川", "a")).not.toBe(routeKey("立川", "b"));
  });
});

describe("nextWeekdayArrival（次の平日の朝8時・日本時間）", () => {
  it("日曜の午後なら、翌月曜の8時", () => {
    expect(nextWeekdayArrival(new Date("2026-12-06T05:00:00Z"))).toBe("2026-12-06T23:00:00.000Z");
  });
  it("金曜の朝（8時前）なら、その日の8時", () => {
    expect(nextWeekdayArrival(new Date("2026-12-10T21:30:00Z"))).toBe("2026-12-10T23:00:00.000Z");
  });
  it("金曜の8時を過ぎたら、翌月曜の8時（土日を飛ばす）", () => {
    expect(nextWeekdayArrival(new Date("2026-12-11T01:00:00Z"))).toBe("2026-12-13T23:00:00.000Z");
  });
});

describe("buildRoutesRequest", () => {
  it("出発は駅、到着は校名＋所在地。交通機関で、到着時刻を指定する。住所や家族の情報は含まない", () => {
    const body = buildRoutesRequest({ station: "立川駅", school: school("a"), arrivalTime: "2026-12-07T08:00:00+09:00" });
    expect(body).toMatchObject({ origin: { address: "立川駅" }, destination: { address: "a小学校 東京都世田谷区" }, travelMode: "TRANSIT" });
    expect(Object.keys(body).sort()).toEqual(["arrivalTime", "computeAlternativeRoutes", "destination", "languageCode", "origin", "regionCode", "travelMode"]);
  });
  it("所在地が無い学校は、校名だけで検索する", () => {
    expect(buildRoutesRequest({ station: "立川", school: school("a", "a小学校", null), arrivalTime: "t" }).destination).toEqual({ address: "a小学校" });
  });
});

describe("parseRoutesResponse", () => {
  it("所要時間を分に直し、路線を→でつなぐ（連続する同じ路線は、まとめる）", () => {
    expect(parseRoutesResponse(routes("3120s", ["小田急線", "小田急線", "京王線"]))).toEqual({ minutes: 52, route: "小田急線→京王線" });
  });
  it("経路が無い・形式が不正・範囲外は、null", () => {
    expect(parseRoutesResponse({})).toBeNull();
    expect(parseRoutesResponse(routes("abc"))).toBeNull();
    expect(parseRoutesResponse(routes("99999s"))).toBeNull();
  });
});

describe("resolveWithMaps", () => {
  const base = { nearestStation: "立川", apiKey: "KEY", now: new Date("2026-12-06T05:00:00Z") };

  it("APIを呼び、成功した値を保存する。キーはヘッダーで渡す", async () => {
    const cache = memoryCache();
    const post = vi.fn(async () => routes("1800s"));
    const result = await resolveWithMaps({ ...base, schools: [school("a")], post, cache });
    expect(result).toEqual([{ id: "a", minutes: 30, route: "小田急線", source: "maps" }]);
    expect(cache.store.get("立川#a")).toEqual({ minutes: 30, route: "小田急線" });
    expect(post.mock.calls[0][2]).toMatchObject({ "X-Goog-Api-Key": "KEY" });
  });

  it("保存済みの値は、APIを呼ばずに使う（費用を抑える）", async () => {
    const cache = memoryCache({ "立川#a": { minutes: 25, route: "JR" } });
    const post = vi.fn();
    const result = await resolveWithMaps({ ...base, nearestStation: "立川駅", schools: [school("a")], post, cache });
    expect(result).toEqual([{ id: "a", minutes: 25, route: "JR", source: "maps" }]);
    expect(post).not.toHaveBeenCalled();
  });

  it("保存済みの学校と、そうでない学校が混ざるときは、足りない分だけ呼ぶ", async () => {
    const cache = memoryCache({ "立川#a": { minutes: 25, route: "JR" } });
    const post = vi.fn(async () => routes("600s"));
    await resolveWithMaps({ ...base, schools: [school("a"), school("b")], post, cache });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("経路なし・通信エラーは、保存せず、minutes を null で返す", async () => {
    const cache = memoryCache();
    const post = vi.fn(async (_h, _p, _hd, body) => {
      if (body.destination.address.startsWith("b")) throw new Error("boom");
      return {};
    });
    const result = await resolveWithMaps({ ...base, schools: [school("a"), school("b")], post, cache });
    expect(result.map((r) => r.minutes)).toEqual([null, null]);
    expect(cache.put).not.toHaveBeenCalled();
  });
});
