// E2EのAPI呼び出しの再試行（examination#1389）。
// E2Eは本番のAPIを叩くため、実行が重なると、Lambdaの同時実行の上限（10）を超えて、429・5xxが返ることがある。
// テストは画面を動かすだけで、APIを呼ぶのはアプリ（ブラウザ）のため、Playwrightの通信の横取りで再試行する。
// アプリのコードは変えない（利用者の動きは変わらない）。
//
// - 429は、処理される前の拒否のため、どのメソッドでも再試行する
// - 5xxは、書き込みが済んだ後の失敗かもしれないため、読み取り（GET・HEAD）だけ再試行する（本番のデータを二重に書かない）
// - 待ちは0.5秒・1秒・2秒（合計3.5秒）。Playwrightのexpectの既定の待ち（5秒）に収める
// - テストがpage.routeで差し替えた通信は、そちらが優先されるため、再試行しない
// - Service Workerが取った通信は、横取りできないため、再試行しない
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 500;
const API_GATEWAY_HOST = /\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/;
const installedContexts = new WeakSet();

// 対象は、HTTP API（API Gateway）と、サイトの/_で始まるAPI（checkAuth.jsが処理する）。ページや静的ファイルは対象外
export function isApiUrl(url, baseURL) {
  if (API_GATEWAY_HOST.test(url.hostname)) return true;
  return url.origin === new URL(baseURL).origin && url.pathname.startsWith("/_");
}

function shouldRetry(method, status) {
  if (status === 429) return true;
  return status >= 500 && (method === "GET" || method === "HEAD");
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function retryApiRoute(route, { sleep = defaultSleep, log = console.log } = {}) {
  const request = route.request();
  const method = request.method();
  try {
    let response = await route.fetch();
    for (let retry = 1; retry <= MAX_RETRIES && shouldRetry(method, response.status()); retry += 1) {
      // 拒否が起きた回数を、CIのログで数えられるようにする
      log(`E2EのAPI再試行 ${retry}/${MAX_RETRIES}: ${response.status()} ${method} ${new URL(request.url()).pathname}`);
      await sleep(BASE_DELAY_MS * 2 ** (retry - 1));
      response = await route.fetch();
    }
    await route.fulfill({ response });
  } catch (error) {
    // テストの終了と重なった場合と、通信自体の失敗。ここで例外を出すと、無関係なテストが失敗するため、通信の失敗にする。
    // ログは1行目だけにする（2行目以降には、認証の情報を含むリクエストヘッダーが出ることがある。CIのログは公開される）
    log(`E2EのAPI取得に失敗: ${method} ${error.message.split("\n")[0]}`);
    await route.abort("failed").catch(() => {});
  }
}

export async function installApiRetry(context, { baseURL, sleep } = {}) {
  if (installedContexts.has(context)) return;
  installedContexts.add(context);
  await context.route((url) => isApiUrl(url, baseURL), (route) => retryApiRoute(route, { sleep }));
}
