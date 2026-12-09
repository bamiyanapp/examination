"use strict";

// 外部API（Gemini等）の呼び出しに、1回ごとのタイムアウトと、回数を限ったリトライを付ける（examination#697）。
// 全体の時間は、Lambdaのタイムアウト（25秒）より短い予算に収め、失敗を、自分で処理できるようにする
// （タイムアウトまで待ち続けると、利用者には理由の分からない失敗に見え、LINEのWebhookも失敗する）。
// リトライするのは、一時的な過負荷（429・5xx）だけ。タイムアウトと、4xx（入力の誤り・認証）は、繰り返しても直らない・時間を使うため、リトライしない。
// 1日のAI呼び出しの上限カウント（aiApiLimit）は、利用者の操作1回につき、1回。リトライは、数えない

const RETRYABLE_STATUS = (statusCode) => statusCode === 429 || (statusCode >= 500 && statusCode <= 599);

const isRetryableError = (error) => RETRYABLE_STATUS(error?.statusCode);

const sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * fn(timeoutMs) を、予算の範囲で、最大1回リトライして呼ぶ。
 * @param {(timeoutMs: number) => Promise<any>} fn 1回の試行。渡された timeoutMs 以内に、終わらせる（越えたら、失敗にする）
 * @param {object} [options]
 * @param {number} [options.totalMs] 全体の時間の予算
 * @param {number} [options.attemptMaxMs] 1回の試行の上限
 * @param {number} [options.minRetryMs] リトライに残すべき最低の時間（残りがこれ未満ならリトライしない）
 * @param {number} [options.delayMs] リトライまでの待ち
 */
async function withRetry(fn, { totalMs = 22000, attemptMaxMs = 15000, minRetryMs = 4000, delayMs = 800, isRetryable = isRetryableError, now = Date.now, sleep = sleepMs } = {}) {
  const startedAt = now();
  try {
    return await fn(Math.min(attemptMaxMs, totalMs));
  } catch (error) {
    if (!isRetryable(error)) throw error;
    const remaining = totalMs - (now() - startedAt) - delayMs;
    if (remaining < minRetryMs) throw error;
    await sleep(delayMs);
    return fn(Math.min(attemptMaxMs, remaining));
  }
}

module.exports = { withRetry, isRetryableError };
