import { mergeTests } from "@playwright/test";
import { test as csp } from "./cspFixture.js"; // symlink（CSP違反があれば、テストを失敗させる。examination#719）
import { test as coverage, expect } from "./coverageFixture.js"; // symlink

const test = mergeTests(csp, coverage);
import { loginAsE2ETestUser } from "./auth.js";
import { captureScreenshot } from "./screenshot.js";
import AxeBuilder from "@axe-core/playwright";
import { runAxeCheck } from "./axeCheck.js"; // symlink（axeによる動的アクセシビリティ検査。examination#1265）

// 静的な概要ページ。表示確認とaxeのみ（examination#706）
const PAGE_PATH = "/education/";

test("認証済みで教育の概要ページが表示され、ページ一覧がある", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto(PAGE_PATH);
  console.log(`到達したURL: ${page.url()}`);
  await expect(page.getByRole("heading", { name: "教育: 受験の面接対策" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ページ一覧" })).toBeVisible();
  await captureScreenshot(page, testInfo, "education-overview", "教育の概要（認証済み）");
});

// 新しい違反だけを失敗にする。現状の違反は knownViolationIds に登録し、段階的に解消する
test("axeでアクセシビリティの新しい違反が無い", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto(PAGE_PATH);
  await expect(page.getByRole("heading", { name: "教育: 受験の面接対策" })).toBeVisible();
  await runAxeCheck(page, testInfo, "education-overview", { AxeBuilder, knownViolationIds: [] });
});
