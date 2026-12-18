"use strict";

// 許可メール管理APIと家族新規作成API（examination#708: checkAuth.jsから抽出）。
// allowedEmails.js・families.js・lineLink.js・userSessionApi.jsと同じ
// ファクトリ形式で、認証確認・データアクセス・応答生成を注入する。
// 挙動は抽出前と変えていない。
function createAdminApi({
  verifyIdTokenFromCookie,
  getAllowedEmailRecord,
  isAllowedEmail,
  listAllowedEmails,
  addAllowedEmail,
  removeAllowedEmail,
  deleteFamily,
  deleteFamilyDataRemote,
  createFamily,
  e2eTestUserEmail,
  e2eTestHeader,
  forbiddenResponse,
  jsonResponse,
  parseJsonBody,
}) {
  const E2E_TEST_USER_EMAIL = e2eTestUserEmail;
  const E2E_TEST_HEADER = e2eTestHeader;

  // 既存ロジックのテスト未整備のため、lint導入時点（examination#402）では
  // 挙動を変えるリファクタリングは見送る
  // eslint-disable-next-line sonarjs/super-linear-regex
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // 許可メールアドレスの一覧・追加・削除API。既に許可されているユーザーのみ利用でき、
  // 閲覧・追加・削除は自分の所属家族のメンバーに限定する（examination#243）。
  // 家族の新規作成は招待制ではなく公開登録制のため（examination#258）、この
  // APIに招待関連の操作は無い
  // 既存ロジックのテスト未整備のため、lint導入時点（examination#402）では
  // 挙動を変えるリファクタリングは見送る
  // eslint-disable-next-line complexity, sonarjs/cognitive-complexity
  async function handleAdminEmailsApi(request) {
    const payload = await verifyIdTokenFromCookie(request);
    if (!payload) {
      return forbiddenResponse();
    }
    const requesterEmail = String(payload.email || "").toLowerCase();
    const requesterRecord = await getAllowedEmailRecord(requesterEmail);
    if (!requesterRecord) {
      return forbiddenResponse();
    }
    const familySlug = requesterRecord.familySlug;

    if (request.method === "GET") {
      return jsonResponse(200, "OK", { emails: await listAllowedEmails(familySlug) });
    }

    if (request.method === "POST") {
      const body = parseJsonBody(request);
      const targetEmail = body && typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const action = body && body.action;

      if (!targetEmail || !EMAIL_PATTERN.test(targetEmail)) {
        return jsonResponse(400, "Bad Request", { error: "メールアドレスが不正です" });
      }

      if (action === "add") {
        // v1は1メール=1家族に限定する（examination#44）。既に別の家族（または自分の
        // 家族）に所属しているメールアドレスをそのまま追加すると、familySlugが
        // 上書きされ他家族から静かに引き抜く形になってしまうため拒否する
        if (await isAllowedEmail(targetEmail)) {
          return jsonResponse(400, "Bad Request", { error: "そのメールアドレスは既に何らかの家族に所属しています" });
        }
        await addAllowedEmail(targetEmail, requesterEmail, familySlug);
        return jsonResponse(200, "OK", { emails: await listAllowedEmails(familySlug) });
      }

      if (action === "remove") {
        if (targetEmail === requesterEmail) {
          // 自分自身の削除は、家族の最後の1人である場合のみ許可し、退会と同時に
          // 家族の全データ（想定問答・模擬面接記録・プロフィール・LINE連携・家族
          // レコード自体）を削除する（examination#284）。他のメンバーが残っている
          // 状態で許可すると、その人たちのデータを本人の同意なく消してしまうため拒否する
          const current = await listAllowedEmails(familySlug);
          if (current.length > 1) {
            return jsonResponse(400, "Bad Request", {
              error: "他のメンバーが残っているため、自分を削除できません。先に他のメンバーを削除してください",
            });
          }
          const deleted = await deleteFamilyDataRemote(familySlug, requesterEmail);
          if (!deleted) {
            return jsonResponse(502, "Bad Gateway", {
              error: "家族データの削除に失敗しました。しばらくしてから再度お試しください",
            });
          }
          await removeAllowedEmail(requesterEmail);
          await deleteFamily(familySlug);
          return jsonResponse(200, "OK", { emails: [], familyDeleted: true });
        }
        // 自分の家族に実際に所属しているメールアドレスかどうかを確認する
        // （examination#243、他家族のメンバーを誤って・意図的に削除できないようにする）。
        const current = await listAllowedEmails(familySlug);
        if (!current.some((item) => item.email === targetEmail)) {
          return jsonResponse(404, "Not Found", { error: "そのメールアドレスは自分の家族に所属していません" });
        }
        await removeAllowedEmail(targetEmail);
        return jsonResponse(200, "OK", { emails: await listAllowedEmails(familySlug) });
      }

      return jsonResponse(400, "Bad Request", { error: "actionはaddまたはremoveを指定してください" });
    }

    return { status: "405", statusDescription: "Method Not Allowed", body: "method not allowed" };
  }

  // 家族の新規作成API（examination#242・#258）。他の管理系APIと異なり、意図的に
  // isAllowedEmailのチェックを行わない（このAPIの対象者はまだ許可されていない
  // ユーザーそのものであるため）。ログイン済み（Googleアカウントのemailクレームが
  // 検証できること）でありさえすれば実行できる（公開登録制、招待は不要）
  async function handleFamiliesApi(request) {
    const payload = await verifyIdTokenFromCookie(request);
    if (!payload) {
      return forbiddenResponse();
    }
    if (request.method !== "POST") {
      return { status: "405", statusDescription: "Method Not Allowed", body: "method not allowed" };
    }
    const requesterEmail = String(payload.email || "").toLowerCase();
    // examination#419参照（詳細はcreateFamilyのコメント）。第三者が任意のヘッダーで
    // 本番の重複チェックを回避できないよう、実際にE2Eテストユーザー本人としてログイン
    // できていること（=CI経由でしか知り得ないCognitoパスワードを保有すること）も
    // あわせて要求する
    const isE2ETest = requesterEmail === E2E_TEST_USER_EMAIL && Boolean(request.headers[E2E_TEST_HEADER]?.[0]?.value);
    const body = parseJsonBody(request);
    const situation = body && typeof body.situation === "string" ? body.situation : "";
    const result = await createFamily({ email: requesterEmail, situation, isE2ETest });
    if (result.error) {
      const statusDescription = result.status === 403 ? "Forbidden" : "Bad Request";
      return jsonResponse(result.status, statusDescription, { error: result.error });
    }
    return jsonResponse(200, "OK", { slug: result.slug, situation: result.situation });
  }

  return { handleAdminEmailsApi, handleFamiliesApi };
}

module.exports = { createAdminApi };
