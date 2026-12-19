import { describe, it, expect, vi } from "vitest";
import { EventEmitter } from "node:events";
import { createCognitoTokens } from "./cognitoTokens.js";

const config = { region: "us-east-1", userPoolId: "us-east-1_pool", clientId: "cid", clientSecret: "secret" };

// https.requestの代わり。応答の状態コードと、チャンクの列を指定する
function fakeHttps({ statusCode = 200, chunks = [Buffer.from("{}")], error } = {}) {
  const calls = [];
  const https = {
    request: vi.fn((options, onResponse) => {
      const req = new EventEmitter();
      req.end = (body) => {
        calls.push({ options, body });
        if (error) {
          req.emit("error", error);
          return;
        }
        const res = new EventEmitter();
        res.statusCode = statusCode;
        onResponse(res);
        for (const chunk of chunks) res.emit("data", chunk);
        res.emit("end");
      };
      return req;
    }),
  };
  return { https, calls };
}

const makeJose = () => ({ createRemoteJWKSet: vi.fn(() => "JWKS"), jwtVerify: vi.fn() });

describe("createCognitoTokens（Cognitoのトークン処理。examination#1285）", () => {
  describe("verifyIdToken", () => {
    it("署名・issuer・audienceを指定して検証し、payloadを返す", async () => {
      const jose = makeJose();
      jose.jwtVerify.mockResolvedValue({ payload: { email: "a@example.com" } });
      const { verifyIdToken } = createCognitoTokens({ jose, config });
      await expect(verifyIdToken("tok")).resolves.toEqual({ email: "a@example.com" });
      expect(jose.jwtVerify).toHaveBeenCalledWith("tok", "JWKS", {
        issuer: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_pool",
        audience: "cid",
      });
    });

    it("JWKSは、一度だけ作って再利用する（Lambda@Edgeの外部通信を減らす）", async () => {
      const jose = makeJose();
      jose.jwtVerify.mockResolvedValue({ payload: {} });
      const { verifyIdToken } = createCognitoTokens({ jose, config });
      await verifyIdToken("a");
      await verifyIdToken("b");
      expect(jose.createRemoteJWKSet).toHaveBeenCalledTimes(1);
      expect(String(jose.createRemoteJWKSet.mock.calls[0][0])).toBe(
        "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_pool/.well-known/jwks.json",
      );
    });

    it("検証に失敗したら、jwtVerifyのエラーをそのまま投げる", async () => {
      const jose = makeJose();
      jose.jwtVerify.mockRejectedValue(new Error("expired"));
      const { verifyIdToken } = createCognitoTokens({ jose, config });
      await expect(verifyIdToken("tok")).rejects.toThrow("expired");
    });
  });

  describe("トークンの交換", () => {
    it("認可コードの交換: Basic認証で、authorization_codeのフォームをPOSTする", async () => {
      const { https, calls } = fakeHttps({ chunks: [Buffer.from('{"id_token":"x"}')] });
      const { exchangeAuthorizationCode } = createCognitoTokens({ jose: makeJose(), config, https });
      await expect(exchangeAuthorizationCode("CODE", "https://d.example/_callback", "auth.example")).resolves.toEqual({ id_token: "x" });
      const { options, body } = calls[0];
      expect(options.hostname).toBe("auth.example");
      expect(options.path).toBe("/oauth2/token");
      expect(options.method).toBe("POST");
      expect(options.headers.Authorization).toBe(`Basic ${Buffer.from("cid:secret").toString("base64")}`);
      expect(options.headers["Content-Length"]).toBe(Buffer.byteLength(body));
      const form = new URLSearchParams(body);
      expect(form.get("grant_type")).toBe("authorization_code");
      expect(form.get("code")).toBe("CODE");
      expect(form.get("redirect_uri")).toBe("https://d.example/_callback");
      expect(form.get("client_id")).toBe("cid");
    });

    it("refresh tokenの交換: refresh_tokenのフォームをPOSTする", async () => {
      const { https, calls } = fakeHttps({ chunks: [Buffer.from('{"id_token":"y"}')] });
      const { exchangeRefreshToken } = createCognitoTokens({ jose: makeJose(), config, https });
      await expect(exchangeRefreshToken("RT", "auth.example")).resolves.toEqual({ id_token: "y" });
      const form = new URLSearchParams(calls[0].body);
      expect(form.get("grant_type")).toBe("refresh_token");
      expect(form.get("refresh_token")).toBe("RT");
    });

    it("2xx以外は、状態コードと本文つきのErrorを投げる", async () => {
      const { https } = fakeHttps({ statusCode: 400, chunks: [Buffer.from('{"error":"invalid_grant"}')] });
      const { exchangeRefreshToken } = createCognitoTokens({ jose: makeJose(), config, https });
      await expect(exchangeRefreshToken("RT", "auth.example")).rejects.toThrow('token endpoint returned 400: {"error":"invalid_grant"}');
    });

    it("2xxでもJSONでなければ、本文つきのErrorを投げる", async () => {
      const { https } = fakeHttps({ chunks: [Buffer.from("<html>")] });
      const { exchangeRefreshToken } = createCognitoTokens({ jose: makeJose(), config, https });
      await expect(exchangeRefreshToken("RT", "auth.example")).rejects.toThrow("token endpoint returned invalid JSON: <html>");
    });

    it("通信エラーは、そのまま投げる", async () => {
      const { https } = fakeHttps({ error: new Error("ECONNRESET") });
      const { exchangeRefreshToken } = createCognitoTokens({ jose: makeJose(), config, https });
      await expect(exchangeRefreshToken("RT", "auth.example")).rejects.toThrow("ECONNRESET");
    });

    it("マルチバイト文字がチャンクの途中で切れても、完了後に一度だけデコードして壊さない", async () => {
      const whole = Buffer.from('{"name":"日本語"}', "utf-8");
      const cut = whole.indexOf(Buffer.from("日")) + 1; // 「日」の3バイトの途中で切る
      const { https } = fakeHttps({ chunks: [whole.subarray(0, cut), whole.subarray(cut)] });
      const { exchangeRefreshToken } = createCognitoTokens({ jose: makeJose(), config, https });
      await expect(exchangeRefreshToken("RT", "auth.example")).resolves.toEqual({ name: "日本語" });
    });
  });
});
