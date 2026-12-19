import { describe, it, expect, vi } from "vitest";
import { createLoginFlow, forbiddenResponse } from "./loginFlow.js";

const config = { clientId: "cid" };
const b64 = (obj) => Buffer.from(JSON.stringify(obj), "utf-8").toString("base64");

function make({ consume = true, exchange, verify } = {}) {
  const csrfNonce = { issueCsrfNonce: vi.fn().mockResolvedValue("N1"), consumeCsrfNonce: vi.fn().mockResolvedValue(consume) };
  const cognitoTokens = {
    exchangeAuthorizationCode: exchange ?? vi.fn().mockResolvedValue({ id_token: "IDT" }),
    verifyIdToken: verify ?? vi.fn().mockResolvedValue({ email: "a@example.com" }),
  };
  const logger = { error: vi.fn() };
  return { flow: createLoginFlow({ csrfNonce, cognitoTokens, config, logger }), csrfNonce, cognitoTokens, logger };
}
const callback = (flow, querystring) => flow.authenticateCallback({ querystring, domainName: "d.example", cognitoDomainHost: "auth.example" });

describe("loginFlow（ログインのリダイレクトとコールバックの検証。examination#1285）", () => {
  it("forbiddenResponse: 403と日本語の本文", () => {
    const res = forbiddenResponse();
    expect(res.status).toBe("403");
    expect(res.body).toBe("アクセスが許可されていません");
  });

  describe("buildLoginRedirect", () => {
    it("nonceを発行し、元のパスとnonceをstateに載せて、Hosted UIへ302で飛ばす", async () => {
      const { flow, csrfNonce } = make();
      const res = await flow.buildLoginRedirect("/school-list/", "d.example", "auth.example", ["x=1"]);
      expect(csrfNonce.issueCsrfNonce).toHaveBeenCalledOnce();
      expect(res.status).toBe("302");
      const url = new URL(res.headers.location[0].value);
      expect(url.origin + url.pathname).toBe("https://auth.example/oauth2/authorize");
      expect(url.searchParams.get("client_id")).toBe("cid");
      expect(url.searchParams.get("response_type")).toBe("code");
      expect(url.searchParams.get("scope")).toBe("openid email profile");
      expect(url.searchParams.get("redirect_uri")).toBe("https://d.example/_callback");
      expect(JSON.parse(Buffer.from(url.searchParams.get("state"), "base64").toString("utf-8"))).toEqual({ uri: "/school-list/", nonce: "N1" });
      expect(res.headers["set-cookie"][0].value).toBe("x=1");
    });
  });

  describe("authenticateCallback", () => {
    it("codeまたはstateが無ければ、400（missing code or state）", async () => {
      const { flow } = make();
      expect((await callback(flow, "state=x")).response.body).toBe("missing code or state");
      expect((await callback(flow, "code=x")).response.status).toBe("400");
    });

    it("stateが壊れていれば、400（invalid state）。nonceは消費しない", async () => {
      const { flow, csrfNonce } = make();
      const res = await callback(flow, `code=c&state=${encodeURIComponent("!!!not-json")}`);
      expect(res.response.status).toBe("400");
      expect(res.response.body).toBe("invalid state");
      expect(csrfNonce.consumeCsrfNonce).not.toHaveBeenCalled();
    });

    it("nonceが無効（使用済み・期限切れ）なら、400。コードの交換には進まない", async () => {
      const { flow, cognitoTokens } = make({ consume: false });
      const res = await callback(flow, `code=c&state=${encodeURIComponent(b64({ uri: "/", nonce: "N1" }))}`);
      expect(res.response.body).toBe("invalid state");
      expect(cognitoTokens.exchangeAuthorizationCode).not.toHaveBeenCalled();
    });

    it("コードの交換に失敗したら、502（authentication failed）と記録", async () => {
      const { flow, logger } = make({ exchange: vi.fn().mockRejectedValue(new Error("down")) });
      const res = await callback(flow, `code=c&state=${encodeURIComponent(b64({ uri: "/", nonce: "N1" }))}`);
      expect(res.response.status).toBe("502");
      expect(res.response.body).toBe("authentication failed");
      expect(logger.error).toHaveBeenCalled();
    });

    it("id_tokenの検証に失敗したら、403", async () => {
      const { flow } = make({ verify: vi.fn().mockRejectedValue(new Error("bad sig")) });
      const res = await callback(flow, `code=c&state=${encodeURIComponent(b64({ uri: "/", nonce: "N1" }))}`);
      expect(res.response.status).toBe("403");
    });

    it("成功したら、payload・tokens・元のパスを返す", async () => {
      const { flow, cognitoTokens } = make();
      const res = await callback(flow, `code=c&state=${encodeURIComponent(b64({ uri: "/mock/", nonce: "N1" }))}`);
      expect(res).toEqual({ payload: { email: "a@example.com" }, tokens: { id_token: "IDT" }, originalUri: "/mock/" });
      expect(cognitoTokens.exchangeAuthorizationCode).toHaveBeenCalledWith("c", "https://d.example/_callback", "auth.example");
    });

    it("stateにuriが無ければ、元のパスは/", async () => {
      const { flow } = make();
      const res = await callback(flow, `code=c&state=${encodeURIComponent(b64({ nonce: "N1" }))}`);
      expect(res.originalUri).toBe("/");
    });
  });
});
