// bot-stack（examination-bot-prod）のHTTP APIのベースURL（examination#700）。
// 各ページ・AppShell・renderAppが、ここから組み立てる（以前は、約20箇所に、URLを直書きしていた）。
// ビルド時の環境変数 VITE_API_BASE_URL で上書きできる。未指定なら、現在のスタックのURLを使う。
// スタックを作り直してURLが変わったときは、cd.ymlでスタックの出力から VITE_API_BASE_URL を渡すか、ここの既定値を更新する。
// app/配下の各アプリは、AppShell.tsx・UserMenu.tsxと同じく、src/components/へのsymlinkで共有する
export const API_BASE_URL: string = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "https://0yqos9utye.execute-api.us-east-1.amazonaws.com";
