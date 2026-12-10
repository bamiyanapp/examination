"use strict";

// 運用アラート（CloudWatchアラーム → SNS）を、管理者のLINEへ通知する（examination#866）。
// 設定（config）に依存しない部分だけを置く。送信・検索は、opsAlertToLine.jsが渡す

const { guideFor, translateReason } = require("./opsAlertGuide");

const MAX_REASON_LENGTH = 300;

const clip = (text, max) => (text.length > max ? `${text.slice(0, max)}…` : text);

// 時刻は、日本時間で表示する（ISO文字列でなければ、そのまま）
function formatJst(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")}`;
}

// SNSのMessage（CloudWatchアラームのJSON文字列）から、LINEの短文を作る。
// 通知するのは、アラームが発報（ALARM）したときだけ。戻り値がnullなら、通知しない。
// JSONでないメッセージ（手動で送ったテスト等）は、本文をそのまま通知する
function formatAlarmMessage(rawMessage) {
  let alarm;
  try {
    alarm = JSON.parse(rawMessage);
  } catch {
    return rawMessage ? `【システム通知】\n${clip(String(rawMessage), MAX_REASON_LENGTH)}` : null;
  }
  if (!alarm || typeof alarm !== "object" || !alarm.AlarmName) return null;
  if (alarm.NewStateValue !== "ALARM") return null;
  const guide = guideFor(String(alarm.AlarmName));
  const lines = [`【エラー通知】${guide.title}`];
  if (alarm.StateChangeTime) lines.push(`発生: ${formatJst(alarm.StateChangeTime)}（日本時間）`);
  if (alarm.NewStateReason) lines.push(`内容: ${clip(translateReason(alarm.NewStateReason), MAX_REASON_LENGTH)}`);
  lines.push("", "■原因", guide.cause, "", "■影響", guide.impact, "", "■対応", guide.action, "", `アラーム名: ${alarm.AlarmName}`);
  return lines.join("\n");
}

// deps: { adminEmail, findLineUserId(email), push(lineUserId, text) }
function createHandler({ adminEmail, findLineUserId, push }) {
  return async (event) => {
    const records = event.Records || [];
    const results = [];
    for (const record of records) {
      const text = formatAlarmMessage(record.Sns?.Message);
      if (!text) {
        results.push("skipped");
        continue;
      }
      const lineUserId = await findLineUserId(adminEmail);
      if (!lineUserId) {
        // 管理者が未連携でも、アラーム自体は失敗させない（メールには届く）
        console.warn("Admin notify email is not linked to a LINE account", adminEmail);
        results.push("not-linked");
        continue;
      }
      await push(lineUserId, text);
      results.push("notified");
    }
    return results;
  };
}

module.exports = { formatAlarmMessage, createHandler, formatJst };
