// app/配下のE2E導入アプリが共通で使うPlaywright設定の土台。examinationは
// 専用のテスト用スタックを持たず本番環境に対して実行する（dev-standards
// docs/client-only-vite-spa-pattern.mdの「E2Eはモックを作らず実際のAPIへ
// 直結する」原則、examination#404「Playwright E2E導入 詳細計画」参照）。
// baseURLはexamination-site-prodスタックの実際のCloudFrontドメイン（作成後
// 不変）を静的なGitHub Secret（E2E_SECRETS_JSON）経由で渡す。E2Eカバレッジ
// 収集（monocart-reporter、dev-standards docs/e2e-coverage-pattern.md、
// examination#450）の設定もここに含む
//
// defineConfig/devicesは各アプリ自身のnode_modulesから解決させる必要がある
// ため、このファイル自身ではrequire/importせず引数で受け取る
// （infra/infra-shared/eslint.config.base.jsと同じ理由。examination#447）。
// app/配下のアプリ間で内容がほぼ完全に共通のため、app-shared/e2e/から
// symlinkで共有する
export function buildPlaywrightConfig({ defineConfig, devices, reportName, basePath }) {
  return defineConfig({
    testDir: "./e2e",
    fullyParallel: true,
    retries: process.env.CI ? 1 : 0,
    // CIでは、1ジョブ内のテストも直列にする。E2Eは本番のAPIを叩き、AWSアカウントのLambdaの同時実行の上限（10）を、
    // アプリの並列実行（ci.ymlのe2e_max_parallel）とテストの並列実行の掛け算で超えて、呼び出しが拒否され、
    // 5xxが出てE2Eが不安定になった（examination#1094）。ローカルは、既定（CPUに応じた並列）のまま
    workers: process.env.CI ? 1 : undefined,
    reporter: [
      ["html"],
      // 失敗したテストの理由を、Job SummaryとPRコメントへ出すために必要
      // （reusable-ci.ymlの「E2Eの失敗の概要」。dev-standardsの共有版にも同じ設定がある）。
      // 無いと、flaky（1回目に失敗して再試行で成功）の原因がログに出ない
      ["json", { outputFile: "playwright-report/results.json" }],
      [
        "monocart-reporter",
        {
          name: reportName,
          outputFile: "./monocart-report/index.html",
          coverage: {
            outputDir: "./coverage",
            reports: [["json-summary"], ["console-summary"]],
            // 各アプリが実際に読み込むのは自身のビルド成果物（<basePath>assets/配下）
            // のみ（Googleアバター画像等の外部リソースはJS/CSSではないため対象外）。
            // examinationは1リポジトリに9つの独立したViteアプリを持ち（dev-standards
            // docs/e2e-coverage-pattern.mdが想定する単一アプリ構成とは異なる）、
            // いずれのアプリも/assets/配下にビルド成果物を置くため、basePathを
            // 指定せず単純に"/assets/"を含むかどうかだけで判定すると、本番環境
            // （単一CloudFrontドメイン）上で他アプリのJSが実行された場合に
            // そのカバレッジまで巻き込んでしまう（examination#687）。
            // includes()だと、base: '/'のアプリ（app/top）では「/assets/」という
            // 短い文字列が他アプリの絶対パス（例: /education/mock-interviews/assets/
            // foo.js）の部分文字列としてもマッチしてしまうため、pathnameの先頭から
            // の一致（startsWith）で厳密に判定する
            entryFilter: (entry) => new URL(entry.url).pathname.startsWith(`${basePath}assets/`),
            sourceFilter: {
              "**/node_modules/**": false,
              "src/**": true,
            },
          },
        },
      ],
    ],
    use: {
      baseURL: process.env.E2E_BASE_URL,
      trace: "on-first-retry",
    },
    projects: [
      {
        name: "chromium",
        use: { ...devices["Desktop Chrome"] },
      },
    ],
  });
}
