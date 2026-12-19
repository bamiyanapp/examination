"use strict";

// 面接ノウハウを入れた場合と入れない場合で、模擬面接の記録（サマリー）の質を比べる（examination#820）。
// ここは、記録の機械的な集計と、結果の表（Markdown）の組み立てだけを持つ。AIの呼び出しは、
// evaluate-interview-knowledge.js が行う。集計は、おおまかな目安であり、
// 質の最終的な判断は、2つの出力を並べて読む人が行う
const SECTIONS = [
  { key: "good", label: "よかった点" },
  { key: "improve", label: "改善が必要な点" },
  { key: "action", label: "次回までのアクション" },
];

const LEADING_MARKS = new Set(["・", "-", "*", "■", "□", "●", "○", "▼", "▶", "【", "】"]);

// 行頭の記号・空白と、行末の「】」を除く。正規表現は、最悪の場合に遅くなるため、使わない
function stripBullet(line) {
  let start = 0;
  while (start < line.length && (LEADING_MARKS.has(line[start]) || line[start].trim() === "")) start++;
  let end = line.length;
  while (end > start && line[end - 1] === "】") end--;
  return line.slice(start, end).trim();
}

// 見出しの直後の「：」やコロン・空白を除く
function stripLeadingColon(text) {
  let start = 0;
  while (start < text.length && (text[start] === ":" || text[start] === "：" || text[start].trim() === "")) start++;
  return text.slice(start);
}

// 見出し（よかった点・改善が必要な点・次回までのアクション）ごとに、項目の行を分ける。
// 見出しの書き方（「・」「■」「【】」など）の揺れを許す
function splitSections(summary) {
  const result = { good: [], improve: [], action: [] };
  let current = null;
  for (const raw of String(summary).split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const heading = SECTIONS.find((section) => stripBullet(line).startsWith(section.label));
    if (heading) {
      current = heading.key;
      const rest = stripLeadingColon(stripBullet(line).slice(heading.label.length));
      if (rest) result[current].push(rest);
      continue;
    }
    if (current) result[current].push(stripBullet(line));
  }
  return result;
}

// 発言を引用している件数（「」で囲んだ文）。根拠を示せているかの目安
function countQuotes(text) {
  const source = String(text);
  let count = 0;
  let open = source.indexOf("「");
  while (open !== -1) {
    const close = source.indexOf("」", open + 1);
    if (close === -1) break;
    if (close - open - 1 >= 2) count++;
    open = source.indexOf("「", close + 1);
  }
  return count;
}

function analyzeSummary(summary, { expectedNg = [] } = {}) {
  const sections = splitSections(summary);
  const text = String(summary);
  return {
    goodCount: sections.good.length,
    improveCount: sections.improve.length,
    actionCount: sections.action.length,
    quoteCount: countQuotes(text),
    // 改善点が3〜5点に絞られているか（#812の基準）
    improveInRange: sections.improve.length >= 3 && sections.improve.length <= 5,
    // 想定したNG例（通学の遠さ・他校の否定など）に触れているか。想定が無ければnull
    ngCaught: expectedNg.length === 0 ? null : expectedNg.some((keyword) => text.includes(keyword)),
    length: text.length,
  };
}

function mark(value) {
  if (value === null || value === undefined) return "-";
  return value ? "○" : "×";
}

function codeBlock(text) {
  // 本文に ``` が含まれても、囲みが壊れないように、前後を長い囲みにする
  return `\`\`\`\`text\n${String(text).trim()}\n\`\`\`\``;
}

// results: [{ id, role, withKnowledge: {summary, analysis}, withoutKnowledge: {...} }]
function renderReport(results) {
  const lines = ["# 面接ノウハウの効果の比較（#820）", ""];
  lines.push("同じ模擬回答から、ノウハウを入れた場合（あり）と入れない場合（なし）の記録を作り、並べた。");
  lines.push("下の集計は、おおまかな目安。質の判断は、「あり」「なし」の本文を読んで行う。", "");
  lines.push("## 集計", "");
  lines.push("| 模擬回答 | 話者 | 版 | 改善点の数 | 3〜5点 | アクション数 | 発言の引用 | NG例を拾った | 文字数 |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const r of results) {
    for (const [label, variant] of [["あり", r.withKnowledge], ["なし", r.withoutKnowledge]]) {
      const a = variant.analysis;
      lines.push(
        `| ${r.id} | ${r.role} | ${label} | ${a.improveCount} | ${mark(a.improveInRange)} | ${a.actionCount} | ${a.quoteCount} | ${mark(a.ngCaught)} | ${a.length} |`
      );
    }
  }
  lines.push("", "## 読み比べの観点", "");
  lines.push("- 発言の根拠を引用しているか");
  lines.push("- 指摘が3〜5点に絞られているか");
  lines.push("- 理由と改善の方向がセットか");
  lines.push("- アクションが動詞で終わり、主語が明記されているか");
  lines.push("- NG例（通学の遠さ・他校の否定など）を拾えているか");
  lines.push("- 話者別の重点に沿っているか", "");
  for (const r of results) {
    lines.push(`## ${r.id}（${r.role}）`, "");
    lines.push("### あり（面接ノウハウを入れた）", "", codeBlock(r.withKnowledge.summary), "");
    lines.push("### なし（入れない）", "", codeBlock(r.withoutKnowledge.summary), "");
  }
  return `${lines.join("\n")}\n`;
}

module.exports = { splitSections, countQuotes, analyzeSummary, renderReport };
