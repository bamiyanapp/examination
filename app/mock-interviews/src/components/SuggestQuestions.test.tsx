import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import SuggestQuestions from "./SuggestQuestions.tsx";

// 模擬面接記録から、次の想定問答の案を作り、確認・編集してから登録する（examination#645）

let fetchMock: Mock;
const getToken = vi.fn().mockResolvedValue("voice-token");
const SUGGESTIONS = [
  { targetPerson: "母", question: "お子さんの長所は？", answer: "好奇心が強いです" },
  { targetPerson: "母", question: "通学の方法は？", answer: "" },
];

beforeEach(() => {
  fetchMock = vi.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  getToken.mockClear();
});

function ok(body: unknown) {
  return { ok: true, json: async () => body };
}

async function generate() {
  fetchMock.mockResolvedValueOnce(ok({ suggestions: SUGGESTIONS }));
  render(<SuggestQuestions sessionId="1700000000000-abcd1234" getToken={getToken} />);
  fireEvent.click(screen.getByRole("button", { name: "次の想定問答の案を作る" }));
  await screen.findAllByRole("button", { name: "想定問答に登録" });
}

describe("SuggestQuestions", () => {
  it("案を作るAPIへ、記録のsessionIdとトークンを送り、案を編集欄に出す", async () => {
    await generate();
    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: { Authorization: string }; body: string }];
    expect(url).toContain("/mock-interviews/suggest-questions");
    expect(init.headers.Authorization).toBe("Bearer voice-token");
    expect(JSON.parse(init.body)).toEqual({ sessionId: "1700000000000-abcd1234" });
    expect(screen.getAllByLabelText("質問")[0]).toHaveValue("お子さんの長所は？");
    expect(screen.getAllByLabelText("回答")[0]).toHaveValue("好奇心が強いです");
  });

  it("案を出しただけでは、登録しない（登録のAPIは呼ばない）", async () => {
    await generate();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("回答が空の案は、回答を入れるまで、登録できない", async () => {
    await generate();
    const buttons = screen.getAllByRole("button", { name: "想定問答に登録" });
    expect(buttons[0]).toBeEnabled();
    expect(buttons[1]).toBeDisabled();
    fireEvent.change(screen.getAllByLabelText("回答")[1], { target: { value: "徒歩です" } });
    expect(screen.getAllByRole("button", { name: "想定問答に登録" })[1]).toBeEnabled();
  });

  it("編集した内容で、想定問答へ登録する。登録した案は、登録済みの表示になる", async () => {
    await generate();
    fireEvent.change(screen.getAllByLabelText("質問")[0], { target: { value: "お子さんの長所を教えてください" } });
    fetchMock.mockResolvedValueOnce(ok({ question: {} }));
    fireEvent.click(screen.getAllByRole("button", { name: "想定問答に登録" })[0]);

    await screen.findByText("登録しました: お子さんの長所を教えてください");
    const [url, init] = fetchMock.mock.calls[1] as [string, { method: string; body: string }];
    expect(url).toMatch(/\/interview-questions$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      targetPerson: "母",
      question: "お子さんの長所を教えてください",
      answer: "好奇心が強いです",
    });
  });

  it("「登録しない」で案を消す。登録のAPIは呼ばない", async () => {
    await generate();
    fireEvent.click(screen.getAllByRole("button", { name: "登録しない" })[0]);
    expect(screen.queryByDisplayValue("お子さんの長所は？")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("案の生成に失敗したら、サーバーの日本語のメッセージを出す（上限など）", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({ error: "本日のAI応答生成の上限（100回）に達しました。" }) });
    render(<SuggestQuestions sessionId="1700000000000-abcd1234" getToken={getToken} />);
    fireEvent.click(screen.getByRole("button", { name: "次の想定問答の案を作る" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("本日のAI応答生成の上限（100回）に達しました。");
    expect(screen.getByRole("button", { name: "次の想定問答の案を作る" })).toBeEnabled();
  });

  it("登録に失敗したら、その案に日本語のメッセージを出し、入力は残す。もう一度登録できる", async () => {
    await generate();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
    fireEvent.click(screen.getAllByRole("button", { name: "想定問答に登録" })[0]);
    expect(await screen.findByRole("alert")).toHaveTextContent("想定問答の登録に失敗しました（500）");
    expect(screen.getAllByLabelText("質問")[0]).toHaveValue("お子さんの長所は？");
    await waitFor(() => expect(screen.getAllByRole("button", { name: "想定問答に登録" })[0]).toBeEnabled());
  });

  it("案が0件のときは、その旨を出す", async () => {
    fetchMock.mockResolvedValueOnce(ok({ suggestions: [] }));
    render(<SuggestQuestions sessionId="1700000000000-abcd1234" getToken={getToken} />);
    fireEvent.click(screen.getByRole("button", { name: "次の想定問答の案を作る" }));
    expect(await screen.findByText(/新しい案は出ませんでした/)).toBeInTheDocument();
  });
});
