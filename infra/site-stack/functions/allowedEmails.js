"use strict";

// 許可メール（家族メンバー）のデータアクセス（examination#708: checkAuth.jsから抽出）。
// csrfNonce.js等と同じファクトリ形式で、DynamoDBクライアントとコマンドを注入する。
// キャッシュ・TTL・エラー時の扱いは抽出前と変えていない。
function createAllowedEmails({ ddb, GetItemCommand, PutItemCommand, DeleteItemCommand, ScanCommand, collectItems, tableName }) {
  // emailごとの許可判定を短時間キャッシュする。Lambda@Edgeの実行環境はエッジロケーション・
  // CacheBehaviorの関連付けごとに独立したコンテナのため、/_admin/emailsでの追加・削除や
  // 家族の新規作成（POST /_families）はこのTTLを上限に各エッジへ順次反映される
  // （即時グローバル反映はしない設計）。家族作成直後に他ページへ遷移すると別コンテナへ
  // ルーティングされ、作成した本人がまだ許可されていないと判定されることがあった
  // （examination#267）ため、60秒から15秒へ短縮し体感の待ち時間を減らした
  const ALLOW_CACHE_TTL_MS = 15_000;
  const allowCache = new Map();

  function invalidateAllowCache(email) {
    allowCache.delete(String(email).toLowerCase());
  }

  // isAllowedEmailと同じキャッシュ・GetItemを使い、家族単位の管理API
  // （examination#243）が必要とするfamilySlugもあわせて返す
  async function getAllowedEmailRecord(email) {
    if (!email) return null;
    const key = String(email).toLowerCase();
    const cached = allowCache.get(key);
    const now = Date.now();
    if (cached && cached.expiresAt > now) {
      return cached.allowed ? { familySlug: cached.familySlug || "" } : null;
    }
    let allowed;
    let familySlug = "";
    try {
      const result = await ddb.send(
        new GetItemCommand({
          TableName: tableName,
          Key: { email: { S: key } },
        })
      );
      allowed = Boolean(result.Item);
      familySlug = (allowed && result.Item.familySlug && result.Item.familySlug.S) || "";
    } catch (error) {
      console.error("DynamoDB GetItem failed", error.message);
      allowed = false;
    }
    allowCache.set(key, { allowed, familySlug, expiresAt: now + ALLOW_CACHE_TTL_MS });
    return allowed ? { familySlug } : null;
  }

  async function isAllowedEmail(email) {
    return Boolean(await getAllowedEmailRecord(email));
  }

  // 家族単位のメンバー管理（examination#243）。familySlugが一致する行のみを返す。
  // AllowedEmailsTableのPKはemailのためQueryは使えず、Scan＋FilterExpressionで
  // 絞り込む（家族の人数規模ではこれで十分、interviewQuestionsStore.js等と同じ方針）
  async function listAllowedEmails(familySlug) {
    const items = await collectItems(ddb, ScanCommand, {
      TableName: tableName,
      FilterExpression: "familySlug = :slug",
      ExpressionAttributeValues: { ":slug": { S: familySlug } },
    });
    return items
      .map((item) => ({
        email: item.email && item.email.S,
        addedBy: (item.addedBy && item.addedBy.S) || "",
        addedAt: (item.addedAt && item.addedAt.S) || "",
      }))
      .sort((a, b) => a.email.localeCompare(b.email));
  }

  // familySlugは家族新規作成（examination#242）からのみ渡される。既存の
  // /_admin/emailsからの呼び出し（家族単位化はexamination#243で対応）は
  // familySlugを渡さず、これまで通りfamilySlug無しのレコードのままにする
  async function addAllowedEmail(email, addedBy, familySlug) {
    const key = String(email).toLowerCase();
    const item = {
      email: { S: key },
      addedBy: { S: String(addedBy || "") },
      addedAt: { S: new Date().toISOString() },
    };
    if (familySlug) {
      item.familySlug = { S: familySlug };
    }
    await ddb.send(new PutItemCommand({ TableName: tableName, Item: item }));
    invalidateAllowCache(key);
  }

  async function removeAllowedEmail(email) {
    const key = String(email).toLowerCase();
    await ddb.send(
      new DeleteItemCommand({
        TableName: tableName,
        Key: { email: { S: key } },
      })
    );
    invalidateAllowCache(key);
  }

  return {
    getAllowedEmailRecord,
    isAllowedEmail,
    listAllowedEmails,
    addAllowedEmail,
    removeAllowedEmail,
    invalidateAllowCache,
  };
}

module.exports = { createAllowedEmails };
