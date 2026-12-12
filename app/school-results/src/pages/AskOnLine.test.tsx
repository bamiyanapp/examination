import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import AskOnLine from "./AskOnLine.tsx";

// 学校についての質問は、LINE botへ移した（examination#1201）。Webには、リンクだけを置く
describe("AskOnLine", () => {
  it("LINE botで質問する案内と、LINE botを開くリンクを出す", () => {
    render(<AskOnLine />);
    expect(screen.getByRole("heading", { name: /学校について質問する/ })).toBeInTheDocument();
    expect(screen.getByText(/LINEで「学校について質問する」を選ぶ/)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "LINE botを開く" });
    expect(link).toHaveAttribute("href", "https://line.me/R/ti/p/@206epxcr");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });
});
