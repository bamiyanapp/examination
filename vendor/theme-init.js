// OS設定に追従したダークモード切り替え（daisyUIのdark --prefersdark相当）。
// Bootstrap自体はdata-bs-theme属性でのダークモード切り替えを利用側に委ねている
// （dev-standards docs/shared-ui-components.md）
// 各アプリのindex.htmlのインラインscriptから、外部ファイルへ移した（examination#719。CSPの script-src 'self' に備える）。
// cd.ymlが、サイトの /vendor/theme-init.js へ配置する。<head>で同期的に読み込み、初回描画の前に、テーマを決める
(function () {
  var media = window.matchMedia("(prefers-color-scheme: dark)");
  function applyTheme() {
    document.documentElement.setAttribute("data-bs-theme", media.matches ? "dark" : "light");
  }
  applyTheme();
  media.addEventListener("change", applyTheme);
})();
