// app/配下のE2E導入アプリが共通で使うPlaywright設定の土台。dev-standardsの共有の土台
// （shared/e2e/playwright.config.base.js の buildPlaywrightConfig）に、examination固有の設定だけを足す（examination#722）。
// examinationは専用のテスト用スタックを持たず本番環境に対して実行する（dev-standards
// docs/client-only-vite-spa-pattern.mdの「E2Eはモックを作らず実際のAPIへ直結する」原則、examination#404）。
// baseURLはexamination-site-prodスタックの実際のCloudFrontドメインを、静的なGitHub Secret（E2E_SECRETS_JSON）経由で
// 環境変数 E2E_BASE_URL として渡す。カバレッジ収集（monocart-reporter。examination#450）の設定は、共有の土台にある。
//
// defineConfig/devicesは各アプリ自身のnode_modulesから解決させる必要があるため、
// このファイル自身ではimportせず引数で受け取る（共有の土台と同じ。examination#447）。
// app/配下のアプリ間で内容が共通のため、app-shared/e2e/からsymlinkで共有する
// 共有の土台は、同じ場所のsymlink（playwright.config.shared.js）から読む。実体（app-shared/e2e/）と、各アプリのe2e/
// （NODE_OPTIONS=--preserve-symlinks で実行するため、symlinkの位置を基準に解決される）の、どちらでも解決できるようにするため
import { buildPlaywrightConfig as buildSharedConfig } from "./playwright.config.shared.js";

export function buildPlaywrightConfig({ defineConfig, devices, reportName, basePath }) {
  return buildSharedConfig({
    defineConfig,
    devices,
    reportName,
    basePath,
    overrides: {
      fullyParallel: true,
      // CIでは、1ジョブ内のテストも直列にする。E2Eは本番のAPIを叩き、AWSアカウントのLambdaの同時実行の上限（10）を、
      // アプリの並列実行（ci.ymlのe2e_max_parallel）とテストの並列実行の掛け算で超えて、呼び出しが拒否され、
      // 5xxが出てE2Eが不安定になった（examination#1094）。ローカルは、既定（CPUに応じた並列）のまま
      workers: process.env.CI ? 1 : undefined,
      use: { baseURL: process.env.E2E_BASE_URL, trace: "on-first-retry" },
    },
  });
}
