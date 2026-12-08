// アプリアイコンの生成（examination#1026）。案A1（家にチェック）の黒地。
// 実行: node scripts/generate-app-icons.mjs（Playwrightが使える環境で。ブラウザでSVGを描いて、PNGにする）
// 出力: app-shared/icons/（元のSVGと、PNG）と、各アプリの public/ へ、同じ5種類のPNGをコピーする
import { mkdirSync, readdirSync, existsSync, writeFileSync, copyFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "app-shared", "icons");

const BG = "#161616";
// 黒地用の色（家は白〜うすいグレー。チェックは、地の黒）
const C = { top: "#ffffff", bottom: "#cfcfcf", paper: BG, hi: "rgba(0,0,0,0.22)", shadow: "rgba(0,0,0,0.30)" };

// 家のイラスト（64x64の座標。中身は、おおよそ x 7〜57、y 6〜56）
const HOUSE = `
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.top}"/><stop offset="1" stop-color="${C.bottom}"/></linearGradient></defs>
  <polygon points="42,6 49,6 49,25 42,19" fill="url(#g)" stroke="url(#g)" stroke-width="2" stroke-linejoin="round"/>
  <path d="M7 31 L32 8 L57 31 V56 H7 Z" fill="url(#g)" stroke="url(#g)" stroke-width="4" stroke-linejoin="round"/>
  <polyline points="11,31 32,12 53,31" fill="none" stroke="${C.hi}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <polyline points="21,38.5 29,46.5 44,28.5" fill="none" stroke="${C.shadow}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
  <polyline points="21,36.5 29,44.5 44,26.5" fill="none" stroke="${C.paper}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`;

// 512x512の中へ、家を、拡大して置く。scale: 家（幅約50）を、何倍にするか。radius: 角丸（0は、四角のまま）
function svg({ scale, radius }) {
  const tx = 256 - 32 * scale;
  const ty = 256 - 31 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="${radius}" fill="${BG}"/>
  <g transform="translate(${tx} ${ty}) scale(${scale})">${HOUSE}</g>
</svg>`;
}

// any: 余白あり（家は、幅の約62%）。maskable: 安全領域（中央の80%の円）に収める（家は、幅の約50%）。favicon: 角丸・家を大きく
const VARIANTS = [
  { name: "icon-512.png", size: 512, svg: svg({ scale: 6.3, radius: 0 }) },
  { name: "icon-192.png", size: 192, svg: svg({ scale: 6.3, radius: 0 }) },
  { name: "apple-touch-icon.png", size: 180, svg: svg({ scale: 6.3, radius: 0 }) },
  { name: "icon-maskable-512.png", size: 512, svg: svg({ scale: 5.0, radius: 0 }) },
  { name: "favicon.png", size: 128, svg: svg({ scale: 7.4, radius: 112 }), transparent: true },
  // LINE公式アカウントのプロフィール画像（640x640）。LINEが、丸く切り抜くため、家は、円の中に収まる大きさにする。アプリへはコピーしない
  { name: "line-bot-icon-640.png", size: 640, svg: svg({ scale: 5.0, radius: 0 }), appCopy: false },
];

mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, "app-icon.svg"), svg({ scale: 6.3, radius: 0 }));
writeFileSync(path.join(OUT, "app-icon-maskable.svg"), svg({ scale: 5.0, radius: 0 }));

const browser = await chromium.launch();
for (const v of VARIANTS) {
  const page = await browser.newPage({ viewport: { width: v.size, height: v.size }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${v.svg.replace('width="512" height="512"', `width="${v.size}" height="${v.size}"`)}</body></html>`);
  await page.screenshot({ path: path.join(OUT, v.name), omitBackground: v.transparent === true, clip: { x: 0, y: 0, width: v.size, height: v.size } });
  await page.close();
}
await browser.close();

// 各アプリの public/ へ、同じ5種類をコピーする
const appsDir = path.join(ROOT, "app");
let copied = 0;
for (const app of readdirSync(appsDir)) {
  const pub = path.join(appsDir, app, "public");
  if (!existsSync(pub)) continue;
  for (const v of VARIANTS.filter((variant) => variant.appCopy !== false)) {
    copyFileSync(path.join(OUT, v.name), path.join(pub, v.name));
    copied += 1;
  }
}
console.log(`アイコンを生成し、${copied}ファイルへコピーしました`);
