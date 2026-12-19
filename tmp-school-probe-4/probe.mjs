// 一時: 候補の学校の公式サイトのアドレスが、正しい学校を指すかを、ページのタイトルで確かめる（examination#1080）。公開情報のみ
const UA = "examination-school-probe (+https://github.com/bamiyanapp/examination)";
const C = {
  inaka: ["https://www.nodai-inaka.ed.jp/", "https://inaka.nodai.ac.jp/", "https://www.nodai.ac.jp/inaka/"],
  hoshimi: ["https://www.hoshimi.ac.jp/", "https://www.hoshimi-gakuen.ed.jp/"],
  keimei: ["https://www.keimei.ac.jp/", "https://www.keimei.ac.jp/elementary/"],
  tosei: ["https://www.tosei.ac.jp/", "https://www.tosei-gakuen.ed.jp/"],
  jiyu: ["https://www.jiyu.ac.jp/", "https://www.jiyu.jp/"],
  tohogakuen: ["https://www.toho.ac.jp/", "https://www.tohogakuen-e.ed.jp/", "https://www.toho.ed.jp/"],
  seisen: ["https://www.seisen-e.ed.jp/", "https://www.seisen-u.ac.jp/", "https://seisen-elementary.jp/"],
  yokohamafutaba: ["https://www.yokohamafutaba.ed.jp/", "https://www.yokohamafutaba.ac.jp/", "https://www.yokohama-futaba.ed.jp/"],
  kantogakuin: ["https://www.kantogakuin.ed.jp/", "https://www.kanto-gakuin.ed.jp/"],
  seiyozefu: ["https://www.st-joseph.ed.jp/", "https://www.seijoseph.ed.jp/"],
  kaichinozomi: ["https://www.kaichinozomi.ed.jp/", "https://www.kaichi.ed.jp/nozomi/"],
  edogawaotaka: ["https://www.edogawagakuen.ed.jp/", "https://www.edogawa-otakanomori.ed.jp/"],
  showagakuin: ["https://www.showa-gakuin.ed.jp/", "https://www.showagakuin.ed.jp/"],
  musashino: ["https://www.musashino-higashi.ed.jp/", "https://www.mhs.ed.jp/"],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [k, urls] of Object.entries(C)) {
  for (const u of urls) {
    try {
      const res = await fetch(u, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15000) });
      const html = res.ok ? (await res.text()).slice(0, 200000) : "";
      const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.replace(/\s+/g, " ").trim().slice(0, 70) || "";
      console.log(JSON.stringify({ k, u, status: res.status, final: res.url.slice(0, 80), title }));
    } catch (e) { console.log(JSON.stringify({ k, u, error: String(e.message).slice(0, 40) })); }
    await sleep(400);
  }
}
