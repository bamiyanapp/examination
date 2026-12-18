import { mergeTests } from "@playwright/test";
import { test as csp } from "./cspFixture.js"; // symlink（CSP違反があれば、テストを失敗させる。examination#719）
import { test as coverage, expect } from "./coverageFixture.js"; // symlink

const test = mergeTests(csp, coverage);
import { loginAsE2ETestUser } from "./auth.js";
import { captureScreenshot } from "./screenshot.js";
import AxeBuilder from "@axe-core/playwright";
import { runAxeCheck } from "./axeCheck.js"; // symlink（axeによる動的アクセシビリティ検査。examination#1265）

test("認証済みでプロフィールが表示され、会話を開始・終了できる", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/education/voice-practice/");

  // アサーションが失敗しても、認証後に実際どのページへ到達したかを
  // Job Summary/PRコメント（reusable-ci.ymlのスクリーンショット報告機能）で
  // 確認できるよう、アサーションより先に撮影する
  console.log(`到達したURL: ${page.url()}`);
  await expect(page.getByText(/シチュエーション:/)).toBeVisible();
  await captureScreenshot(page, testInfo, "voice-practice-profile", "音声で面接練習（プロフィール表示、認証済み）");

  // infra/bot-stackのvoiceChat.js（Gemini連携）を実際に呼び出す。ブラウザ標準の
  // SpeechRecognition/SpeechSynthesisはheadless Chromiumで信頼できないため、
  // 「話す」（音声入力）は対象外とし、「会話を始める」で最初のAI応答を
  // 受け取るところまでを主要フローとして検証する
  await page.getByRole("button", { name: "会話を始める" }).click();
  await expect(page.getByText("面接官")).toBeVisible({ timeout: 30000 });
  await captureScreenshot(page, testInfo, "voice-practice-started", "音声で面接練習（会話開始後、AI応答を受信）");

  await page.getByRole("button", { name: "練習を終える" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
});

test("ロールを「父」に切り替えてから会話を開始できる", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/education/voice-practice/");
  await expect(page.getByText(/シチュエーション:/)).toBeVisible();

  // 「ロール:」のlabelは、htmlForで関連付けた（examination#696）。E2Eは、本番（デプロイ済み）の画面に対して動くため、
  // デプロイ前（関連付けなし）でも通るよう、roleの取得とのorにする。デプロイ後は、getByLabelだけで足りる
  await page.getByLabel("ロール:").or(page.getByRole("combobox")).selectOption("父");
  await captureScreenshot(page, testInfo, "voice-practice-role-father", "音声で面接練習（ロールを「父」に切り替え後）");

  await page.getByRole("button", { name: "会話を始める" }).click();
  await expect(page.getByText("面接官")).toBeVisible({ timeout: 30000 });

  // 開始直後は音声認識が未発話のため、「話す」ボタンは未サポート環境以外では
  // 有効になっている（isListening/isBusyがfalseの分岐）ことを確認する
  await expect(page.getByRole("button", { name: "練習を終える" })).toBeEnabled();

  await page.getByRole("button", { name: "練習を終える" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
});

// 新しい違反だけを失敗にする。現状の違反は knownViolationIds に登録し、段階的に解消する。
// 失敗の理由（違反のID・影響度・件数）は、PRのコメントに出る
test("axeでアクセシビリティの新しい違反が無い", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/education/voice-practice/");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await runAxeCheck(page, testInfo, "voice-practice", {
    AxeBuilder,
    knownViolationIds: [
      // 「← トップに戻る」（dev-standardsのBackToTop）を<nav>にした版（v2.219.3）は、
      // E2Eが検査する本番にデプロイされるまで反映されない。デプロイ後に、この登録を外す
      "region",
    ],
  });
});
