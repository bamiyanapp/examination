import { mergeTests } from "@playwright/test";
import { test as csp } from "./cspFixture.js"; // symlink（CSP違反があれば、テストを失敗させる。examination#719）
import { test as coverage, expect } from "./coverageFixture.js"; // symlink

const test = mergeTests(csp, coverage);
import { loginAsE2ETestUser } from "./auth.js";
import { captureScreenshot } from "./screenshot.js";
import AxeBuilder from "@axe-core/playwright";
import { runAxeCheck } from "./axeCheck.js"; // symlink（axeによる動的アクセシビリティ検査。examination#1265）

test("認証済みで模擬面接記録の一覧が表示される", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/education/mock-interviews/");
  // アサーションが失敗しても、認証後に実際どのページへ到達したかを
  // Job Summary/PRコメント（reusable-ci.ymlのスクリーンショット報告機能）で
  // 確認できるよう、アサーションより先に撮影する
  console.log(`到達したURL: ${page.url()}`);
  await expect(page.getByRole("heading", { name: "模擬面接記録" })).toBeVisible();
  await captureScreenshot(page, testInfo, "mock-interviews-list", "模擬面接記録（認証済み）");
});

test("ユーザーメニューからページ共有モーダルを開ける", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/education/mock-interviews/");
  await expect(page.getByRole("heading", { name: "模擬面接記録" })).toBeVisible();

  // iOS Safariのタップ時フォーカス挙動対応（examination#349）により、
  // ボタンをクリックするとCSSの:focus-withinでドロップダウンが開く
  const userMenuButton = page.locator(".user-menu button").first();
  await userMenuButton.click();
  await expect(page.getByRole("button", { name: "このページを共有" })).toBeVisible();
  await captureScreenshot(page, testInfo, "mock-interviews-user-menu", "模擬面接記録（ユーザーメニューを開いた直後）");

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
  await page.goto("/education/mock-interviews/");
  await expect(page.getByRole("heading", { name: "模擬面接記録" })).toBeVisible();

  await page.getByRole("link", { name: "← トップに戻る" }).click();
  await expect(page).toHaveURL(/\/$/);
});

// 「次の想定問答の案を作る」の動き（examination#645）。バックエンドの通信（記録の取得・案の生成・
// 想定問答の登録）は、テスト内で差し替える。本番のデータを増やさず、実際のAIも呼ばないため。
// 差し替えた通信が、Service Workerに取られないよう、この中のテストだけ、Service Workerを無効にする
const API_PATTERN = (path) => new RegExp(`execute-api\\.[a-z0-9-]+\\.amazonaws\\.com${path}$`);
const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
};
const SAMPLE_RECORD = {
  sessionId: "1700000000000-abcd1234",
  role: "母",
  situation: "保護者面接の練習（E2Eの差し替え）",
  schoolCharacteristics: "",
  channel: "line",
  summary: "・よかった点\n・改善が必要な点",
  createdAt: "2026-01-01T00:00:00.000Z",
};

// 事前確認（OPTIONS）には、本文なしで答える。それ以外は、JSONで答える
function answer(route, body, status = 200) {
  if (route.request().method() === "OPTIONS") {
    return route.fulfill({ status: 204, headers: CORS_HEADERS });
  }
  return route.fulfill({
    status,
    headers: { ...CORS_HEADERS, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test.describe("次の想定問答の案（通信を差し替える）", () => {
  test.use({ serviceWorkers: "block" });

  test("案を作り、編集して登録できる。「登録しない」で案を消せる", async ({ page, context }, testInfo) => {
    await loginAsE2ETestUser(context);
    let registered = null;
    await page.route(API_PATTERN("/mock-interviews"), (route) => answer(route, { summaries: [SAMPLE_RECORD] }));
    await page.route(API_PATTERN("/mock-interviews/suggest-questions"), (route) =>
      answer(route, {
        suggestions: [
          { targetPerson: "母", question: "お子さんの長所は？", answer: "好奇心が強いです" },
          { targetPerson: "母", question: "通学の方法は？", answer: "" },
        ],
      })
    );
    await page.route(API_PATTERN("/interview-questions"), (route) => {
      if (route.request().method() === "POST") registered = JSON.parse(route.request().postData() || "{}");
      return answer(route, { question: {} });
    });

    await page.goto("/education/mock-interviews/");
    await expect(page.getByText(SAMPLE_RECORD.situation)).toBeVisible();
    await page.getByRole("button", { name: "次の想定問答の案を作る" }).click();

    const questions = page.getByLabel("質問");
    await expect(questions).toHaveCount(2);
    await expect(questions.first()).toHaveValue("お子さんの長所は？");
    // 回答が空の案は、回答を入れるまで、登録できない
    await expect(page.getByRole("button", { name: "想定問答に登録" }).nth(1)).toBeDisabled();
    await captureScreenshot(page, testInfo, "mock-interviews-suggestions", "次の想定問答の案（通信を差し替えた表示）");

    await questions.first().fill("お子さんの長所を教えてください");
    await page.getByRole("button", { name: "想定問答に登録" }).first().click();
    await expect(page.getByText("登録しました: お子さんの長所を教えてください")).toBeVisible();
    expect(registered).toEqual({
      targetPerson: "母",
      question: "お子さんの長所を教えてください",
      answer: "好奇心が強いです",
    });

    await page.getByRole("button", { name: "登録しない" }).click();
    await expect(page.getByLabel("質問")).toHaveCount(0);
  });

  test("案の生成に失敗したら、日本語の案内を出す。登録に失敗したら、入力を残す", async ({ page, context }) => {
    await loginAsE2ETestUser(context);
    let suggestCalls = 0;
    await page.route(API_PATTERN("/mock-interviews"), (route) => answer(route, { summaries: [SAMPLE_RECORD] }));
    await page.route(API_PATTERN("/mock-interviews/suggest-questions"), (route) => {
      suggestCalls += 1;
      if (suggestCalls === 1) {
        return answer(route, { error: "本日のAI応答生成の上限（100回）に達しました。日付が変わってからお試しください。" }, 429);
      }
      return answer(route, { suggestions: [{ targetPerson: "母", question: "通学の方法は？", answer: "電車です" }] });
    });
    await page.route(API_PATTERN("/interview-questions"), (route) => answer(route, {}, 500));

    await page.goto("/education/mock-interviews/");
    await page.getByRole("button", { name: "次の想定問答の案を作る" }).click();
    await expect(page.getByRole("alert")).toContainText("本日のAI応答生成の上限（100回）に達しました。");

    await page.getByRole("button", { name: "次の想定問答の案を作る" }).click();
    await page.getByRole("button", { name: "想定問答に登録" }).click();
    await expect(page.getByRole("alert")).toContainText("想定問答の登録に失敗しました（500）");
    await expect(page.getByLabel("質問")).toHaveValue("通学の方法は？");
  });
});

// 新しい違反だけを失敗にする。現状の違反は knownViolationIds に登録し、段階的に解消する。
// 失敗の理由（違反のID・影響度・件数）は、PRのコメントに出る
test("axeでアクセシビリティの新しい違反が無い", async ({ page, context }, testInfo) => {
  await loginAsE2ETestUser(context);
  await page.goto("/education/mock-interviews/");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await runAxeCheck(page, testInfo, "mock-interviews", {
    AxeBuilder,
    knownViolationIds: [],
  });
});
