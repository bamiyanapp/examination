"use strict";

const crypto = require("crypto");

// 家族の作成・削除とbot-stack内部APIへの通知（examination#708: checkAuth.jsから抽出）。
// allowedEmails.jsと同じファクトリ形式で、DynamoDBクライアント・コマンド・
// 許可メール処理・https・設定を注入する。挙動は抽出前と変えていない。
function createFamilies({
  ddb,
  PutItemCommand,
  DeleteItemCommand,
  tableName,
  isAllowedEmail,
  addAllowedEmail,
  removeAllowedEmail,
  https,
  botApiHostname,
  internalApiSecret,
}) {
  const FAMILIES_TABLE = tableName;
  const SITUATION_MAX_LENGTH = 50;
  const BOT_API_HOSTNAME = botApiHostname;
  const config = { internalApiSecret };
  // 家族新規作成ページ（app/family-create/）のパス。ログイン済みでありさえすれば
  // isAllowedEmailの対象外として個別に許可する必要があるため定数化する
  // （examination#258、isFamilyCreatePath参照）
  const FAMILY_CREATE_PATH_PREFIX = "/family-create/";

  // 家族新規作成ページ（/family-create/）は、まだどの家族にも所属していない
  // ログイン済みユーザーがアクセスする入口のため、isAllowedEmailの対象外として
  // 個別に許可する（examination#258。以前は招待済みメールアドレスのみに限定して
  // いたが、公開サービスとして構わないとの判断により誰でも作成できるようにした）
  function isFamilyCreatePath(uri) {
    return uri === "/family-create" || uri.startsWith(FAMILY_CREATE_PATH_PREFIX);
  }

  // slug自体はランダムな短縮IDとし、入力内容から機械的に導出しない
  function generateFamilySlug() {
    return crypto.randomBytes(6).toString("hex");
  }

  // 新しい家族が作成されたことをbot-stackの内部API（新規家族登録の通知、
  // examination#259）へ知らせる。同じ呼び出しで、入力されたシチュエーションを
  // examination-family-profileへ種として保存する（examination#305、家族名と
  // シチュエーションの統合。以降は/settings/profile-edit/で編集できる）。
  // site-stackとbot-stackは別Serverless serviceのため、共有シークレット
  // （X-Internal-Secretヘッダー）で認証する。ベストエフォートであり、失敗しても
  // 家族作成自体は成功として扱う（呼び出し元はawaitするだけでよく、例外は投げない）。
  // Lambda@Edgeの実行時間予算を圧迫しないよう3秒でタイムアウトする
  function notifyFamilyCreated(email, situation, familySlug) {
    return new Promise((resolve) => {
      const body = JSON.stringify({ email, situation, familySlug });
      const req = https.request(
        {
          hostname: BOT_API_HOSTNAME,
          path: "/internal/notify-family-created",
          method: "POST",
          timeout: 3000,
          headers: {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(body),
            "X-Internal-Secret": config.internalApiSecret,
          },
        },
        (res) => {
          res.resume(); // ボディを読み捨ててソケットを解放する（内容は使わない）
          resolve();
        }
      );
      req.on("timeout", () => req.destroy());
      req.on("error", (error) => {
        console.warn("Family-created notification failed", error.message);
        resolve();
      });
      req.end(body);
    });
  }

  // 家族の退会（最後の1人が自分自身を削除する操作）に伴うデータ全削除を
  // bot-stackの内部API（examination#284）へ依頼する。notifyFamilyCreatedと
  // 異なりこちらは破壊的操作の一部であり、失敗時は呼び出し元が家族の削除自体を
  // 中断できるよう成否をboolean で返す（例外は投げない）。QueryとDeleteItemを
  // 複数回繰り返すため、通知（3秒）より長めの8秒でタイムアウトする
  function deleteFamilyDataRemote(familySlug, email) {
    return new Promise((resolve) => {
      const body = JSON.stringify({ familySlug, email });
      const req = https.request(
        {
          hostname: BOT_API_HOSTNAME,
          path: "/internal/delete-family-data",
          method: "POST",
          timeout: 8000,
          headers: {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(body),
            "X-Internal-Secret": config.internalApiSecret,
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode >= 200 && res.statusCode < 300);
        }
      );
      req.on("timeout", () => {
        req.destroy();
        resolve(false);
      });
      req.on("error", (error) => {
        console.error("Family data deletion failed", error.message);
        resolve(false);
      });
      req.end(body);
    });
  }

  async function deleteFamily(slug) {
    await ddb.send(new DeleteItemCommand({ TableName: FAMILIES_TABLE, Key: { slug: { S: slug } } }));
  }

  // 家族の新規作成（examination#44・#258）。未所属であれば、examination-families
  // へ新規行を作成し、作成者自身を新しい家族の最初のメンバーとして
  // examination-allowed-emailsへ追加する。公開サービスとして構わないとの判断の
  // ため、招待の有無は問わずログイン済みであれば実行できる。
  //
  // 入力するのは「家族名」ではなく「シチュエーション」（例:
  // 「小学校受験の面接」）とする（examination#305、家族名とシチュエーションの
  // 統合）。以前は家族名の一意性をここでチェックしていたが、シチュエーションは
  // 複数家族で重複しても問題ない自由記述のため一意性チェックは行わない。
  // examination-familiesにはシチュエーション自体を保存せず（重複した状態を
  // 持たせないため）、slug・作成者情報のみを保持する。シチュエーションの正本は
  // examination-family-profile（bot-stack）で、成功時に呼ぶbot-stackの内部API
  // （notifyFamilyCreated、サイト運営者へのLINE通知も兼ねる、examination#259）が
  // 種として保存する
  // examination#419。app/family-createのE2Eテストは「まだどの家族にも所属していない」
  // アカウントでなければ検証できないが、examination#413の共有E2Eテストユーザーは
  // 既にテスト家族へ所属済み（voice-practice等、他の全E2Eテストが依存する共有
  // フィクスチャのため、このテストのためだけに所属状態を変更する訳にはいかない）。
  // isE2ETestがtrueの場合（呼び出し元がhandleFamiliesApiで検証済み）、実際の
  // 呼び出し元メールアドレスではなく使い捨ての合成メールアドレスを「作成した家族の
  // 唯一のメンバー」として扱うことで、共有フィクスチャの所属状態に一切影響を
  // 与えずに済む。作成後は実データへの副作用を残さないようその場で削除し、
  // 本番運用者への誤通知を避けるためnotifyFamilyCreatedも呼ばない。これにより
  // モックを作らず実際のDynamoDB書き込み・削除ロジックまで検証できる
  async function createFamily({ email, situation, isE2ETest }) {
    if (!isE2ETest && (await isAllowedEmail(email))) {
      return { status: 400, error: "既に家族に所属しています" };
    }
    const trimmedSituation = String(situation || "").trim().slice(0, SITUATION_MAX_LENGTH);
    if (!trimmedSituation) {
      return { status: 400, error: "シチュエーションを入力してください" };
    }
    const slug = generateFamilySlug();
    const memberEmail = isE2ETest ? `e2e-test-family-create-${slug}@example.com` : email;
    await ddb.send(
      new PutItemCommand({
        TableName: FAMILIES_TABLE,
        Item: {
          slug: { S: slug },
          createdBy: { S: memberEmail },
          createdAt: { S: new Date().toISOString() },
        },
        ConditionExpression: "attribute_not_exists(slug)",
      })
    );
    await addAllowedEmail(memberEmail, memberEmail, slug);
    if (isE2ETest) {
      await removeAllowedEmail(memberEmail);
      await deleteFamily(slug);
    } else {
      await notifyFamilyCreated(email, trimmedSituation, slug);
    }
    return { slug, situation: trimmedSituation };
  }

  return { isFamilyCreatePath, deleteFamily, deleteFamilyDataRemote, createFamily };
}

module.exports = { createFamilies };
