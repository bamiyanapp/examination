"use strict";

// examination#708: checkAuth.jsから抽出した、CloudFrontリクエストの
// ルーティング本体。認証・各APIの実体は依存として注入され、この
// モジュールはパスごとの振り分けと、ログイン・コールバック・
// トークン更新・LINE自動ログインの流れだけを持つ。
// 振る舞いは抽出前と同一である。

function createRequestRouter({
  config,
  parseCookies,
  cookieString,
  redirectResponse,
  normalizeUri,
  sanitizeRedirectPath,
  buildLoginRedirect,
  authenticateCallback,
  resolveLinePayload,
  lineUnlinkedResponse,
  isAllowedEmail,
  isFamilyCreatePath,
  verifyIdTokenFromCookie,
  cognitoTokens,
  handleMeApi,
  handleAdminEmailsApi,
  handleLinkLineApi,
  handleFamiliesApi,
  handleVoiceTokenApi,
}) {
  const LINE_AUTO_COOKIE = "line_auto";
  const LINE_AUTO_COOKIE_SECONDS = 300;

  // LINEアプリ内ブラウザのUser-Agentには「Line/」が含まれる。トップページ（/・/index.html）への
  // GETだけを対象にする（静的ファイルやAPIへの副次リクエストでは、リダイレクトしない）
  function shouldAutoLineLogin(request, cookies) {
    if (request.method !== "GET" || cookies[LINE_AUTO_COOKIE]) return false;
    if (request.uri !== "/" && request.uri !== "/index.html") return false;
    const userAgent = (request.headers["user-agent"] || [{}])[0].value || "";
    return /\sLine\//.test(userAgent);
  }

  // 既存ロジックのテスト未整備のため、lint導入時点（examination#402）では
  // 挙動を変えるリファクタリングは見送る
  // eslint-disable-next-line complexity, sonarjs/cognitive-complexity
  const handler = async (event) => {
    const request = event.Records[0].cf.request;
    const domainName = request.headers.host[0].value;
    const cognitoDomainHost = config.cognitoDomain.replace(/^https?:\/\//, "");

    // サインアウト: 自前のCookieを失効させた上でCognito自体のセッションも切る。
    // CognitoのHosted UIログアウトは配下のGoogleセッションまでは終了させないため
    // （examination#271）、logout_uriを直接トップページにはせず、Googleセッションも
    // 終了させる中継ページ（/_logout-complete）へ向ける
    if (request.uri === "/_logout") {
      const logoutUrl =
        `https://${cognitoDomainHost}/logout?` +
        new URLSearchParams({
          client_id: config.clientId,
          logout_uri: `https://${domainName}/_logout-complete`,
        }).toString();
      return redirectResponse(logoutUrl, [cookieString("id_token", "", 0), cookieString("refresh_token", "", 0)]);
    }

    // ログアウトの中継ページ（examination#271）。CognitoのHosted UIログアウトは
    // 配下のGoogleセッションまでは終了させないため、このまま次にログインすると
    // Googleが自身のセッションを検知して確認画面無しに同じアカウントで再ログイン
    // させてしまう。非表示の<img>でGoogleの/Logoutエンドポイントへリクエストを
    // 送る（いわゆる「ログアウトピクセル」パターン）ことで、レスポンスの内容に
    // 依存せずCookie失効という副作用のみを利用してGoogleセッションも終了させた上で
    // トップページへ戻る。この中継先URLはauth-stackのLogoutURLsに登録済みである
    // 必要がある
    if (request.uri === "/_logout-complete") {
      return {
        status: "200",
        statusDescription: "OK",
        headers: { "content-type": [{ key: "Content-Type", value: "text/html; charset=utf-8" }] },
        body: [
          "<!doctype html>",
          '<html lang="ja"><head><meta charset="utf-8"><title>ログアウト中...</title></head>',
          "<body>",
          "<p>ログアウトしています...</p>",
          '<img src="https://accounts.google.com/Logout" alt="" style="display:none" ' +
            "onload=\"location.href='/'\" onerror=\"location.href='/'\">",
          "<script>setTimeout(function () { location.href = '/'; }, 2000);</script>",
          "</body></html>",
        ].join("\n"),
      };
    }

    // ログイン中のユーザー情報API（examination#150）
    if (request.uri === "/_me") {
      return handleMeApi(request);
    }

    // 許可メールアドレスの管理API
    if (request.uri === "/_admin/emails") {
      return handleAdminEmailsApi(request);
    }

    // LINE bot連携用ワンタイムコード発行API
    if (request.uri === "/_link-line") {
      return handleLinkLineApi(request);
    }

    // 家族の新規作成API（公開登録制、examination#242・#258）
    if (request.uri === "/_families") {
      return handleFamiliesApi(request);
    }

    // 音声対話ページ用の短期トークン発行API
    if (request.uri === "/_voice-token") {
      return handleVoiceTokenApi(request);
    }

    // ログインの明示的な入口（examination#437）。サイトワイドの認証ゲートを廃止した
    // ため、未認証ユーザーは自動的にはログイン画面へ誘導されなくなった。各アプリの
    // UserMenu等から遷移させるための専用パスとしてここで用意する。?redirectでログイン
    // 後の戻り先を指定できる（同一オリジンの相対パスのみ許可）
    if (request.uri === "/_login") {
      const params = new URLSearchParams(request.querystring);
      const destinationUri = sanitizeRedirectPath(params.get("redirect"));
      return buildLoginRedirect(destinationUri, domainName, cognitoDomainHost);
    }

    // Cognito Hosted UIからのコールバック: 認可コードをトークンに交換してCookieへ保存する
    if (request.uri === "/_callback") {
      // stateの検証（CSRF対策のnonce）・コードの交換・id_tokenの検証は、共有モジュールで行う
      // （dev-standards#1378、shared/lambda/loginFlow.js）。失敗時は、400・502・403の応答を返す
      const callback = await authenticateCallback({
        querystring: request.querystring,
        domainName,
        cognitoDomainHost,
      });
      if (callback.response) return callback.response;
      const { tokens, originalUri } = callback;
      // LINEログイン（examination#872）: 連携済みのメールを補う。未連携なら、Cookieを発行せず、案内を返す
      const payload = await resolveLinePayload(callback.payload);
      if (payload.lineUnlinked) return lineUnlinkedResponse();
      // 家族新規作成ユーザー（examination#242・#258）は、ログイン直後の時点では
      // まだisAllowedEmailを満たさない。公開登録制のため、この場合に403で
      // 行き止まりにするのではなく、家族新規作成ページへ案内する（examination#264。
      // 未登録ユーザーは/family-create/というURLをそもそも知らないため、元々
      // 別のページへ向かおうとしていた場合もそちらへは通さない）
      const destinationUri =
        (await isAllowedEmail(payload.email)) || isFamilyCreatePath(originalUri) ? originalUri : "/family-create/";

      return redirectResponse(`https://${domainName}${destinationUri}`, [
        cookieString("id_token", tokens.id_token, tokens.expires_in),
        cookieString("refresh_token", tokens.refresh_token, 60 * 60 * 24 * 30),
      ]);
    }

    // 通常のリクエスト: id_tokenの署名・有効期限・audience/issuerを検証し、
    // emailクレームがallowlistに含まれるかも確認する
    const payload = await verifyIdTokenFromCookie(request);
    if (payload) {
      // allowlist外の場合はログイン画面へリダイレクトしない（Googleで
      // 再ログインしても同じemailが返り無限ループになるため）
      if (await isAllowedEmail(payload.email)) {
        request.uri = normalizeUri(request.uri);
        return request;
      }
      // 家族新規作成ページ（examination#242・#258）は、まだどの家族にも属さない
      // ユーザーがログイン直後にアクセスする入口のため、isAllowedEmailの
      // 対象外として個別に許可する
      if (isFamilyCreatePath(request.uri)) {
        request.uri = normalizeUri(request.uri);
        return request;
      }
      // 公開登録制（examination#258）のため、未登録ユーザーを403で行き止まりに
      // せず家族新規作成ページへ誘導する（examination#264。/family-create/という
      // URLを新規ユーザーが事前に知っている前提は成り立たない）
      return redirectResponse(`https://${domainName}/family-create/`, []);
    }

    // id_tokenが失効・無効でもrefresh_tokenが有効なら裏側で再発行し、Googleへの
    // 完全な再ログイン（アカウント選択・同意画面）を経ずにセッションを継続する
    // （examination#150）。同じURIへリダイレクトするだけの1往復で完了する
    const cookies = parseCookies(request.headers);
    if (cookies.refresh_token) {
      try {
        const tokens = await cognitoTokens.exchangeRefreshToken(cookies.refresh_token, cognitoDomainHost);
        const refreshedPayload = await resolveLinePayload(await cognitoTokens.verifyIdToken(tokens.id_token));
        // 連携が解除されたLINEログインは、更新しない（未認証として、下へ進む）
        if (refreshedPayload.lineUnlinked) throw new Error("LINE account is no longer linked");
        // 未登録ユーザーは家族新規作成ページへ誘導する（examination#258・#264、
        // 上記/_callback・通常リクエストの2箇所と同じ方針）
        const isAllowed = await isAllowedEmail(refreshedPayload.email);
        const originalUrl = `https://${domainName}${request.uri}` + (request.querystring ? `?${request.querystring}` : "");
        const destinationUrl =
          isAllowed || isFamilyCreatePath(request.uri) ? originalUrl : `https://${domainName}/family-create/`;
        return redirectResponse(destinationUrl, [cookieString("id_token", tokens.id_token, tokens.expires_in)]);
      } catch (error) {
        console.warn("refresh_token exchange failed", error.message);
        // refresh_token自体が失効・無効な場合、以前はログイン画面へフォールスルーして
        // いたが、examination#437でサイトワイドゲートを廃止したため、ここでの失敗は
        // 静的コンテンツの通過のみに影響する（下記へフォールスルーする）。失効した
        // Cookie自体はここでは失効させない（この後のパスはレスポンスを合成せず
        // requestをそのまま通過させるためSet-Cookieできない。無効なrefresh_tokenの
        // 再試行が以降のリクエストでも続くだけで実害は無い）
      }
    }

    // examination#437: サイトワイドの認証ゲートを廃止し、dev-standards統一標準
    // （フロントエンド公開＋API単位認証、docs/standard-tech-stack.md「2. ログイン」）
    // へ移行する。未認証でも静的コンテンツ（ページ本体・JS/CSS等のビルド成果物）は
    // そのまま通過させる。家族固有データを返す各API（/_me・/_admin/emails等は
    // このファイル内で、bot-stackの各APIはapiAuth.jsのverifyBearerEmailで）は
    // いずれもリクエスト単位で個別に認証しており、この変更によるデータ漏洩は無い
    // （tasks/plan.md「examination#437」参照）。ログインへの導線は各アプリの
    // UserMenu等から/_loginへのリンクとして提供する
    // examination#901（LINEミニアプリ）: LINEアプリ内ブラウザで、ページを開いた未認証のユーザーは、
    // Googleログインが拒否されがちなため、LINEのログインへ直接進める。短命のCookie（line_auto）で、
    // 1回だけ試す（Cookieが使えない環境でのリダイレクトの繰り返しを防ぐ）
    if (shouldAutoLineLogin(request, cookies)) {
      const response = await buildLoginRedirect("/", domainName, cognitoDomainHost, [
        cookieString(LINE_AUTO_COOKIE, "1", LINE_AUTO_COOKIE_SECONDS),
      ]);
      const location = response.headers.location[0];
      location.value += "&identity_provider=LINE";
      return response;
    }

    request.uri = normalizeUri(request.uri);
    return request;
  };

  return { handler, shouldAutoLineLogin };
}

module.exports = { createRequestRouter };
