import { describe, it, expect } from "vitest";
import { withRetry, isRetryableError } from "./httpRetry.js";

const err = (statusCode) => Object.assign(new Error(`status ${statusCode}`), { statusCode });
const noSleep = async () => {};

describe("isRetryableError（examination#697）", () => {
  it("429と5xxだけを、リトライの対象にする", () => {
    expect(isRetryableError(err(429))).toBe(true);
    expect(isRetryableError(err(503))).toBe(true);
    expect(isRetryableError(err(400))).toBe(false);
    expect(isRetryableError(err(403))).toBe(false);
    expect(isRetryableError(new Error("timeout"))).toBe(false);
    expect(isRetryableError(Object.assign(new Error("t"), { code: "ETIMEDOUT" }))).toBe(false);
  });
});

describe("withRetry", () => {
  it("成功すれば、1回だけ呼び、結果を返す。試行のタイムアウトは、上限を渡す", async () => {
    const calls = [];
    const result = await withRetry(async (timeoutMs) => (calls.push(timeoutMs), "ok"), { sleep: noSleep });
    expect(result).toBe("ok");
    expect(calls).toEqual([15000]);
  });

  it("429・5xxなら、1回だけリトライして、成功すれば返す。2回目のタイムアウトは、残りの予算に収める", async () => {
    let t = 0;
    const calls = [];
    const fn = async (timeoutMs) => {
      calls.push(timeoutMs);
      t += 3000;
      if (calls.length === 1) throw err(503);
      return "ok";
    };
    const result = await withRetry(fn, { now: () => t, sleep: noSleep });
    expect(result).toBe("ok");
    expect(calls).toEqual([15000, 15000]);
    // 残りの予算（22000 - 3000 - 800 = 18200）が、上限より小さいときは、残りに収める
    t = 0;
    const calls2 = [];
    const slow = async (timeoutMs) => {
      calls2.push(timeoutMs);
      t += 14000;
      if (calls2.length === 1) throw err(429);
      return "ok";
    };
    await withRetry(slow, { now: () => t, sleep: noSleep });
    expect(calls2).toEqual([15000, 7200]);
  });

  it("リトライしても失敗すれば、その例外を返す（それ以上は、繰り返さない）", async () => {
    let n = 0;
    await expect(withRetry(async () => { n += 1; throw err(500); }, { sleep: noSleep })).rejects.toThrow("status 500");
    expect(n).toBe(2);
  });

  it("4xx・タイムアウトは、リトライしない", async () => {
    let n = 0;
    await expect(withRetry(async () => { n += 1; throw err(400); }, { sleep: noSleep })).rejects.toThrow("status 400");
    expect(n).toBe(1);
    n = 0;
    await expect(withRetry(async () => { n += 1; throw Object.assign(new Error("slow"), { code: "ETIMEDOUT" }); }, { sleep: noSleep })).rejects.toThrow("slow");
    expect(n).toBe(1);
  });

  it("残りの予算が足りなければ、429でも、リトライしない（Lambdaのタイムアウトを越えないため）", async () => {
    let t = 0;
    let n = 0;
    const fn = async () => {
      n += 1;
      t += 19000;
      throw err(503);
    };
    await expect(withRetry(fn, { now: () => t, sleep: noSleep })).rejects.toThrow("status 503");
    expect(n).toBe(1);
  });
});
