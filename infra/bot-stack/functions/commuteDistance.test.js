import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { haversineKm, minutesFromKm, resolveWithDistance, cacheKey } = require("./commuteDistance");
const { mergeEstimates } = require("./commuteEstimate");

const memoryCache = () => {
  const store = new Map();
  return { store, get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v) };
};

describe("haversineKm / minutesFromKm", () => {
  it("東京駅〜新宿駅は、約6.1km", () => {
    const km = haversineKm({ latitude: 35.681236, longitude: 139.767125 }, { latitude: 35.690921, longitude: 139.700258 });
    expect(km).toBeGreaterThan(6.0);
    expect(km).toBeLessThan(6.3);
  });
  it("対蹠点（地球の反対側）でもNaNにならず、半周分の距離になる", () => {
    const km = haversineKm({ latitude: 8, longitude: 0 }, { latitude: -8, longitude: 180 });
    expect(Number.isFinite(km)).toBe(true);
    expect(km).toBeGreaterThan(20000);
    expect(km).toBeLessThan(20030);
  });
  it("同じ地点は0km・0分。10kmは、迂回係数と速度で、31分", () => {
    expect(haversineKm({ latitude: 35, longitude: 139 }, { latitude: 35, longitude: 139 })).toBe(0);
    expect(minutesFromKm(10)).toBe(31);
  });
});

describe("resolveWithDistance", () => {
  const station = { latitude: 35.68, longitude: 139.76 };
  const dest = { latitude: 35.69, longitude: 139.7 };
  const school = { id: "a", name: "A小学校", area: "東京都", placeId: "ChIJabcdefghij" };
  const mk = (over = {}) => ({
    apiKey: "k",
    nearestStation: "東京駅",
    schools: [school],
    cache: memoryCache(),
    post: vi.fn(async () => ({ places: [{ location: station }] })),
    get: vi.fn(async () => ({ location: dest })),
    ...over,
  });

  it("place_id の座標との直線距離から、分と距離を求め、保存する", async () => {
    const args = mk();
    const [r] = await resolveWithDistance(args);
    expect(r).toMatchObject({ id: "a", source: "distance" });
    expect(r.minutes).toBeGreaterThan(0);
    expect(r.route).toMatch(/^直線約\d+\.\dkm$/);
    expect(args.cache.store.get(cacheKey("東京", "a"))).toMatchObject({ minutes: r.minutes });
  });

  it("保存済みなら、APIを呼ばない", async () => {
    const args = mk();
    await args.cache.put(cacheKey("東京駅", "a"), { minutes: 20, route: "直線約5.0km" });
    const [r] = await resolveWithDistance(args);
    expect(r.minutes).toBe(20);
    expect(args.get).not.toHaveBeenCalled();
  });

  it("place_id が無ければ、校名と所在地で検索する", async () => {
    const args = mk({ schools: [{ ...school, placeId: undefined }] });
    args.post.mockResolvedValueOnce({ places: [{ location: station }] }).mockResolvedValueOnce({ places: [{ location: dest }] });
    const [r] = await resolveWithDistance(args);
    expect(r.minutes).toBeGreaterThan(0);
    expect(args.post.mock.calls[1][3].textQuery).toBe("A小学校 東京都");
  });

  it("駅・学校の座標が取れない、通信エラーは、minutes を null にする（例外にしない）", async () => {
    const noStation = mk({ post: vi.fn(async () => ({ places: [] })) });
    expect((await resolveWithDistance(noStation))[0].minutes).toBeNull();
    const failing = mk({ get: vi.fn(async () => { throw new Error("boom"); }) });
    expect((await resolveWithDistance(failing))[0].minutes).toBeNull();
  });
});

describe("mergeEstimates", () => {
  it("source が distance なら、状態を「直線距離」にする", () => {
    const { commute } = mergeEstimates({}, [{ id: "a", minutes: 20, route: "直線約5.0km", source: "distance" }]);
    expect(commute.a.status).toBe("直線距離");
  });
});
