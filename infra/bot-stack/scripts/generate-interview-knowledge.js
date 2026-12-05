"use strict";

// docs/interview-*.md（面接ノウハウの正本、examination#811）から、AIのプロンプトへ渡す
// 話者別の知識を生成する（examination#814、設計は#812）。
// 生成物 functions/interviewKnowledge.generated.js はコミットする（Lambdaのパッケージへ
// そのまま含めるため）。ドキュメントを変えたら `npm run generate-knowledge` を実行する。
// 生成し忘れは、同期テスト（generate-interview-knowledge.test.js）がCIで検知する
const fs = require("node:fs");
const path = require("node:path");

const DOCS_DIR = path.resolve(__dirname, "../../../docs");
const OUT_FILE = path.resolve(__dirname, "../functions/interviewKnowledge.generated.js");

const FILES = {
  criteria: "interview-evaluation-criteria.md",
  taxonomy: "interview-question-taxonomy.md",
  patterns: "interview-answer-patterns.md",
  ng: "interview-ng-examples.md",
  feedback: "interview-feedback-guidelines.md",
};

// 話者別に渡す節（ファイル種別 → 見出し）。見出しが無いと、生成時に失敗させる
const CHILD_SECTIONS = [
  ["criteria", "子どもへの観点"],
  ["taxonomy", "子どもへの質問"],
  ["patterns", "子どもの回答の型"],
  ["ng", "子どもの回答"],
];
const PARENT_SECTIONS = [
  ["criteria", "保護者への観点"],
  ["criteria", "家庭全体への観点"],
  ["taxonomy", "保護者への質問"],
  ["taxonomy", "保護者への質問の特徴"],
  ["patterns", "保護者の基本の型"],
  ["patterns", "志望理由の型"],
  ["patterns", "短所を聞かれたときの型"],
  ["patterns", "大変だったことを聞かれたときの型"],
  ["patterns", "トラブル対応の型"],
  ["ng", "回答の内容"],
  ["ng", "話し方"],
  ["ng", "親子の振る舞い"],
];
const ROLE_SECTIONS = { 本人: CHILD_SECTIONS, 父: PARENT_SECTIONS, 母: PARENT_SECTIONS };

// 全話者に共通の、記録（フィードバック）の書き方
const FEEDBACK_SECTIONS = ["よかった点の書き方", "改善点の書き方", "アクションの書き方"];

function extractSection(markdown, heading) {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start === -1) throw new Error(`見出しが見つかりません: ${heading}`);
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    body.push(line);
  }
  return body;
}

const isSeparatorRow = (line) => /^\|\s*:?-+/.test(line);

function splitCells(line) {
  return line.split("|").slice(1, -1).map((cell) => cell.trim());
}

// 表（| a | b |）を「- a: b」の箇条書きへ、リンク・インラインコードを素のテキストへ変換する。
// 表のブロックは、2行目が区切り行ならヘッダー行（1行目）と区切り行を落とす
function toPlainLines(lines) {
  const cleaned = lines
    .map((raw) => raw.replace(/\[([^\]]{1,200})\]\([^)]{1,200}\)/g, "$1").replaceAll("`", ""))
    .filter((line) => line.trim());
  const out = [];
  let i = 0;
  while (i < cleaned.length) {
    if (!cleaned[i].startsWith("|")) {
      out.push(cleaned[i]);
      i += 1;
      continue;
    }
    let end = i;
    while (end < cleaned.length && cleaned[end].startsWith("|")) end += 1;
    const block = cleaned.slice(i, end);
    const rows = block.length > 1 && isSeparatorRow(block[1]) ? block.slice(2) : block;
    for (const row of rows) {
      const cells = splitCells(row);
      out.push(`- ${cells[0]}: ${cells.slice(1).join(" / ")}`);
    }
    i = end;
  }
  return out;
}

function sectionText(docs, kind, heading) {
  return [`【${heading}】`, ...toPlainLines(extractSection(docs[kind], heading))].join("\n");
}

// 「話者別の重点」の表から、指定した話者の行だけを返す
function roleFocus(docs, role) {
  const rows = extractSection(docs.feedback, "話者別の重点").filter((l) => l.startsWith(`| ${role} |`));
  if (rows.length === 0) throw new Error(`話者別の重点に ${role} の行がありません`);
  const cells = rows[0].split("|").slice(1, -1).map((c) => c.trim());
  return `【この話者の重点】\n- ${cells[1]}`;
}

function buildKnowledge(docsDir = DOCS_DIR) {
  const docs = Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, fs.readFileSync(path.join(docsDir, f), "utf-8")]));
  const feedbackGuide = FEEDBACK_SECTIONS.map((h) => sectionText(docs, "feedback", h)).join("\n\n");
  const byRole = {};
  for (const [role, sections] of Object.entries(ROLE_SECTIONS)) {
    byRole[role] = [...sections.map(([kind, h]) => sectionText(docs, kind, h)), roleFocus(docs, role)].join("\n\n");
  }
  return { FEEDBACK_GUIDE: feedbackGuide, KNOWLEDGE_BY_ROLE: byRole };
}

function render(knowledge) {
  return (
    '"use strict";\n\n' +
    "// 自動生成ファイル。直接編集しない（examination#814）。\n" +
    "// 元: docs/interview-*.md ／ 再生成: npm run generate-knowledge（infra/bot-stack）\n" +
    `module.exports = ${JSON.stringify(knowledge, null, 2)};\n`
  );
}

if (require.main === module) {
  fs.writeFileSync(OUT_FILE, render(buildKnowledge()));
  console.log(`generated: ${path.relative(process.cwd(), OUT_FILE)}`);
}

module.exports = { buildKnowledge, render, extractSection, toPlainLines, OUT_FILE, DOCS_DIR };
