"use strict";

const { saveFamilyProfile } = require("./familyProfile");
// LINEのユーザー検索・送信は、運用アラート通知（opsAlertToLine.js）と共有する（examination#866）
const { findLineUserIdByEmail, pushLineMessage } = require("./lineNotify");
const { jsonResponse, checkInternalApiAuth } = require("./internalApi");
// deploy時に`npm run generate-config`が生成する（gitには含めない。.gitignore参照）
const config = require("./configuration.json");

// 新しい家族が登録された際、examination-family-profileへ入力されたシチュエー
// ションを種として保存し（examination#305、家族名とシチュエーションの統合。
// 以降は/settings/profile-edit/で編集できる）、サイト運営者（管理用Google
// アカウント、config.adminNotifyEmail）へLINEで通知する内部API
// （examination#258・#259）。site-stack（checkAuth.jsのcreateFamily）が家族
// 作成成功後に呼ぶ。site-stackとbot-stackは別Serverless serviceのため、
// 共有シークレット（X-Internal-Secretヘッダー）で呼び出し元を検証する。
// 管理用アカウントがまだLINE連携していない場合は通知をスキップする（呼び出し
// 元の家族作成自体は失敗させない方針のためエラーにはしない、examination#259
// のIssue本文参照）
// 既存ロジックのテスト未整備のため、lint導入時点（examination#401）では
// 挙動を変えるリファクタリングは見送る
exports.handler = async (event) => {
  const authError = checkInternalApiAuth(event, config);
  if (authError) return authError;

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return jsonResponse(400, { error: "リクエストの形式（JSON）が正しくありません" });
  }
  const email = typeof payload.email === "string" ? payload.email : "";
  const situation = typeof payload.situation === "string" ? payload.situation : "";
  const familySlug = typeof payload.familySlug === "string" ? payload.familySlug : "";
  if (!email || !situation || !familySlug) {
    return jsonResponse(400, { error: "email, situation, familySlugは必須です" });
  }

  // プロフィールへの種の保存は、通知の成否とは独立に確実に試みる（通知が
  // ベストエフォートなのに対し、こちらは新規家族が最初から意味のある
  // シチュエーションを持つために重要なため）。失敗してもこのAPI自体は
  // 200を返す（呼び出し元の家族作成自体は失敗させない方針のため）
  try {
    await saveFamilyProfile({ familySlug, situation, schoolCharacteristics: "", otherContext: "", updatedBy: email });
  } catch (error) {
    console.error("Failed to seed family profile", error.message);
  }

  try {
    const lineUserId = await findLineUserIdByEmail(config.adminNotifyEmail);
    if (!lineUserId) {
      console.warn("Admin notify email is not linked to a LINE account", config.adminNotifyEmail);
      return jsonResponse(200, { notified: false });
    }
    await pushLineMessage(lineUserId, `新しい家族が登録されました\nシチュエーション: ${situation}\nメール: ${email}`);
    return jsonResponse(200, { notified: true });
  } catch (error) {
    console.error("Failed to send family-created notification", error.message);
    return jsonResponse(200, { notified: false });
  }
};
