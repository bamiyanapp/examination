import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import SchoolResults, { type SchoolResult } from "./SchoolResults.tsx";

// おすすめ結果の表示（examination#1229の品質強化）。履歴切替・反応・
// 空状態の分岐を固定する。本体コードの変更は無い。
const result = (computedAt: string, name: string): SchoolResult => ({
  computedAt,
  nearestStation: "テスト駅",
  conditions: ["給食がある"],
  top3: [
    {
      schoolId: `id-${name}`,
      name,
      score: 80,
      coverage: 0.75,
      unknownMust: ["通学路の安全"],
      commute: { minutes: 12, status: "徒歩圏" },
      values: { score: 60, fits: ["自然"], conflicts: [], unknown: ["行事"] },
      stations: [{ station: "テスト", line: "テスト線", walkMinutes: 5, note: null }],
      breakdown: [
        { label: "給食", kind: "must", status: "met", points: null },
        { label: "プール", kind: "want", status: "unknown", points: null },
      ],
      mapUrl: "https://example.com/map",
      sourceUrl: "https://example.com/source",
    },
  ],
  excluded: [{ name: "候補外小学校", reasons: ["必須を満たさない"] }],
});

describe("SchoolResults (examination#1229)", () => {
  it("結果が無い場合は案内とおすすめボタンを表示する", () => {
    const onRecommend = vi.fn();
    render(<SchoolResults results={[]} onRecommend={onRecommend} isRecommending={false} />);
    expect(screen.getByText(/まだ結果がありません/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "今の条件でおすすめを出す" }));
    expect(onRecommend).toHaveBeenCalledTimes(1);
  });

  it("上位校・内訳・候補外・出典リンクを表示する", () => {
    render(
      <SchoolResults results={[result("2026-12-19T01:00:00Z", "あおぞら小学校")]} onRecommend={vi.fn()} isRecommending={false} />
    );
    expect(screen.getByText(/1位 あおぞら小学校/)).toBeInTheDocument();
    expect(screen.getByText(/80点/)).toBeInTheDocument();
    expect(screen.getByText(/確認できた希望: 75%/)).toBeInTheDocument();
    expect(screen.getByText(/通学時間: 約12分/)).toBeInTheDocument();
    expect(screen.getByText(/◎ 給食/)).toBeInTheDocument();
    expect(screen.getByText(/？ プール（未確認）/)).toBeInTheDocument();
    expect(screen.getByText(/必須のうち未確認: 通学路の安全/)).toBeInTheDocument();
    expect(screen.getByText(/候補から外れた学校: 候補外小学校/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Googleマップ" })).toHaveAttribute("href", "https://example.com/map");
    expect(screen.getByRole("link", { name: "出典を見る" })).toHaveAttribute("href", "https://example.com/source");
  });

  it("過去の結果へ切り替えると反応ボタンは出ない", () => {
    render(
      <SchoolResults
        results={[result("2026-12-19T01:00:00Z", "最新小学校"), result("2026-12-18T01:00:00Z", "過去小学校")]}
        onRecommend={vi.fn()}
        isRecommending={false}
        onReact={vi.fn().mockResolvedValue("記録しました")}
      />
    );
    expect(screen.getByRole("button", { name: "◎ いい" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/過去の結果/), { target: { value: "1" } });
    expect(screen.getByText(/1位 過去小学校/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "◎ いい" })).not.toBeInTheDocument();
  });

  it("反応の成功・失敗メッセージと計算中・エラー表示を出す", async () => {
    const onReact = vi.fn().mockResolvedValueOnce("傾向を更新しました").mockRejectedValueOnce(new Error("送信に失敗しました"));
    render(
      <SchoolResults
        results={[result("2026-12-19T01:00:00Z", "あおぞら小学校")]}
        onRecommend={vi.fn()}
        isRecommending
        error="おすすめの計算に失敗しました"
        onReact={onReact}
      />
    );
    expect(screen.getByRole("button", { name: "計算中..." })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("おすすめの計算に失敗しました");

    fireEvent.click(screen.getByRole("button", { name: "◎ いい" }));
    expect(await screen.findByText("傾向を更新しました")).toBeInTheDocument();
    expect(onReact).toHaveBeenCalledWith("id-あおぞら小学校", "love");

    fireEvent.click(screen.getByRole("button", { name: "× 違う" }));
    expect(await screen.findByText("送信に失敗しました")).toBeInTheDocument();
  });
});
