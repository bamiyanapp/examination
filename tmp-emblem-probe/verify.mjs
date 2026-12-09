import fs from "node:fs";
const UA = "examination-emblem-probe (+https://github.com/bamiyanapp/examination)";
const map = JSON.parse(fs.readFileSync("tmp-emblem-probe/emblems.json", "utf8"));
for (const [id, [img, page]] of Object.entries(map)) {
  const out = { id };
  for (const [k, u] of [["img", img], ["page", page]]) {
    try {
      const r = await fetch(u, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(15000) });
      out[k] = `${r.status} ${(r.headers.get("content-type") || "").slice(0, 20)} ${r.url === u ? "" : "-> " + r.url.slice(0, 60)}`;
    } catch (e) {
      out[k] = `ERR ${String(e.message).slice(0, 40)}`;
    }
  }
  console.log("VERIFY " + JSON.stringify(out));
}
