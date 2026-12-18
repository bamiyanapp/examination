import { mergeTests } from "@playwright/test";
import { test as csp } from "./cspFixture.js"; // symlink（CSP違反があれば、テストを失敗させる。examination#719）
import { test as coverage, expect } from "./coverageFixture.js"; // symlink

const test = mergeTests(csp, coverage);
import { loginAsE2ETestUser } from "./auth.js";
import { captureScreenshot } from "./screenshot.js";
import AxeBuilder from "@axe-core/playwright";
import { runAxeCheck } from "./axeCheck.js"; // symlink（axeによる動的アクセシビリティ検査。examination#1265）

// テスト専用家族（examination#413）のスコープ内でのみ追加・削除を行う。
// example.com（RFC 2606で予約された文書用ドメイン）のメールアドレスを、
// 実行のたびに一意になるようタイムスタンプ付きで生成し、実在の人物の
// メールアドレスとは無関係であることを明確にする。テスト自身が追加した
// レコードはテスト内で必ず削除し（後片付け）、実在の家族の許可メール
// アドレスには一切触れない
const testEmail = `e2e-test-${Date.now()}@example.com`;

// 打ち切られた実行（CIの取り消し・5xx等）が残した、テスト用アドレスを片付ける（examination#1138）。
// 実行中の別のCIが追加したアドレスを消さないよう、30分以上前に作られたものだけを対象にする。
// 「e2e-test@example.com」（セットアップ用）は、時刻を含まないため、対象外
const STALE_AFTER_MS = 30 * 60 * 1000;
const STALE_TEST_EMAIL = /e2e-test-(\d+)@example\.com/;

test("古いテスト用アドレスを片付ける", async ({ page, context }) => {
  test.setTimeout(180_000);
  await loginAsE2ETestUser(context);
  await page.goto("/settings/allowed-emails/");
  await expect(page.getByRole("heading", { name: "閲覧許可メールアドレスの管理" })).toBeVisible();

  const staleBefore = Date.now() - STALE_AFTER_MS;
  const rows = page.getByRole("listitem").filter({ hasText: STALE_TEST_EMAIL });
  for (;;) {
    const count = await rows.count();
    let target = null;
    for (let i = 0; i < count && target === null; i += 1) {
      const match = STALE_TEST_EMAIL.exec(await rows.nth(i).innerText());
      if (match && Number(match[1]) < staleBefore) target = { index: i, email: match[0] };
    }
    if (target === null) break;
    await rows.nth(target.index).getByRole("button", { name: "削除" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: target.email })).toHaveCount(0);
  }
});

test("認証済みで許可メールアドレスの追加・削除ができる", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/settings/allowed-emails/");
  // アサーションが失敗しても、認証後に実際どのページへ到達したかを
  // Job Summary/PRコメント（reusable-ci.ymlのスクリーンショット報告機能）で
  // 確認できるよう、アサーションより先に撮影する
  console.log(`到達したURL: ${page.url()}`);
  await expect(page.getByRole("heading", { name: "閲覧許可メールアドレスの管理" })).toBeVisible();
  await captureScreenshot(page, testInfo, "allowed-emails-list", "閲覧許可メールアドレスの管理（認証済み）");

  await page.getByPlaceholder("追加するメールアドレス").fill(testEmail);
  await page.getByRole("button", { name: "追加" }).click();

  const addedRow = page.getByRole("listitem").filter({ hasText: testEmail });
  try {
    await expect(addedRow).toBeVisible();
    await captureScreenshot(page, testInfo, "allowed-emails-added", "閲覧許可メールアドレスの管理（テスト用アドレス追加後）");
  } finally {
    // 後片付け: 追加したテスト用アドレスを削除する（実在の家族データには一切触れない）。
    // 上のtry内のアサーションが失敗した場合でも、テストデータを残さないよう必ず実行する
    await addedRow.getByRole("button", { name: "削除" }).click();
    await expect(addedRow).toBeHidden();
  }
});

test("ユーザーメニューからページ共有モーダルを開ける", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/settings/allowed-emails/");
  await expect(page.getByRole("heading", { name: "閲覧許可メールアドレスの管理" })).toBeVisible();

  // iOS Safariのタップ時フォーカス挙動対応（examination#349）により、
  // ボタンをクリックするとCSSの:focus-withinでドロップダウンが開く
  const userMenuButton = page.locator(".user-menu button").first();
  await userMenuButton.click();
  await expect(page.getByRole("button", { name: "このページを共有" })).toBeVisible();
  await captureScreenshot(page, testInfo, "allowed-emails-user-menu", "閲覧許可メールアドレスの管理（ユーザーメニューを開いた直後）");

  await page.getByRole("button", { name: "このページを共有" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("このページを共有")).toBeVisible();
  await expect(dialog.getByText(/\/$/)).toBeVisible();

  // モーダルヘッダーの閉じるアイコン（aria-label="閉じる"）とフッターの
  // 「閉じる」ボタンの両方がロール名で一致するため、dialog配下のボタンに
  // 絞った上で最後（フッター側）を明示的に選ぶ（examination#631と同じ対応）
  await dialog.getByRole("button", { name: "閉じる" }).last().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("「← トップに戻る」リンクからサイトトップへ遷移できる", async ({ page, context }) => {
  await loginAsE2ETestUser(context);
  await page.goto("/settings/allowed-emails/");
  await expect(page.getByRole("heading", { name: "閲覧許可メールアドレスの管理" })).toBeVisible();

  await page.getByRole("link", { name: "← トップに戻る" }).click();
  await expect(page).toHaveURL(/\/$/);
});

// 新しい違反だけを失敗にする。現状の違反は knownViolationIds に登録し、段階的に解消する。
// 失敗の理由（違反のID・影響度・件数）は、PRのコメントに出る
test("axeでアクセシビリティの新しい違反が無い", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/settings/allowed-emails/");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await runAxeCheck(page, testInfo, "allowed-emails", {
    AxeBuilder,
    knownViolationIds: [
      // 「← トップに戻る」（dev-standardsのBackToTop）を<nav>にした版（v2.219.3）は、
      // E2Eが検査する本番にデプロイされるまで反映されない。デプロイ後に、この登録を外す
      "region",
    ],
  });
});
