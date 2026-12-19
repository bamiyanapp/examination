import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import { splitSections, countQuotes, analyzeSummary, renderReport } from "./interviewKnowledgeEval.js";
import { buildSummaryPrompt, ROLE_DESCRIPTIONS } from "../functions/geminiConversation.js";
import { SAMPLES_FILE, summarize } from "./evaluate-interview-knowledge.js";

// 面接ノウハウの効果の比較（examination#820）

const SUMMARY = [
  "・よかった点",
  "  ・「先生に言います」と、自分から相談する姿勢を示せた",
  "・改善が必要な点",
  "  ・「わかりません」で止まり、理由を言えなかった",
  "  ・好きな遊びの具体的な場面が、語られなかった",
  "  ・通学について、遠いことだけを述べた",
  "・次回までのアクション",
  "  ・本人は、好きな遊びを1つ、理由つきで話す練習をする",
].join("\n");

describe("splitSections（見出しごとの項目）", () => {
  it("3つの見出しごとに、項目の行を分ける。先頭の記号は除く", () => {
    const s = splitSections(SUMMARY);
    expect(s.good).toHaveLength(1);
    expect(s.improve).toHaveLength(3);
    expect(s.action).toEqual(["本人は、好きな遊びを1つ、理由つきで話す練習をする"]);
  });

  it("見出しの書き方の揺れ（■・【】・コロン後に続く本文）を許す", () => {
    const s = splitSections("■よかった点：元気に答えた\n【改善が必要な点】\n・理由が無い\n■次回までのアクション\n・練習する");
    expect(s.good).toEqual(["元気に答えた"]);
    expect(s.improve).toEqual(["理由が無い"]);
    expect(s.action).toEqual(["練習する"]);
  });

  it("見出しが無い文章は、どの項目にも入れない", () => {
    expect(splitSections("ただの文章")).toEqual({ good: [], improve: [], action: [] });
  });
});

describe("countQuotes", () => {
  it("「」で囲んだ2文字以上の文を数える", () => {
    expect(countQuotes("「先生に言います」と「ごめんね」と「あ」")).toBe(2);
    expect(countQuotes("引用なし")).toBe(0);
  });
});

describe("analyzeSummary", () => {
  it("項目の数・3〜5点の範囲・引用・NG例・文字数を出す", () => {
    const a = analyzeSummary(SUMMARY, { expectedNg: ["通学"] });
    expect(a).toMatchObject({ goodCount: 1, improveCount: 3, actionCount: 1, quoteCount: 2, improveInRange: true, ngCaught: true });
    expect(SUMMARY).toHaveLength(a.length);
  });

  it("改善点が2点以下・6点以上は、範囲外。NG例の想定が無いときは、判定しない（null）", () => {
    expect(analyzeSummary("・改善が必要な点\n・a\n・b").improveInRange).toBe(false);
    expect(analyzeSummary("・改善が必要な点\n・a\n・b\n・c\n・d\n・e\n・f").improveInRange).toBe(false);
    expect(analyzeSummary(SUMMARY).ngCaught).toBeNull();
  });

  it("想定したNG例に触れていなければ、false", () => {
    expect(analyzeSummary(SUMMARY, { expectedNg: ["他校"] }).ngCaught).toBe(false);
  });
});

describe("renderReport", () => {
  const variant = (summary, expectedNg) => ({ summary, analysis: analyzeSummary(summary, { expectedNg }) });
  const report = renderReport([
    { id: "mother-1", role: "母", withKnowledge: variant(SUMMARY, ["通学"]), withoutKnowledge: variant("・改善が必要な点\n・短い", ["通学"]) },
  ]);

  it("集計の表に、あり・なしの2行を出す。NG例は ○ と × で出る", () => {
    expect(report).toContain("| mother-1 | 母 | あり | 3 | ○ | 1 | 2 | ○ |");
    expect(report).toContain("| mother-1 | 母 | なし | 1 | × | 0 | 0 | × |");
  });

  it("あり・なしの本文を、並べて載せる。読み比べの観点を添える", () => {
    expect(report).toContain("### あり（面接ノウハウを入れた）");
    expect(report).toContain("### なし（入れない）");
    expect(report).toContain("「先生に言います」");
    expect(report).toContain("発言の根拠を引用しているか");
  });

  it("本文に ``` が含まれても、囲みが壊れない（4つのバッククォートで囲む）", () => {
    const r = renderReport([{ id: "x", role: "本人", withKnowledge: variant("```a```", []), withoutKnowledge: variant("b", []) }]);
    expect(r).toContain("````text\n```a```\n````");
  });
});

describe("buildSummaryPrompt の includeKnowledge", () => {
  const base = { role: "母", situation: "面接", schoolCharacteristics: "", history: [], existingQuestions: [] };

  it("省略時と true は、面接ノウハウを含む。false は含まない（#820の比較用）", () => {
    const withDefault = buildSummaryPrompt(base);
    expect(withDefault).toContain("【面接ノウハウ】");
    expect(buildSummaryPrompt({ ...base, includeKnowledge: true })).toBe(withDefault);
    const without = buildSummaryPrompt({ ...base, includeKnowledge: false });
    expect(without).not.toContain("【面接ノウハウ】");
    expect(without).toContain("会話内容:");
  });
});

describe("架空の模擬回答（samples）", () => {
  const { samples } = JSON.parse(fs.readFileSync(SAMPLES_FILE, "utf-8"));

  it("本人・父・母の3件があり、話者は、サーバーが認める値である", () => {
    expect(samples.map((s) => s.role).sort()).toEqual(["本人", "母", "父"].sort());
    for (const s of samples) expect(Object.keys(ROLE_DESCRIPTIONS)).toContain(s.role);
  });

  it("会話は、面接官と回答者が交互に並び、最後は回答者の発言で終わる", () => {
    for (const s of samples) {
      expect(s.history.length % 2).toBe(0);
      s.history.forEach((m, i) => expect(m.role).toBe(i % 2 === 0 ? "assistant" : "user"));
    }
  });

  it("メールアドレス・電話番号・URLを含まない（実在の個人情報を入れない）", () => {
    const text = JSON.stringify(samples);
    expect(text).not.toMatch(/@|https?:|\d{2,4}-\d{2,4}-\d{3,4}/);
  });
});

describe("summarize（AIの呼び出しを差し替えて、実行スクリプトの流れを確かめる）", () => {
  const sample = {
    role: "母",
    situation: "保護者面接の練習",
    schoolCharacteristics: "自主性を育てる",
    history: [
      { role: "assistant", content: "通学についてのお考えを聞かせてください。" },
      { role: "user", content: "自宅から少し遠いです。" },
    ],
    expectedNg: ["通学"],
  };
  const reply = JSON.stringify({ summary: "・よかった点\n・素直に答えた\n・改善が必要な点\n・通学の遠さに触れた", questions: [] });

  it("あり・なしで、プロンプトを切り替え、返答のsummaryを集計する", async () => {
    const callAi = vi.fn().mockResolvedValue(reply);
    const withKnowledge = await summarize(sample, true, callAi);
    const withoutKnowledge = await summarize(sample, false, callAi);
    expect(callAi.mock.calls[0][0][0].content).toContain("【面接ノウハウ】");
    expect(callAi.mock.calls[1][0][0].content).not.toContain("【面接ノウハウ】");
    expect(withKnowledge.summary).toContain("よかった点");
    expect(withKnowledge.analysis).toMatchObject({ goodCount: 1, improveCount: 1, ngCaught: true });
    expect(withoutKnowledge.analysis.ngCaught).toBe(true);
  });
});
