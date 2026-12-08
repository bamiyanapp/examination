import { describe, it, expect, afterEach, beforeEach, vi, type Mock } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import TopPage from "./TopPage.tsx";

let fetchMock: Mock;

function setFetchMock(mock: Mock): Mock {
  globalThis.fetch = mock as unknown as typeof fetch;
  return mock;
}

beforeEach(() => {
  // /_voice-tokenが失敗する既定の応答にしておく（examination#305）。個別のテストで
  // 上書きしない限り、他の既存テストは見出しへの影響を気にせず書けるようにする
  fetchMock = setFetchMock(vi.fn().mockResolvedValue({ ok: false }));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("TopPage", () => {
  it("renders links to all existing pages", () => {
    render(<TopPage />);

    const expectedHrefs = [
      "/education/",
      "/education/interview-questions/",
      "/education/mock-interviews/",
      "/education/voice-practice/",
      "/education/school-results/",
      "/education/school-list/",
      "/education/school-map/",
      "/settings/school-conditions/",
      "/settings/allowed-emails/",
      "/settings/line-link/",
      "/settings/profile-edit/",
    ];

    for (const href of expectedHrefs) {
      const link = document.querySelector(`a[href="${href}"]`);
      expect(link, `expected a link to ${href}`).not.toBeNull();
    }
  });

  it("has a 小学校選び section with the conditions page and the last recommended schools (examination#965)", () => {
    render(<TopPage />);
    const heading = screen.getByRole("heading", { level: 2, name: "小学校選び" });
    const section = heading.closest("section") as HTMLElement;
    expect(within(section).getByRole("link", { name: /地図で選ぶ/ })).toHaveAttribute("href", "/education/school-map/");
    expect(within(section).getByRole("link", { name: /学校情報一覧/ })).toHaveAttribute("href", "/education/school-list/");
    expect(within(section).getByRole("link", { name: /条件設定/ })).toHaveAttribute("href", "/settings/school-conditions/");
    expect(within(section).getByRole("link", { name: /前回選んだ候補/ })).toHaveAttribute("href", "/education/school-results/");
  });

  it("links to the LINE bot chat, without the school-selection start button (removed)", () => {
    render(<TopPage />);
    const open = screen.getByRole("link", { name: /LINE botを開く/ });
    expect(open).toHaveAttribute("href", "https://line.me/R/ti/p/@206epxcr");
    expect(screen.queryByRole("link", { name: /LINEで始める/ })).toBeNull();
  });

  it("orders the sections: 小学校選び first, 面接練習 second", () => {
    render(<TopPage />);
    const headingTexts = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headingTexts.slice(0, 2)).toEqual(["小学校選び", "面接練習"]);
  });

  it("does not link to the removed sections (保育園・旅行・住まい・車・AI活用)", () => {
    render(<TopPage />);
    for (const href of ["/childcare/", "/travel/", "/home/", "/cars/", "/ai/"]) {
      expect(document.querySelector(`a[href="${href}"]`)).toBeNull();
    }
  });

  it("does not link to the old per-person interview pages (examination#77で1画面へ統合)", () => {
    render(<TopPage />);
    for (const href of ["/education/interview-yosuke/", "/education/interview-tomoyo/", "/education/interview-ritsu/"]) {
      expect(document.querySelector(`a[href="${href}"]`)).toBeNull();
    }
  });

  it("shows section headings", () => {
    render(<TopPage />);
    const headingTexts = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    for (const title of ["小学校選び", "面接練習", "LINE", "設定"]) {
      expect(headingTexts).toContain(title);
    }
    for (const removedTitle of ["保育園", "旅行", "住まい", "車", "AI活用", "家族"]) {
      expect(headingTexts).not.toContain(removedTitle);
    }
  });

  it("does not link to the removed family profile page (examination#102)", () => {
    render(<TopPage />);
    expect(document.querySelector('a[href="/family/profile/"]')).toBeNull();
  });

  it("shows the school-crossing illustration (examination#210)", () => {
    render(<TopPage />);
    expect(document.querySelector('img[src="/favicon.png"]')).not.toBeNull();
  });

  it("shows the semantic version, build SHA and formatted build time when set (examination#131, #137)", () => {
    vi.stubEnv("VITE_BUILD_VERSION", "v1.4.2");
    vi.stubEnv("VITE_BUILD_SHA", "abc1234");
    vi.stubEnv("VITE_BUILD_TIME", "2026-08-06T03:04:00Z");
    render(<TopPage />);
    expect(screen.getByText(/バージョン: v1\.4\.2/)).toBeInTheDocument();
    expect(screen.getByText(/abc1234/)).toBeInTheDocument();
  });

  it("falls back to a placeholder when build info is not set (e.g. local dev, examination#131)", () => {
    vi.stubEnv("VITE_BUILD_VERSION", "");
    vi.stubEnv("VITE_BUILD_SHA", "");
    vi.stubEnv("VITE_BUILD_TIME", "");
    render(<TopPage />);
    expect(screen.getByText("バージョン: 開発版")).toBeInTheDocument();
  });

  it("shows a heading of {シチュエーション}の対策 when the family profile returns a situation (examination#305)", async () => {
    fetchMock = setFetchMock(
      vi
        .fn()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "voice-token" }) })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ situation: "小学校受験の面接" }) }),
    );
    render(<TopPage />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("小学校受験の面接の対策");
    });
    expect(document.title).toBe("小学校受験の面接の対策");
    expect(fetchMock).toHaveBeenCalledWith("/_voice-token", { method: "POST" });
  });

  it("falls back to the default heading when the family profile has no situation (examination#305)", async () => {
    fetchMock = setFetchMock(
      vi
        .fn()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ token: "voice-token" }) })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ situation: "" }) }),
    );
    render(<TopPage />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("おうち受験ラボ");
  });

  it("falls back to the default heading when issuing the voice token fails (examination#305)", async () => {
    fetchMock = setFetchMock(vi.fn().mockResolvedValue({ ok: false }));
    render(<TopPage />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/_voice-token", { method: "POST" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("おうち受験ラボ");
  });

  it("falls back to the default heading when the network request fails (examination#305)", async () => {
    fetchMock = setFetchMock(vi.fn().mockRejectedValue(new Error("network error")));
    render(<TopPage />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/_voice-token", { method: "POST" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("おうち受験ラボ");
  });
});
