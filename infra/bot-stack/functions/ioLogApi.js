"use strict";

const config = require("./configuration.json");
const { verifyBearerEmail } = require("./apiAuth");
const { jstDate, listIoLog } = require("./ioLog");

function jsonResponse(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// 管理者（ADMIN_NOTIFY_EMAIL。新しい家族の登録通知・運用アラートと同じアカウント）かどうか
function isAdmin(email) {
  const admin = String(config.adminNotifyEmail ?? "").trim().toLowerCase();
  return admin !== "" && String(email ?? "").trim().toLowerCase() === admin;
}

// ユーザーの入出力の履歴の閲覧API（examination#930）。管理者だけ。1日分ずつ、新しい順に返す
exports.handler = async (event) => {
  if (event.requestContext?.http?.method !== "GET") return jsonResponse(405, { error: "method not allowed" });
  const auth = await verifyBearerEmail(event);
  if (!auth || !isAdmin(auth.email)) return jsonResponse(403, { error: "アクセスが許可されていません" });

  const params = event.queryStringParameters ?? {};
  const date = params.date || jstDate();
  if (!DATE_PATTERN.test(date)) return jsonResponse(400, { error: "date は YYYY-MM-DD で指定してください" });
  return jsonResponse(200, await listIoLog({ date, limit: params.limit, cursor: params.cursor }));
};

exports.isAdmin = isAdmin;
