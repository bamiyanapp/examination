"use strict";

const https = require("https");
const jose = require("jose");
const {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  DeleteItemCommand,
  ScanCommand,
  UpdateItemCommand,
} = require("@aws-sdk/client-dynamodb");
const { incrementAndCheckDailyLimit } = require("./dailyRateLimit"); // symlink先: dev-standards#165
// 認証の汎用部分。いずれもsymlink先: dev-standards#1378
const { parseCookies, cookieString, redirectResponse, jsonResponse, normalizeUri, parseJsonBody } = require("./edgeHttp");
const { collectItems } = require("./ddbPages");
const { sanitizeRedirectPath } = require("./redirectPath");
const { createCsrfNonce } = require("./csrfNonce");
const { createCognitoTokens } = require("./cognitoTokens");
const { createLoginFlow, forbiddenResponse } = require("./loginFlow");
const { createAllowedEmails } = require("./allowedEmails");
const { createFamilies } = require("./families");
const { createLineLink } = require("./lineLink");
const { createUserSessionApi } = require("./userSessionApi");
const { createAdminApi } = require("./adminApi");
const { createRequestRouter } = require("./requestRouter");
// deploy時に`npm run generate-config`が生成する（gitには含めない。.gitignore参照）
const config = require("./configuration.json");

const ALLOWED_EMAILS_TABLE = "examination-allowed-emails";
const FAMILIES_TABLE = "examination-families";
// examination#419（app/family-create E2E導入）。examination#413の共有E2Eテスト
// ユーザーのメールアドレス（.github/workflows/setup-e2e-test-fixtures.ymlと同じ値）
const E2E_TEST_USER_EMAIL = "e2e-test@example.com";
const E2E_TEST_HEADER = "x-e2e-test";
// bot-stack（examination-bot-prod）のHTTP APIのホスト名。アプリ側のベースURLは
// app-shared/ui/apiBase.tsに集約済み（examination#700）だが、Lambda@Edgeは
// ビルド時の環境変数を使えないため、ここに写しを持つ。スタックを作り直してURLが
// 変わった場合は、apiBase.tsの既定値・app/top/public/sw-config.jsのapiHostnamesと
// あわせて、ここも更新する
const BOT_API_HOSTNAME = "0yqos9utye.execute-api.us-east-1.amazonaws.com";
const LINE_LINK_CODES_TABLE = "examination-line-link-codes";
const LINE_LINK_CODE_TTL_SECONDS = 60 * 10;
const CSRF_NONCES_TABLE = "examination-csrf-nonces";
const CSRF_NONCE_TTL_SECONDS = 300;
const VOICE_TOKENS_TABLE = "examination-voice-tokens";
// LINE連携の記録（lineUserId→email）。bot-stackのテーブル（同じアカウント・us-east-1）。
// LINEでログインしたユーザーを、連携済みのGoogleメールへ引くために、読み取りだけ行う（examination#872）
const LINE_LINKS_TABLE = "examination-line-links";
const VOICE_TOKEN_TTL_SECONDS = 60 * 60;
const VOICE_TOKEN_ISSUANCE_TABLE = "examination-voice-token-issuance";
// 誤操作・アカウント乗っ取り等でAPI呼び出しが想定外に増えるリスクを抑えるための
// 1日あたりの発行上限（examination#69、examination#124で20→1000に見直し）。
// これはブラウザ向け各種API（voiceChat/interviewQuestions/mockInterviewsApi）
// 利用のゲートとしてのAPI発行回数の上限であり、Gemini呼び出し回数そのものの上限は
// 別途bot-stack側（examination-ai-api-issuance、examination#124）で管理する。
// 運用しながら調整できるよう定数として分離する
const VOICE_TOKEN_DAILY_LIMIT = 1000;
// 共有E2Eテストユーザー（E2E_TEST_USER_EMAIL）だけの上限（examination#873）。CIは、ページを開くたびに
// トークンを発行するため（6アプリ×複数テスト×再試行）、PRを何本も回す日は、1000回を使い切り、
// PRの内容と無関係に、E2Eが失敗した。家族の実アカウントの上限は、変えない
const E2E_VOICE_TOKEN_DAILY_LIMIT = 20000;
// checkAuth.jsはLambda@Edgeとしてus-east-1にのみデプロイされ、テーブルも同じ
// スタック（us-east-1）内に存在するためリージョンを固定する
const ddb = new DynamoDBClient({ region: "us-east-1" });

const { issueCsrfNonce, consumeCsrfNonce } = createCsrfNonce({
  ddb,
  PutItemCommand,
  DeleteItemCommand,
  tableName: CSRF_NONCES_TABLE,
  ttlSeconds: CSRF_NONCE_TTL_SECONDS,
});
const cognitoTokens = createCognitoTokens({ jose, config });
const { buildLoginRedirect, authenticateCallback } = createLoginFlow({
  csrfNonce: { issueCsrfNonce, consumeCsrfNonce },
  cognitoTokens,
  config,
});

const {
  getAllowedEmailRecord,
  isAllowedEmail,
  listAllowedEmails,
  addAllowedEmail,
  removeAllowedEmail,
} = createAllowedEmails({
  ddb,
  GetItemCommand,
  PutItemCommand,
  DeleteItemCommand,
  ScanCommand,
  collectItems,
  tableName: ALLOWED_EMAILS_TABLE,
});

const { isFamilyCreatePath, deleteFamily, deleteFamilyDataRemote, createFamily } = createFamilies({
  ddb,
  PutItemCommand,
  DeleteItemCommand,
  tableName: FAMILIES_TABLE,
  isAllowedEmail,
  addAllowedEmail,
  removeAllowedEmail,
  https,
  botApiHostname: BOT_API_HOSTNAME,
  internalApiSecret: config.internalApiSecret,
});

const { resolveLinePayload, verifyIdTokenFromCookie, lineUnlinkedResponse, handleLinkLineApi } = createLineLink({
  ddb,
  GetItemCommand,
  PutItemCommand,
  linksTableName: LINE_LINKS_TABLE,
  codesTableName: LINE_LINK_CODES_TABLE,
  codeTtlSeconds: LINE_LINK_CODE_TTL_SECONDS,
  parseCookies,
  cognitoTokens,
  isAllowedEmail,
  forbiddenResponse,
  jsonResponse,
});

const { handleAdminEmailsApi, handleFamiliesApi } = createAdminApi({
  verifyIdTokenFromCookie,
  getAllowedEmailRecord,
  isAllowedEmail,
  listAllowedEmails,
  addAllowedEmail,
  removeAllowedEmail,
  deleteFamily,
  deleteFamilyDataRemote,
  createFamily,
  e2eTestUserEmail: E2E_TEST_USER_EMAIL,
  e2eTestHeader: E2E_TEST_HEADER,
  forbiddenResponse,
  jsonResponse,
  parseJsonBody,
});

const { handleMeApi, handleVoiceTokenApi } = createUserSessionApi({
  ddb,
  PutItemCommand,
  UpdateItemCommand,
  incrementAndCheckDailyLimit,
  voiceTokensTableName: VOICE_TOKENS_TABLE,
  voiceTokenTtlSeconds: VOICE_TOKEN_TTL_SECONDS,
  issuanceTableName: VOICE_TOKEN_ISSUANCE_TABLE,
  dailyLimit: VOICE_TOKEN_DAILY_LIMIT,
  e2eDailyLimit: E2E_VOICE_TOKEN_DAILY_LIMIT,
  e2eTestUserEmail: E2E_TEST_USER_EMAIL,
  verifyIdTokenFromCookie,
  isAllowedEmail,
  forbiddenResponse,
  jsonResponse,
});

const { handler } = createRequestRouter({
  config,
  parseCookies,
  cookieString,
  redirectResponse,
  normalizeUri,
  sanitizeRedirectPath,
  buildLoginRedirect,
  authenticateCallback,
  resolveLinePayload,
  lineUnlinkedResponse,
  isAllowedEmail,
  isFamilyCreatePath,
  verifyIdTokenFromCookie,
  cognitoTokens,
  handleMeApi,
  handleAdminEmailsApi,
  handleLinkLineApi,
  handleFamiliesApi,
  handleVoiceTokenApi,
});

exports.handler = handler;
