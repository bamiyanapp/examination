import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SchoolSelectionSection from "./SchoolSelectionSection.tsx";

let fetchMock: Mock;
const getToken = async () => "token";

beforeEach(() => {
  fetchMock = vi.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe("SchoolSelectionSection", () => {
  it("shows the station and conditions saved by the bot", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        nearestStation: "立川",
        gender: "女子",
        conditions: [{ key: "commuteTime", kind: "must", weight: 3, params: { maxMinutes: 40 } }],
      }),
    });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByDisplayValue("立川")).toBeInTheDocument());
    expect(screen.getByLabelText("通学時間の扱い")).toHaveValue("must");
    expect(screen.getByLabelText("通学時間の上限（分）")).toHaveValue(40);
    expect(screen.getByLabelText("スクールバスの扱い")).toHaveValue("off");
  });

  it("saves edited station and only the enabled conditions", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ nearestStation: "", conditions: [] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ nearestStation: "八王子", conditions: [] }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByLabelText("最寄駅（駅名のみ）:")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("最寄駅（駅名のみ）:"), { target: { value: "八王子" } });
    fireEvent.change(screen.getByLabelText("スクールバスの扱い"), { target: { value: "want" } });
    fireEvent.change(screen.getByLabelText("避けたい考査の扱い"), { target: { value: "must" } });
    fireEvent.click(screen.getByLabelText("運動"));
    fireEvent.click(screen.getByRole("button", { name: "条件を保存する" }));
    await waitFor(() => expect(screen.getByText("保存しました。")).toBeInTheDocument());
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.nearestStation).toBe("八王子");
    expect(body.gender).toBeNull();
    expect(body.conditions).toEqual([
      { key: "schoolBus", kind: "want", weight: 3, params: { wanted: true } },
      { key: "examsExclude", kind: "must", weight: 3, params: { exams: ["運動"] } },
    ]);
  });

  it("年間の学費は、万円で表示・入力し、円で保存する（examination#986）", async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ conditions: [{ key: "annualCost", kind: "want", weight: 3, params: { maxYen: 1200000 } }] }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ conditions: [] }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByLabelText("年間の学費の上限（万円）")).toHaveValue(120));
    fireEvent.change(screen.getByLabelText("年間の学費の上限（万円）"), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "条件を保存する" }));
    await waitFor(() => expect(screen.getByText("保存しました。")).toBeInTheDocument());
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.conditions).toEqual([{ key: "annualCost", kind: "want", weight: 3, params: { maxYen: 900000 } }]);
  });

  it("shows the API error on save failure", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ conditions: [] }) })
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "駅名だけを入力してください" }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "条件を保存する" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "条件を保存する" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("駅名だけを入力してください"));
  });

  it("おすすめの学校（別画面）へのリンクを出す。結果そのものは、この画面に出さない（examination#958）", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ conditions: [], results: [{ computedAt: "2026-12-06T03:00:00.000Z", top3: [] }] }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByRole("link", { name: "おすすめの学校" })).toHaveAttribute("href", "/education/school-results/"));
    expect(screen.queryByRole("button", { name: "今の条件でおすすめを出す" })).not.toBeInTheDocument();
    expect(screen.queryByText(/1位/)).not.toBeInTheDocument();
  });
});
