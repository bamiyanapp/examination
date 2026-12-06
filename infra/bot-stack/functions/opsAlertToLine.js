"use strict";

const { createHandler } = require("./opsAlertCore");
const { findLineUserIdByEmail, pushLineMessage } = require("./lineNotify");
// deploy時に`npm run generate-config`が生成する（gitには含めない。.gitignore参照）
const config = require("./configuration.json");

// OpsAlertTopic（SNS）を購読し、CloudWatchアラームの発報を、管理者（ADMIN_NOTIFY_EMAIL）のLINEへ通知する
// （examination#866）。メールの通知は、そのまま残る。送信に失敗したら、例外にして、
// 自身のエラーアラーム（メールへ届く）で気づけるようにする
exports.handler = createHandler({
  adminEmail: config.adminNotifyEmail,
  findLineUserId: findLineUserIdByEmail,
  push: pushLineMessage,
});
