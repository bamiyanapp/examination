import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { loadGoogleMaps, resetGoogleMapsLoader } from "./googleMaps.ts";

beforeEach(() => {
  resetGoogleMapsLoader();
  document.head.innerHTML = "";
  delete window.google;
});
afterEach(() => vi.restoreAllMocks());

const scriptOf = () => document.head.querySelector("script") as HTMLScriptElement;

describe("loadGoogleMaps", () => {
  it("キー・ライブラリ・言語・コールバックつきのscriptを足し、コールバックで、mapsを返す", async () => {
    const promise = loadGoogleMaps("KEY 1");
    const src = scriptOf().src;
    expect(src).toContain("https://maps.googleapis.com/maps/api/js?key=KEY%201");
    expect(src).toContain("libraries=marker");
    expect(src).toContain("language=ja");
    const maps = { Map: class {} };
    window.google = { maps: maps as never };
    window.__initGoogleMaps?.();
    await expect(promise).resolves.toBe(maps);
  });

  it("同じキーでは、1回だけ読み込む", async () => {
    const first = loadGoogleMaps("K");
    const second = loadGoogleMaps("K");
    expect(second).toBe(first);
    expect(document.head.querySelectorAll("script")).toHaveLength(1);
    window.google = { maps: {} as never };
    window.__initGoogleMaps?.();
    await first;
  });

  it("読み込みに失敗したら、例外にする。次の呼び出しで、読み込み直す", async () => {
    const promise = loadGoogleMaps("K");
    scriptOf().onerror?.(new Event("error"));
    await expect(promise).rejects.toThrow("読み込めませんでした");
    await Promise.resolve();
    document.head.innerHTML = "";
    loadGoogleMaps("K").catch(() => {});
    expect(document.head.querySelectorAll("script")).toHaveLength(1);
  });

  it("コールバックが呼ばれても、mapsが無ければ、例外にする", async () => {
    const promise = loadGoogleMaps("K");
    window.__initGoogleMaps?.();
    await expect(promise).rejects.toThrow("読み込めませんでした");
  });
});
