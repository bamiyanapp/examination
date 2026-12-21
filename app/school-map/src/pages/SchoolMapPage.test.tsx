import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import SchoolMapPage from "./SchoolMapPage.tsx";

let fetchMock: Mock;
let apiResponse: unknown;

beforeEach(() => {
  fetchMock = vi.fn((url: string) => {
    if (url === "/_voice-token") return Promise.resolve({ ok: true, json: async () => ({ token: "t" }) });
    return Promise.resolve(apiResponse);
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

const school = (name: string) => ({
  id: name,
  name,
  area: "東京都",
  establishment: "私立",
  coeducation: "共学",
  stations: [],
  annualCost: null,
  costYear: null,
  mapUrl: null,
  sourceUrl: null,
  lat: null,
  lng: null,
  rank: null,
});
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

describe("SchoolMapPage", () => {
  it("学校の地図のデータを、トークンつきで取り、キーが無ければ、一覧を出す", async () => {
    apiResponse = ok({ schools: [school("A学校"), school("B学校")], mapsApiKey: null, resultAt: null });
    render(<SchoolMapPage />);
    expect(await screen.findByRole("button", { name: "A学校" })).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer t");
    expect(screen.getByRole("link", { name: "学校情報一覧" })).toHaveAttribute("href", "/education/school-list/");
    expect(screen.getByRole("link", { name: "おすすめの学校" })).toHaveAttribute("href", "/education/school-results/");
  });

  it("学校が配列でない・キーが文字列でない応答でも、例外にしない", async () => {
    apiResponse = ok({ schools: "x", mapsApiKey: 123 });
    render(<SchoolMapPage />);
    await waitFor(() => expect(screen.getByText(/地図のキーが未設定です/)).toBeInTheDocument());
  });

  it("取得に失敗したら、エラーを出す", async () => {
    apiResponse = { ok: false, status: 500, json: async () => ({ error: "サーバーエラー" }) };
    render(<SchoolMapPage />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("サーバーエラー"));
  });

  it("自宅側の最寄駅（駅名と位置）が正しい形なら、地図へ渡す。形が合わなければ、無視する（examination#1345）", async () => {
    apiResponse = ok({ home: { station: "調布", lat: 35.65, lng: 139.54 }, schools: [school("A学校")], mapsApiKey: null });
    const { unmount } = render(<SchoolMapPage />);
    await screen.findByRole("button", { name: "A学校" });
    unmount();
    apiResponse = ok({ home: { station: "調布", lat: "x", lng: null }, schools: [school("A学校")], mapsApiKey: null });
    render(<SchoolMapPage />);
    expect(await screen.findByRole("button", { name: "A学校" })).toBeInTheDocument();
  });

  it("候補を保存するときは、トークンつきで POST /school-selection に、候補の一覧を渡す（examination#1348）", async () => {
    apiResponse = ok({ schools: [school("A学校")], mapsApiKey: null });
    render(<SchoolMapPage />);
    fireEvent.click(await screen.findByRole("button", { name: "A学校" }));
    apiResponse = ok({});
    fireEvent.click(await screen.findByRole("button", { name: "候補に入れる" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith("/school-selection") && init?.method === "POST")).toBe(true));
    const call = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith("/school-selection") && init?.method === "POST");
    expect(call?.[1].headers.Authorization).toBe("Bearer t");
    expect(JSON.parse(call?.[1].body)).toEqual({ candidates: ["A学校"] });
  });
});
