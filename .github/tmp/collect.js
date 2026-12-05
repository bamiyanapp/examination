"use strict";
// 一時スクリプト（examination#811）。本番の面談記録・想定問答の読み取りと、Webページ本文の取得を行う。
// 結果は公開ログへ出さず、呼び出し側のworkflowが公開鍵で暗号化する。取得後にこのファイルごと削除する。
const fs = require("fs");
const path = require("path");
const { DynamoDBClient, ScanCommand } = require("../../infra/bot-stack/node_modules/@aws-sdk/client-dynamodb");

const OUT = process.argv[2];
const ddb = new DynamoDBClient({ region: "us-east-1" });

function unmarshal(av) {
  if (av.S !== undefined) return av.S;
  if (av.N !== undefined) return Number(av.N);
  if (av.BOOL !== undefined) return av.BOOL;
  if (av.NULL) return null;
  if (av.L) return av.L.map(unmarshal);
  if (av.M) return Object.fromEntries(Object.entries(av.M).map(([k, v]) => [k, unmarshal(v)]));
  return undefined;
}

async function scan(tableName) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const r = await ddb.send(new ScanCommand({ TableName: tableName, ExclusiveStartKey }));
    for (const it of r.Items || []) items.push(Object.fromEntries(Object.entries(it).map(([k, v]) => [k, unmarshal(v)])));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t　]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

async function main() {
  fs.mkdirSync(path.join(OUT, "web"), { recursive: true });
  for (const t of ["examination-mock-interviews", "examination-interview-questions"]) {
    fs.writeFileSync(path.join(OUT, `${t}.json`), JSON.stringify(await scan(t), null, 1));
  }
  const urls = fs.readFileSync(path.join(__dirname, "urls.txt"), "utf-8").split("\n").map((s) => s.trim()).filter(Boolean);
  const status = [];
  for (const [i, url] of urls.entries()) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; knowledge-collect/1.0)", "Accept-Language": "ja" }, redirect: "follow" });
      const buf = Buffer.from(await res.arrayBuffer());
      const ct = res.headers.get("content-type") || "";
      const m = /charset=([\w-]+)/i.exec(ct) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString("latin1"));
      const enc = m ? m[1].toLowerCase() : "utf-8";
      let html;
      try { html = new TextDecoder(enc).decode(buf); } catch { html = buf.toString("utf-8"); }
      fs.writeFileSync(path.join(OUT, "web", `${String(i + 1).padStart(2, "0")}.txt`), `URL: ${url}\n\n${htmlToText(html)}`);
      status.push(`${res.status} ${url} (${buf.length}B)`);
    } catch (e) {
      status.push(`ERR ${url} ${e.message}`);
    }
  }
  fs.writeFileSync(path.join(OUT, "status.txt"), status.join("\n"));
  // 公開ログへ出すのは、件数とHTTPステータスのみ
  console.log(status.map((s) => s.replace(/^(\S+) .*$/, "$1")).join(" "));
}
main().catch((e) => { console.error(e.name); process.exit(1); });
