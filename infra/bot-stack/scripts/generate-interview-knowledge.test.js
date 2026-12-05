import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { buildKnowledge, render, extractSection, toPlainLines, OUT_FILE } from "./generate-interview-knowledge.js";

describe("同期: docs/interview-*.md と生成物", () => {
  it("生成物が、ドキュメントから生成した内容と一致する（ずれたら npm run generate-knowledge を実行する）", () => {
    expect(fs.readFileSync(OUT_FILE, "utf-8")).toBe(render(buildKnowledge()));
  });
});

describe("buildKnowledge", () => {
  const { FEEDBACK_GUIDE, KNOWLEDGE_BY_ROLE } = buildKnowledge();

  it("本人・父・母の知識を持つ", () => {
    expect(Object.keys(KNOWLEDGE_BY_ROLE).sort()).toEqual(["本人", "母", "父"].sort());
    for (const text of Object.values(KNOWLEDGE_BY_ROLE)) expect(text.length).toBeGreaterThan(100);
  });

  it("本人には子ども向けの節だけを渡し、保護者向けの節を含めない", () => {
    expect(KNOWLEDGE_BY_ROLE["本人"]).toContain("【子どもへの観点】");
    expect(KNOWLEDGE_BY_ROLE["本人"]).not.toContain("【保護者への観点】");
  });

  it("父・母には保護者向けの節を渡し、子ども向けの節を含めない", () => {
    for (const role of ["父", "母"]) {
      expect(KNOWLEDGE_BY_ROLE[role]).toContain("【保護者への観点】");
      expect(KNOWLEDGE_BY_ROLE[role]).not.toContain("【子どもへの観点】");
    }
  });

  it("話者ごとの重点の行だけを含める", () => {
    expect(KNOWLEDGE_BY_ROLE["父"]).toContain("志望理由、教育方針");
    expect(KNOWLEDGE_BY_ROLE["父"]).not.toContain("声量、語尾");
    expect(KNOWLEDGE_BY_ROLE["本人"]).toContain("声量、語尾");
  });

  it("フィードバックの書き方は、全話者で共通のものを持つ", () => {
    expect(FEEDBACK_GUIDE).toContain("【よかった点の書き方】");
    expect(FEEDBACK_GUIDE).toContain("【改善点の書き方】");
    expect(FEEDBACK_GUIDE).toContain("【アクションの書き方】");
  });

  it("トークン量が膨らみすぎない（話者別で4000文字以内）", () => {
    for (const text of Object.values(KNOWLEDGE_BY_ROLE)) expect(text.length).toBeLessThan(4000);
  });
});

describe("extractSection", () => {
  const md = "# T\n\n## A\n- a1\n- a2\n\n## B\nb1\n";

  it("見出しの本文を、次の見出しの手前まで返す", () => {
    expect(extractSection(md, "A").filter((l) => l.trim())).toEqual(["- a1", "- a2"]);
  });

  it("見出しが無ければ、生成時に失敗させる（ドキュメントの見出し変更を検知する）", () => {
    expect(() => extractSection(md, "存在しない")).toThrow("見出しが見つかりません");
  });
});

describe("toPlainLines", () => {
  it("リンクとインラインコードを素のテキストにする", () => {
    expect(toPlainLines(["詳細は[概要](a.md)の`例`を見る"])).toEqual(["詳細は概要の例を見る"]);
  });

  it("表のヘッダー行と区切り行を落とし、行を箇条書きにする", () => {
    const lines = ["| 分類 | 例 | 意図 |", "| --- | --- | --- |", "| 基本情報 | 名前 | 記憶力 |"];
    expect(toPlainLines(lines)).toEqual(["- 基本情報: 名前 / 記憶力"]);
  });

  it("区切り行の無い表は、全行を箇条書きにする", () => {
    expect(toPlainLines(["| a | b |", "| c | d |"])).toEqual(["- a: b", "- c: d"]);
  });

  it("空行を落とし、表と文章が混ざっていても順序を保つ", () => {
    const lines = ["前文", "", "| h1 | h2 |", "| --- | --- |", "| x | y |", "後文"];
    expect(toPlainLines(lines)).toEqual(["前文", "- x: y", "後文"]);
  });
});
