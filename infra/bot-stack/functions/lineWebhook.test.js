import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import { mockClient } from "aws-sdk-client-mock";
import { DynamoDBClient, GetItemCommand, PutItemCommand, DeleteItemCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { createRequire } from "node:module";
import { handler } from "./lineWebhook.js";

const { handleTextMessage, freeQuestionDeps } = createRequire(import.meta.url)("./lineWebhook.js");

// このハンドラは、テキストメッセージを1件でも処理すると最終的にreplyMessage
// （geminiConversation.js経由でNode組み込みのhttpsを直接requireする）を呼ぶため、
// CommonJS requireで読み込まれるモジュールをvi.mockで差し替えられない制約
// （notifyFamilyCreated.test.js参照）から、実際のメッセージ処理・返信までは
// 対象外とする。署名検証・リクエストの入口（405/403/400）と、返信対象イベントが
// 0件のケース（ネットワーク呼び出しが発生しない）のみを検証する
const ddbMock = mockClient(DynamoDBClient);
const LINE_CHANNEL_SECRET = "test-line-channel-secret"; // package.jsonのpretest（dev-standardsのgenerate-config-from-env.js）のダミー値と一致させる

beforeEach(() => {
  ddbMock.reset();
});

function sign(rawBody) {
  // テスト専用のダミー値（package.jsonのpretest（dev-standardsのgenerate-config-from-env.js）参照）であり、実際の
  // シークレットではない
  return crypto.createHmac("sha256", LINE_CHANNEL_SECRET).update(rawBody).digest("base64");
}

function event(rawBody, { signature = sign(rawBody), method = "POST" } = {}) {
  return {
    requestContext: { http: { method } },
    headers: signature ? { "x-line-signature": signature } : {},
    body: rawBody,
  };
}

describe("lineWebhook handler", () => {
  it("returns 405 for a non-POST method", async () => {
    const response = await handler(event("{}", { method: "GET" }));
    expect(response.statusCode).toBe(405);
  });

  it("returns 403 when the signature is missing", async () => {
    const response = await handler(event("{}", { signature: null }));
    expect(response.statusCode).toBe(403);
  });

  it("returns 403 when the signature does not match the body", async () => {
    const response = await handler(event("{}", { signature: sign("different body") }));
    expect(response.statusCode).toBe(403);
  });

  it("returns 400 on invalid JSON with a valid signature", async () => {
    const response = await handler(event("{invalid"));
    expect(response.statusCode).toBe(400);
  });

  it("returns 200 OK when there are no events", async () => {
    const response = await handler(event(JSON.stringify({ events: [] })));
    expect(response).toEqual({ statusCode: 200, body: "OK" });
  });

  it("returns 200 OK and skips non-text-message events without any DynamoDB/network call", async () => {
    const response = await handler(
      event(
        JSON.stringify({
          events: [
            { type: "follow", source: { userId: "U1" }, replyToken: "r1" },
            { type: "message", message: { type: "image" }, source: { userId: "U2" }, replyToken: "r2" },
            { type: "message", message: { type: "text", text: "こんにちは" } }, // userId/replyToken無し
          ],
        })
      )
    );

    expect(response).toEqual({ statusCode: 200, body: "OK" });
    expect(ddbMock.calls()).toHaveLength(0);
  });
});


// 学校についての質問（examination#1201）。したいことが読み取れない発言には、選択肢を出す。AIは呼ばない（ネットワークを使わない経路だけを確かめる）
describe("学校についての質問の入口（選択肢・待ち受け）", () => {
  function linked(session) {
    ddbMock.on(GetItemCommand, { TableName: "examination-line-links" }).resolves({ Item: { email: { S: "family@example.com" } } });
    ddbMock.on(GetItemCommand, { TableName: "examination-allowed-emails" }).resolves({ Item: { familySlug: { S: "tanaka" } } });
    ddbMock.on(GetItemCommand, { TableName: "examination-bot-sessions" }).resolves(session ? { Item: session } : {});
  }
  const savedSession = () => ddbMock.commandCalls(PutItemCommand).map((c) => c.args[0].input.Item).find((i) => i.lineUserId?.S === "U1");

  it("したいことが読み取れない発言には、AIを呼ばず、選択肢（学校について質問する・学校選び・面接練習・質問を登録）を返す", async () => {
    linked(null);
    const reply = await handleTextMessage("U1", "こんにちは");
    expect(reply.text).toContain("読み取れませんでした");
    expect(reply.choices).toEqual(["学校について質問する", "学校選び", "面接練習", "質問を登録"]);
    expect(ddbMock.commandCalls(PutItemCommand)).toHaveLength(0);
  });

  it("選択肢の「学校について質問する」を選ぶと、質問の待ち受け（mode: free_question）に入る", async () => {
    linked(null);
    const reply = await handleTextMessage("U1", "学校について質問する");
    expect(reply.text).toContain("聞きたいことを送ってください");
    expect(savedSession().mode.S).toBe("free_question");
  });

  it("質問の待ち受け中に「終了」を送ると、待ち受けを終え、メニューのボタンを返す", async () => {
    linked({ mode: { S: "free_question" } });
    const reply = await handleTextMessage("U1", "終了");
    expect(reply.text).toContain("質問を終えました");
    expect(reply.menu).toBe(true);
    expect(ddbMock.commandCalls(DeleteItemCommand)).toHaveLength(1);
  });

  it("質問の待ち受け中に「メニュー」を送ると、待ち受けを終え、メニューを返す", async () => {
    linked({ mode: { S: "free_question" } });
    const reply = await handleTextMessage("U1", "メニュー");
    expect(reply.menu).toBe(true);
    expect(ddbMock.commandCalls(DeleteItemCommand)).toHaveLength(1);
  });
});


// 質問を終えたときの、条件の見直しの提案（examination#1204）。AIは呼ばない（ネットワークを使わない経路だけを確かめる）
describe("質問を終えたときの、条件との乖離の確認", () => {
  const history = [{ q: "スクールバスはありますか？", a: "データにありません" }];
  const freeSession = { mode: { S: "free_question" }, freeHistory: { S: JSON.stringify(history) } };
  const selectionItem = (conditions) => ({
    nearestStation: { S: "喜多見" },
    gender: { S: "" },
    conditionsJson: { S: JSON.stringify(conditions) },
    commuteJson: { S: "{}" },
  });
  function setup({ session, conditions }) {
    ddbMock.on(GetItemCommand, { TableName: "examination-line-links" }).resolves({ Item: { email: { S: "family@example.com" } } });
    ddbMock.on(GetItemCommand, { TableName: "examination-allowed-emails" }).resolves({ Item: { familySlug: { S: "tanaka" } } });
    ddbMock.on(GetItemCommand, { TableName: "examination-bot-sessions" }).resolves({ Item: session });
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({ Item: selectionItem(conditions) });
  }

  it("条件に無い項目について質問していれば、見直しの提案と選択肢（項目を選ぶ・見直さない）を返す", async () => {
    setup({ session: freeSession, conditions: [{ key: "establishment", kind: "want", params: { anyOf: ["私立"] }, weight: 3 }] });
    const reply = await handleTextMessage("U1", "終了");
    expect(reply.text).toContain("質問を終えました");
    expect(reply.text).toContain("ずれがないか確認しました");
    expect(reply.text).toContain("「スクールバス」について質問されましたが、条件にありません");
    expect(reply.choices).toEqual(["条件を見直す:スクールバス", "見直さない"]);
    expect(ddbMock.commandCalls(DeleteItemCommand)).toHaveLength(1);
  });

  it("ずれが無い（質問した項目が、すでに条件にある）ときは、従来どおり、終えた旨だけ返す", async () => {
    setup({ session: freeSession, conditions: [{ key: "schoolBus", kind: "want", params: { wanted: true }, weight: 3 }] });
    const reply = await handleTextMessage("U1", "終了");
    expect(reply.text).toBe("質問を終えました。また聞きたいことがあれば、いつでも送ってください。");
    expect(reply.menu).toBe(true);
  });

  it("条件が未設定のときは、提案しない", async () => {
    setup({ session: freeSession, conditions: [] });
    const reply = await handleTextMessage("U1", "終了");
    expect(reply.text).toContain("質問を終えました");
    expect(reply.choices).toBeUndefined();
  });

  it("提案の選択肢「条件を見直す:項目名」を選ぶと、その項目を聞き直す（学校選びの会話として、保存する）", async () => {
    setup({ session: undefined, conditions: [{ key: "establishment", kind: "want", params: { anyOf: ["私立"] }, weight: 3 }] });
    ddbMock.on(GetItemCommand, { TableName: "examination-bot-sessions" }).resolves({});
    const reply = await handleTextMessage("U1", "条件を見直す:スクールバス");
    expect(reply.text).toContain("【見直し】");
    expect(reply.text).toContain("スクールバス");
    const saved = ddbMock.commandCalls(PutItemCommand).map((c) => c.args[0].input.Item).find((i) => i.lineUserId?.S === "U1");
    expect(saved.mode.S).toBe("school");
    expect(JSON.parse(saved.schoolState.S)).toMatchObject({ step: "cond_params", single: true });
  });

  it("「見直さない」を選ぶと、そのままにする（メニューのボタンを返す）", async () => {
    setup({ session: undefined, conditions: [] });
    ddbMock.on(GetItemCommand, { TableName: "examination-bot-sessions" }).resolves({});
    const reply = await handleTextMessage("U1", "見直さない");
    expect(reply.text).toBe("条件は、そのままにします。");
    expect(reply.menu).toBe(true);
  });
});


// 質問の会話の途中での、ずれの確認（examination#1210）。AIの呼び出しは、差し替える
describe("質問に答えたあとに、条件・志向とのずれがあれば、その場で提案する", () => {
  const original = freeQuestionDeps.callGemini;
  afterEach(() => {
    freeQuestionDeps.callGemini = original;
  });
  const conditions = [{ key: "establishment", kind: "want", params: { anyOf: ["私立"] }, weight: 3 }];
  function setup({ session, conds = conditions }) {
    ddbMock.on(GetItemCommand, { TableName: "examination-line-links" }).resolves({ Item: { email: { S: "family@example.com" } } });
    ddbMock.on(GetItemCommand, { TableName: "examination-allowed-emails" }).resolves({ Item: { familySlug: { S: "tanaka" } } });
    ddbMock.on(GetItemCommand, { TableName: "examination-bot-sessions" }).resolves(session ? { Item: session } : {});
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).resolves({
      Item: { nearestStation: { S: "喜多見" }, gender: { S: "" }, conditionsJson: { S: JSON.stringify(conds) }, commuteJson: { S: "{}" } },
    });
    ddbMock.on(UpdateItemCommand).resolves({ Attributes: { count: { N: "1" } } });
    freeQuestionDeps.callGemini = async () => "スクールバスは、学校によって違います。";
  }
  const savedSession = () => ddbMock.commandCalls(PutItemCommand).map((c) => c.args[0].input.Item).find((i) => i.lineUserId?.S === "U1");

  it("「終了」を待たず、答えの後ろに、見直しの提案と選択肢を付ける。提案した項目を、会話に覚えさせる", async () => {
    setup({ session: { mode: { S: "free_question" } } });
    const reply = await handleTextMessage("U1", "スクールバスはありますか？");
    expect(reply.text).toContain("スクールバスは、学校によって違います。");
    expect(reply.text).toContain("ずれがあるかもしれません");
    expect(reply.text).toContain("「スクールバス」について質問されましたが、条件にありません");
    expect(reply.choices).toEqual(["条件を見直す:スクールバス", "見直さない"]);
    expect(JSON.parse(savedSession().freeSuggested.S)).toEqual(["condition:schoolBus"]);
    expect(savedSession().mode.S).toBe("free_question");
  });

  it("すでに提案した項目は、繰り返さない（通常の答えと、メニューのボタンを返す）", async () => {
    setup({
      session: {
        mode: { S: "free_question" },
        freeHistory: { S: JSON.stringify([{ q: "スクールバスはありますか？", a: "…" }]) },
        freeSuggested: { S: JSON.stringify(["condition:schoolBus"]) },
      },
    });
    const reply = await handleTextMessage("U1", "もう少し詳しく教えて");
    expect(reply.text).toBe("スクールバスは、学校によって違います。");
    expect(reply.menu).toBe(true);
    expect(reply.choices).toBeUndefined();
  });

  it("ずれが無ければ、従来どおり、答えだけを返す（最初の1往復は、続けて質問できる旨を添える）", async () => {
    setup({ session: { mode: { S: "free_question" } }, conds: [{ key: "schoolBus", kind: "want", params: { wanted: true }, weight: 3 }] });
    const reply = await handleTextMessage("U1", "スクールバスはありますか？");
    expect(reply.text).toContain("スクールバスは、学校によって違います。");
    expect(reply.text).toContain("続けて質問できます");
    expect(reply.menu).toBe(true);
  });

  it("ずれの確認に失敗しても、答えは返す", async () => {
    setup({ session: { mode: { S: "free_question" } } });
    ddbMock.on(GetItemCommand, { TableName: "examination-school-selection" }).rejects(new Error("boom"));
    const reply = await handleTextMessage("U1", "スクールバスはありますか？");
    expect(reply.text).toContain("スクールバスは、学校によって違います。");
    expect(reply.choices).toBeUndefined();
  });

  it("「志向を見直す:領域名」を選ぶと、学校選びの会話として、その領域を聞き直す", async () => {
    setup({ session: undefined });
    const reply = await handleTextMessage("U1", "志向を見直す:学力・進学実績");
    expect(reply.text).toContain("価値観診断が、まだありません");
  });
});
