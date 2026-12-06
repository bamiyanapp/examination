import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import IoLogSection from "./IoLogSection.tsx";

let fetchMock: Mock;
let apiResponses: unknown[];

beforeEach(() => {
  apiResponses = [];
  fetchMock = vi.fn((url: string) => {
    if (url === "/_voice-token") return Promise.resolve({ ok: true, json: async () => ({ token: "t" }) });
    return Promise.resolve(apiResponses.shift());
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

const entry = (over = {}) => ({ at: "2026-12-06T03:04:05.000Z", account: "a@example.com", channel: "line", input: "こんにちは", output: "はい", ...over });

describe("IoLogSection", () => {
  it("管理者には、履歴（日本時間の時刻・アカウント・経路・入力・出力）を表示する", async () => {
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "2026-12-06", items: [entry()], nextCursor: null }) });
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByText(/こんにちは/)).toBeInTheDocument());
    expect(screen.getByText(/12:04:05・a@example.com/)).toBeInTheDocument();
    expect(screen.getByText("LINE")).toBeInTheDocument();
    expect(screen.getByText(/はい/)).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer t");
  });

  it("管理者でない（403）なら、欄そのものを出さない", async () => {
    apiResponses.push({ ok: false, status: 403, json: async () => ({ error: "x" }) });
    const { container } = render(<IoLogSection />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("履歴が無い日は、その旨を出す。前の日へ移ると、その日付で取り直す", async () => {
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "x", items: [], nextCursor: null }) });
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByText("この日の履歴は、ありません。")).toBeInTheDocument());
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "y", items: [entry({ input: "昨日の発言" })], nextCursor: null }) });
    const before = (screen.getByLabelText("履歴の日付") as HTMLInputElement).value;
    fireEvent.click(screen.getByRole("button", { name: "前の日" }));
    await waitFor(() => expect(screen.getByText(/昨日の発言/)).toBeInTheDocument());
    const url = fetchMock.mock.calls.at(-1)![0] as string;
    expect(url).toContain("date=");
    expect(url).not.toContain(`date=${before}`);
  });

  it("続きがあれば、「続きを読む」で、カーソル付きで追加する", async () => {
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "d", items: [entry({ input: "一件目" })], nextCursor: "cur" }) });
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByText(/一件目/)).toBeInTheDocument());
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "d", items: [entry({ input: "二件目" })], nextCursor: null }) });
    fireEvent.click(screen.getByRole("button", { name: "続きを読む" }));
    await waitFor(() => expect(screen.getByText(/二件目/)).toBeInTheDocument());
    expect(screen.getByText(/一件目/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.at(-1)![0]).toContain("cursor=cur");
    expect(screen.queryByRole("button", { name: "続きを読む" })).not.toBeInTheDocument();
  });

  it("取得に失敗したら、エラーを出す", async () => {
    apiResponses.push({ ok: false, status: 500, json: async () => ({ error: "取得失敗" }) });
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("取得失敗"));
  });

  it("日付の入力で、その日の履歴を取り直す。「次の日」で、翌日へ進む。日付を空にしても、何もしない", async () => {
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "x", items: [], nextCursor: null }) });
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByText("この日の履歴は、ありません。")).toBeInTheDocument());
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "x", items: [], nextCursor: null }) });
    fireEvent.change(screen.getByLabelText("履歴の日付"), { target: { value: "2026-12-01" } });
    await waitFor(() => expect(fetchMock.mock.calls.at(-1)![0]).toContain("date=2026-12-01"));
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "x", items: [], nextCursor: null }) });
    fireEvent.click(screen.getByRole("button", { name: "次の日" }));
    await waitFor(() => expect(fetchMock.mock.calls.at(-1)![0]).toContain("date=2026-12-02"));
    const calls = fetchMock.mock.calls.length;
    fireEvent.change(screen.getByLabelText("履歴の日付"), { target: { value: "" } });
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it("続きの取得に失敗したら、エラーを出し、すでに出した履歴は残す", async () => {
    apiResponses.push({ ok: true, status: 200, json: async () => ({ date: "d", items: [entry({ input: "一件目" })], nextCursor: "cur" }) });
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByText(/一件目/)).toBeInTheDocument());
    apiResponses.push({ ok: false, status: 500, json: async () => ({ error: "続きの取得失敗" }) });
    fireEvent.click(screen.getByRole("button", { name: "続きを読む" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("続きの取得失敗"));
    expect(screen.getByText(/一件目/)).toBeInTheDocument();
  });

  it("トークンの発行に失敗したら、エラーを出す", async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve({ ok: false, status: 429, json: async () => ({ error: "上限です" }) }));
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("上限です"));
  });

  it("音声の経路は「音声」と表示する。未知の経路・不正な日時は、そのまま出す", async () => {
    apiResponses.push({
      ok: true,
      status: 200,
      json: async () => ({ date: "d", items: [entry({ channel: "voice" }), entry({ channel: "web", at: "不正な日時", input: "別の経路" })], nextCursor: null }),
    });
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByText("音声")).toBeInTheDocument());
    expect(screen.getByText("web")).toBeInTheDocument();
    expect(screen.getByText(/不正な日時・a@example.com/)).toBeInTheDocument();
  });

  it("エラー本文が無い失敗は、状態コードを出す", async () => {
    apiResponses.push({ ok: false, status: 502, json: async () => ({}) });
    render(<IoLogSection />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("履歴の取得に失敗しました（502）"));
  });
});
