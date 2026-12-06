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

  it("shows the API error on save failure", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ conditions: [] }) })
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "駅名だけを入力してください" }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "条件を保存する" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "条件を保存する" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("駅名だけを入力してください"));
  });

  it("shows the saved recommendation results and switches to a past one (examination#919)", async () => {
    const school = (name: string, score: number) => ({
      schoolId: name,
      name,
      score,
      coverage: 1,
      unknownMust: ["通学時間"],
      commute: { minutes: 35, status: "地図で算出" },
      mapUrl: name === "新しい学校" ? "https://www.google.com/maps/search/?api=1&query=x" : null,
      image: name === "新しい学校" ? { url: "https://img.example.jp/a.jpg", pageUrl: "https://a.example.jp/", credit: "新しい学校公式サイト" } : null,
      breakdown: [{ label: "共学", kind: "want", status: "met", points: 3 }],
    });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        nearestStation: "立川",
        conditions: [],
        results: [
          { computedAt: "2026-12-06T03:00:00.000Z", nearestStation: "立川", conditions: ["必須 通学時間: 40分以内"], top3: [school("新しい学校", 9)], excluded: [{ name: "外れた学校", reasons: ["設置形態"] }] },
          { computedAt: "2026-12-05T03:00:00.000Z", nearestStation: "立川", conditions: [], top3: [school("古い学校", 5)], excluded: [] },
        ],
      }),
    });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByText(/1位 新しい学校/)).toBeInTheDocument());
    expect(screen.getByText(/9点/)).toBeInTheDocument();
    expect(screen.getByText(/通学時間: 約35分（地図で算出）/)).toBeInTheDocument();
    expect(screen.getByText(/必須のうち未確認: 通学時間/)).toBeInTheDocument();
    expect(screen.getByText(/外れた学校（設置形態）/)).toBeInTheDocument();
    expect(screen.getByAltText("新しい学校の紹介画像")).toHaveAttribute("src", "https://img.example.jp/a.jpg");
    expect(screen.getByText(/画像: 新しい学校公式サイト/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Googleマップ" })).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=x");
    fireEvent.change(screen.getByLabelText("過去の結果:"), { target: { value: "1" } });
    expect(screen.getByText(/1位 古い学校/)).toBeInTheDocument();
    expect(screen.queryByText(/1位 新しい学校/)).not.toBeInTheDocument();
  });

  it("explains how to get results when none are saved yet", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ conditions: [] }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByText(/まだ結果がありません/)).toBeInTheDocument());
  });

  it("「今の条件でおすすめを出す」で、おすすめを計算・保存し、結果を画面へ出す（examination#936）", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ conditions: [], results: [] }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByText(/まだ結果がありません/)).toBeInTheDocument());
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        results: [{ computedAt: "2026-12-06T03:00:00.000Z", nearestStation: "", conditions: [], top3: [{ schoolId: "a", name: "出した学校", score: 70, coverage: 1, unknownMust: [], commute: null, breakdown: [] }], excluded: [] }],
      }),
    });
    fireEvent.click(screen.getByRole("button", { name: "今の条件でおすすめを出す" }));
    await waitFor(() => expect(screen.getByText(/1位 出した学校/)).toBeInTheDocument());
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toMatch(/\/school-selection\/recommend$/);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer token");
  });

  it("おすすめの計算に失敗したら、エラーを出す（条件が未設定のとき等）", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ conditions: [] }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "今の条件でおすすめを出す" })).toBeInTheDocument());
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "条件が未設定です。先に、条件を保存してください" }) });
    fireEvent.click(screen.getByRole("button", { name: "今の条件でおすすめを出す" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("条件が未設定です"));
  });

  it("エラー本文が無い失敗や、通信の失敗でも、メッセージを出す", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ conditions: [] }) });
    render(<SchoolSelectionSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "今の条件でおすすめを出す" })).toBeInTheDocument());
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
    fireEvent.click(screen.getByRole("button", { name: "今の条件でおすすめを出す" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("おすすめの計算に失敗しました（500）"));
  });
});
