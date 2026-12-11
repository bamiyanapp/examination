// バンドルサイズの上限（examination#705）。dev-standardsの bundle-size-check job は、ビルドを実行しない
// （「size-limitの設定が自己完結している前提」）ため、設定の読み込み時に、ビルドを実行する。
// stdout は、size-limit --json の出力に混ざらないよう、捨てる（stderr は、ログとして残す）
const { execSync } = require("node:child_process");

execSync("npm run build", { stdio: ["ignore", "ignore", "inherit"] });

module.exports = [
  {
    name: "トップ画面のJS（gzip）",
    path: "dist/assets/*.js",
    limit: "95 kB",
    gzip: true,
  },
];
