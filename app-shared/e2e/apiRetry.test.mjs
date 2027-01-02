// apiRetry.js（E2EのAPI呼び出しの再試行。examination#1389）のテスト。
// 実行: node --test app-shared/e2e/apiRetry.test.mjs
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { installApiRetry, isApiUrl, retryApiRoute } from "./apiRetry.js";

const BASE_URL = "https://site.example.com";
const API_URL = "https://abc123.execute-api.us-east-1.amazonaws.com/schools";

// Playwrightのrouteの代わり。statusesの順に、応答を返す（Errorを混ぜると、fetchが失敗する）
function fakeRoute(method, statuses) {
  const calls = { fetch: 0, fulfilled: null, aborted: 0 };
  const route = {
    request: () => ({ method: () => method, url: () => API_URL }),
    fetch: async () => {
      const status = statuses[calls.fetch];
      calls.fetch += 1;
      if (status instanceof Error) throw status;
      return { status: () => status };
    },
    fulfill: async ({ response }) => {
      calls.fulfilled = response.status();
    },
    abort: async () => {
      calls.aborted += 1;
    },
  };
  return { route, calls };
}

// 待ちは、実際には待たずに、長さだけを記録する
function fakeSleep() {
  const waits = [];
  return { waits, sleep: async (ms) => waits.push(ms) };
}

async function run(method, statuses) {
  const { route, calls } = fakeRoute(method, statuses);
  const { waits, sleep } = fakeSleep();
  await retryApiRoute(route, { sleep, log: () => {} });
  return { ...calls, waits };
}

test("成功した応答は、再試行せず、そのまま返す", async () => {
  const result = await run("GET", [200]);
  assert.deepEqual(result, { fetch: 1, fulfilled: 200, aborted: 0, waits: [] });
});

test("429は、書き込みでも、待ちを伸ばしながら再試行する", async () => {
  const result = await run("POST", [429, 429, 201]);
  assert.deepEqual(result, { fetch: 3, fulfilled: 201, aborted: 0, waits: [500, 1000] });
});

test("読み取りの5xxは、再試行する", async () => {
  const result = await run("GET", [503, 200]);
  assert.deepEqual(result, { fetch: 2, fulfilled: 200, aborted: 0, waits: [500] });
});

test("再試行は最大3回。直らなければ、最後の応答を返す", async () => {
  const result = await run("GET", [500, 502, 503, 504, 200]);
  assert.deepEqual(result, { fetch: 4, fulfilled: 504, aborted: 0, waits: [500, 1000, 2000] });
});

test("書き込みの5xxは、二重の書き込みを避けるため、再試行しない", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const result = await run(method, [503, 200]);
    assert.equal(result.fetch, 1, method);
    assert.equal(result.fulfilled, 503, method);
  }
});

test("429・5xx以外のエラーは、再試行しない", async () => {
  const result = await run("GET", [404, 200]);
  assert.deepEqual(result, { fetch: 1, fulfilled: 404, aborted: 0, waits: [] });
});

test("取得そのものが失敗したら、通信の失敗として中断する（テストの終了後でも、例外を出さない）", async () => {
  const result = await run("GET", [new Error("Target page, context or browser has been closed")]);
  assert.deepEqual(result, { fetch: 1, fulfilled: null, aborted: 1, waits: [] });
});

test("対象は、API Gatewayと、サイトの/_で始まるAPIだけ", () => {
  assert.equal(isApiUrl(new URL(API_URL), BASE_URL), true);
  assert.equal(isApiUrl(new URL(`${BASE_URL}/_families`), BASE_URL), true);
  assert.equal(isApiUrl(new URL(`${BASE_URL}/education/`), BASE_URL), false);
  assert.equal(isApiUrl(new URL(`${BASE_URL}/assets/index.js`), BASE_URL), false);
  assert.equal(isApiUrl(new URL("https://other.example.com/_me"), BASE_URL), false);
  assert.equal(isApiUrl(new URL("https://execute-api.us-east-1.amazonaws.com.example.com/x"), BASE_URL), false);
});

test("同じcontextへの登録は、1回だけ", async () => {
  let registered = 0;
  const context = { route: async () => (registered += 1) };
  await installApiRetry(context, { baseURL: BASE_URL });
  await installApiRetry(context, { baseURL: BASE_URL });
  assert.equal(registered, 1);
});

// auth.jsはsymlinkで共有するため、--preserve-symlinksの下では、各アプリのe2e/にapiRetry.jsが無いと読み込めない
test("auth.jsを共有するすべてのアプリに、apiRetry.jsのsymlinkがある", () => {
  const appsDir = new URL("../../app/", import.meta.url);
  const apps = readdirSync(appsDir).filter((app) => existsSync(new URL(`${app}/e2e/auth.js`, appsDir)));
  assert.ok(apps.length > 0);
  for (const app of apps) {
    assert.ok(existsSync(new URL(`${app}/e2e/apiRetry.js`, appsDir)), app);
  }
});
