import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { guideFor, GENERIC_GUIDE } = require("./opsAlertGuide");
const { createHandler, formatAlarmMessage } = require("./opsAlertCore");

// サイレント障害検知（examination#652）の通知側。アラーム名から、原因・影響・対応の
// 日本語案内を選ぶ部分と、SNSイベントをLINE通知へつなぐ部分の回帰テスト。
describe("guideFor", () => {
  it("httpapi-5xxは、同時実行上限（#1099）に触れる専用の案内を返す", () => {
    const guide = guideFor("examination-bot-prod-httpapi-5xx");
    expect(guide.title).toContain("5xx");
    expect(guide.cause).toContain("#1099");
    expect(guide.action).toContain("#1094");
  });

  it("site-stackのcloudfront-5xxは、checkAuth（ログイン判定）の落ちを疑う専用の案内を返す（#652）", () => {
    const guide = guideFor("examination-site-prod-cloudfront-5xx");
    expect(guide.title).toContain("サイトの配信");
    expect(guide.cause).toContain("checkAuth");
    expect(guide.action).toContain("#652");
  });

  it("関数名つきの-errorsは、機能の呼び名で案内する", () => {
    const guide = guideFor("examination-bot-prod-voiceChat-errors");
    expect(guide.title).toContain("音声で面接練習");
    expect(guide.cause).toContain("voiceChat");
  });

  it("未知の関数名は、関数名そのままで案内する", () => {
    const guide = guideFor("examination-bot-prod-unknownFn-errors");
    expect(guide.title).toContain("unknownFn");
  });

  it("どれにも当てはまらなければ、汎用の案内を返す", () => {
    expect(guideFor("some-other-alarm")).toBe(GENERIC_GUIDE);
  });

  it("専用の案内（opsAlertToLine）は、汎用の関数エラーより優先する", () => {
    const guide = guideFor("examination-bot-prod-opsAlertToLine-errors");
    expect(guide.title).toContain("エラー通知のLINE送信");
    expect(guide.action).toContain("LINE連携");
  });
});

describe("formatAlarmMessage / createHandler", () => {
  const alarmMessage = (overrides = {}) =>
    JSON.stringify({
      AlarmName: "examination-bot-prod-httpapi-5xx",
      NewStateValue: "ALARM",
      NewStateReason: "Threshold Crossed",
      StateChangeTime: "2026-12-17T00:00:00.000Z",
      ...overrides,
    });

  it("ALARMのときは、案内つきの通知文を作る", () => {
    const text = formatAlarmMessage(alarmMessage());
    expect(text).toContain("5xx");
    expect(text).toContain("examination-bot-prod-httpapi-5xx");
  });

  it("ALARMでないときは、通知しない（null）", () => {
    expect(formatAlarmMessage(alarmMessage({ NewStateValue: "OK" }))).toBeNull();
  });

  it("連携済みならLINEへ送り、未連携でも失敗させない", async () => {
    const push = vi.fn(async () => undefined);
    const event = { Records: [{ Sns: { Message: alarmMessage() } }] };

    const linked = createHandler({ adminEmail: "admin@example.com", findLineUserId: async () => "U123", push });
    await expect(linked(event)).resolves.toEqual(["notified"]);
    expect(push).toHaveBeenCalledWith("U123", expect.stringContaining("5xx"));

    const unlinked = createHandler({ adminEmail: "admin@example.com", findLineUserId: async () => null, push });
    await expect(unlinked(event)).resolves.toEqual(["not-linked"]);
  });

  it("通知対象でないレコードは、送らずにskippedにする", async () => {
    const push = vi.fn(async () => undefined);
    const handler = createHandler({ adminEmail: "admin@example.com", findLineUserId: async () => "U123", push });
    const event = { Records: [{ Sns: { Message: alarmMessage({ NewStateValue: "OK" }) } }] };
    await expect(handler(event)).resolves.toEqual(["skipped"]);
    expect(push).not.toHaveBeenCalled();
  });
});
