"use strict";

// 運用アラームのLINE通知を、日本語で、「原因」「影響」「対応」に分けて書くための、文言（examination#1115）。
// アラーム名の末尾から、種類を判断する。AWSの理由（英語）は、日本語に直す。

// Lambda関数名 → 機能の呼び名
const FUNCTION_LABELS = {
  lineWebhook: "LINE bot",
  voiceChat: "音声で面接練習",
  interviewQuestions: "想定問答",
  mockInterviewsApi: "模擬面接記録",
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

const KNOWN_REASON_PATTERN =
  /Threshold Crossed: (\d+) (?:out of the last (\d+) )?datapoints? \[(.*?)\] (?:were|was) (not )?greater than or equal to the threshold \(([\d.]+)\)/;

// AWSの「10/12/26 07:28:00」（日/月/年 時:分:秒。UTC）を、日本時間の「12/10 16:28」にする
function toJst(text) {
  const m = /(\d{2})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):\d{2}/.exec(text);
  if (!m) return text;
  const [, day, month, year, hour, minute] = m;
  const utc = new Date(Date.UTC(2000 + Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)));
  const jst = new Date(utc.getTime() + 9 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(jst.getUTCMonth() + 1)}/${pad(jst.getUTCDate())} ${pad(jst.getUTCHours())}:${pad(jst.getUTCMinutes())}`;
}

function formatDatapoints(raw) {
  return raw
    .split(/,\s*(?=[\d.]+ \()/)
    .map((point) => {
      const m = /^([\d.]+) \((.*)\)$/.exec(point.trim());
      return m ? `${Number(m[1])}（${toJst(m[2])}）` : point;
    })
    .join("、");
}

// AWSの理由（英語）を、日本語に直す。直せない文言は、AWSの記載（英語）として、そのまま添える
function translateReason(reason) {
  const text = String(reason ?? "");
  const m = KNOWN_REASON_PATTERN.exec(text);
  if (!m) return text === "" ? "" : `AWSの記載（英語）: ${text}`;
  const [, hit, total, points, not, threshold] = m;
  const span = total ? `直近${total}期間のうち${hit}期間で、` : "";
  const state = not ? "しきい値に達しませんでした" : "しきい値に達しました";
  return `${span}値が、${state}（しきい値: ${Number(threshold)}以上）。値（日時は日本時間）: ${formatDatapoints(points)}`;
}

const GENERIC_GUIDE = {
  title: "運用アラーム",
  cause: "CloudWatchのアラームが、発報しました。詳しい原因は、アラーム名と「内容」から判断します。",
  impact: "影響する機能は、アラーム名から判断します。",
  action: COMMON_ACTION,
};

module.exports = { guideFor, translateReason, FUNCTION_LABELS, GENERIC_GUIDE };
