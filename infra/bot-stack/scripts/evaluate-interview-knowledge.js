"use strict";

// 面接ノウハウを入れた場合と入れない場合の、模擬面接の記録を、並べて出す（examination#820）。
// 手動のworkflow（evaluate-interview-knowledge.yml）から実行する。結果は、Job Summaryに出る。
// 架空の模擬回答（interview-knowledge-eval-samples.json）を使い、実在の個人情報を扱わない。
// 本番の1日のAI利用の上限（aiApiLimit）は、通らない。Geminiを直接呼ぶ（呼び出しは、サンプル数×2回）
const fs = require("node:fs");
const path = require("node:path");
const { buildSummaryPrompt, callGemini, parseReconciliationReply } = require("../functions/geminiConversation");
const { analyzeSummary, renderReport } = require("./interviewKnowledgeEval");

const SAMPLES_FILE = path.resolve(__dirname, "interview-knowledge-eval-samples.json");

// callAiは、テストで差し替えるために、引数で受け取れるようにしている
async function summarize(sample, includeKnowledge, callAi = callGemini) {
  const prompt = buildSummaryPrompt({
    role: sample.role,
    situation: sample.situation,
    schoolCharacteristics: sample.schoolCharacteristics,
    history: sample.history,
    existingQuestions: [],
    includeKnowledge,
  });
  const raw = await callAi([{ role: "user", content: prompt }]);
  const { summary } = parseReconciliationReply(raw);
  return { summary, analysis: analyzeSummary(summary, { expectedNg: sample.expectedNg }) };
}

async function main() {
  const { samples } = JSON.parse(fs.readFileSync(SAMPLES_FILE, "utf-8"));
  const results = [];
  for (const sample of samples) {
    // 同時に呼ぶと、AIの呼び出し回数の制限に当たりやすいため、1件ずつ順に呼ぶ
    const withKnowledge = await summarize(sample, true);
    const withoutKnowledge = await summarize(sample, false);
    results.push({ id: sample.id, role: sample.role, withKnowledge, withoutKnowledge });
  }
  const report = renderReport(results);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  }
  console.log(report);
}

if (require.main === module) {
  main().catch((error) => {
    console.error("評価に失敗しました:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { summarize, SAMPLES_FILE };
