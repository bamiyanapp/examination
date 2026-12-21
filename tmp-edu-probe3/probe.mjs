// 一時: 各校の公式サイトから、教育内容（10領域）に関わる記載を抜き出す（examination#943）。公開情報のみ。正直なUser-Agent、順番に取得
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const UA = "examination-edu-probe (+https://github.com/bamiyanapp/examination)";
const SITES = JSON.parse(fs.readFileSync("tmp-edu-probe3/sites.json", "utf8"));
const LINK_KW = /(教育|カリキュラム|特色|特長|学び|授業|教科|生活|行事|curriculum|education|feature|class|life|about)/i;
const DOMAINS = {
  stem: /(理科|算数|探究|プログラミング|ICT|実験|観察|STEAM|STEM)/,
  english: /(英語|English|国際|留学|外国語)/,
  academics: /(進学|進路|学力|内部進学|基礎学力)/,
  arts: /(音楽|図工|図画|造形|芸術|表現|演劇|合唱|楽器)/,
  nature: /(自然|農|栽培|田植え|稲|野外|林間|臨海|キャンプ|体験学習|遠足)/,
  social: /(協働|グループ|異年齢|縦割り|ペア|仲間|社会性|ボランティア)/,
  autonomy: /(自主|主体|自ら|自律|自立|委員会|選択)/,
  discipline: /(規律|礼儀|挨拶|しつけ|躾|制服|校則|宗教|礼拝|道徳|心の教育|人間教育)/,
  sports: /(体育|水泳|スキー|運動|スポーツ|マラソン|体力|武道|ダンス)/,
  safety: /(個性|一人ひとり|寄り添|スクールカウンセラー|カウンセ|支援|いじめ|安心|安全)/,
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
function hits(text) {
  const lines = [...new Set(text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 12 && l.length < 220))];
  const out = {};
  for (const [k, re] of Object.entries(DOMAINS)) {
    const h = lines.filter((l) => re.test(l)).slice(0, 3);
    if (h.length) out[k] = h;
  }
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
    const host = new URL(top.url).host;
    const sameHost = (l) => { try { return new URL(l.url).host === host && !/\.pdf/i.test(l.url); } catch { return false; } };
    for (const l of links(top.buf.toString("utf-8"), top.url).filter((l) => sameHost(l) && LINK_KW.test(l.text + l.url)).slice(0, 14)) queue.push(l);
    console.log(JSON.stringify({ id, url: top.url, hits: hits(textOf(top)) }));
    while (queue.length && fetched < 12) {
      const item = queue.shift();
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      await sleep(800);
      let doc;
      try { doc = await get(item.url); } catch { continue; }
      if (doc.status !== 200 || !/html/.test(doc.type)) continue;
      fetched += 1;
      console.log(JSON.stringify({ id, url: doc.url.slice(0, 150), label: item.text, hits: hits(textOf(doc)) }));
    }
    console.log(JSON.stringify({ id, note: `fetched ${fetched}` }));
  } catch (e) {
    console.log(JSON.stringify({ id, note: `error ${String(e.message).slice(0, 60)}` }));
  }
}
