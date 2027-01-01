// examinationはCognito+Google認証（Lambda@Edge functions/checkAuth.js）でサイト全体がゲートされており、
// 未認証で到達できるページが無い。Playwrightでの対話的なGoogleログインの代わりに、E2Eテスト専用のネイティブ
// Cognitoユーザー（examination#413）について事前に1回取得したrefresh_tokenを、E2E_SECRETS_JSON（静的なGitHub Secret）
// 経由で受け取り、checkAuth.jsが検証するのと同じ名前・属性のCookieとして注入する。
// id_tokenは注入せず、checkAuth.js自身が持つ「id_tokenが無い/無効でもrefresh_tokenが有効なら裏側でid_tokenを
// 再発行してリダイレクトする」既存の再認証フローに任せる（examination#404）。
// Cookieの注入そのものは、dev-standardsの共有の部品（loginWithCookies）に任せる。Cookie名（refresh_token）だけを、
// ここで渡す（examination#722）。app/配下のE2E導入アプリ間で共通のため、app-shared/e2e/からsymlinkで共有する
// 共有の部品は、同じ場所のsymlink（auth.shared.js）から読む（理由は、playwright.config.base.js と同じ）
import { installApiRetry } from "./apiRetry.js";
import { loginWithCookies } from "./auth.shared.js";

export async function loginAsE2ETestUser(context) {
  // すべてのテストが最初にここを通るため、API呼び出しの429・5xxの再試行も、ここで入れる（examination#1389）
  await installApiRetry(context, { baseURL: process.env.E2E_BASE_URL });
  await loginWithCookies(context, {
    baseURL: process.env.E2E_BASE_URL,
    cookies: { refresh_token: process.env.E2E_REFRESH_TOKEN },
  });
}
