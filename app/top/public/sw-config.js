// examination固有のService Worker設定（dev-standards#157、shared/pwa/sw.jsが
// importScripts("./sw-config.js")で読み込む）。examination#118・#133・#143の
// 経緯はdev-standardsのdocs/service-worker-update-pattern.md参照
self.SW_CONFIG = {
  // キャッシュ戦略・precacheUrls等を変更した際は必ず値を変更し、activate時に
  // 旧キャッシュを確実に破棄させること
  cacheVersion: "v9",
  // ページ移動（HTML）の取得方式。既定のnetwork-firstは、checkAuth（Lambda@Edge）が
  // 世界各地のリージョンで遅いと、画面が出るまで数秒待たされる（examination#175）。
  // stale-while-revalidateは、保存済みのHTMLを先に表示し、裏で最新を取り直す。
  // 更新はUpdateNotifierが検知して案内する。未ログインやセッション切れは、
  // 取り直しの結果が認証へのリダイレクトなら、保存を捨てて、ログイン画面へ遷移する
  navigationStrategy: "stale-while-revalidate",
  // 初回インストール時にまとめて先読みキャッシュしておくページ一覧。
  // 音声で面接練習ページ（examination#73、gzip約12MB超のONNXモデルを含んでいた
  // 経緯があり、examination#100・#105・#112でも同様の理由で先読み対象から除外して
  // きた）は今回も対象から除外する
  precacheUrls: [
    "/",
    "/education/",
    "/education/interview-questions/",
    "/education/mock-interviews/",
    "/education/school-results/",
    "/education/school-list/",
    "/education/school-map/",
    "/settings/allowed-emails/",
    "/settings/line-link/",
    "/settings/profile-edit/",
    "/settings/school-conditions/",
  ],
  // バックエンドAPI（bot-stackのHTTP API）のホスト名。アプリ側のベースURLは
  // app-shared/ui/apiBase.tsに集約済み（examination#700）だが、Service Workerの
  // 設定はビルド時の環境変数を使えないため、ここに写しを持つ。スタックを作り直して
  // URLが変わった場合は、apiBase.tsの既定値・checkAuth.jsのBOT_API_HOSTNAMEと
  // あわせて、ここも更新する。あわせてcacheVersionも上げる
  apiHostnames: ["0yqos9utye.execute-api.us-east-1.amazonaws.com"],
  // Cookie（id_token）セッションに依存し、ログイン中アカウントによってレスポンスが
  // 変わる同一オリジンAPI（/_me等、checkAuth.jsが処理するAPIは全て/_で始まる）を
  // Service Workerのキャッシュ対象から除外する（examination#277、dev-standards#284）。
  // これが無いと、家族が同じ端末でアカウントを切り替えた際に、前のアカウントの
  // レスポンス（アイコン画像等）がキャッシュされたまま返り続けてしまう
  noCacheSameOriginPrefixes: ["/_"],
};
