import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { defaultMapsResolver } = require("./commuteMapsDefault");

describe("defaultMapsResolver（examination#960）", () => {
  it("APIキーが無いときは、null（AIの概算だけ）", () => {
    expect(defaultMapsResolver("", true)).toBeNull();
    expect(defaultMapsResolver(undefined, true)).toBeNull();
  });

  it("日本では、公共交通機関の経路が取れないため、既定（有効化されていない）では、直線距離で求める関数を返す（examination#964）", () => {
    expect(typeof defaultMapsResolver("KEY", false)).toBe("function");
  });

  it("COMMUTE_MAPS_ENABLED が true で、キーもあるときだけ、地図の計算関数を返す", () => {
    expect(typeof defaultMapsResolver("KEY", true)).toBe("function");
  });
});
