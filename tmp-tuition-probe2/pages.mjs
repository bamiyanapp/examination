import fs from "node:fs";
const UA = "examination-tuition-probe (+https://github.com/bamiyanapp/examination)";
const PAGES = JSON.parse(fs.readFileSync("tmp-tuition-probe2/pages.json", "utf8"));
const FEE = /(授業料|入学金|学費|納付金)/;
for (const [id, url] of Object.entries(PAGES)) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
    const html = await res.text();
    const lines = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "").replace(/<\/(td|th)>/gi, " | ").replace(/<(br|\/tr|\/p|\/li|\/div|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]+>/g, "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const start = Math.max(0, lines.findIndex((l) => FEE.test(l) && /\d/.test(l)) - 4);
    console.log(JSON.stringify({ id, url, status: res.status, lines: lines.slice(start, start + 55).map((l) => l.slice(0, 120)) }));
  } catch (e) {
    console.log(JSON.stringify({ id, note: String(e.message).slice(0, 80) }));
  }
  await new Promise((r) => setTimeout(r, 800));
}
