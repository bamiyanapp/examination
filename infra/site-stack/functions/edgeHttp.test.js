import { describe, it, expect } from "vitest";
import { parseCookies, cookieString, redirectResponse, jsonResponse, normalizeUri, parseJsonBody } from "./edgeHttp.js";

describe("edgeHttp（Lambda@EdgeのHTTP補助。examination#1285）", () => {
  describe("parseCookies", () => {
    it("複数のCookieヘッダー・複数のペアを解析する", () => {
      const headers = { cookie: [{ value: "a=1; b=2" }, { value: "c=3" }] };
      expect(parseCookies(headers)).toEqual({ a: "1", b: "2", c: "3" });
    });
    it("Cookieが無い・不正なペア・空のキーは、無視する", () => {
      expect(parseCookies({})).toEqual({});
      expect(parseCookies({ cookie: [{ value: "novalue; =x; ok=1" }] })).toEqual({ ok: "1" });
    });
    it("値に=を含むとき、最初の=で分ける", () => {
      expect(parseCookies({ cookie: [{ value: "t=a=b=c" }] })).toEqual({ t: "a=b=c" });
    });
  });

  it("cookieString: Secure・HttpOnly・SameSite=Laxを付ける（認証の安全性）", () => {
    expect(cookieString("id_token", "xyz", 3600)).toBe("id_token=xyz; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=3600");
  });

  describe("redirectResponse", () => {
    it("302とLocationを返す。Set-Cookieが無ければ、ヘッダーに含めない", () => {
      const res = redirectResponse("/login");
      expect(res.status).toBe("302");
      expect(res.headers.location[0].value).toBe("/login");
      expect(res.headers["set-cookie"]).toBeUndefined();
    });
    it("Set-Cookieを、複数指定できる", () => {
      const res = redirectResponse("/", ["a=1", "b=2"]);
      expect(res.headers["set-cookie"].map((h) => h.value)).toEqual(["a=1", "b=2"]);
    });
  });

  it("jsonResponse: ステータスを文字列にし、JSONの本文とcontent-typeを付ける", () => {
    const res = jsonResponse(403, "Forbidden", { error: "x" });
    expect(res.status).toBe("403");
    expect(res.statusDescription).toBe("Forbidden");
    expect(res.headers["content-type"][0].value).toContain("application/json");
    expect(JSON.parse(res.body)).toEqual({ error: "x" });
  });

  describe("normalizeUri", () => {
    it("末尾が/ならindex.htmlを補う", () => expect(normalizeUri("/app/")).toBe("/app/index.html"));
    it("拡張子が無ければ/index.htmlを補う", () => expect(normalizeUri("/app")).toBe("/app/index.html"));
    it("拡張子があれば、そのまま", () => expect(normalizeUri("/a/b.js")).toBe("/a/b.js"));
  });

  describe("parseJsonBody", () => {
    it("本文が無ければnull", () => {
      expect(parseJsonBody({})).toBeNull();
      expect(parseJsonBody({ body: {} })).toBeNull();
    });
    it("平文のJSONを解析する", () => {
      expect(parseJsonBody({ body: { data: '{"a":1}' } })).toEqual({ a: 1 });
    });
    it("base64のJSONを、UTF-8で解析する", () => {
      const data = Buffer.from(JSON.stringify({ name: "日本語" }), "utf-8").toString("base64");
      expect(parseJsonBody({ body: { encoding: "base64", data } })).toEqual({ name: "日本語" });
    });
    it("壊れたJSONはnull（例外を投げない）", () => {
      expect(parseJsonBody({ body: { data: "{bad" } })).toBeNull();
    });
  });
});
