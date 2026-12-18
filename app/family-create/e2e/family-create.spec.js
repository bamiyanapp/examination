import { mergeTests } from "@playwright/test";
import { test as csp } from "./cspFixture.js"; // symlink（CSP違反があれば、テストを失敗させる。examination#719）
import { test as coverage, expect } from "./coverageFixture.js"; // symlink

const test = mergeTests(csp, coverage);
import { loginAsE2ETestUser } from "./auth.js";
import { captureScreenshot } from "./screenshot.js";
import AxeBuilder from "@axe-core/playwright";
import { runAxeCheck } from "./axeCheck.js"; // symlink（axeによる動的アクセシビリティ検査。examination#1265）

test("認証済みで家族の新規作成ができる", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);

  // examination#413の共有E2Eテストユーザーは既にテスト家族へ所属済み（他の全E2E
  // テストが依存する共有フィクスチャのため、このテストのためだけに所属状態を
  // 変更する訳にはいかない）。checkAuth.js側に用意したテスト専用経路
  // （examination#419）を有効にするヘッダーをここで注入する。実際の呼び出し元
  // メールアドレスではなく使い捨ての合成メールアドレスを「作成した家族の唯一の
  // メンバー」として扱い、作成直後にサーバー側でその場で削除するため、共有
  // フィクスチャの所属状態には一切影響を与えない（詳細はcheckAuth.jsの
  // createFamily・handleFamiliesApiのコメント参照）
  await page.route("**/_families", (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-e2e-test": "true" } })
  );

  await page.goto("/family-create/");
  // アサーションが失敗しても、認証後に実際どのページへ到達したかを
  // Job Summary/PRコメント（reusable-ci.ymlのスクリーンショット報告機能）で
  // 確認できるよう、アサーションより先に撮影する
  console.log(`到達したURL: ${page.url()}`);
  await expect(page.getByRole("heading", { name: "家族の新規作成" })).toBeVisible();
  await captureScreenshot(page, testInfo, "family-create-form", "家族の新規作成（認証済み）");

  await page.getByPlaceholder("例: 小学校受験の面接").fill("E2Eテスト用シチュエーション");
  const [response] = await Promise.all([
    page.waitForResponse((res) => res.url().endsWith("/_families") && res.request().method() === "POST"),
    page.getByRole("button", { name: "作成する" }).click(),
  ]);
  // アサーションが失敗した際に原因を切り分けられるよう、バックエンド（テスト専用
  // 使い捨て経路、examination#419）からの実際のレスポンスをログへ残す
  const responseBody = await response.json().catch(() => null);
  console.log(`/_families レスポンス: status=${response.status()} body=${JSON.stringify(responseBody)}`);

  await expect(page.getByRole("alert")).toContainText("を作成しました");
  await captureScreenshot(page, testInfo, "family-create-success", "家族の新規作成（作成成功後）");
});

test("既に家族に所属済みのアカウントでは「既に参加済み」の案内が表示される", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);

  // このテストではx-e2e-testヘッダーを注入しない。共有E2Eテストユーザー
  // （examination#413）は既にテスト家族へ所属済みのため、通常の経路で
  // 送信するとcheckAuth.js側がALREADY_IN_FAMILY_MESSAGEを返す
  // （FamilyCreate.tsxのalreadyInFamily分岐）ことを確認する
  await page.goto("/family-create/");
  await expect(page.getByRole("heading", { name: "家族の新規作成" })).toBeVisible();

  await page.getByPlaceholder("例: 小学校受験の面接").fill("E2Eテスト用シチュエーション（所属済み確認）");
  await page.getByRole("button", { name: "作成する" }).click();

  await expect(page.getByRole("alert")).toContainText("既に家族に参加済みです");
  await captureScreenshot(page, testInfo, "family-create-already-in-family", "家族の新規作成（既に所属済みの案内）");
});

// 新しい違反だけを失敗にする。現状の違反は knownViolationIds に登録し、段階的に解消する。
// 失敗の理由（違反のID・影響度・件数）は、PRのコメントに出る
test("axeでアクセシビリティの新しい違反が無い", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/family-create/");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await runAxeCheck(page, testInfo, "family-create", {
    AxeBuilder,
    knownViolationIds: [
      // 「← トップに戻る」（dev-standardsのBackToTop）を<nav>にした版（v2.219.3）は、
      // E2Eが検査する本番にデプロイされるまで反映されない。デプロイ後に、この登録を外す
      "region",
    ],
  });
});
