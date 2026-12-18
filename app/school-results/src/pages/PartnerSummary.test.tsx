import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import PartnerSummary from "./PartnerSummary.tsx";
import type { Partner } from "../lib/partner.ts";

// パートナーの選択の要約表示（examination#939）。読み取り専用であることと、
// 未設定項目の案内を固定する（examination#1229の品質強化）。
const partner = (overrides: Partial<Partner> = {}): Partner => ({
  label: "パートナー",
  updatedAt: "",
  conditions: [],
  values: null,
  latestResult: null,
  ...overrides,
});

describe("PartnerSummary", () => {
  it("パートナーがいなければ何も出さない", () => {
    const { container } = render(<PartnerSummary partners={[]} mine={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("条件・重視していること・前回のおすすめを読み取り専用で出す", () => {
    const other = partner({
      conditions: [{ key: "commute", kind: "must", weight: null, text: "通学30分以内" }],
      values: {
        importance: { stem: 80 },
        confidence: { stem: "high" },
        answered: 10,
      },
      latestResult: {
        computedAt: null,
        top3: [{ schoolId: "a", name: "A小学校", score: 90 }],
      },
    });
    render(<PartnerSummary partners={[other]} mine={null} />);
    expect(screen.getByRole("heading", { name: "パートナーの選択" })).toBeInTheDocument();
    expect(screen.getByText(/見るだけです（変更はできません）/)).toBeInTheDocument();
    expect(screen.getByText("通学30分以内")).toBeInTheDocument();
    expect(screen.getByText("STEM・探究教育")).toBeInTheDocument();
    expect(screen.getByText(/A小学校（90点）/)).toBeInTheDocument();
  });

  it("未設定の項目は、まだ無い旨の案内を出す", () => {
    render(<PartnerSummary partners={[partner()]} mine={null} />);
    expect(screen.getByText("まだ設定していません")).toBeInTheDocument();
    expect(screen.getByText("まだ分かっていません")).toBeInTheDocument();
    expect(screen.getByText("まだありません")).toBeInTheDocument();
  });
});
