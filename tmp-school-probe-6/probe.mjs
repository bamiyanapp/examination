// 一時: 第3弾の4校の募集要項・校章・place_idを調べる（examination#1080）。公開情報のみ
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const UA = "examination-school-probe (+https://github.com/bamiyanapp/examination)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TEXT_KW = /(募集|定員|検定料|受験料|考査料|入学金|授業料|施設|年額|試験日|考査日|出願|面接|考査|行動観察|ペーパー|運動|制作|口頭|最寄|徒歩|駅|進学|推薦|給食|制服|男子|女子|共学|創立|教育方針|キリスト|通学)/;
async function get(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
  return { status: res.status, url: res.url, type: res.headers.get("content-type") || "", buf: res.ok ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0) };
}
const links = (html, base) => [...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].flatMap((m) => { try { return [{ url: new URL(m[1], base).href, text: m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 40) }]; } catch { return []; } });
function textOf(doc, isPdf) {
  if (isPdf) { fs.writeFileSync("/tmp/t.pdf", doc.buf); try { return execFileSync("pdftotext", ["-layout", "/tmp/t.pdf", "-"], { maxBuffer: 20e6 }).toString(); } catch { return ""; } }
  return doc.buf.toString("utf-8").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, "\n");
}
const hits = (t, n = 60) => t.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 3 && l.length < 220 && TEXT_KW.test(l) && /[0-9０-９]/.test(l)).slice(0, n);
const PAGES = {
  "keimei-gakuen-shotogakko": ["https://www.keimei.ac.jp/primary/admissions/requirements/"],
  "toho-gakuen-shogakko": ["https://tohogakuen-e.ed.jp/exam_exam/", "https://tohogakuen-e.ed.jp/"],
  "jiyu-gakuen-shotobu": ["https://www.jiyu.ac.jp/elementary/", "https://www.jiyu.ac.jp/admission/", "https://www.jiyu.ac.jp/elementary/admission/"],
  "yokohama-futaba-shogakko": ["https://www.yokohamafutaba.ed.jp/elementary/", "https://www.yokohamafutaba.ed.jp/primary/", "https://www.yokohamafutaba.ed.jp/exam/"],
};
for (const [id, urls] of Object.entries(PAGES)) {
  for (const u of urls) {
    try {
      const d = await get(u);
      if (d.status !== 200) { console.log(JSON.stringify({ kind: "page", id, u, status: d.status })); continue; }
      const html = d.buf.toString("utf-8");
      const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.replace(/\s+/g, " ").trim().slice(0, 60);
      console.log(JSON.stringify({ kind: "page", id, u: d.url, title, hits: hits(textOf(d, false)) }));
      const pdfs = links(html, d.url).filter((l) => /\.pdf(\?|$)/i.test(l.url) && /(募集|要項|入試|児童|学費|納付)/.test(l.text + l.url)).slice(0, 4);
      for (const p of pdfs) {
        await sleep(600);
        try { const pd = await get(p.url); if (pd.status === 200) console.log(JSON.stringify({ kind: "pdf", id, u: pd.url, label: p.text, hits: hits(textOf(pd, true), 80) })); } catch {}
      }
      const cands = [];
      for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
        const t = m[0]; const rel = (t.match(/rel\s*=\s*["']([^"']+)["']/i) || [])[1] || ""; const href = (t.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1];
        if (href && /apple-touch-icon/i.test(rel)) cands.push(new URL(href, d.url).href);
      }
      if (cands.length) console.log(JSON.stringify({ kind: "icon", id, cands }));
    } catch (e) { console.log(JSON.stringify({ kind: "page", id, u, error: String(e.message).slice(0, 50) })); }
    await sleep(700);
  }
}
const key = process.env.GOOGLE_MAPS_API_KEY;
const PLACES = { "keimei-gakuen-shotogakko": "啓明学園初等学校 昭島市", "toho-gakuen-shogakko": "桐朋学園小学校 国立市", "jiyu-gakuen-shotobu": "自由学園初等部 東久留米市", "yokohama-futaba-shogakko": "横浜雙葉小学校" };
for (const [id, q] of Object.entries(PLACES)) {
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", { method: "POST", headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress" }, body: JSON.stringify({ textQuery: q, languageCode: "ja", regionCode: "JP", maxResultCount: 3 }), signal: AbortSignal.timeout(20000) });
    const j = await res.json();
    console.log(JSON.stringify({ kind: "place", id, places: (j.places || []).map((p) => ({ id: p.id, name: p.displayName?.text, addr: p.formattedAddress })) }));
  } catch (e) { console.log(JSON.stringify({ kind: "place", id, error: String(e.message).slice(0, 50) })); }
  await sleep(500);
}
