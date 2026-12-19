// 一時: 校章の候補（公式サイトのアイコン）と、Googleマップのplace_idの候補を調べる（examination#1080）。公開情報のみ
const UA = "examination-school-probe (+https://github.com/bamiyanapp/examination)";
const EMBLEM = {
  "futaba-shogakko": "https://www.futabagakuen-jh.ed.jp/primary/",
  "kamakura-joshi-univ-shotobu": "https://www.kamakura-u.ac.jp/elementary/",
  "keio-yokohama-shotobu": "https://www.yokohama-e.keio.ac.jp/",
  "shirayuri-gakuen-shogakko": "https://www.shirayuri-e.ed.jp/",
  "shotoku-gakuen-shogakko": "https://el.shotoku.ed.jp/",
  "toho-shogakko": "https://shogakko.toho.ac.jp/",
  "toyoeiwa-jogakuin-shogakubu": "https://ps.toyoeiwa.ac.jp/",
  "seishin-joshigakuin-shotoka": "https://www.tky-sacred-heart.ed.jp/",
};
const PLACES = {
  "futaba-shogakko": "雙葉小学校 千代田区",
  "kamakura-joshi-univ-shotobu": "鎌倉女子大学初等部",
  "keio-yokohama-shotobu": "慶應義塾横浜初等部",
  "shirayuri-gakuen-shogakko": "白百合学園小学校 千代田区",
  "shotoku-gakuen-shogakko": "聖徳学園小学校 武蔵野市",
  "toho-shogakko": "桐朋小学校 調布市",
  "toyoeiwa-jogakuin-shogakubu": "東洋英和女学院小学部 港区",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [id, base] of Object.entries(EMBLEM)) {
  try {
    const res = await fetch(base, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
    const html = await res.text();
    const cands = [];
    for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
      const t = m[0];
      const rel = (t.match(/rel\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
      const href = (t.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1];
      const sizes = (t.match(/sizes\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
      if (href && /icon/i.test(rel)) cands.push({ kind: rel, sizes, url: new URL(href, res.url).href });
    }
    const og = (html.match(/<meta[^>]*property\s*=\s*["']og:image["'][^>]*content\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (og) cands.push({ kind: "og:image", sizes: "", url: new URL(og, res.url).href });
    const out = [];
    for (const c of cands.slice(0, 6)) {
      await sleep(500);
      try {
        const r = await fetch(c.url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
        const b = Buffer.from(await r.arrayBuffer());
        out.push({ ...c, status: r.status, type: r.headers.get("content-type"), bytes: b.length });
      } catch (e) { out.push({ ...c, error: String(e.message).slice(0, 40) }); }
    }
    console.log(JSON.stringify({ kind: "emblem", id, page: res.url, status: res.status, cands: out }));
  } catch (e) { console.log(JSON.stringify({ kind: "emblem", id, error: String(e.message).slice(0, 60) })); }
  await sleep(800);
}
const key = process.env.GOOGLE_MAPS_API_KEY;
for (const [id, q] of Object.entries(PLACES)) {
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress" },
      body: JSON.stringify({ textQuery: q, languageCode: "ja", regionCode: "JP", maxResultCount: 3 }),
      signal: AbortSignal.timeout(20000),
    });
    const j = await res.json();
    console.log(JSON.stringify({ kind: "place", id, status: res.status, places: (j.places || []).map((p) => ({ id: p.id, name: p.displayName?.text, addr: p.formattedAddress })) }));
  } catch (e) { console.log(JSON.stringify({ kind: "place", id, error: String(e.message).slice(0, 60) })); }
  await sleep(500);
}
