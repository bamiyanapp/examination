import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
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
  emblem: null,
  score: null,
  excludedReasons: null,
  matches: null,
  ...over,
});
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

const open = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));

describe("SchoolListPage", () => {
  it("一覧の行は最小限で、詳細は、タップするまで出さない。タップで開閉する", async () => {
    apiResponse = ok({ ranked: false, schools: [school("A学校"), school("B学校", { stations: [], schoolBus: false, annualCost: null, internalRate: null, exams: [], mapUrl: null, sourceUrl: null })] });
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("A学校")).toBeInTheDocument());
    expect(screen.getByText(/2校（条件が未設定/)).toBeInTheDocument();
    expect(screen.queryByText(/最寄駅/)).not.toBeInTheDocument();
    open("A学校");
    expect(screen.getByText("🚃 最寄駅: つくし野駅（東急田園都市線） 徒歩約5分")).toBeInTheDocument();
    expect(screen.getByText("🚌 スクールバスあり")).toBeInTheDocument();
    expect(screen.getByText("🍱 昼食: 給食")).toBeInTheDocument();
    expect(screen.getByText("💴 年間の学費 約118万円（2026年度）")).toBeInTheDocument();
    expect(screen.getByText("🎓 内部進学 約80%")).toBeInTheDocument();
    expect(screen.getByText("👥 募集: 男女計約90名")).toBeInTheDocument();
    expect(screen.getByText("✏️ 考査: ペーパー・行動観察")).toBeInTheDocument();
    expect(screen.queryByText(/条件との照合/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "🔗 出典を見る" })).toHaveAttribute("href", "https://a.example.jp/");
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer t");
    open("A学校");
    expect(screen.queryByText(/最寄駅/)).not.toBeInTheDocument();
  });

  it("条件に合う順に、点数を出し、外れた学校は「条件外」と理由を出す。サムネイルは、画像があれば出し、無ければ頭文字", async () => {
    apiResponse = ok({
      ranked: true,
      schools: [
        school("A学校", { score: 90, emblem: { url: "https://i.example/a.png", pageUrl: "https://p.example/", credit: "A学園公式サイト" } }),
        school("B学校", { score: null, excludedReasons: ["設置形態"] }),
      ],
    });
    const { container } = render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("90点")).toBeInTheDocument());
    expect(screen.getByText("条件外")).toBeInTheDocument();
    expect(screen.getByText(/2校（条件に合う順）/)).toBeInTheDocument();
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "https://i.example/a.png");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    open("B学校");
    expect(screen.getByText("🚫 条件に合いません: 設置形態")).toBeInTheDocument();
  });

  it("条件ごとの照合を、絵文字・マーク・点数つきで、詳細に出す。条件外の学校にも出す", async () => {
    const matches = [
      { key: "commuteTime", label: "通学時間", kind: "must", status: "met", points: 0 },
      { key: "lunch", label: "給食", kind: "want", status: "partial", points: 4.5 },
      { key: "annualCost", label: "年間の学費", kind: "want", status: "unknown", points: 0 },
    ];
    apiResponse = ok({
      ranked: true,
      schools: [school("A学校", { score: 80, matches }), school("B学校", { excludedReasons: ["設置形態"], matches: [{ key: "establishment", label: "設置形態", kind: "must", status: "unmet", points: 0 }] })],
    });
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("A学校")).toBeInTheDocument());
    open("A学校");
    expect(screen.getByText("📋 条件との照合")).toBeInTheDocument();
    expect(screen.getByText(/◎ 🚃 通学時間/)).toBeInTheDocument();
    expect(screen.getByText(/△ 🍱 給食 4.5点/)).toBeInTheDocument();
    expect(screen.getByText(/？ 💴 年間の学費（未確認）/)).toBeInTheDocument();
    open("B学校");
    expect(screen.getByText(/× 🏫 設置形態/)).toBeInTheDocument();
  });

  it("校章の出典を、詳細に出す", async () => {
    apiResponse = ok({ ranked: false, schools: [school("A学校", { emblem: { url: "https://i.example/a.png", pageUrl: "https://p.example/", credit: "A学園公式サイト" } })] });
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("A学校")).toBeInTheDocument());
    open("A学校");
    expect(screen.getByRole("link", { name: "A学園公式サイト" })).toHaveAttribute("href", "https://p.example/");
  });

  it("詳細に、その学校についてLINEで質問するリンクを出す（学校名だけを入力済みにする。examination#1311）", async () => {
    apiResponse = ok({ ranked: false, schools: [school("A学校")] });
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("A学校")).toBeInTheDocument());
    open("A学校");
    const link = screen.getByRole("link", { name: /この学校についてLINEで質問/ });
    expect(link).toHaveAttribute("href", `https://line.me/R/oaMessage/@206epxcr/?${encodeURIComponent("A学校について教えてください")}`);
  });

  it("校章の読み込みに失敗したら、頭文字に戻す", async () => {
    apiResponse = ok({ ranked: false, schools: [school("A学校", { emblem: { url: "https://i.example/broken.png", pageUrl: "https://p.example/", credit: "A学園公式サイト" } })] });
    const { container } = render(<SchoolListPage />);
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
    fireEvent.error(container.querySelector("img") as Element);
    await waitFor(() => expect(container.querySelector("img")).toBeNull());
    expect(screen.getByText("A")).toBeInTheDocument();
  });

  it("取得に失敗したら、エラーを表示する", async () => {
    apiResponse = { ok: false, status: 500, json: async () => ({ error: "サーバーエラー" }) };
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("サーバーエラー"));
  });

  it("徒歩分が無い駅は、メモを出す", async () => {
    apiResponse = ok({ ranked: false, schools: [school("C学校", { stations: [{ station: "青葉台", line: null, walkMinutes: null, note: "バス約17分" }] })] });
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("C学校")).toBeInTheDocument());
    open("C学校");
    expect(screen.getByText("🚃 最寄駅: 青葉台駅 バス約17分")).toBeInTheDocument();
  });

  it("地図で候補に入れた学校には、「★候補」の印を出す。候補でなければ、出さない（examination#1348）", async () => {
    apiResponse = ok({ ranked: false, schools: [school("A学校", { isCandidate: true }), school("B学校", { isCandidate: false }), school("C学校")] });
    render(<SchoolListPage />);
    await waitFor(() => expect(screen.getByText("A学校")).toBeInTheDocument());
    expect(screen.getAllByText("★候補")).toHaveLength(1);
  });
});
