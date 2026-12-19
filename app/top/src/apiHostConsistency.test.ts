// バックエンドAPIのホスト名が、写しを持つ3か所でずれていないことを確かめる（examination#700）。
// スタックを作り直してURLが変わったとき、直し漏れは「該当ページだけが動かない」形で現れる。
// Service Worker（public/sw-config.js）とLambda@Edge（checkAuth.js）は、ビルド時の環境変数を使えず、
// apiBase.tsの既定値を直接参照できない。そのため、写しが一致していることを、このテストが見張る。
import { describe, expect, it } from "vitest";
import { API_BASE_URL, normalizeApiBaseUrl } from "./components/apiBase";
import swConfig from "../public/sw-config.js?raw";
import checkAuth from "../../../infra/site-stack/functions/checkAuth.js?raw";

const HOST_PATTERN = /[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com/;

describe("バックエンドAPIのホスト名の整合（examination#700）", () => {
  const baseHost = new URL(API_BASE_URL).hostname;

  it("apiBase.tsの既定値は、API Gatewayのホスト名である", () => {
    expect(baseHost).toMatch(HOST_PATTERN);
  });

  it("Service Workerの設定（sw-config.js）の apiHostnames に、同じホスト名がある", () => {
    const match = swConfig.match(/apiHostnames:\s*\[([^\]]*)\]/);
    expect(match, "sw-config.jsに apiHostnames が見つからない").not.toBeNull();
    expect(match?.[1]).toContain(`"${baseHost}"`);
  });

  it("上書き値の前後の空白と末尾スラッシュを取り除き、空なら既定値を使う", () => {
    expect(normalizeApiBaseUrl(" https://example.execute-api.us-east-1.amazonaws.com/ ")).toBe(
      "https://example.execute-api.us-east-1.amazonaws.com",
    );
    expect(normalizeApiBaseUrl("https://example.execute-api.us-east-1.amazonaws.com///")).toBe(
      "https://example.execute-api.us-east-1.amazonaws.com",
    );
    expect(normalizeApiBaseUrl(undefined)).toBe(API_BASE_URL);
    expect(normalizeApiBaseUrl("  ")).toBe(API_BASE_URL);
    expect(normalizeApiBaseUrl("///")).toBe(API_BASE_URL);
  });

  it("Lambda@Edge（checkAuth.js）の BOT_API_HOSTNAME が、同じホスト名である", () => {
    const match = checkAuth.match(/const BOT_API_HOSTNAME = "([^"]+)"/);
    expect(match, "checkAuth.jsに BOT_API_HOSTNAME が見つからない").not.toBeNull();
    expect(match?.[1]).toBe(baseHost);
  });
});
