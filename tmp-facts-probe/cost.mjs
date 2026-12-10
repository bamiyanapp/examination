// 一時: 指定した公式の資料から、費用（円・年額・月額）の行を、そのまま抜き出す（examination#989）。公開情報のみ。正直なUser-Agent
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const UA = "examination-facts-probe (+https://github.com/bamiyanapp/examination)";
const TARGETS = {
  "bunkyo-univ-fuzoku-shogakko": ["https://www.bunkyo.ac.jp/ps/assets/pdf/entrance/admission_requirements.pdf"],
  "senzoku-gakuen-shogakko": ["https://www.senzoku.ed.jp/admissions/expenses/"],
  "shinagawa-shoei-shogakko": ["https://elementaryschool.shinagawa-shouei.ac.jp/entrance/application/"],
  "wako-tsuruka-shogakko": ["https://wakoe2.wako.ed.jp/admission/application"],
  "sagami-joshi-univ-shogakubu": ["https://www.sagami-wu.ac.jp/sho/admission/requirements/"],
};
for (const [id, urls] of Object.entries(TARGETS)) {
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
      const type = res.headers.get("content-type") || "";
      const buf = Buffer.from(await res.arrayBuffer());
      let text;
      if (/pdf/.test(type) || /\.pdf/.test(url)) { fs.writeFileSync("/tmp/c.pdf", buf); text = execFileSync("pdftotext", ["-layout", "/tmp/c.pdf", "-"], { maxBuffer: 20e6 }).toString(); }
      else text = buf.toString("utf-8").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|tr|div|h\d|dt|dd)>/gi, "\n").replace(/<[^>]+>/g, " ");
      const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 2 && l.length < 220 && /(円|年額|月額|授業料|施設|維持|学級|教材|給食|積立|会費)/.test(l));
      console.log(JSON.stringify({ id, url: url.slice(0, 120), status: res.status, lines: [...new Set(lines)].slice(0, 70) }));
    } catch (e) { console.log(JSON.stringify({ id, url, error: String(e.message).slice(0, 60) })); }
  }
}
