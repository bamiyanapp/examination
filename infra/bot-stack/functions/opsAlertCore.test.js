import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { formatAlarmMessage, createHandler, formatJst } = require("./opsAlertCore");

const alarmJson = (overrides = {}) =>
  JSON.stringify({
    AlarmName: "examination-bot-prod-lineWebhook-errors",
    NewStateValue: "ALARM",
    NewStateReason: "Threshold Crossed: 1 datapoint [2.0] was greater than the threshold (1.0).",
    StateChangeTime: "2026-12-06T03:00:00.000+0000",
    ...overrides,
  });

describe("formatAlarmMessage", () => {
  it("ALARMは、アラーム名・理由・日本時間の時刻を、短文にする", () => {
    const text = formatAlarmMessage(alarmJson());
    expect(text).toContain("【エラー通知】examination-bot-prod-lineWebhook-errors");
    expect(text).toContain("理由: Threshold Crossed");
    expect(text).toContain("時刻: 12/06 12:00（日本時間）");
  });

  it("OK（復旧）や、INSUFFICIENT_DATAは、通知しない", () => {
    expect(formatAlarmMessage(alarmJson({ NewStateValue: "OK" }))).toBeNull();
    expect(formatAlarmMessage(alarmJson({ NewStateValue: "INSUFFICIENT_DATA" }))).toBeNull();
  });

  it("JSONでないメッセージ（テスト等）は、本文をそのまま通知する。空なら通知しない", () => {
    expect(formatAlarmMessage("疎通テスト")).toBe("【システム通知】\n疎通テスト");
    expect(formatAlarmMessage("")).toBeNull();
    expect(formatAlarmMessage(undefined)).toBeNull();
  });

  it("アラーム名が無いJSONは、通知しない", () => {
    expect(formatAlarmMessage(JSON.stringify({ NewStateValue: "ALARM" }))).toBeNull();
  });

  it("長い理由は、切り詰める", () => {
    const text = formatAlarmMessage(alarmJson({ NewStateReason: "x".repeat(1000) }));
    expect(text.length).toBeLessThan(450);
    expect(text).toContain("…");
  });

  it("時刻が不正なら、そのまま出す", () => {
    expect(formatJst("not-a-date")).toBe("not-a-date");
  });
});

describe("createHandler", () => {
  const event = (message) => ({ Records: [{ Sns: { Message: message } }] });

  it("管理者のLINEへ、通知を送る", async () => {
    const findLineUserId = vi.fn().mockResolvedValue("U123");
    const push = vi.fn().mockResolvedValue({});
    const handler = createHandler({ adminEmail: "admin@example.com", findLineUserId, push });
    expect(await handler(event(alarmJson()))).toEqual(["notified"]);
    expect(findLineUserId).toHaveBeenCalledWith("admin@example.com");
    expect(push).toHaveBeenCalledWith("U123", expect.stringContaining("【エラー通知】"));
  });

  it("通知しないメッセージは、LINEを検索も送信もしない", async () => {
    const findLineUserId = vi.fn();
    const push = vi.fn();
    const handler = createHandler({ adminEmail: "a@example.com", findLineUserId, push });
    expect(await handler(event(alarmJson({ NewStateValue: "OK" })))).toEqual(["skipped"]);
    expect(findLineUserId).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("管理者がLINE未連携でも、例外にせず、送らない", async () => {
    const push = vi.fn();
    const handler = createHandler({ adminEmail: "a@example.com", findLineUserId: async () => null, push });
    expect(await handler(event(alarmJson()))).toEqual(["not-linked"]);
    expect(push).not.toHaveBeenCalled();
  });

  it("LINEへの送信に失敗したら、例外にする（自身のエラーアラームで気づくため）", async () => {
    const handler = createHandler({
      adminEmail: "a@example.com",
      findLineUserId: async () => "U1",
      push: async () => {
        throw new Error("LINE API error");
      },
    });
    await expect(handler(event(alarmJson()))).rejects.toThrow("LINE API error");
  });

  it("Recordsが無いイベントは、何もしない", async () => {
    const handler = createHandler({ adminEmail: "a", findLineUserId: vi.fn(), push: vi.fn() });
    expect(await handler({})).toEqual([]);
  });
});
