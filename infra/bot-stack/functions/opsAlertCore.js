"use strict";

// 運用アラート（CloudWatchアラーム → SNS）を、管理者のLINEへ通知する（examination#866）。
// 設定（config）に依存しない部分だけを置く。送信・検索は、opsAlertToLine.jsが渡す

const { formatAlarmGuideMessage, formatJst } = require("./opsAlertNotifier");
const { guideFor } = require("./opsAlertGuide");

// SNSのMessage（CloudWatchアラームのJSON文字列）から、LINEの通知文を作る。
// 整形は、共有部品（dev-standards の opsAlertNotifier.js、dev-standards#1724）。案内の表だけが、このプロダクト固有
const formatAlarmMessage = (rawMessage) => formatAlarmGuideMessage(rawMessage, { guideFor });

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
