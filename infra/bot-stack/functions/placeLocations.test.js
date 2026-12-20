import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { toLocation, resolvePlaceLocations, resolveStationLocation, straightDistanceKm } = require("./placeLocations.js");

const memory = () => {
  const map = new Map();
  return { map, get: async (k) => map.get(k) ?? null, put: async (k, v) => void map.set(k, v) };
};
const school = (id, placeId) => ({ id, placeId });

describe("toLocation", () => {
  it("緯度経度が正しければ {lat, lng}。範囲外・欠けは null", () => {
    expect(toLocation({ location: { latitude: 35.6, longitude: 139.7 } })).toEqual({ lat: 35.6, lng: 139.7 });
    expect(toLocation({ location: { latitude: 91, longitude: 139 } })).toBeNull();
    expect(toLocation({ location: { latitude: 35 } })).toBeNull();
    expect(toLocation({})).toBeNull();
    expect(toLocation(null)).toBeNull();
  });
});

describe("resolvePlaceLocations", () => {
  const get = vi.fn(async () => ({ location: { latitude: 35.6, longitude: 139.7 } }));

  it("place_idから位置を取り、保存する。保存済みなら、APIを呼ばない", async () => {
    const store = memory();
    get.mockClear();
    const first = await resolvePlaceLocations({ schools: [school("a", "ChIJabcdefghij")], apiKey: "k", get, store });
    expect(first.get("a")).toEqual({ lat: 35.6, lng: 139.7 });
    expect(store.map.get("ChIJabcdefghij")).toEqual({ lat: 35.6, lng: 139.7 });
    await resolvePlaceLocations({ schools: [school("a", "ChIJabcdefghij")], apiKey: "k", get, store });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("キーが無い・place_idが無い・不正・取得に失敗した学校は、含めない（例外にしない）", async () => {
    const store = memory();
    expect((await resolvePlaceLocations({ schools: [school("a", "ChIJabcdefghij")], apiKey: "", get, store })).size).toBe(0);
    const none = await resolvePlaceLocations({ schools: [school("a", null), school("b", "x y"), school("c", undefined)], apiKey: "k", get, store });
    expect(none.size).toBe(0);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn(async () => { throw new Error("boom"); });
    expect((await resolvePlaceLocations({ schools: [school("a", "ChIJabcdefghij")], apiKey: "k", get: failing, store })).size).toBe(0);
    const empty = vi.fn(async () => ({}));
    expect((await resolvePlaceLocations({ schools: [school("a", "ChIJabcdefghij")], apiKey: "k", get: empty, store: memory() })).size).toBe(0);
  });
});

describe("resolveStationLocation（自宅側の最寄駅の位置。examination#1345）", () => {
  const post = vi.fn(async () => ({ places: [{ location: { latitude: 35.65, longitude: 139.54 } }] }));

  it("駅名から位置を引き、保存する。保存済みなら、APIを呼ばない。「駅」は、補う", async () => {
    const store = memory();
    post.mockClear();
    expect(await resolveStationLocation({ station: "調布", apiKey: "k", post, store })).toEqual({ lat: 35.65, lng: 139.54 });
    expect(post.mock.calls[0][3].textQuery).toBe("調布駅");
    expect(store.map.get("station:調布")).toEqual({ lat: 35.65, lng: 139.54 });
    await resolveStationLocation({ station: "調布", apiKey: "k", post, store });
    expect(post).toHaveBeenCalledTimes(1);
    await resolveStationLocation({ station: "三鷹駅", apiKey: "k", post, store: memory() });
    expect(post.mock.calls.at(-1)[3].textQuery).toBe("三鷹駅");
  });

  it("キー・駅名が無い、検索結果が無い、通信に失敗した場合は、null（例外にしない）", async () => {
    expect(await resolveStationLocation({ station: "調布", apiKey: "", post, store: memory() })).toBeNull();
    expect(await resolveStationLocation({ station: " ", apiKey: "k", post, store: memory() })).toBeNull();
    expect(await resolveStationLocation({ station: "調布", apiKey: "k", post: async () => ({ places: [] }), store: memory() })).toBeNull();
    const failing = vi.fn(async () => {
      throw new Error("timeout");
    });
    expect(await resolveStationLocation({ station: "調布", apiKey: "k", post: failing, store: memory() })).toBeNull();
  });
});

describe("straightDistanceKm", () => {
  it("2点間の直線距離を、小数1桁のkmで返す。同じ点は0", () => {
    expect(straightDistanceKm({ lat: 35.6, lng: 139.7 }, { lat: 35.6, lng: 139.7 })).toBe(0);
    // 東京駅〜新宿駅は、約6.1km
    expect(straightDistanceKm({ lat: 35.6812, lng: 139.7671 }, { lat: 35.6896, lng: 139.7006 })).toBeGreaterThan(5.8);
    expect(straightDistanceKm({ lat: 35.6812, lng: 139.7671 }, { lat: 35.6896, lng: 139.7006 })).toBeLessThan(6.4);
  });
});
