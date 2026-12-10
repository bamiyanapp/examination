import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
    await waitFor(() => expect(screen.getByText(/LINEで「診断」と送ると/)).toBeInTheDocument());
  });

  it("shows the level per domain, the school image and the must/avoid proposals", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ values: { diagnosis: { childNote: "体を動かすのが好き", profile: { importance, confidence } } } }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByText(/希望する学校像/)).toBeInTheDocument());
    expect(screen.getByText(/希望する学校像:/).parentElement).toHaveTextContent("STEM・探究教育・自然・体験教育");
    expect(screen.getByText(/Mustの提案:/).parentElement).toHaveTextContent("STEM・探究教育");
    expect(screen.getByText(/Avoidの提案:/).parentElement).toHaveTextContent("学力・進学実績");
    expect(screen.getAllByText("未確認").length).toBe(5);
    expect(screen.getByText(/体を動かすのが好き/)).toBeInTheDocument();
    expect(screen.getAllByText("（仮）").length).toBeGreaterThan(0);
  });

  it("shows the error message when the request fails", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: "アクセスが許可されていません" }) });
    render(<ValuesDiagnosisSection getToken={getToken} />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("アクセスが許可されていません"));
  });
});
