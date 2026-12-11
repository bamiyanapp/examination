// 一時: 各校の公式サイトから、共学・別学／保護者面接／考査／スクールバスの記載を抜き出す（examination#864）。公開情報のみ。正直なUser-Agent、間隔を空ける。
import fs from "node:fs";
const UA = "examination-facts-probe (+https://github.com/bamiyanapp/examination)";
const SITES = JSON.parse(fs.readFileSync("tmp-facts-probe/sites.json", "utf8"));
const LINK_KW = /(入試|募集|入学|受験|アクセス|通学|スクールバス|学校案内|概要|沿革|about|admission|access|guide)/i;
const FIELDS = {
  coeducation: /(男女共学|共学|女子校|男子校|女子のみ|男子のみ|女子児童|男子児童|男女)/,
  parentInterview: /(保護者面接|親子面接|保護者面談|親子面談|保護者の面接|面接)/,
  exams: /(行動観察|ペーパー|運動|制作|口頭試問|考査|集団テスト|個別テスト|絵画)/,
  schoolBus: /(スクールバス|送迎バス|通学バス|バス)/,
};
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
function hits(text, want) {
  const lines = [...new Set(text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 6 && l.length < 200))];
  const out = {};
  for (const k of want) { const h = lines.filter((l) => FIELDS[k].test(l)).slice(0, 3); if (h.length) out[k] = h; }
  return out;
}
for (const [id, { url: base, miss }] of Object.entries(SITES)) {
  const seen = new Set();
  const queue = [];
  let fetched = 0;
  try {
    const top = await get(base);
    if (top.status !== 200) { console.log(JSON.stringify({ id, note: `top ${top.status}` })); continue; }
    seen.add(top.url);
    const host = new URL(top.url).host;
    const sameHost = (l) => { try { return new URL(l.url).host === host && !/\.pdf/i.test(l.url); } catch { return false; } };
    for (const l of links(top.buf.toString("utf-8"), top.url).filter((l) => sameHost(l) && LINK_KW.test(l.text + l.url)).slice(0, 12)) queue.push(l);
    console.log(JSON.stringify({ id, miss, url: top.url, hits: hits(textOf(top), miss) }));
    while (queue.length && fetched < 8) {
      const item = queue.shift();
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      await sleep(800);
      let doc;
      try { doc = await get(item.url); } catch { continue; }
      if (doc.status !== 200 || !/html/.test(doc.type)) continue;
      fetched += 1;
      const h = hits(textOf(doc), miss);
      if (Object.keys(h).length) console.log(JSON.stringify({ id, url: doc.url.slice(0, 150), label: item.text, hits: h }));
    }
    console.log(JSON.stringify({ id, note: `fetched ${fetched}` }));
  } catch (e) {
    console.log(JSON.stringify({ id, note: `error ${String(e.message).slice(0, 60)}` }));
  }
}
