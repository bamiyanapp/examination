import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { toLocation, resolvePlaceLocations } = require("./placeLocations.js");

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
