import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SchoolResultsPage from "./SchoolResultsPage.tsx";

let fetchMock: Mock;
let apiResponses: unknown[];
let familyResponse: unknown;

beforeEach(() => {
  apiResponses = [];
  familyResponse = { ok: true, status: 200, json: async () => ({ partners: [] }) };
  fetchMock = vi.fn((url: string) => {
    if (url === "/_voice-token") return Promise.resolve({ ok: true, json: async () => ({ token: "t" }) });
    if (url.endsWith("/family")) return Promise.resolve(familyResponse);
    return Promise.resolve(apiResponses.shift());
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

const school = (name: string, over = {}) => ({
  schoolId: name,
  name,
  score: 80,
  coverage: 1,
  unknownMust: ["通学時間"],
  commute: { minutes: 35, status: "地図で算出" },
  image: null,
  sourceUrl: null,
  mapUrl: null,
  breakdown: [{ label: "共学", kind: "want", status: "met", points: 3 }],
  ...over,
});
const result = (computedAt: string, top3: unknown[], excluded: unknown[] = []) => ({ computedAt, nearestStation: "立川", conditions: ["必須 通学時間: 40分以内"], top3, excluded });
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

describe("SchoolResultsPage", () => {
  it("保存済みの結果（上位3校・点数・通学時間・内訳・未確認の必須・外れた学校）を表示する", async () => {
    apiResponses.push(ok({ results: [result("2026-12-06T03:00:00.000Z", [school("新しい学校")], [{ name: "外れた学校", reasons: ["設置形態"] }])] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText(/1位 新しい学校/)).toBeInTheDocument());
    expect(screen.getByText(/80点/)).toBeInTheDocument();
    expect(screen.getByText(/通学時間: 約35分（地図で算出）/)).toBeInTheDocument();
    expect(screen.getByText(/必須のうち未確認: 通学時間/)).toBeInTheDocument();
    expect(screen.getByText(/外れた学校（設置形態）/)).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer t");
    expect(screen.getByRole("link", { name: "小学校選びの条件" })).toHaveAttribute("href", "/settings/school-conditions/");
  });

  it("最寄駅を、路線・徒歩分・メモ付きで出す", async () => {
    const stations = [
      { station: "つくし野", line: "東急田園都市線", walkMinutes: 5, note: null },
      { station: "青葉台", line: null, walkMinutes: null, note: "バス約17分" },
    ];
    apiResponses.push(ok({ results: [result("2026-12-06T03:00:00.000Z", [school("A学校", { stations })])] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText("最寄駅: つくし野駅（東急田園都市線） 徒歩約5分 / 青葉台駅 バス約17分")).toBeInTheDocument());
  });

  it("価値観との相性を、合う点・合わない点・要確認とともに出す", async () => {
    const values = { score: 80, fits: ["STEM・探究教育"], conflicts: ["規律・礼儀・人間教育"], unknown: ["体育・身体能力"] };
    apiResponses.push(ok({ results: [result("2026-12-06T03:00:00.000Z", [school("A学校", { values })])] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText("価値観との相性: 80点")).toBeInTheDocument());
    expect(screen.getByText("合う点: STEM・探究教育")).toBeInTheDocument();
    expect(screen.getByText("合わない点: 規律・礼儀・人間教育")).toBeInTheDocument();
    expect(screen.getByText("要確認（学校のデータが不足）: 体育・身体能力")).toBeInTheDocument();
  });

  it("子どもの様子と結びつく一言（childHint）を出す。無ければ出さない（examination#1196）", async () => {
    apiResponses.push(ok({ results: [result("2026-12-06T03:00:00.000Z", [school("A学校", { childHint: { words: ["電車"], fits: ["STEM・探究教育"] } }), school("B学校")])] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText(/お子さんの様子（電車）から、STEM・探究教育に力を入れる学校が合うかもしれません/)).toBeInTheDocument());
    expect(screen.getAllByText(/お子さんの様子/)).toHaveLength(1);
  });

  it("画像・Googleマップ・出典のリンクを出す", async () => {
    const image = { url: "https://img.example.jp/a.jpg", pageUrl: "https://a.example.jp/", credit: "A小学校公式サイト" };
    apiResponses.push(ok({ results: [result("2026-12-06T03:00:00.000Z", [school("A学校", { image, mapUrl: "https://www.google.com/maps/search/?api=1&query=x" })])] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByAltText("A学校の紹介画像")).toHaveAttribute("src", "https://img.example.jp/a.jpg"));
    expect(screen.getByRole("link", { name: "Googleマップ" })).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=x");
    expect(screen.getByRole("link", { name: "出典を見る" })).toHaveAttribute("href", "https://a.example.jp/");
    expect(screen.getByText(/画像: A小学校公式サイト/)).toBeInTheDocument();
  });

  it("出典だけ・何も無い学校は、それぞれのリンクだけ出す", async () => {
    apiResponses.push(ok({ results: [result("2026-12-06T03:00:00.000Z", [school("出典だけ", { sourceUrl: "https://src.example.jp/" }), school("何も無い")])] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText(/1位 出典だけ/)).toBeInTheDocument());
    expect(screen.getAllByRole("link", { name: "出典を見る" })).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Googleマップ" })).not.toBeInTheDocument();
  });

  it("過去の結果へ切り替えられる。上位校が無い結果は、その旨を出す", async () => {
    apiResponses.push(ok({ results: [result("2026-12-06T03:00:00.000Z", [school("新しい学校")]), result("2026-12-05T03:00:00.000Z", [])] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText(/1位 新しい学校/)).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("過去の結果:"), { target: { value: "1" } });
    expect(screen.getByText("必須の条件を満たす学校が、見つかりませんでした。")).toBeInTheDocument();
  });

  it("結果が無いときは、案内を出す。ボタンで、おすすめを出して保存し、画面へ出す", async () => {
    apiResponses.push(ok({ results: [] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText(/まだ結果がありません/)).toBeInTheDocument());
    apiResponses.push(ok({ results: [result("2026-12-06T03:00:00.000Z", [school("出した学校")])] }));
    fireEvent.click(screen.getByRole("button", { name: "今の条件でおすすめを出す" }));
    await waitFor(() => expect(screen.getByText(/1位 出した学校/)).toBeInTheDocument());
    const [url, init] = fetchMock.mock.calls.at(-1)!;
    expect(url).toMatch(/\/school-selection\/recommend$/);
    expect(init.method).toBe("POST");
  });

  it("おすすめを出せなかったとき（条件が未設定など）は、エラーを出す", async () => {
    apiResponses.push(ok({ results: [] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByRole("button", { name: "今の条件でおすすめを出す" })).toBeInTheDocument());
    apiResponses.push({ ok: false, status: 400, json: async () => ({ error: "条件が未設定です。先に、条件を保存してください" }) });
    fireEvent.click(screen.getByRole("button", { name: "今の条件でおすすめを出す" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("条件が未設定です"));
    apiResponses.push({ ok: false, status: 500, json: async () => ({}) });
    fireEvent.click(screen.getByRole("button", { name: "今の条件でおすすめを出す" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("おすすめの学校の処理に失敗しました（500）"));
  });

  it("読み込みに失敗したら、エラーを出す。トークンの発行に失敗した場合も", async () => {
    apiResponses.push({ ok: false, status: 403, json: async () => ({ error: "アクセスが許可されていません" }) });
    const { unmount } = render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("アクセスが許可されていません"));
    unmount();
    fetchMock.mockImplementationOnce(() => Promise.resolve({ ok: false, status: 429, json: async () => ({ error: "上限です" }) }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("上限です"));
  });

  it("パートナーの選択を、条件・重視していること・前回の上位校で、見るだけで出す（examination#1024）", async () => {
    apiResponses.push(ok({ results: [] }));
    familyResponse = ok({
      partners: [
        {
          label: "パートナー",
          updatedAt: "",
          conditions: [{ key: "schoolBus", kind: "want", weight: 3, text: "希望 スクールバス" }],
          values: { importance: { stem: 80, sports: 40, arts: 90 }, confidence: { stem: "high", sports: "high", arts: "low" }, answered: 6 },
          latestResult: { computedAt: "2026-12-07T00:00:00.000Z", top3: [{ schoolId: "a", name: "A小", score: 82 }] },
        },
      ],
    });
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText("パートナーの選択")).toBeInTheDocument());
    expect(screen.getByText("希望 スクールバス")).toBeInTheDocument();
    expect(screen.getByText("STEM・探究教育")).toBeInTheDocument();
    expect(screen.queryByText(/芸術/)).not.toBeInTheDocument();
    expect(screen.getByText("A小（82点）")).toBeInTheDocument();
  });

  it("パートナーがいなければ、節を出さない。取得に失敗しても、自分の結果の表示は妨げない", async () => {
    apiResponses.push(ok({ results: [] }));
    familyResponse = { ok: false, status: 500, json: async () => ({ error: "x" }) };
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "おすすめの学校" })).toBeInTheDocument());
    expect(screen.queryByText("パートナーの選択")).not.toBeInTheDocument();
  });

  it("自分との比較: 両方の上位校・片方だけの条件・重みの違い・重視度の差が大きい領域を出す（examination#1024）", async () => {
    apiResponses.push(ok({ results: [] }));
    const cond = (key: string, text: string, weight = 3) => ({ key, kind: "want", weight, text });
    const base = { updatedAt: "" };
    familyResponse = ok({
      self: {
        ...base,
        label: "自分",
        conditions: [cond("schoolBus", "希望 スクールバス"), cond("coed", "希望 共学", 5)],
        values: { importance: { stem: 90, sports: 80, arts: 20 }, confidence: { stem: "high", sports: "high", arts: "low" }, answered: 6 },
        latestResult: { computedAt: null, top3: [{ schoolId: "a", name: "A小", score: 80 }, { schoolId: "b", name: "B小", score: 70 }] },
      },
      partners: [
        {
          ...base,
          label: "パートナー",
          conditions: [cond("coed", "希望 共学", 2), cond("uniform", "希望 制服")],
          values: { importance: { stem: 40, sports: 85, arts: 90 }, confidence: { stem: "high", sports: "high", arts: "high" }, answered: 6 },
          latestResult: { computedAt: null, top3: [{ schoolId: "a", name: "A小", score: 82 }] },
        },
      ],
    });
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText("自分との比較")).toBeInTheDocument());
    expect(screen.getAllByText("A小").length).toBeGreaterThan(0);
    expect(screen.getByText("自分だけの条件")).toBeInTheDocument();
    expect(screen.getByText("パートナーだけの条件")).toBeInTheDocument();
    expect(screen.getByText("重みが違う条件")).toBeInTheDocument();
    expect(screen.getByText("STEM・探究教育（自分 90／パートナー 40）")).toBeInTheDocument();
    expect(screen.queryByText(/芸術・表現教育（自分/)).not.toBeInTheDocument();
  });

  it("サーバーの価値観の比較（comparison）があれば、一致・違う点（差の大きい順）・まだ比べられない点を出す（examination#997）", async () => {
    apiResponses.push(ok({ results: [] }));
    const base = { updatedAt: "", conditions: [], latestResult: null, values: null };
    familyResponse = ok({
      self: { ...base, label: "自分", conditions: [{ key: "schoolBus", kind: "want", weight: 3, text: "希望 スクールバス" }] },
      partners: [
        {
          ...base,
          label: "パートナー",
          comparison: {
            agree: ["STEM・探究教育"],
            differ: [
              { label: "体育・身体能力", self: "弱い", partner: "強い" },
              { label: "英語・国際教育", self: "ふつう", partner: "強い" },
            ],
            unknown: ["芸術・表現教育"],
          },
        },
      ],
    });
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText("価値観で、一致している領域")).toBeInTheDocument());
    expect(screen.getByText("STEM・探究教育")).toBeInTheDocument();
    const items = screen.getAllByText(/自分: .*／パートナー: /).map((el) => el.textContent);
    expect(items).toEqual(["体育・身体能力（自分: 弱い／パートナー: 強い）", "英語・国際教育（自分: ふつう／パートナー: 強い）"]);
    expect(screen.getByText("価値観で、まだ比べられない領域")).toBeInTheDocument();
    expect(screen.queryByText(/重視度が違う領域/)).not.toBeInTheDocument();
  });

  it("最新の結果のカードに、反応ボタン（◎・×・?）を出し、押すと案内の文を出して、結果を読み直す（examination#1170）", async () => {
    const school = (id: string, name: string) => ({ schoolId: id, name, score: 80, coverage: 0.5, unknownMust: [], commute: null, breakdown: [] });
    const latest = { computedAt: "2026-12-10T00:00:00.000Z", nearestStation: "", conditions: [], excluded: [], top3: [school("a", "A小")] };
    const older = { computedAt: "2026-12-09T00:00:00.000Z", nearestStation: "", conditions: [], excluded: [], top3: [school("b", "B小")] };
    apiResponses.push(ok({ results: [latest, older] }));
    render(<SchoolResultsPage />);
    await waitFor(() => expect(screen.getByText(/1位 A小/)).toBeInTheDocument());
    expect(screen.getAllByRole("button", { name: "◎ いい" })).toHaveLength(1);

    apiResponses.push(ok({ message: "「A小」への反応を、◎（いい）として記録しました。\n傾向が変わったため、結果を更新しました（A小）。" }));
    apiResponses.push(ok({ results: [{ ...latest, computedAt: "2026-12-11T00:00:00.000Z" }, latest, older] }));
    fireEvent.click(screen.getByRole("button", { name: "◎ いい" }));
    await waitFor(() => expect(screen.getByText(/傾向が変わったため、結果を更新しました/)).toBeInTheDocument());
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/school-selection/reaction"))!;
    expect(JSON.parse(call[1].body)).toEqual({ schoolId: "a", value: "love" });
    await waitFor(() => expect(screen.getAllByText(/（最新）/).length).toBeGreaterThan(0));
  });

  it("反応の送信に失敗したら、日本語の案内を出す", async () => {
    apiResponses.push(ok({ results: [{ computedAt: "2026-12-10T00:00:00.000Z", nearestStation: "", conditions: [], excluded: [], top3: [{ schoolId: "a", name: "A小", score: 80, coverage: 0.5, unknownMust: [], commute: null, breakdown: [] }] }] }));
    render(<SchoolResultsPage />);
    await waitFor(() => screen.getByRole("button", { name: "× 違う" }));
    apiResponses.push({ ok: false, status: 400, json: async () => ({ error: "schoolId と、value を指定してください" }) });
    fireEvent.click(screen.getByRole("button", { name: "× 違う" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("指定してください"));
  });
});
