import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import FreeQuestion from "./FreeQuestion.tsx";

// 学校・受験についての、自由な質問（examination#1177。#1017 の段階3）

let fetchMock: Mock;
const getToken = async () => "t";
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

beforeEach(() => {
  fetchMock = vi.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

function ask(question: string) {
  fireEvent.change(screen.getByLabelText(/質問（400字まで）/), { target: { value: question } });
  fireEvent.click(screen.getByRole("button", { name: "質問する" }));
}

describe("FreeQuestion", () => {
  it("質問を送り、答えを表示する。続けて質問すると、履歴も一緒に送る", async () => {
    fetchMock.mockResolvedValueOnce(ok({ ok: true, answer: "答え1", history: [{ q: "質問1", a: "答え1" }] }));
    render(<FreeQuestion getToken={getToken} />);
    ask("質問1");
    await waitFor(() => expect(screen.getByText(/答え1/)).toBeInTheDocument());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ text: "質問1", history: [] });

    fetchMock.mockResolvedValueOnce(ok({ ok: true, answer: "答え2", history: [{ q: "質問1", a: "答え1" }, { q: "質問2", a: "答え2" }] }));
    ask("質問2");
    await waitFor(() => expect(screen.getByText(/答え2/)).toBeInTheDocument());
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).history).toEqual([{ q: "質問1", a: "答え1" }]);
  });

  it("上限・AIのエラー（ok:false）では、案内を出し、質問の文と履歴を残す", async () => {
    fetchMock.mockResolvedValueOnce(ok({ ok: false, answer: "1日の上限に達しました", history: [] }));
    render(<FreeQuestion getToken={getToken} />);
    ask("質問1");
    await waitFor(() => expect(screen.getByText("1日の上限に達しました")).toBeInTheDocument());
    expect(screen.getByLabelText(/質問（400字まで）/)).toHaveValue("質問1");
  });

  it("APIのエラーは、日本語で表示する", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: "アクセスが許可されていません" }) });
    render(<FreeQuestion getToken={getToken} />);
    ask("質問1");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("アクセスが許可されていません"));
  });

  it("「会話を消す」で、履歴を消す", async () => {
    fetchMock.mockResolvedValueOnce(ok({ ok: true, answer: "答え1", history: [{ q: "質問1", a: "答え1" }] }));
    render(<FreeQuestion getToken={getToken} />);
    ask("質問1");
    await waitFor(() => expect(screen.getByText(/答え1/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "会話を消す" }));
    expect(screen.queryByText(/答え1/)).not.toBeInTheDocument();
  });

  it("空の質問は、送れない", () => {
    render(<FreeQuestion getToken={getToken} />);
    expect(screen.getByRole("button", { name: "質問する" })).toBeDisabled();
  });
});
