import { describe, it, expect } from "vitest";
import { sanitizeRedirectPath } from "./redirectPath.js";

describe("sanitizeRedirectPath（ログイン後の戻り先の検証。examination#1285）", () => {
  it("同一オリジンの相対パスは、そのまま返す", () => {
    expect(sanitizeRedirectPath("/")).toBe("/");
    expect(sanitizeRedirectPath("/app/top/")).toBe("/app/top/");
    expect(sanitizeRedirectPath("/school-list/?a=1#x")).toBe("/school-list/?a=1#x");
  });

  it("空・未指定は、トップ（/）に戻す", () => {
    expect(sanitizeRedirectPath("")).toBe("/");
    expect(sanitizeRedirectPath(undefined)).toBe("/");
    expect(sanitizeRedirectPath(null)).toBe("/");
  });

  it("絶対URL・スキーム付きは、拒否する（オープンリダイレクト対策）", () => {
    expect(sanitizeRedirectPath("https://evil.example/")).toBe("/");
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeRedirectPath("evil.example/path")).toBe("/");
  });

  it("プロトコル相対URL（//）は、拒否する", () => {
    expect(sanitizeRedirectPath("//evil.example/")).toBe("/");
  });

  it("バックスラッシュを含むものは、拒否する（ブラウザが/として扱うため）", () => {
    expect(sanitizeRedirectPath("/\\evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/a\\b")).toBe("/");
  });

  it("制御文字（タブ・改行・NUL・DEL）を含むものは、拒否する", () => {
    expect(sanitizeRedirectPath("/\t/evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/a\nb")).toBe("/");
    expect(sanitizeRedirectPath("/a\u0000b")).toBe("/");
    expect(sanitizeRedirectPath("/a\u007fb")).toBe("/");
  });
});
