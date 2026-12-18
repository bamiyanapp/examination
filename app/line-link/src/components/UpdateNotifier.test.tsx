import { act } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import UpdateNotifier from "./UpdateNotifier.jsx";
// 純粋関数は、UpdateNotifier.jsx から分離された（dev-standards v2.219.0）。同じ場所のsymlinkから読む
import { extractScriptSrcs, hasNewVersion, normalizeScriptSrc } from "./updateVersionCheck.js";

function setServiceWorker(controller: object | null) {
  const listeners: Record<string, (() => void) | undefined> = {};
  Object.defineProperty(navigator, "serviceWorker", {
    value: {
      controller,
      addEventListener: (type: string, handler: () => void) => {
        listeners[type] = handler;
      },
      removeEventListener: (type: string) => {
        delete listeners[type];
      },
    },
    configurable: true,
  });
  return {
    dispatchControllerChange: () => act(() => listeners.controllerchange?.()),
  };
}

describe("UpdateNotifier", () => {
  it("既にService Workerの制御下にあったページでcontrollerchangeが起きたら更新バナーを表示する", () => {
    const { dispatchControllerChange } = setServiceWorker({});

    render(<UpdateNotifier />);
    expect(screen.queryByText("新しいバージョンがあります")).not.toBeInTheDocument();

    dispatchControllerChange();

    expect(screen.getByText("新しいバージョンがあります")).toBeInTheDocument();
  });

  it("初回インストール時（読み込み時点でcontrollerが無い）はバナーを表示しない", () => {
    const { dispatchControllerChange } = setServiceWorker(null);

    render(<UpdateNotifier />);
    dispatchControllerChange();

    expect(screen.queryByText("新しいバージョンがあります")).not.toBeInTheDocument();
  });

  it("更新するボタンを押すとページを再読み込みする", () => {
    const { dispatchControllerChange } = setServiceWorker({});
    const reloadMock = vi.fn();
    Object.defineProperty(window, "location", {
      value: { reload: reloadMock },
      configurable: true,
      writable: true,
    });

    render(<UpdateNotifier />);
    dispatchControllerChange();
    fireEvent.click(screen.getByRole("button", { name: "更新する" }));

    expect(reloadMock).toHaveBeenCalled();
  });

  it("非対応ブラウザでは何もしない", () => {
    setServiceWorker({});
    delete (navigator as unknown as { serviceWorker?: unknown }).serviceWorker;

    expect(() => render(<UpdateNotifier />)).not.toThrow();
  });

  it("index.htmlのスクリプト名が変わっていたら更新バナーを表示する", async () => {
    setServiceWorker({});
    const script = document.createElement("script");
    script.setAttribute("src", "/assets/index-abc.js");
    document.head.appendChild(script);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => '<script src="/assets/index-def.js"></script>',
      }),
    );
    try {
      render(<UpdateNotifier />);
      document.dispatchEvent(new Event("visibilitychange"));
      expect(await screen.findByText("新しいバージョンがあります")).toBeInTheDocument();
    } finally {
      script.remove();
      vi.unstubAllGlobals();
    }
  });

  it("index.htmlの取得に失敗したらバナーを出さずに次回に回す", async () => {
    setServiceWorker({});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    try {
      render(<UpdateNotifier />);
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
      expect(screen.queryByText("新しいバージョンがあります")).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("hasNewVersion（dev-standards#1709）", () => {
  it("スクリプト名が変われば新バージョンとみなす", () => {
    expect(extractScriptSrcs('<script src="/assets/index-abc.js"></script>')).toEqual(["/assets/index-abc.js"]);
    expect(hasNewVersion(["/assets/index-abc.js"], '<script src="/assets/index-def.js"></script>')).toBe(true);
    expect(hasNewVersion(["/assets/index-abc.js"], '<script src="/assets/index-abc.js"></script>')).toBe(false);
    expect(hasNewVersion(["/assets/index-abc.js"], "<html></html>")).toBe(false);
  });

  it("相対パスと絶対パスの表記違いでは誤検知しない", () => {
    expect(normalizeScriptSrc("assets/index-abc.js")).toBe("/assets/index-abc.js");
    expect(hasNewVersion(["assets/index-abc.js"], '<script src="/assets/index-abc.js"></script>')).toBe(false);
    expect(hasNewVersion(["assets/index-abc.js"], '<script src="/assets/index-def.js"></script>')).toBe(true);
  });

  it("URLとして解釈できないsrcはそのまま返す", () => {
    expect(normalizeScriptSrc("http://[invalid")).toBe("http://[invalid");
  });

  it("単一引用符のsrcも取り出す", () => {
    expect(extractScriptSrcs("<script type='module' src='/assets/index-abc.js'></script>")).toEqual([
      "/assets/index-abc.js",
    ]);
  });
});
