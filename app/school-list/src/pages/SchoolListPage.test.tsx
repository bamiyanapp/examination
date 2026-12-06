import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import SchoolListPage from "./SchoolListPage.tsx";

let fetchMock: Mock;
let apiResponse: unknown;

beforeEach(() => {
  fetchMock = vi.fn((url: string) => {
    if (url === "/_voice-token") return Promise.resolve({ ok: true, json: async () => ({ token: "t" }) });
    return Promise.resolve(apiResponse);
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

const school = (name: string, over = {}) => ({
  id: name,
  name,
  area: "神奈川県横浜市",
  establishment: "私立",
  coeducation: "共学",
  religion: null,
  summary: "校訓を大切にする",
  tags: [],
  stations: [{ station: "つくし野", line: "東急田園都市線", walkMinutes: 5, note: null }],
  schoolBus: true,
  lunch: "給食",
  annualCost: 1180000,
  costYear: "2026年度",
  costNote: "授業料・施設費",
  internalRate: 80,
  capacity: "男女計約90名",
  exams: ["ペーパー", "行動観察"],
  mapUrl: "https://www.google.com/maps/search/?api=1&query=x",
  sourceUrl: "https://a.example.jp/",
  ...over,
});
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

describe("SchoolListPage", () => {
  it("学校の一覧（基本情報・最寄駅・リンク）を表示する", async () => {
    apiResponse = ok({ schools: [school("A学校"), school("B学校", { stations: [], schoolBus: false, annualCost: null, internalRate: null, exams: [], mapUrl: null, sourceUrl: null })] });
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("A学校")).toBeInTheDocument());
    expect(screen.getByText("2校")).toBeInTheDocument();
    expect(screen.getByText("最寄駅: つくし野駅（東急田園都市線） 徒歩約5分")).toBeInTheDocument();
    expect(screen.getByText(/スクールバスあり \/ 昼食: 給食 \/ 年間の学費 約118万円（2026年度） \/ 内部進学 約80% \/ 募集: 男女計約90名/)).toBeInTheDocument();
    expect(screen.getByText("考査: ペーパー・行動観察")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Googleマップ" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "出典を見る" })).toHaveAttribute("href", "https://a.example.jp/");
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer t");
  });

  it("取得に失敗したら、エラーを表示する", async () => {
    apiResponse = { ok: false, status: 500, json: async () => ({ error: "サーバーエラー" }) };
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("サーバーエラー"));
  });

  it("徒歩分が無い駅は、メモを出す", async () => {
    apiResponse = ok({ schools: [school("C学校", { stations: [{ station: "青葉台", line: null, walkMinutes: null, note: "バス約17分" }] })] });
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("最寄駅: 青葉台駅 バス約17分")).toBeInTheDocument());
  });
});
