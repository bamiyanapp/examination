import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import SchoolConditionsPage from "./SchoolConditionsPage.tsx";

let fetchMock: Mock;

beforeEach(() => {
  fetchMock = vi.fn((url: string) => {
    if (url === "/_voice-token") return Promise.resolve({ ok: true, json: async () => ({ token: "t" }) });
    return Promise.resolve({ ok: true, json: async () => ({ nearestStation: "立川", conditions: [] }) });
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe("SchoolConditionsPage", () => {
  it("見出しと、プロフィール編集へのリンクを出し、保存済みの最寄駅を読み込む（examination#965）", async () => {
    render(<SchoolConditionsPage />);
    expect(screen.getByRole("heading", { level: 1, name: "小学校選びの条件" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "プロフィール編集" })).toHaveAttribute("href", "/settings/profile-edit/");
    await waitFor(() => expect(screen.getByDisplayValue("立川")).toBeInTheDocument());
    const apiCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("school-selection"))!;
    expect(apiCall[1].headers.Authorization).toBe("Bearer t");
  });

  it("トークンの発行に失敗したら、エラーを出す", async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve({ ok: false, status: 429, json: async () => ({ error: "上限です" }) }));
    render(<SchoolConditionsPage />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("上限です"));
  });
});
