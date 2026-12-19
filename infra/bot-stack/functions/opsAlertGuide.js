"use strict";

// 運用アラームのLINE通知を、日本語で、「原因」「影響」「対応」に分けて書くための、文言（examination#1115）。
// アラーム名の末尾から、種類を判断する。AWSの理由（英語）は、日本語に直す。

// Lambda関数名 → 機能の呼び名
const FUNCTION_LABELS = {
  lineWebhook: "LINE bot",
  voiceChat: "音声で面接練習",
  interviewQuestions: "想定問答",
  mockInterviewsApi: "模擬面接記録",
  suggestQuestionsApi: "想定問答の案の生成",
  schoolSelectionApi: "小学校選び（条件・おすすめ）",
  schoolCommuteEstimateApi: "通学時間の概算",
  schoolListApi: "学校情報一覧",
  schoolMapApi: "学校の地図",
  familyProfileApi: "家族プロフィール",
  reportClientError: "アプリのエラー報告",
  notifyFamilyCreated: "新しい家族の登録通知",
  deleteFamilyData: "家族データの削除",
  opsAlertToLine: "エラー通知のLINE送信",
};

const COMMON_ACTION = "もう一度、操作してください。続く場合は、Claudeに、この通知の時刻とアラーム名を伝えて、調査を依頼してください。";

// アラーム名の末尾 → { title, cause, impact, action }。function は、-errors のときの関数名で置き換える
const SPECIAL_GUIDES = [
  {
    suffix: "-httpapi-5xx",
    title: "APIの5xx（サーバー側の失敗）",
    cause:
      "LINE・アプリのAPIが、5xx（サーバー側の失敗）を、10分続けて返しました。多くは、Lambdaの同時実行の上限（10）を超え、呼び出しが拒否されたためです（Issue #1099）。AIの失敗や、サーバーの不具合でも起きます。",
    impact: "その時間に操作した人の、画面の読み込み・LINEの返信が、失敗した可能性があります。少数の利用では、もう一度の操作で、直ることが多いです。",
    action: "数分後に、もう一度、操作してください。続く場合は、Issue #1094・#1099を確認し、AWSの同時実行の上限の引き上げを申請してください。",
  },
  {
    suffix: "-cloudfront-5xx",
    title: "サイトの配信の5xx（サーバー側の失敗）",
    cause:
      "サイトの配信（CloudFront）が、5xxを、10分続けて返しました。サイトの入口で、ログイン判定を行う関数（checkAuth）が、実行時のエラーで落ちた可能性があります。",
    impact: "その時間にサイトを開いた人の、画面が、表示されなかった可能性があります。少数の利用では、1件の失敗でも通知が出ます。",
    action: "数分後に、サイトを開き直してください。続く場合は、Claudeに、この通知の時刻とアラーム名を伝えて、調査を依頼してください（Issue #652）。",
  },
  {
    suffix: "-lineWebhook-logged-errors",
    title: "LINE Webhookのログのエラー（3件以上・15分）",
    cause: "LINEのWebhookが、LINEへは200を返しつつ、ログにエラーを3件以上（15分）記録しました。AI（Gemini）の失敗や、返信の失敗が、多い原因です。",
    impact: "LINEの返信が返らなかった、または、失敗の案内になった人がいる可能性があります。",
    action: "LINEで、もう一度、メッセージを送ってください。続く場合は、AIの1日の上限・APIキーの状態を確認します。",
  },
  {
    suffix: "-opsAlertToLine-errors",
    title: "エラー通知のLINE送信の失敗",
    cause: "エラーを、管理者のLINEへ送る関数が、失敗しました。管理者のメールが、LINE連携されていない可能性があります。",
    impact: "このLINEの通知が、届かない可能性があります（メールの通知は、届きます）。",
    action: "管理者のメール（ADMIN_NOTIFY_EMAIL）が、LINEと連携済みか確認してください（アプリの「LINE連携」）。",
  },
];

function guideFor(alarmName) {
  const special = SPECIAL_GUIDES.find((g) => alarmName.endsWith(g.suffix));
  if (special) return special;
  const match = /-([A-Za-z0-9]+)-errors$/.exec(alarmName);
  if (match) {
    const functionName = match[1];
    const label = FUNCTION_LABELS[functionName] ?? functionName;
    return {
      title: `Lambda関数のエラー（${label}）`,
      cause: `Lambda関数「${functionName}」（${label}）の実行が、例外で失敗しました。入力の不具合・外部サービス（AI・LINE等）の失敗・コードの不具合が、考えられます。`,
      impact: `${label}が、その時間に、失敗した可能性があります。`,
      action: COMMON_ACTION,
    };
  }
  return GENERIC_GUIDE;
}

const GENERIC_GUIDE = {
  title: "運用アラーム",
  cause: "CloudWatchのアラームが、発報しました。詳しい原因は、アラーム名と「内容」から判断します。",
  impact: "影響する機能は、アラーム名から判断します。",
  action: COMMON_ACTION,
};

module.exports = { guideFor, FUNCTION_LABELS, GENERIC_GUIDE };
