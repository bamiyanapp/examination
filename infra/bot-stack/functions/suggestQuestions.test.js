import { describe, it, expect, vi } from "vitest";
import { buildSuggestPrompt, parseSuggestions, suggestQuestions, MAX_SUGGESTIONS } from "./suggestQuestions.js";

// 模擬面接記録から、次の想定問答の案を作る（examination#645）

const record = {
  sessionId: "1700000000000-abcd1234",
  role: "母",
  situation: "第一志望校の面接",
  schoolCharacteristics: "自主性を重んじる",
  summary: "改善が必要な点: 家庭での教育方針の説明が長い。次回までのアクション: 1分で話す練習をする。",
};
const existing = [{ question: "ご家庭の教育方針を教えてください。" }];

describe("buildSuggestPrompt（AIへ送る内容）", () => {
  it("記録のサマリー・状況・志望先の特色・登録済みの質問を含む", () => {
    const prompt = buildSuggestPrompt({ ...record, existingQuestions: existing });
    expect(prompt).toContain("母");
    expect(prompt).toContain(record.summary);
    expect(prompt).toContain("第一志望校の面接");
    expect(prompt).toContain("自主性を重んじる");
    expect(prompt).toContain("- ご家庭の教育方針を教えてください。");
    expect(prompt).toContain(`最大${MAX_SUGGESTIONS}件`);
  });

  it("状況・特色が空のときは、その見出しを出さない。登録済みが無いときは「（なし）」", () => {
    const prompt = buildSuggestPrompt({ role: "本人", summary: "要点", existingQuestions: [] });
    expect(prompt).not.toContain("面接のシチュエーション");
    expect(prompt).not.toContain("志望先の特色");
    expect(prompt).toContain("（なし）");
  });
});

describe("parseSuggestions（AIの返答の解析）", () => {
  it("案を取り出し、前後の空白を除く", () => {
    const raw = 'はい。\n{"suggestions":[{"question":" お子さんの長所は？ ","answer":" 好奇心が強いです "}]}';
    expect(parseSuggestions(raw, [])).toEqual([{ question: "お子さんの長所は？", answer: "好奇心が強いです" }]);
  });

  it("登録済みの質問（空白・句読点の違いは無視）と、返答の中の重複を除く", () => {
    const raw = JSON.stringify({
      suggestions: [
        { question: "ご家庭の 教育方針を教えてください", answer: "a" },
        { question: "お子さんの長所は？", answer: "b" },
        { question: "お子さんの長所は", answer: "c" },
      ],
    });
    expect(parseSuggestions(raw, existing)).toEqual([{ question: "お子さんの長所は？", answer: "b" }]);
  });

  it("最大件数で止める。質問が空・文字列でないものは捨てる。回答が無ければ空にする", () => {
    const raw = JSON.stringify({
      suggestions: [{ question: "" }, { question: 3 }, null, { question: "q1" }, { question: "q2" }, { question: "q3" }, { question: "q4" }],
    });
    const result = parseSuggestions(raw, []);
    expect(result).toHaveLength(MAX_SUGGESTIONS);
    expect(result[0]).toEqual({ question: "q1", answer: "" });
  });

  it("形式が崩れたとき、suggestionsが配列でないときは、空の配列", () => {
    expect(parseSuggestions("これはJSONではありません", [])).toEqual([]);
    expect(parseSuggestions('{"suggestions":"なし"}', [])).toEqual([]);
  });

  it("文字列の中の改行（制御文字）があっても、解析できる", () => {
    const raw = '{"suggestions":[{"question":"q","answer":"1行目\n2行目"}]}';
    expect(parseSuggestions(raw, [])).toEqual([{ question: "q", answer: "1行目\n2行目" }]);
  });
});

describe("suggestQuestions（案の生成）", () => {
  it("記録の対象者を、案の対象者にそろえる。AIへは、1通のユーザーメッセージを送る", async () => {
    const callAi = vi.fn().mockResolvedValue('{"suggestions":[{"question":"q1","answer":"a1"}]}');
    const result = await suggestQuestions({ record, existingQuestions: existing, callAi });
    expect(result).toEqual([{ targetPerson: "母", question: "q1", answer: "a1" }]);
    const messages = callAi.mock.calls[0][0];
    expect(messages).toHaveLength(1);
    expect(messages[0].role).toBe("user");
    expect(messages[0].content).toContain(record.summary);
  });

  it("AIの呼び出しが失敗したら、そのまま投げる（呼び出し側が502にする）", async () => {
    const callAi = vi.fn().mockRejectedValue(new Error("boom"));
    await expect(suggestQuestions({ record, existingQuestions: [], callAi })).rejects.toThrow("boom");
  });
});
