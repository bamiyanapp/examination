import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import ValuesDiagnosisSection from "./ValuesDiagnosisSection.tsx";

let fetchMock: Mock;
const getToken = async () => "token";

beforeEach(() => {
  fetchMock = vi.fn();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

const importance = { stem: 90, english: 50, academics: 20, arts: null, nature: 70, social: null, autonomy: null, discipline: null, sports: 30, safety: null };
const confidence = { stem: "high", english: "mid", academics: "high", arts: "low", nature: "mid", social: "low", autonomy: "low", discipline: "low", sports: "mid", safety: "low" };

describe("ValuesDiagnosisSection", () => {
  it("shows the guide when the diagnosis has not started", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ values: { parent: null, child: null } }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByText(/LINEで「診断」と送って/)).toBeInTheDocument());
  });

  it("shows the level per domain, the school image and the must/avoid proposals", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ values: { diagnosis: { childNote: "体を動かすのが好き", profile: { importance, confidence } } } }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByText(/希望する学校像/)).toBeInTheDocument());
    expect(screen.getByText(/希望する学校像:/).parentElement).toHaveTextContent("STEM・探究教育・自然・体験教育");
    expect(screen.getByText(/Mustの提案:/).parentElement).toHaveTextContent("STEM・探究教育");
    expect(screen.getByText(/Avoidの提案:/).parentElement).toHaveTextContent("学力・進学実績");
    expect(screen.getAllByText("未確認").length).toBe(5);
    expect(screen.getByDisplayValue("体を動かすのが好き")).toBeInTheDocument();
    expect(screen.getAllByText("（仮）").length).toBeGreaterThan(0);
  });

  it("shows the error message when the request fails", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: "アクセスが許可されていません" }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("アクセスが許可されていません"));
  });

  it("領域ごとにMust・Want・Avoidを選べる。確信度が高くない領域では、Must・Avoidを選べない。選ぶと保存する", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ values: { diagnosis: { profile: { importance, confidence }, levels: { sports: "want" } } } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ kind: "done" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ values: { diagnosis: { profile: { importance, confidence }, levels: { sports: "want", stem: "must" } } } }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    const stem = await screen.findByLabelText("STEM・探究教育の扱い");
    const english = screen.getByLabelText("英語・国際教育の扱い");
    expect(screen.getByLabelText("体育・身体能力の扱い")).toHaveValue("want");
    expect((english.querySelector('option[value="must"]') as HTMLOptionElement).disabled).toBe(true);
    expect((english.querySelector('option[value="want"]') as HTMLOptionElement).disabled).toBe(false);
    expect((stem.querySelector('option[value="must"]') as HTMLOptionElement).disabled).toBe(false);

    fireEvent.change(stem, { target: { value: "must" } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toContain("/school-selection/diagnosis");
    expect(JSON.parse(init.body)).toEqual({ kind: "levels", levels: { sports: "want", stem: "must" } });
    await waitFor(() => expect(screen.getByLabelText("STEM・探究教育の扱い")).toHaveValue("must"));
  });

  it("保存に失敗したら、日本語の案内を出す", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ values: { diagnosis: { profile: { importance, confidence } } } }) })
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "stem: 確信度が高い領域だけ、Must・Avoidにできます" }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    fireEvent.change(await screen.findByLabelText("STEM・探究教育の扱い"), { target: { value: "must" } });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("確信度が高い領域だけ"));
  });

  it("子どもの様子を入力して保存できる。空にして保存すると、消す（null）", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ values: { diagnosis: { profile: { importance, confidence }, childNote: "電車が大好き" } } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ kind: "done" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ values: { diagnosis: { profile: { importance, confidence } } } }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    const box = await screen.findByLabelText("👶 子どもの様子");
    expect(box).toHaveValue("電車が大好き");
    const save = screen.getByRole("button", { name: "保存" });
    expect(save).toBeDisabled();
    fireEvent.change(box, { target: { value: "" } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ kind: "childNote", value: null });
    await waitFor(() => expect(screen.getByLabelText("👶 子どもの様子")).toHaveValue(""));
  });

  it("診断が未実施でも、子どもの様子を入力・保存できる", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ values: { parent: null, child: null } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ kind: "scenario" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ values: { diagnosis: { childNote: "虫が好き" } } }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    fireEvent.change(await screen.findByLabelText("👶 子どもの様子"), { target: { value: " 虫が好き " } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ kind: "childNote", value: "虫が好き" });
  });
});
