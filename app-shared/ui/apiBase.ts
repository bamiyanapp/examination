// bot-stack（examination-bot-prod）のHTTP APIのベースURL（examination#700）。
// 各ページ・AppShell・renderAppが、ここから組み立てる（以前は、約20箇所に、URLを直書きしていた）。
// ビルド時の環境変数 VITE_API_BASE_URL で上書きできる。未指定なら、現在のスタックのURLを使う。
// スタックを作り直してURLが変わったときは、cd.ymlでスタックの出力から VITE_API_BASE_URL を渡すか、ここの既定値を更新する。
// app/配下の各アプリは、AppShell.tsx・UserMenu.tsxと同じく、src/components/へのsymlinkで共有する
const DEFAULT_API_BASE_URL = "https://0yqos9utye.execute-api.us-east-1.amazonaws.com";

// 呼び出し側は `${API_BASE_URL}/schools` のようにパスを直接つなぐため、
// 上書き値の前後の空白と末尾のスラッシュを取り除く。スタック出力や
// 環境変数の設定で末尾にスラッシュが付くと、URLが `//schools` になり
// 全ページのAPI呼び出しが壊れる。空白だけ・スラッシュだけの値は未指定として扱う。
export function normalizeApiBaseUrl(value: string | undefined): string {
  const normalized = value?.trim().replace(/\/+$/, "");
  return normalized || DEFAULT_API_BASE_URL;
}

export const API_BASE_URL: string = normalizeApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL as string | undefined,
);
