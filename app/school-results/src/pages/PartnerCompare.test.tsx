import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import PartnerCompare from "./PartnerCompare.tsx";
import type { Partner } from "../lib/partner.ts";

// パートナーとの違いの表示（examination#939・#997）。比較ロジック自体は
// lib/partner.test.tsで固定済みのため、ここでは表示の分岐を固定する
// （examination#1229の品質強化）。
const partner = (overrides: Partial<Partner> = {}): Partner => ({
  label: "パートナー",
  updatedAt: "",
  conditions: [],
  values: null,
  latestResult: null,
  ...overrides,
});

describe("PartnerCompare", () => {
  it("自分の条件が未設定なら、比べられるようになる旨の案内だけを出す", () => {
    render(<PartnerCompare mine={null} partner={partner()} />);
    expect(screen.getByText(/自分の条件を設定すると、違いを比べられます/)).toBeInTheDocument();
    expect(screen.queryByText("自分との比較")).not.toBeInTheDocument();
  });

  it("共通の上位校・片側だけの条件・価値観の違いを分けて出す", () => {
    const top3 = [{ schoolId: "a", name: "A小学校", score: 90 }];
    const mine = partner({
      conditions: [{ key: "lunch", kind: "want", weight: 1, text: "給食" }],
      latestResult: { computedAt: null, top3 },
    });
    const other = partner({
      conditions: [{ key: "pool", kind: "want", weight: 1, text: "プール" }],
      latestResult: { computedAt: null, top3 },
      comparison: {
        agree: ["STEM・探究教育"],
        differ: [{ label: "英語・国際教育", self: "重視", partner: "普通" }],
        unknown: ["芸術・表現教育"],
      },
    });
    render(<PartnerCompare mine={mine} partner={other} />);
    expect(screen.getByText("両方の上位に入った学校")).toBeInTheDocument();
    expect(screen.getByText("A小学校")).toBeInTheDocument();
    expect(screen.getByText("自分だけの条件")).toBeInTheDocument();
    expect(screen.getByText("給食")).toBeInTheDocument();
    expect(screen.getByText("パートナーだけの条件")).toBeInTheDocument();
    expect(screen.getByText("プール")).toBeInTheDocument();
    expect(screen.getByText(/英語・国際教育（自分: 重視／パートナー: 普通）/)).toBeInTheDocument();
    expect(screen.getByText("芸術・表現教育")).toBeInTheDocument();
  });

  it("違いも共通の候補も無ければ、その旨を出す", () => {
    render(<PartnerCompare mine={partner()} partner={partner()} />);
    expect(screen.getByText(/違いも、共通の候補も、まだ見つかっていません/)).toBeInTheDocument();
  });
});
