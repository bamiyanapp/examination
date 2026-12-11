import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import DiagnosisAnswer from "./DiagnosisAnswer.tsx";

let fetchMock: Mock;
const getToken = async () => "token";
const ok = (body: unknown) => ({ ok: true, json: async () => body });
const scenarioStep = (rephrase = false) => ({
  kind: "scenario",
  scenario: { id: "s-home", prompt: "帰宅した子が、嬉しそうに話してくれたら？", options: [{ id: "a", label: "今日の実験の話" }, { id: "b", label: "みんなでやり遂げた話" }], rephrase },
  progress: { answered: 0, reacted: 0 },
});
const cardStep = { kind: "card", card: { id: "c-inquiry", title: "探究型", text: "問いを立てて調べる授業が多い学校" }, progress: { answered: 3, reacted: 0 } };

beforeEach(() => {
  fetchMock = vi.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe("DiagnosisAnswer", () => {
  it("診断が無ければ「診断を始める」。押すと、最初の質問が出る", async () => {
    fetchMock.mockResolvedValueOnce(ok(scenarioStep()));
    render(<DiagnosisAnswer getToken={getToken} hasDiagnosis={false} onChanged={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "診断を始める" }));
    await waitFor(() => expect(screen.getByText("帰宅した子が、嬉しそうに話してくれたら？")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "今日の実験の話" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "どれも同じくらい" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "わからない" })).toBeInTheDocument();
  });

  it("診断済みなら「診断の続きに答える」。回答を送り、次の質問（学校像カード）へ進む", async () => {
    fetchMock.mockResolvedValueOnce(ok(scenarioStep())).mockResolvedValueOnce(ok(cardStep));
    render(<DiagnosisAnswer getToken={getToken} hasDiagnosis onChanged={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "診断の続きに答える" }));
    await waitFor(() => screen.getByRole("button", { name: "今日の実験の話" }));
    fireEvent.click(screen.getByRole("button", { name: "今日の実験の話" }));
    await waitFor(() => expect(screen.getByText("探究型")).toBeInTheDocument());
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toContain("/school-selection/diagnosis");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ kind: "scenario", id: "s-home", value: "a", rephrase: false });
  });

  it("学校像カードへの反応を送る。聞き直しの質問は、rephrase: true で送る", async () => {
    fetchMock.mockResolvedValueOnce(ok(cardStep)).mockResolvedValueOnce(ok(scenarioStep(true)));
    render(<DiagnosisAnswer getToken={getToken} hasDiagnosis onChanged={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "診断の続きに答える" }));
    await waitFor(() => screen.getByRole("button", { name: "◎ いい" }));
    fireEvent.click(screen.getByRole("button", { name: "◎ いい" }));
    await waitFor(() => expect(screen.getByText("場面を変えて、もう一度")).toBeInTheDocument());
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ kind: "card", id: "c-inquiry", value: "love" });
    fetchMock.mockResolvedValueOnce(ok({ ...cardStep }));
    fireEvent.click(screen.getByRole("button", { name: "わからない" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ kind: "scenario", id: "s-home", value: "unknown", rephrase: true });
  });

  it("終了（done）になったら、結果を読み直させる（onChanged）。やめるボタンでも、読み直す", async () => {
    const onChanged = vi.fn();
    fetchMock.mockResolvedValueOnce(ok({ kind: "done", progress: { answered: 5, reacted: 2 } }));
    render(<DiagnosisAnswer getToken={getToken} hasDiagnosis onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: "診断の続きに答える" }));
    await waitFor(() => expect(screen.getByText(/診断が、ひと通り終わりました/)).toBeInTheDocument());
    expect(onChanged).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(ok(scenarioStep()));
    fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
    fireEvent.click(screen.getByRole("button", { name: "診断の続きに答える" }));
    await waitFor(() => screen.getByRole("button", { name: "ここまでで、やめる（続きから再開できます）" }));
    fireEvent.click(screen.getByRole("button", { name: "ここまでで、やめる（続きから再開できます）" }));
    expect(onChanged).toHaveBeenCalledTimes(2);
  });

  it("失敗したら、日本語の案内を出し、ボタンを押し直せる", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "ghost: 選択肢が不正です" }) });
    render(<DiagnosisAnswer getToken={getToken} hasDiagnosis={false} onChanged={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "診断を始める" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("選択肢が不正です"));
    expect(screen.getByRole("button", { name: "診断を始める" })).toBeEnabled();
  });
});
