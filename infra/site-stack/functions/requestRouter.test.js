import { describe, it, expect, vi, beforeEach } from "vitest";
import { createRequire } from "node:module";

const requireFromHere = createRequire(import.meta.url);
const { createRequestRouter } = requireFromHere("./requestRouter.js");

// examination#708: checkAuth.jsから抽出したルーティングの直接テスト。
// 依存を差し替え、パスごとの振り分けとログイン・コールバック・
// トークン更新・LINE自動ログインの流れを固定する。
describe("createRequestRouter (examination#708)", () => {
  let deps;
  let handler;

  const cfEvent = ({ uri, method = "GET", querystring = "", headers = {} }) => ({
    Records: [{
      cf: {
        request: {
          uri,
          method,
          querystring,
          headers: { host: [{ key: "Host", value: "example.com" }], ...headers },
        },
      },
    }],
  });

  beforeEach(() => {
    deps = {
      config: { cognitoDomain: "https://auth.example.com", clientId: "client-1" },
      parseCookies: vi.fn(() => ({})),
      cookieString: vi.fn((name, value, maxAge) => `${name}=${value}; Max-Age=${maxAge}`),
      redirectResponse: vi.fn((url, cookies) => ({ status: "302", url, cookies })),
      normalizeUri: vi.fn((uri) => (uri.endsWith("/") ? `${uri}index.html` : uri)),
      sanitizeRedirectPath: vi.fn((path) => path || "/"),
      buildLoginRedirect: vi.fn(async (destination, domain, cognitoHost, cookies) => ({
        status: "302",
        headers: { location: [{ key: "Location", value: `https://${cognitoHost}/login?redirect=${destination}` }] },
        cookies,
      })),
      authenticateCallback: vi.fn(),
      resolveLinePayload: vi.fn(async (payload) => payload),
      lineUnlinkedResponse: vi.fn(() => ({ status: "403", body: "line-unlinked" })),
      isAllowedEmail: vi.fn(async () => true),
      isFamilyCreatePath: vi.fn((uri) => uri.startsWith("/family-create")),
      verifyIdTokenFromCookie: vi.fn(async () => null),
      cognitoTokens: {
        exchangeRefreshToken: vi.fn(),
        verifyIdToken: vi.fn(),
      },
      handleMeApi: vi.fn(async () => ({ status: "200", body: "me" })),
      handleAdminEmailsApi: vi.fn(async () => ({ status: "200", body: "admin" })),
      handleLinkLineApi: vi.fn(async () => ({ status: "200", body: "link-line" })),
      handleFamiliesApi: vi.fn(async () => ({ status: "200", body: "families" })),
      handleVoiceTokenApi: vi.fn(async () => ({ status: "200", body: "voice" })),
    };
    handler = createRequestRouter(deps).handler;
  });

  it("/_logoutはCookieを失効させてCognitoログアウトへ向ける", async () => {
    const result = await handler(cfEvent({ uri: "/_logout" }));
    expect(result.url).toContain("https://auth.example.com/logout?");
    expect(result.url).toContain("client_id=client-1");
    expect(result.cookies).toEqual([
      "id_token=; Max-Age=0",
      "refresh_token=; Max-Age=0",
    ]);
  });

  it("/_logout-completeはGoogleセッション終了の中継HTMLを返す", async () => {
    const result = await handler(cfEvent({ uri: "/_logout-complete" }));
    expect(result.status).toBe("200");
    expect(result.body).toContain("accounts.google.com/Logout");
  });

  it("APIパスは対応するハンドラへ振り分ける", async () => {
    await expect(handler(cfEvent({ uri: "/_me" }))).resolves.toMatchObject({ body: "me" });
    await expect(handler(cfEvent({ uri: "/_admin/emails" }))).resolves.toMatchObject({ body: "admin" });
    await expect(handler(cfEvent({ uri: "/_link-line" }))).resolves.toMatchObject({ body: "link-line" });
    await expect(handler(cfEvent({ uri: "/_families" }))).resolves.toMatchObject({ body: "families" });
    await expect(handler(cfEvent({ uri: "/_voice-token" }))).resolves.toMatchObject({ body: "voice" });
  });

  it("/_loginはredirect先を検証してログインへ向ける", async () => {
    const result = await handler(cfEvent({ uri: "/_login", querystring: "redirect=/top/" }));
    expect(deps.sanitizeRedirectPath).toHaveBeenCalledWith("/top/");
    expect(deps.buildLoginRedirect).toHaveBeenCalledWith("/top/", "example.com", "auth.example.com");
    expect(result.status).toBe("302");
  });

  it("/_callbackは許可済みユーザーを元のURIへ、Cookie付きで戻す", async () => {
    deps.authenticateCallback.mockResolvedValue({
      tokens: { id_token: "id-1", refresh_token: "refresh-1", expires_in: 3600 },
      originalUri: "/top/",
      payload: { email: "family@example.com" },
    });
    const result = await handler(cfEvent({ uri: "/_callback", querystring: "code=x" }));
    expect(result.url).toBe("https://example.com/top/");
    expect(result.cookies).toEqual([
      "id_token=id-1; Max-Age=3600",
      "refresh_token=refresh-1; Max-Age=2592000",
    ]);
  });

  it("/_callbackで未登録ユーザーは家族新規作成へ案内する", async () => {
    deps.authenticateCallback.mockResolvedValue({
      tokens: { id_token: "id-1", refresh_token: "refresh-1", expires_in: 3600 },
      originalUri: "/top/",
      payload: { email: "new@example.com" },
    });
    deps.isAllowedEmail.mockResolvedValue(false);
    const result = await handler(cfEvent({ uri: "/_callback", querystring: "code=x" }));
    expect(result.url).toBe("https://example.com/family-create/");
  });

  it("認証済みで許可済みの通常リクエストはURIを正規化して通過させる", async () => {
    deps.verifyIdTokenFromCookie.mockResolvedValue({ email: "family@example.com" });
    const event = cfEvent({ uri: "/top/" });
    const result = await handler(event);
    expect(result.uri).toBe("/top/index.html");
  });

  it("未認証の通常リクエストは静的コンテンツとして通過させる", async () => {
    const event = cfEvent({ uri: "/top/" });
    const result = await handler(event);
    expect(result.uri).toBe("/top/index.html");
  });

  it("refresh_tokenが有効ならid_tokenを再発行して同じURIへ戻す", async () => {
    deps.parseCookies.mockReturnValue({ refresh_token: "refresh-1" });
    deps.cognitoTokens.exchangeRefreshToken.mockResolvedValue({ id_token: "id-2", expires_in: 3600 });
    deps.cognitoTokens.verifyIdToken.mockResolvedValue({ email: "family@example.com" });
    const result = await handler(cfEvent({ uri: "/top/", querystring: "a=1" }));
    expect(result.url).toBe("https://example.com/top/?a=1");
    expect(result.cookies).toEqual(["id_token=id-2; Max-Age=3600"]);
  });

  it("LINEアプリ内ブラウザの未認証トップはLINEログインへ1回だけ向ける", async () => {
    const result = await handler(cfEvent({
      uri: "/",
      headers: { "user-agent": [{ key: "User-Agent", value: "Mozilla/5.0 Line/14.0" }] },
    }));
    expect(result.headers.location[0].value).toContain("&identity_provider=LINE");
    expect(deps.buildLoginRedirect).toHaveBeenCalledWith(
      "/", "example.com", "auth.example.com", ["line_auto=1; Max-Age=300"]);
  });
});
