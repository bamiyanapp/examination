// 一時: 各校の公式サイトから、学費（授業料・入学金・施設費など）の記載を抜き出す（examination#989）。公開情報のみ。正直なUser-Agent、間隔を空ける。
import fs from "node:fs";
const UA = "examination-tuition-probe (+https://github.com/bamiyanapp/examination)";
const SITES = JSON.parse(fs.readFileSync("tmp-tuition-probe2/sites.json", "utf8"));
const LINK_KW = /(学費|納付金|授業料|費用|入学案内|入試|募集|入学|受験|admission|fee|guide|about|概要)/i;
const FEE = /(授業料|入学金|施設|設備|教育充実|納付金|学費|年額|月額|保護者会|PTA|給食|制服|諸費)/;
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
const textOf = (doc) => doc.buf.toString("utf-8").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, "\n");
function hits(text) {
  const lines = [...new Set(text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 4 && l.length < 160))];
  const idx = lines.map((l, i) => (FEE.test(l) && /\d[\d,，]{3,}|円/.test(l + (lines[i + 1] ?? "")) ? i : -1)).filter((i) => i >= 0);
  return idx.slice(0, 14).map((i) => lines[i] + (/\d/.test(lines[i]) ? "" : " | " + (lines[i + 1] ?? "")));
}
for (const [id, base] of Object.entries(SITES)) {
  const seen = new Set();
  const queue = [];
  let fetched = 0;
  try {
    const top = await get(base);
    if (top.status !== 200) { console.log(JSON.stringify({ id, note: `top ${top.status}` })); continue; }
    seen.add(top.url);
    const host = new URL(top.url).host;
    const sameHost = (l) => { try { return new URL(l.url).host === host && !/\.pdf/i.test(l.url); } catch { return false; } };
    for (const l of links(top.buf.toString("utf-8"), top.url).filter((l) => sameHost(l) && LINK_KW.test(l.text + l.url)).slice(0, 14)) queue.push(l);
    while (queue.length && fetched < 10) {
      const item = queue.shift();
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      await sleep(800);
      let doc;
      try { doc = await get(item.url); } catch { continue; }
      if (doc.status !== 200 || !/html/.test(doc.type)) continue;
      fetched += 1;
      const h = hits(textOf(doc));
      if (h.length >= 3) console.log(JSON.stringify({ id, url: doc.url.slice(0, 150), label: item.text, hits: h }));
    }
    console.log(JSON.stringify({ id, note: `fetched ${fetched}` }));
  } catch (e) {
    console.log(JSON.stringify({ id, note: `error ${String(e.message).slice(0, 60)}` }));
  }
}
