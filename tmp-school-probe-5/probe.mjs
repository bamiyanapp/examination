// 一時: 各校の公式サイトから、入試・基本情報の記載を抜き出す（examination#1080）。公開情報のみ。正直なUser-Agent、順番に取得
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const UA = "examination-school-probe (+https://github.com/bamiyanapp/examination)";
const SITES = JSON.parse(fs.readFileSync("tmp-school-probe-5/sites.json", "utf8"));
const LINK_KW = /(学費|納付金|費用|募集|入試|入学|受験|admission|exam|guide|youkou|yoko|fee|nyushi|nyugaku|pamphlet|パンフ|案内)/i;
const TEXT_KW = /(募集人員|募集|定員|検定料|考査料|受験料|入学金|授業料|施設|年額|試験日|考査日|出願|面接|考査|行動観察|ペーパー|運動|制作|口頭|最寄|徒歩|駅|内部進学|進学|推薦|給食|制服|男子|女子|共学|創立|建学|教育方針|キリスト|カトリック)/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
  const type = res.headers.get("content-type") || "";
  const buf = res.ok ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0);
  return { status: res.status, url: res.url, type, buf };
}
const links = (html, base) => [...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].flatMap((m) => {
  try { return [{ url: new URL(m[1], base).href, text: m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 40) }]; } catch { return []; }
});
function textOf(doc) {
  if (/pdf/.test(doc.type) || /\.pdf(\?|$)/i.test(doc.url)) {
    fs.writeFileSync("/tmp/t.pdf", doc.buf);
    try { return execFileSync("pdftotext", ["-layout", "/tmp/t.pdf", "-"], { maxBuffer: 20e6 }).toString(); } catch { return ""; }
  }
  return doc.buf.toString("utf-8").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, "\n");
}
function hits(text) {
  const lines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 3 && l.length < 200);
  const out = [];
  for (let i = 0; i < lines.length && out.length < 45; i++) if (TEXT_KW.test(lines[i]) && /[0-9０-９]/.test(lines[i])) out.push(lines[i].slice(0, 150));
  return out;
}
for (const [id, base] of Object.entries(SITES)) {
  const seen = new Set();
  const queue = [];
  let fetched = 0;
  try {
    const top = await get(base);
    if (top.status !== 200) { console.log(JSON.stringify({ id, note: `top ${top.status}` })); continue; }
    seen.add(top.url);
    const level1 = links(top.buf.toString("utf-8"), top.url).filter((l) => LINK_KW.test(l.text + l.url)).slice(0, 25);
    for (const l of level1) queue.push({ ...l, depth: 1 });
    while (queue.length && fetched < 15) {
      const item = queue.shift();
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      await sleep(800);
      let doc;
      try { doc = await get(item.url); } catch (e) { continue; }
      if (doc.status !== 200) continue;
      fetched += 1;
      const isPdf = /pdf/.test(doc.type) || /\.pdf(\?|$)/i.test(item.url);
      const text = textOf(doc);
      const h = hits(text);
      if (h.length) console.log(JSON.stringify({ id, url: doc.url.slice(0, 160), pdf: isPdf, label: item.text, hits: h }));
      if (!isPdf && item.depth === 1) {
        for (const l of links(doc.buf.toString("utf-8"), doc.url).filter((x) => LINK_KW.test(x.text + x.url) || /\.pdf/i.test(x.url)).slice(0, 12)) queue.push({ ...l, depth: 2 });
      }
    }
    console.log(JSON.stringify({ id, note: `fetched ${fetched}` }));
  } catch (e) {
    console.log(JSON.stringify({ id, note: `error ${String(e.message).slice(0, 60)}` }));
  }
}
