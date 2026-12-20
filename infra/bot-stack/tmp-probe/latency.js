"use strict";
// 面接中の応答（buildSystemPrompt）の応答時間とJSON形式の崩れを、ノウハウの有無で比べる（examination#819）。一時の調査用
const { buildSystemPrompt, callGemini, escapeControlCharsInJsonStrings } = require("../functions/geminiConversation");
const { KNOWLEDGE_BY_ROLE } = require("../functions/interviewKnowledge.generated.js");

const N = 5;
const TURNS = {
  本人: [
    { role: "assistant", content: "{\"voice\":\"お名前と、好きな遊びを教えてください。\",\"text\":\"お名前と、好きな遊びを教えてください。\"}" },
    { role: "user", content: "たろうです。公園でどろんこ遊びをするのが好きです。" },
  ],
  父: [
    { role: "assistant", content: "{\"voice\":\"本校を志望された理由を教えてください。\",\"text\":\"本校を志望された理由を教えてください。\"}" },
    { role: "user", content: "自然の中で子どもが伸び伸び学べる環境に魅力を感じました。" },
  ],
  母: [
    { role: "assistant", content: "{\"voice\":\"ご家庭で大切にしていることを教えてください。\",\"text\":\"ご家庭で大切にしていることを教えてください。\"}" },
    { role: "user", content: "毎日の食事を家族で一緒にとることを大切にしています。" },
  ],
};

function strictValid(raw) {
  try {
    const m = raw.match(/\{[\s\S]*\}/);
    const p = JSON.parse(escapeControlCharsInJsonStrings(m ? m[0] : raw));
    return typeof p.voice === "string" && typeof p.text === "string";
  } catch {
    return false;
  }
}

async function once(role, withKnowledge) {
  const saved = KNOWLEDGE_BY_ROLE[role];
  if (!withKnowledge) delete KNOWLEDGE_BY_ROLE[role];
  const system = buildSystemPrompt({ role, situation: "小学校受験の面接" });
  if (!withKnowledge) KNOWLEDGE_BY_ROLE[role] = saved;
  const t0 = Date.now();
  let raw = "";
  try {
    raw = await callGemini([{ role: "system", content: system }, ...TURNS[role]]);
  } catch (e) {
    return { ms: Date.now() - t0, ok: false, err: String(e.message).slice(0, 80), len: system.length };
  }
  return { ms: Date.now() - t0, ok: strictValid(raw), len: system.length, outLen: raw.length };
}

const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

(async () => {
  const lines = ["| 話者 | ノウハウ | プロンプト長 | 応答時間 中央値(ms) | 最小〜最大(ms) | JSON正常 |", "|---|---|---|---|---|---|"];
  for (const role of ["本人", "父", "母"]) {
    for (const w of [false, true]) {
      const rs = [];
      for (let i = 0; i < N; i++) rs.push(await once(role, w));
      const ms = rs.map((r) => r.ms);
      lines.push(`| ${role} | ${w ? "あり" : "なし"} | ${rs[0].len} | ${med(ms)} | ${Math.min(...ms)}〜${Math.max(...ms)} | ${rs.filter((r) => r.ok).length}/${N} |`);
      const errs = rs.filter((r) => r.err).map((r) => r.err);
      if (errs.length) console.log("errors:", role, w, errs.join(" / "));
    }
  }
  const out = lines.join("\n");
  console.log(out);
  if (process.env.GITHUB_STEP_SUMMARY) require("node:fs").appendFileSync(process.env.GITHUB_STEP_SUMMARY, "## 面接中の応答（#819）\n\n" + out + "\n");
})();
