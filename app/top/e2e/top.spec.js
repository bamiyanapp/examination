import { mergeTests } from "@playwright/test";
import { test as csp } from "./cspFixture.js"; // symlink（CSP違反があれば、テストを失敗させる。examination#719）
import { test as coverage, expect } from "./coverageFixture.js"; // symlink

const test = mergeTests(csp, coverage);
import { loginAsE2ETestUser } from "./auth.js";
import { captureScreenshot } from "./screenshot.js";
import AxeBuilder from "@axe-core/playwright";
import { runAxeCheck } from "./axeCheck.js"; // symlink（axeによる動的アクセシビリティ検査。examination#1263）

test("認証済みでトップページの主要セクションが表示される", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/");
  // アサーションが失敗しても、認証後に実際どのページへ到達したかを
  // Job Summary/PRコメント（reusable-ci.ymlのスクリーンショット報告機能）で
  // 確認できるよう、アサーションより先に撮影する
  console.log(`到達したURL: ${page.url()}`);
  await captureScreenshot(page, testInfo, "top-page", "トップページ（認証済み）");
  // E2Eは本番のサイトに対して動くため、デプロイの前後どちらでも通るよう、大項目の改名・並べ替えの影響を受けない要素で確認する。
  // 「設定」は「条件設定」等のリンクの文言とも一致するため、見出しのロールで指定する
  await expect(page.getByRole("link", { name: "想定問答" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "LINE", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "設定", exact: true })).toBeVisible();
});

test("ユーザーメニューからページ共有モーダルを開ける", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "想定問答" })).toBeVisible();

  // iOS Safariのタップ時フォーカス挙動対応（examination#349）により、
  // ボタンをクリックするとCSSの:focus-withinでドロップダウンが開く
  const userMenuButton = page.locator(".user-menu button").first();
  await userMenuButton.click();
  await expect(page.getByRole("button", { name: "このページを共有" })).toBeVisible();
  await captureScreenshot(page, testInfo, "top-page-user-menu", "トップページ（ユーザーメニューを開いた直後）");

  await page.getByRole("button", { name: "このページを共有" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("このページを共有")).toBeVisible();
  await expect(dialog.getByText(/\/$/)).toBeVisible();

  // モーダルヘッダーの閉じるアイコン（aria-label="閉じる"）とフッターの
  // 「閉じる」ボタンの両方がロール名で一致してしまうため、dialog配下の
  // ボタンに絞った上で最後（フッター側）を明示的に選ぶ
  await dialog.getByRole("button", { name: "閉じる" }).last().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("「想定問答」リンクから想定問答ページへ遷移できる", async ({ page, context }) => {
  await loginAsE2ETestUser(context);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "想定問答" })).toBeVisible();

  await page.getByRole("link", { name: "想定問答" }).click();
  await expect(page).toHaveURL(/\/education\/interview-questions\/$/);
});

// axeによるアクセシビリティ検査（examination#1263）。いまは「記録のみ」: 違反があっても、失敗にしない。
// 現状の違反（ID・影響度・件数）を、CIのログとレポートの添付（axe-top-page）へ出し、把握する。
// 把握できたら、既知の違反のIDを knownViolationIds に登録し、新しい違反だけを失敗にする（ラチェット運用）
test("axeでアクセシビリティの違反を記録する（記録のみ）", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "LINE", exact: true })).toBeVisible();
  try {
    const violations = await runAxeCheck(page, testInfo, "top-page", { AxeBuilder, knownViolationIds: [] });
    console.log(`axe: 違反は、ありません（${violations.length}件）`);
  } catch (error) {
    console.log(`axe（記録のみ。失敗にしない）: ${error.message}`);
  }
});
