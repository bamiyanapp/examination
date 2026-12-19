"use strict";

// 模擬面接記録のサマリーから、次に練習する想定問答の案を作る（examination#645）。
// AIに送るのは、記録のサマリー・状況・志望先の特色・登録済みの質問の文だけ。
// 案は、画面で本人が確認・編集してから登録する。ここでは登録しない
const { callGemini, escapeControlCharsInJsonStrings, ROLE_DESCRIPTIONS } = require("./geminiConversation");

const MAX_SUGGESTIONS = 3;
const MAX_FIELD_LENGTH = 2000;
const MAX_EXISTING_LISTED = 30;

function buildSuggestPrompt({ role, situation, schoolCharacteristics, summary, existingQuestions }) {
  const listed = existingQuestions
    .slice(0, MAX_EXISTING_LISTED)
    .map((q) => `- ${q.question}`)
    .join("\n");
  return [
    "あなたは、小学校受験の面接対策を支える、家庭教師です。",
    "次の模擬面接の振り返りを読み、次に練習すべき想定問答の案を作ってください。",
    "",
    `# 対象者\n${role}（${ROLE_DESCRIPTIONS[role]}）`,
    situation ? `# 面接のシチュエーション\n${situation}` : "",
    schoolCharacteristics ? `# 志望先の特色\n${schoolCharacteristics}` : "",
    `# 模擬面接の振り返り\n${summary}`,
    `# すでに登録済みの質問（重複させないこと）\n${listed || "（なし）"}`,
    "",
    "# 出力の条件",
    `- 案は、最大${MAX_SUGGESTIONS}件。振り返りの「改善が必要な点」「次回までのアクション」に、直接つながるものを選ぶ`,
    "- 質問は、実際の面接で聞かれそうな、1文の問いにする",
    "- 回答は、振り返りの内容にもとづく、短いたたき台にする。振り返りに無い事実（家族の経歴・家庭の事情など）を作らない",
    "- 回答の根拠が振り返りに無いときは、回答を空の文字列にする",
    '- JSONだけを出力する。形式: {"suggestions":[{"question":"...","answer":"..."}]}',
  ]
    .filter(Boolean)
    .join("\n");
}

function normalize(text) {
  return String(text).replace(/\s+/g, "").replace(/[？?。]/g, "");
}

// AIの返答を、案の配列にする。形式が崩れたときは、空の配列を返す
function parseSuggestions(rawText, existingQuestions) {
  try {
    // 既存の解析（geminiConversation.js）と同じく、JSON部分だけを取り出す
    // eslint-disable-next-line sonarjs/super-linear-regex
    const match = rawText.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(escapeControlCharsInJsonStrings(match ? match[0] : rawText));
    if (!Array.isArray(parsed.suggestions)) return [];
    const existing = new Set(existingQuestions.map((q) => normalize(q.question)));
    const seen = new Set();
    const result = [];
    for (const item of parsed.suggestions) {
      if (!item || typeof item.question !== "string") continue;
      const question = item.question.trim().slice(0, MAX_FIELD_LENGTH);
      if (!question) continue;
      const key = normalize(question);
      if (existing.has(key) || seen.has(key)) continue;
      seen.add(key);
      const answer = typeof item.answer === "string" ? item.answer.trim().slice(0, MAX_FIELD_LENGTH) : "";
      result.push({ question, answer });
      if (result.length >= MAX_SUGGESTIONS) break;
    }
    return result;
  } catch {
    return [];
  }
}

// callGeminiは、テストで差し替えるために、引数で受け取れるようにしている
async function suggestQuestions({ record, existingQuestions, callAi = callGemini }) {
  const prompt = buildSuggestPrompt({
    role: record.role,
    situation: record.situation,
    schoolCharacteristics: record.schoolCharacteristics,
    summary: record.summary,
    existingQuestions,
  });
  const raw = await callAi([{ role: "user", content: prompt }]);
  return parseSuggestions(raw, existingQuestions).map((s) => ({ targetPerson: record.role, ...s }));
}

module.exports = { buildSuggestPrompt, parseSuggestions, suggestQuestions, MAX_SUGGESTIONS };
