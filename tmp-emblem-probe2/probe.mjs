import fs from "node:fs";
import path from "node:path";
fs.mkdirSync("tmp-emblem-probe2/out", { recursive: true });
// 一時: 各学校の公式サイトから、校章の候補を調べる（examination#1041）。結果はログへ出す。調査後に、このブランチごと捨てる
const UA = "examination-emblem-probe (+https://github.com/bamiyanapp/examination)";
const SITES = {
  "keio-yochisha": ["https://www.yochisha.keio.ac.jp/"],
  "aoyama-gakuin-shotobu": ["https://www.age.aoyama.ed.jp/"],
  "gakushuin-shotoka": ["https://www.gakushuin.ac.jp/prim/"],
  "seishin-joshigakuin-shotoka": ["https://www.tky-sacred-heart.ed.jp/"],
  "rikkyo-shogakko": ["https://prim.rikkyo.ac.jp/"],
  "seikei-shogakko": ["https://www.seikei.ac.jp/elementary/"],
  "gyosei-shogakko": ["https://www.gyosei-e.ed.jp/"],
  "tokyo-jogakkan-shogakko": ["https://tjk.jp/p/"],
  "rikkyo-jogakuin-shogakko": ["https://es.rikkyojogakuin.ac.jp/"],
  "waseda-jitsugyo-shotobu": ["https://www.wasedajg.ed.jp/"],
};

async function get(url, asText) {
  const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15000) });
  const type = res.headers.get("content-type") || "";
  if (asText) return { status: res.status, finalUrl: res.url, type, text: res.ok ? await res.text() : "" };
  const buf = res.ok ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0);
  return { status: res.status, finalUrl: res.url, type, buf };
}

function size(buf, type) {
  if (buf.length > 24 && buf.slice(1, 4).toString() === "PNG") return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
  if (buf.length > 10 && buf.slice(0, 3).toString() === "GIF") return `${buf.readUInt16LE(6)}x${buf.readUInt16LE(8)}`;
  if (/svg/.test(type)) return "svg";
  return "?";
}

const attr = (tag, name) => (tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, "i")) || [])[1];

function candidates(html, base) {
  const out = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    const rel = (attr(tag, "rel") || "").toLowerCase();
    const href = attr(tag, "href");
    if (href && /(apple-touch-icon|icon)/.test(rel)) out.push({ kind: rel, url: href, hint: attr(tag, "sizes") || "" });
  }
  let n = 0;
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    if (n++ > 200) break;
    const src = attr(tag, "src") || attr(tag, "data-src");
    const hint = `${attr(tag, "alt") || ""} ${attr(tag, "class") || ""} ${src || ""}`;
    if (src && /(logo|emblem|crest|symbol|mark|badge|校章|ロゴ|シンボル|kosho|kousho)/i.test(hint)) out.push({ kind: "img", url: src, hint: (attr(tag, "alt") || "").slice(0, 40) });
  }
  return out.flatMap((c) => {
    try {
      return [{ ...c, url: new URL(c.url, base).href }];
    } catch {
      return [];
    }
  });
}

for (const [id, urls] of Object.entries(SITES)) {
  for (const url of urls) {
    try {
      const page = await get(url, true);
      const title = (page.text.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.replace(/\s+/g, " ").trim().slice(0, 60) ?? "";
      const seen = new Set();
      const checked = [];
      const root = new URL(page.finalUrl).origin;
      const extra = [{ kind: "root", url: `${root}/favicon.ico`, hint: "" }, { kind: "root", url: `${root}/apple-touch-icon.png`, hint: "" }];
      let k = 0;
      for (const c of [...candidates(page.text, page.finalUrl), ...extra]) {
        if (seen.has(c.url) || checked.length >= 8) continue;
        seen.add(c.url);
        try {
          const img = await get(c.url, false);
          if (img.status === 200 && /image|svg|icon/.test(img.type) && img.buf.length > 0) {
            checked.push({ kind: c.kind, hint: c.hint, url: c.url, type: img.type, bytes: img.buf.length, size: size(img.buf, img.type) });
            if (img.buf.length <= 200000 && k < 6) {
              const ext = /svg/.test(img.type) ? "svg" : /png/.test(img.type) ? "png" : /jpeg|jpg/.test(img.type) ? "jpg" : /gif/.test(img.type) ? "gif" : /icon/.test(img.type) ? "ico" : "bin";
              fs.writeFileSync(path.join("tmp-emblem-probe2/out", `${id}__${k}.${ext}`), img.buf);
              fs.appendFileSync("tmp-emblem-probe2/out/index.tsv", `${id}__${k}.${ext}\t${c.kind}\t${c.url}\n`);
              k += 1;
            }
          }
        } catch (e) {
          checked.push({ kind: c.kind, url: c.url, error: String(e.message).slice(0, 40) });
        }
      }
      console.log(JSON.stringify({ id, url, status: page.status, final: page.finalUrl, title, candidates: checked }));
    } catch (e) {
      console.log(JSON.stringify({ id, url, error: String(e.message).slice(0, 80) }));
    }
  }
}

