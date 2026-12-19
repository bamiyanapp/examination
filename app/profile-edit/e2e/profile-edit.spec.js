import { mergeTests } from "@playwright/test";
import { test as csp } from "./cspFixture.js"; // symlink（CSP違反があれば、テストを失敗させる。examination#719）
import { test as coverage, expect } from "./coverageFixture.js"; // symlink

const test = mergeTests(csp, coverage);
import { loginAsE2ETestUser } from "./auth.js";
import { captureScreenshot } from "./screenshot.js";
import AxeBuilder from "@axe-core/playwright";
import { runAxeCheck } from "./axeCheck.js"; // symlink（axeによる動的アクセシビリティ検査。examination#1265）

// E2Eテスト用ユーザーの家族のプロフィールを使う（examination#706）。保存のテストは、元の値を控え、確認の後に必ず元へ戻す
const PAGE_PATH = "/settings/profile-edit/";

test("認証済みでプロフィール編集のフォームが表示される", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto(PAGE_PATH);
  console.log(`到達したURL: ${page.url()}`);
  await expect(page.getByRole("heading", { name: "プロフィール編集" })).toBeVisible();
  await expect(page.getByRole("button", { name: "保存する" })).toBeVisible();
  await expect(page.getByLabel(/その他前提情報/)).toBeVisible();
  await captureScreenshot(page, testInfo, "profile-edit-form", "プロフィール編集（認証済み）");
});

test("プロフィールを保存すると、再読み込みしても残り、確認後は元の値へ戻せる", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto(PAGE_PATH);
  const other = page.getByLabel(/その他前提情報/);
  const saveButton = page.getByRole("button", { name: "保存する" });
  await expect(saveButton).toBeVisible();
  const original = await other.inputValue();
  const marker = `E2E確認用 ${Date.now()}`;

  try {
    await other.fill(marker);
    await saveButton.click();
    await expect(page.getByText("保存しました。")).toBeVisible();

    await page.reload();
    await expect(page.getByLabel(/その他前提情報/)).toHaveValue(marker);
    await captureScreenshot(page, testInfo, "profile-edit-saved", "プロフィール編集（保存後に再読み込み）");
  } finally {
    // 失敗しても、E2E用の値を残さない
    await page.goto(PAGE_PATH);
    await expect(page.getByRole("button", { name: "保存する" })).toBeVisible();
    await page.getByLabel(/その他前提情報/).fill(original);
    await page.getByRole("button", { name: "保存する" }).click();
    await expect(page.getByText("保存しました。")).toBeVisible();
  }
});

// 新しい違反だけを失敗にする。現状の違反は knownViolationIds に登録し、段階的に解消する
test("axeでアクセシビリティの新しい違反が無い", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto(PAGE_PATH);
  await expect(page.getByRole("button", { name: "保存する" })).toBeVisible();
  await runAxeCheck(page, testInfo, "profile-edit", { AxeBuilder, knownViolationIds: [] });
});
