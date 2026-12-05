import { describe, it, expect } from "vitest";
import {
  ROLE_DESCRIPTIONS,
  DEFAULT_SITUATION,
  sanitizeFreeText,
  buildSystemPrompt,
  buildSummaryPrompt,
  parseDualReply,
} from "./geminiConversation.js";

// postJson・callGemini・summarizeMockInterviewはNode組み込みのhttpsモジュールを
// requireで直接呼び出す。CommonJS requireで読み込まれるモジュールはvi.mockによる
// 差し替えが効かないことを確認済み（notifyFamilyCreated.test.jsのコメント参照）ため、
// 純粋関数（sanitizeFreeText・buildSystemPrompt・parseDualReply）のみを対象とする

describe("ROLE_DESCRIPTIONS / DEFAULT_SITUATION", () => {
  it("has descriptions for 本人・父・母", () => {
    expect(ROLE_DESCRIPTIONS).toEqual({
      本人: expect.any(String),
      父: expect.any(String),
      母: expect.any(String),
    });
  });

  it("defaults the situation to 小学校受験の面接", () => {
    expect(DEFAULT_SITUATION).toBe("小学校受験の面接");
  });
});

describe("sanitizeFreeText", () => {
  it("returns the fallback for a non-string value", () => {
    expect(sanitizeFreeText(undefined, "fallback")).toBe("fallback");
    expect(sanitizeFreeText(null, "fallback")).toBe("fallback");
    expect(sanitizeFreeText(123, "fallback")).toBe("fallback");
  });

  it("returns the fallback when the trimmed value is empty", () => {
    expect(sanitizeFreeText("   ", "fallback")).toBe("fallback");
  });

  it("trims whitespace", () => {
    expect(sanitizeFreeText("  こんにちは  ", "fallback")).toBe("こんにちは");
  });

  it("truncates to 200 characters", () => {
    const long = "あ".repeat(250);
    expect(sanitizeFreeText(long, "fallback")).toHaveLength(200);
  });
});

describe("buildSystemPrompt", () => {
  it("includes the role description and situation", () => {
    const prompt = buildSystemPrompt({ role: "本人", situation: "小学校受験の面接" });
    expect(prompt).toContain("小学校受験の面接の面接官です");
    expect(prompt).toContain(ROLE_DESCRIPTIONS["本人"]);
  });

  it("includes schoolCharacteristics only when provided", () => {
    const withCharacteristics = buildSystemPrompt({ role: "本人", situation: "s", schoolCharacteristics: "自然が多い" });
    expect(withCharacteristics).toContain("自然が多い");

    const without = buildSystemPrompt({ role: "本人", situation: "s" });
    expect(without).not.toContain("志望先の特色は次の通りです");
  });

  it("includes otherContext only when provided", () => {
    const withContext = buildSystemPrompt({ role: "父", situation: "s", otherContext: "共働き家庭" });
    expect(withContext).toContain("共働き家庭");
  });

  it("embeds existingQuestions when provided, falling back to a generic prompt otherwise", () => {
    const withQuestions = buildSystemPrompt({
      role: "本人",
      situation: "s",
      existingQuestions: [{ question: "好きな食べ物は？", answer: "お寿司です" }],
    });
    expect(withQuestions).toContain("好きな食べ物は？（想定回答: お寿司です）");

    const withoutQuestions = buildSystemPrompt({ role: "本人", situation: "s" });
    expect(withoutQuestions).toContain("志望動機、家庭の様子");
  });

  it("omits the answer note when a pre-registered question has no answer", () => {
    const prompt = buildSystemPrompt({
      role: "本人",
      situation: "s",
      existingQuestions: [{ question: "好きな遊びは？" }],
    });
    expect(prompt).toContain("- 好きな遊びは？\n");
    expect(prompt).not.toContain("好きな遊びは？（想定回答");
  });
});

describe("parseDualReply", () => {
  it("parses a well-formed dual JSON reply", () => {
    const raw = '{"voice": "こんにちは", "text": "こんにちは、詳しい説明です"}';
    expect(parseDualReply(raw)).toEqual({ voice: "こんにちは", text: "こんにちは、詳しい説明です" });
  });

  it("extracts JSON embedded in surrounding text", () => {
    const raw = 'はい、こちらです：{"voice": "v", "text": "t"} 以上です';
    expect(parseDualReply(raw)).toEqual({ voice: "v", text: "t" });
  });

  it("un-escapes raw newlines inside string values before parsing", () => {
    const raw = '{"voice": "1行目\n2行目", "text": "詳細"}';
    expect(parseDualReply(raw)).toEqual({ voice: "1行目\n2行目", text: "詳細" });
  });

  it("falls back to using the raw text for both fields when JSON parsing fails", () => {
    const raw = "JSON形式ではない普通の文章です";
    expect(parseDualReply(raw)).toEqual({ voice: raw, text: raw });
  });

  it("falls back when the parsed JSON is missing voice/text fields", () => {
    const raw = '{"foo": "bar"}';
    expect(parseDualReply(raw)).toEqual({ voice: raw, text: raw });
  });
});

describe("buildSummaryPrompt（面接ノウハウの組み込み、examination#814）", () => {
  const base = { situation: "小学校受験の面接", schoolCharacteristics: "", history: [], existingQuestions: [] };

  it("本人には子ども向けのノウハウを渡し、保護者向けのノウハウを渡さない", () => {
    const prompt = buildSummaryPrompt({ ...base, role: "本人" });
    expect(prompt).toContain("【面接ノウハウ】");
    expect(prompt).toContain("【子どもへの観点】");
    expect(prompt).not.toContain("【保護者への観点】");
  });

  it("父・母には保護者向けのノウハウを渡し、子ども向けのノウハウを渡さない", () => {
    for (const role of ["父", "母"]) {
      const prompt = buildSummaryPrompt({ ...base, role });
      expect(prompt).toContain("【保護者への観点】");
      expect(prompt).not.toContain("【子どもへの観点】");
    }
  });

  it("記録の書き方（全話者共通）と、優先度で絞る指示を含める", () => {
    const prompt = buildSummaryPrompt({ ...base, role: "父" });
    expect(prompt).toContain("【記録の書き方】");
    expect(prompt).toContain("3〜5点に絞り");
  });

  it("志望先の特色を優先させ、ノウハウを断定的に当てはめない指示を含める", () => {
    const prompt = buildSummaryPrompt({ ...base, role: "母", schoolCharacteristics: "自然体験を重視" });
    expect(prompt).toContain("志望先の特色: 自然体験を重視");
    expect(prompt).toContain("志望先の特色が示されている場合はそちらを優先し");
  });

  it("想定外の話者（ノウハウが無い）でも、ノウハウの節を足さずにプロンプトを作る", () => {
    const prompt = buildSummaryPrompt({ ...base, role: "家族" });
    expect(prompt).not.toContain("【面接ノウハウ】");
    expect(prompt).toContain("よかった点");
  });

  it("ノウハウを足しても、JSON出力の形式指示が末尾に残る", () => {
    const prompt = buildSummaryPrompt({ ...base, role: "本人" });
    expect(prompt).toContain("出力は必ず次のJSON形式のみとし");
    expect(prompt.trimEnd().endsWith("}]}")).toBe(true);
  });

  it("ノウハウを足しても、既存の質問一覧と会話内容を含める", () => {
    const prompt = buildSummaryPrompt({
      ...base,
      role: "父",
      history: [{ role: "assistant", content: "志望理由は？" }, { role: "user", content: "見学で感じたからです" }],
      existingQuestions: [{ questionId: "q1", question: "志望理由は？" }],
    });
    expect(prompt).toContain("面接官: 志望理由は？");
    expect(prompt).toContain("回答者: 見学で感じたからです");
    expect(prompt).toContain("id: q1 / 質問: 志望理由は？");
  });
});
