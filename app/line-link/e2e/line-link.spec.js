import { mergeTests } from "@playwright/test";
import { test as csp } from "./cspFixture.js"; // symlink（CSP違反があれば、テストを失敗させる。examination#719）
import { test as coverage, expect } from "./coverageFixture.js"; // symlink

const test = mergeTests(csp, coverage);
import { loginAsE2ETestUser } from "./auth.js";
import { captureScreenshot } from "./screenshot.js";
import AxeBuilder from "@axe-core/playwright";
import { runAxeCheck } from "./axeCheck.js"; // symlink（axeによる動的アクセシビリティ検査。examination#1265）

// LINE連携の画面（examination#706）。コードの発行までを確認する。LINE側の操作（コードの送信）は対象外
const PAGE_PATH = "/settings/line-link/";

test("認証済みでLINE連携の画面が表示され、友だち追加のリンクがある", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto(PAGE_PATH);
  console.log(`到達したURL: ${page.url()}`);
  await expect(page.getByRole("heading", { name: "LINE連携" })).toBeVisible();
  const link = page.getByRole("link", { name: "LINE公式アカウントを開く" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", /^https:\/\//);
  await captureScreenshot(page, testInfo, "line-link", "LINE連携（認証済み）");
});

test("ワンタイムコードを発行すると、6桁の数字が表示される", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto(PAGE_PATH);
  await page.getByRole("button", { name: "コードを発行" }).click();
  await expect(page.locator("code")).toHaveText(/^\d{6}$/);
  await expect(page.getByRole("button", { name: "コピー" })).toBeVisible();
  await captureScreenshot(page, testInfo, "line-link-code", "LINE連携（コード発行後）");
});

// 新しい違反だけを失敗にする。現状の違反は knownViolationIds に登録し、段階的に解消する
test("axeでアクセシビリティの新しい違反が無い", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto(PAGE_PATH);
  await expect(page.getByRole("heading", { name: "LINE連携" })).toBeVisible();
  // svg-img-alt: QRコードのSVGに代替テキストが無かった。画面側は、titleを足して直した（examination#706）。
  // E2Eは、デプロイ前の本番に対して動くため、デプロイ後に、この登録を外す
  await runAxeCheck(page, testInfo, "line-link", { AxeBuilder, knownViolationIds: ["svg-img-alt"] });
});
