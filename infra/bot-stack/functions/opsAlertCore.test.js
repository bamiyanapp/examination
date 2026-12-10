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
    expect(text).toContain("【エラー通知】Lambda関数のエラー（LINE bot）");
    expect(text).toContain("発生: 12/06 12:00（日本時間）");
    expect(text).toContain("アラーム名: examination-bot-prod-lineWebhook-errors");
    // 原因・影響・対応を、分けて書く
    expect(text).toMatch(/■原因\n.+\n\n■影響\n.+\n\n■対応\n.+/s);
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
    expect(text).toContain("…");
    expect(text).not.toContain("x".repeat(400));
  });

  it("5xxのアラームは、AWSの英語の理由を、日本語（日本時間）に直し、原因・影響・対応を出す", () => {
    const text = formatAlarmMessage(
      alarmJson({
        AlarmName: "examination-bot-prod-httpapi-5xx",
        NewStateReason:
          "Threshold Crossed: 2 out of the last 2 datapoints [2.0 (10/12/26 07:28:00), 1.0 (10/12/26 07:23:00)] were greater than or equal to the threshold (1.0) (minimum 2 datapoints for OK -> ALARM transition).",
      }),
    );
    expect(text).toContain("【エラー通知】APIの5xx（サーバー側の失敗）");
    expect(text).toContain("内容: 直近2期間のうち2期間で、値が、しきい値に達しました（しきい値: 1以上）。値（日時は日本時間）: 2（12/10 16:28）、1（12/10 16:23）");
    expect(text).toContain("同時実行の上限（10）");
    expect(text).not.toContain("Threshold Crossed");
  });

  it("1期間だけの理由も、日本語に直す。直せない文言は、AWSの記載（英語）として添える", () => {
    const one = formatAlarmMessage(alarmJson({ NewStateReason: "Threshold Crossed: 1 datapoint [7.0 (09/12/26 23:53:00)] was greater than or equal to the threshold (1.0)." }));
    expect(one).toContain("内容: 値が、しきい値に達しました（しきい値: 1以上）。値（日時は日本時間）: 7（12/10 08:53）");
    const unknown = formatAlarmMessage(alarmJson({ NewStateReason: "Something else happened" }));
    expect(unknown).toContain("内容: AWSの記載（英語）: Something else happened");
  });

  it("LINE Webhookのログのエラー・通知自身の失敗・知らないアラームにも、原因・影響・対応を出す", () => {
    expect(formatAlarmMessage(alarmJson({ AlarmName: "examination-bot-prod-lineWebhook-logged-errors" }))).toContain("LINE Webhookのログのエラー");
    expect(formatAlarmMessage(alarmJson({ AlarmName: "examination-bot-prod-opsAlertToLine-errors" }))).toContain("エラー通知のLINE送信の失敗");
    const unknown = formatAlarmMessage(alarmJson({ AlarmName: "mystery-alarm" }));
    expect(unknown).toContain("【エラー通知】運用アラーム");
    expect(unknown).toMatch(/■原因[\s\S]*■影響[\s\S]*■対応/);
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
