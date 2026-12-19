"use strict";

const crypto = require("crypto");
const {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  DeleteItemCommand,
} = require("@aws-sdk/client-dynamodb");
// deploy時に`npm run generate-config`が生成する（gitには含めない。.gitignore参照）
const config = require("./configuration.json");
// 面接練習の会話ロジックはvoiceChat.js（音声対話）と共通化している（examination#76）
const {
  postJson,
  buildSystemPrompt,
  callGemini,
  parseDualReply,
  summarizeMockInterview,
} = require("./geminiConversation");
const { hasMeaningfulContent, saveMockInterviewSummary } = require("./mockInterviews");
const { getFamilyProfile } = require("./familyProfile");
const { AI_API_DAILY_LIMIT, incrementAndCheckAiApiUsage } = require("./aiApiLimit");
const { saveQuestion, queryQuestionsByTargetPerson, applyReconciliationResults } = require("./interviewQuestionsStore");
// 小学校選びサポート（examination#825・#833）。会話の中身は schoolBot.js、保存・概算は schoolBotRunner.js
const { SCHOOL_BOT_KEYWORD, runSchoolConversation } = require("./schoolBotRunner");
// 「メニュー」のボタン（examination#860）
const { recordIo } = require("./ioLog");
// 受験や学校についての、自由な質問への応答（examination#1017）
const { askFreeQuestion, looksLikeSchoolQuestion } = require("./freeQuestion");
const { analyzeDrift, reviewChoice, REVIEW_PREFIX } = require("./conditionDrift");
const { LABELS: SCHOOL_CONDITION_LABELS } = require("./schoolBot");
// 結果カードの反応ボタン（postback。examination#1122）
const { applySchoolReaction, parseReactionPostback } = require("./schoolReaction");
const { getSchoolSelection, applyChanges, saveSchoolSelection } = require("./schoolSelection");
const { loadSchools } = require("./schoolData");
const { claimEvent, replyOrPush } = require("./lineReliability");
const { MENU_KEYWORD, MENU_REPLY, PRACTICE_ROLE_CHOICES, toMessages } = require("./lineMenu");

// LINEはbotとのトーク画面のみで完結する体験を期待されやすく、案内メッセージに
// 経路の名称（「設定 → LINE連携」）だけでなく実際にタップできるURLを含める
// （examination#232）。LINE_LINK_PAGE_URLはapp/line-link（cd.yml、/settings/line-link/
// へデプロイ）と対応させる
const SITE_URL = "https://d3b80dryg4uis7.cloudfront.net";
const LINE_LINK_PAGE_URL = `${SITE_URL}/settings/line-link/`;

const BOT_SESSIONS_TABLE = "examination-bot-sessions";
const LINE_LINKS_TABLE = "examination-line-links";
const SESSION_TTL_SECONDS = 60 * 60 * 24;

// site-stackが所有するテーブル名（examination#49、クロススタックアクセス）。
// bot-stackはus-east-1に統一済み（examination#63）のため、site-stackのテーブルも
// 同一リージョンにあり、クライアントは1つで済む
const LINE_LINK_CODES_TABLE = "examination-line-link-codes";
const ALLOWED_EMAILS_TABLE = "examination-allowed-emails";

const ddb = new DynamoDBClient({ region: "us-east-1" });

function verifySignature(rawBody, signatureHeader) {
  if (!signatureHeader) return false;
  const expected = crypto.createHmac("sha256", config.lineChannelSecret).update(rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// reply: 文字列、またはlineMenu.jsのMENU_REPLY（ボタンつき）
function replyMessage(replyToken, reply) {
  return postJson(
    "api.line.me",
    "/v2/bot/message/reply",
    { Authorization: `Bearer ${config.lineChannelAccessToken}` },
    { replyToken, messages: toMessages(reply) }
  );
}

// 返信用トークンが使えないときの代わり。ユーザーへ直接送る（プッシュ）
function pushMessage(lineUserId, reply) {
  return postJson(
    "api.line.me",
    "/v2/bot/message/push",
    { Authorization: `Bearer ${config.lineChannelAccessToken}` },
    { to: lineUserId, messages: toMessages(reply) }
  );
}

const sendReply = (replyToken, lineUserId, reply) => replyOrPush({ reply: () => replyMessage(replyToken, reply), push: () => pushMessage(lineUserId, reply) });

// 入出力の履歴に残すアカウント。連携済みはメール、未連携はLINEのユーザーID
function accountOf(linkedEmail, lineUserId) {
  return linkedEmail || lineUserId;
}

// 返信（文字列、または{text, ...}）を、履歴に残す文字列にする。カード（flex）は、代替テキストを添える
function replyToText(reply) {
  if (typeof reply === "string") return reply;
  const card = reply.flex?.altText ? `\n[カード] ${reply.flex.altText}` : "";
  return `${reply.text ?? ""}${card}`;
}

async function getSession(lineUserId) {
  const result = await ddb.send(
    new GetItemCommand({ TableName: BOT_SESSIONS_TABLE, Key: { lineUserId: { S: lineUserId } } })
  );
  if (!result.Item) return { mode: "idle" };
  return {
    mode: result.Item.mode?.S || "idle",
    draftQuestion: result.Item.draftQuestion?.S ? JSON.parse(result.Item.draftQuestion.S) : undefined,
    // 面接練習の会話状態（role/situation/schoolCharacteristics/history、examination#76）
    practiceState: result.Item.practiceState?.S ? JSON.parse(result.Item.practiceState.S) : undefined,
    // 小学校選びの会話状態（examination#833）
    schoolState: result.Item.schoolState?.S ? JSON.parse(result.Item.schoolState.S) : undefined,
    // 自由な質問の、直近の往復（examination#1175）
    freeHistory: result.Item.freeHistory?.S ? JSON.parse(result.Item.freeHistory.S) : undefined,
    // 質問の会話の中で、すでに見直しを提案した項目（繰り返さないため。examination#1210）
    freeSuggested: result.Item.freeSuggested?.S ? JSON.parse(result.Item.freeSuggested.S) : undefined,
  };
}

async function saveSession(lineUserId, session) {
  const item = {
    lineUserId: { S: lineUserId },
    mode: { S: session.mode },
    expiresAt: { N: String(Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS) },
  };
  if (session.draftQuestion) item.draftQuestion = { S: JSON.stringify(session.draftQuestion) };
  if (session.practiceState) item.practiceState = { S: JSON.stringify(session.practiceState) };
  if (session.schoolState) item.schoolState = { S: JSON.stringify(session.schoolState) };
  if (session.freeHistory?.length > 0) item.freeHistory = { S: JSON.stringify(session.freeHistory) };
  if (session.freeSuggested?.length > 0) item.freeSuggested = { S: JSON.stringify(session.freeSuggested) };
  await ddb.send(new PutItemCommand({ TableName: BOT_SESSIONS_TABLE, Item: item }));
}

async function clearSession(lineUserId) {
  await ddb.send(new DeleteItemCommand({ TableName: BOT_SESSIONS_TABLE, Key: { lineUserId: { S: lineUserId } } }));
}

// LINEアカウントに紐付いたメールアドレスを取得する（examination#49）。未連携ならnull
async function getLinkedEmail(lineUserId) {
  const result = await ddb.send(
    new GetItemCommand({ TableName: LINE_LINKS_TABLE, Key: { lineUserId: { S: lineUserId } } })
  );
  return result.Item ? result.Item.email.S : null;
}

async function linkLineAccount(lineUserId, email) {
  await ddb.send(
    new PutItemCommand({
      TableName: LINE_LINKS_TABLE,
      Item: {
        lineUserId: { S: lineUserId },
        email: { S: email },
        linkedAt: { S: new Date().toISOString() },
      },
    })
  );
}

// サイト（checkAuth.js）が発行したワンタイムコードを検証・消費する。有効なら紐付け先の
// メールアドレスを返し、コードは使い切りのため削除する。無効・期限切れならnullを返す
async function consumeLinkCode(code) {
  const result = await ddb.send(
    new GetItemCommand({ TableName: LINE_LINK_CODES_TABLE, Key: { code: { S: code } } })
  );
  if (!result.Item) return null;
  const expiresAt = Number(result.Item.expiresAt?.N || 0);
  await ddb.send(new DeleteItemCommand({ TableName: LINE_LINK_CODES_TABLE, Key: { code: { S: code } } }));
  if (expiresAt < Math.floor(Date.now() / 1000)) return null;
  return result.Item.email.S;
}

// site-stackのexamination-allowed-emailsをクロススタックで参照する（examination#49）。
// 連携済みでもallowlistから削除されていれば毎回ここでブロックされる。複数家族対応
// （examination#44、#238）のfamilySlugも同じGetItem結果からあわせて返す
// （追加のDB往復は発生しない）。許可されていない場合はnullを返す
async function getAllowedEmailRecord(email) {
  const result = await ddb.send(
    new GetItemCommand({ TableName: ALLOWED_EMAILS_TABLE, Key: { email: { S: email } } })
  );
  if (!result.Item) return null;
  return { familySlug: result.Item.familySlug?.S || "" };
}

function isYes(text) {
  return /^(はい|OK|ok|うん|お願いします?)$/i.test(text.trim());
}

function isNo(text) {
  return /^(いいえ|no|NO|キャンセル|やめる)$/i.test(text.trim());
}

// ロール選択の返答テキスト -> geminiConversation.ROLE_DESCRIPTIONSのキー（examination#60、#76）
const ROLE_ALIASES = {
  本人: "本人",
  父: "父",
  父親: "父",
  お父さん: "父",
  母: "母",
  母親: "母",
  お母さん: "母",
};

// 面接練習を終了する合図（examination#76: マルチターン会話方式のため、以前のような
// 1往復で自動終了する設計ではなく、明示的な終了コマンドが必要になった）
const PRACTICE_EXIT_PATTERN = /^(終了|やめる|やめます|おわり|終わり)$/;
// 自由な質問の会話を終える合図（examination#1175）
const FREE_EXIT_PATTERN = PRACTICE_EXIT_PATTERN;
// 学校についての質問（examination#1201）。選択肢のボタンの文言＝送られる言葉。質問の待ち受け中のセッションのmode
const FREE_QUESTION_ENTRY = "学校について質問する";
const FREE_QUESTION_MODE = "free_question";
const REVIEW_DECLINE = "見直さない";
const FREE_QUESTION_ENDED = { text: "質問を終えました。また聞きたいことがあれば、いつでも送ってください。", menu: true };
// したいことが読み取れない発言への返信。選択肢（クイックリプライ）から、やりたいことを選べる
const FREE_QUESTION_CHOICES_REPLY = {
  text: "何をしたいか、読み取れませんでした。次から選んでください。\n学校や受験について聞きたいときは、「学校について質問する」を選ぶか、学校名や知りたいことを書いて送ってください。",
  choices: [FREE_QUESTION_ENTRY, "学校選び", "面接練習", "質問を登録"],
};

async function handlePracticeAskRole(lineUserId) {
  await saveSession(lineUserId, { mode: "practice_select_role" });
  return { text: "誰の面接練習をしますか？下のボタンから選んでください。", choices: PRACTICE_ROLE_CHOICES };
}

// シチュエーション・志望先の特色・その他前提情報はプロフィール編集画面
// （app/profile-edit/）で編集・保存された値をサーバー側で参照する
// （examination#125、シチュエーションはexamination#135）。以前はここでLINEから
// 追加で自由入力させていたが、練習の度に入力し直すものではないため撤去した。
// voiceChat.js（音声対話ページ）とも同じ単一の情報源を参照することで両チャネルの
// 一貫性を保つ。ロール（本人/父/母）は練習のたびに変わり得るため引き続きここで選ぶ
async function handlePracticeRoleSelected(lineUserId, text, email, familySlug) {
  const role = ROLE_ALIASES[text.trim()];
  if (!role) {
    return { text: "「本人」「父」「母」のいずれかを選んでください。", choices: PRACTICE_ROLE_CHOICES };
  }
  const { situation, schoolCharacteristics, otherContext } = await getFamilyProfile(familySlug);
  // 対象者の事前登録済み想定問答を練習開始時に一度だけ取得し、練習中は
  // このスナップショットをsystem promptへ組み込む（examination#207）
  const existingQuestions = await queryQuestionsByTargetPerson(role, familySlug);
  const practiceState = { role, situation, schoolCharacteristics, otherContext, existingQuestions, familySlug };
  // AI API呼び出しの1日あたりの上限チェック（examination#124）
  if (!(await incrementAndCheckAiApiUsage(email))) {
    await clearSession(lineUserId);
    return `本日のAI応答生成の上限（${AI_API_DAILY_LIMIT}回）に達しました。日付が変わってからお試しください。`;
  }
  let rawReply;
  try {
    rawReply = await callGemini([{ role: "system", content: buildSystemPrompt(practiceState) }]);
  } catch (error) {
    console.error("Gemini call failed (practice start)", error.message);
    await clearSession(lineUserId);
    return "面接練習の開始に失敗しました。もう一度「面接練習」と送ってやり直してください。";
  }
  // LINEはテキスト表示のみのため、模範解答・改善ポイントを含む詳しいtext版を使う
  // （examination#89。音声対話ページはvoice版を使う、voiceChat.js参照）
  const { text: reply } = parseDualReply(rawReply);
  await saveSession(lineUserId, {
    mode: "practice",
    practiceState: { ...practiceState, history: [{ role: "assistant", content: reply }] },
  });
  return `${reply}\n\n（練習を終えるには「終了」と送ってください）`;
}

async function handlePracticeTurn(lineUserId, session, text, email) {
  if (PRACTICE_EXIT_PATTERN.test(text.trim())) {
    const practiceState = session.practiceState;
    await clearSession(lineUserId);
    if (!hasMeaningfulContent(practiceState.history)) {
      return "面接練習を終了しました。お疲れさまでした。";
    }
    // 会話の振り返り（examination#93）。失敗しても練習の終了自体はブロックしない。
    // サマリー生成は会話のラリーそのものではないため、AI実行回数の1日あたり
    // 上限（AI_API_DAILY_LIMIT、examination#124）の対象外とする（examination#235）
    try {
      // 対象者（role）に紐づく既存の想定問答を候補として渡し、この会話で出た
      // 質問・回答が既存のどの質問に対応するか、模範解答・面接官への印象を
      // 更新する価値があるかをAI自身に判定させる（examination#77要望3、#147）
      const existingQuestions = await queryQuestionsByTargetPerson(practiceState.role, practiceState.familySlug);
      const { summary, questions } = await summarizeMockInterview({ ...practiceState, existingQuestions });
      await saveMockInterviewSummary({ ...practiceState, channel: "line", summary, createdBy: lineUserId });
      // 想定問答バンクへの反映は付随的な処理のため、失敗してもサマリー自体の
      // 保存成功・練習終了の返信は変えない
      try {
        await applyReconciliationResults(questions, practiceState.role, existingQuestions, practiceState.familySlug);
      } catch (error) {
        console.error("Question bank reconciliation failed", error.message);
      }
      return "面接練習を終了しました。今回の振り返りを記録しました。お疲れさまでした。";
    } catch (error) {
      console.error("Mock interview summary failed", error.message);
      return "面接練習を終了しました。振り返りの記録には失敗しましたが、お疲れさまでした。";
    }
  }
  // 会話のラリー（1往復）単位でのAI実行回数の1日あたり上限チェック
  // （examination#124、ラリー以外の呼び出しを対象外にする見直しはexamination#235）
  if (!(await incrementAndCheckAiApiUsage(email))) {
    return `本日のAI応答生成の上限（${AI_API_DAILY_LIMIT}回）に達しました。日付が変わってからお試しください。`;
  }
  const practiceState = session.practiceState;
  const messages = [
    { role: "system", content: buildSystemPrompt(practiceState) },
    ...practiceState.history,
    { role: "user", content: text },
  ];
  let rawReply;
  try {
    rawReply = await callGemini(messages);
  } catch (error) {
    console.error("Gemini call failed (practice turn)", error.message);
    return "フィードバックの生成に失敗しました。もう一度お試しください。";
  }
  const { text: reply } = parseDualReply(rawReply);
  const updatedHistory = [
    ...practiceState.history,
    { role: "user", content: text },
    { role: "assistant", content: reply },
  ];
  await saveSession(lineUserId, { mode: "practice", practiceState: { ...practiceState, history: updatedHistory } });
  return reply;
}

// 小学校選びの会話（examination#833）。state が null なら、新しく始める。会話が終われば、セッションを消す
// 学校選びの会話を、新しく始める言葉。「価値観診断」は、学校選びの会話の中で、診断を始める（examination#941）
function schoolEntryText(text) {
  if (text.includes("価値観診断")) return "診断";
  return text.includes(SCHOOL_BOT_KEYWORD) ? text : null;
}

async function handleSchool(lineUserId, schoolState, text, email, familySlug) {
  const { reply, state, choices, flex } = await runSchoolConversation({
    text,
    state: schoolState ?? null,
    email,
    familySlug,
    callModel: (prompt) => callGemini([{ role: "user", content: prompt }]),
  });
  if (state === null) {
    await clearSession(lineUserId);
  } else {
    await saveSession(lineUserId, { mode: "school", schoolState: state });
  }
  // 質問ごとの選択肢（クイックリプライ）を付ける。選択肢がなければ、文字列のまま返す
  if (flex) return { text: reply, choices, flex };
  return choices && choices.length > 0 ? { text: reply, choices } : reply;
}

async function handleRegisterStart(lineUserId) {
  await saveSession(lineUserId, { mode: "register" });
  return "登録したい想定問答を自由な文章で教えてください。（例: 父の面接で「志望理由は？」と聞かれたら「〜」と答える予定）";
}

// 想定問答の登録抽出は会話のラリーそのものではないため、AI実行回数の1日あたり
// 上限（AI_API_DAILY_LIMIT、examination#124）の対象外とする（examination#235）
async function handleRegisterExtract(lineUserId, freeText, createdBy, familySlug) {
  const prompt =
    "次の文章から、小学校受験の面接想定問答を抽出してください。" +
    '厳密なJSON形式（{"category": "本人面接" または "父の保護者面接" または "母の保護者面接", "question": "質問文", "answer": "回答文"}）' +
    "のみを出力してください。他の文章は含めないでください。\n\n" +
    `文章: ${freeText}`;
  let draft;
  try {
    const raw = await callGemini([{ role: "user", content: prompt }]);
    // Geminiの応答（信頼できる外部APIのレスポンス、任意の攻撃者入力ではない）から
    // JSON部分を抽出するための既存パターン。lint導入時点（examination#401）では
    // 挙動を変えるリファクタリングは見送る
    // eslint-disable-next-line sonarjs/super-linear-regex
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    draft = JSON.parse(jsonMatch ? jsonMatch[0] : raw);
    if (!draft.category || !draft.question || !draft.answer) {
      throw new Error("missing fields");
    }
  } catch (error) {
    console.error("Gemini extraction failed (register)", error.message);
    await clearSession(lineUserId);
    return "うまく読み取れませんでした。もう一度「質問を登録」からやり直してください。";
  }
  await saveSession(lineUserId, { mode: "register_confirm", draftQuestion: { ...draft, createdBy, familySlug } });
  return (
    `以下の内容で登録します。よろしいですか？（はい/いいえ）\n\n` +
    `分類: ${draft.category}\n質問: ${draft.question}\n回答: ${draft.answer}`
  );
}

async function handleRegisterConfirm(lineUserId, session, text) {
  if (isYes(text)) {
    await saveQuestion(session.draftQuestion);
    await clearSession(lineUserId);
    return "登録しました。「面接練習」でこの質問も出題されるようになります。";
  }
  if (isNo(text)) {
    await clearSession(lineUserId);
    return "登録をキャンセルしました。";
  }
  return "「はい」か「いいえ」で答えてください。";
}

const LINK_CODE_PATTERN = /^\d{6}$/;

// 未連携のLINEアカウントからのメッセージを処理する（examination#49）。6桁の数字が
// 送られてきたらワンタイムコードとして検証し、成功すればGoogleアカウントと紐付ける
async function handleUnlinkedMessage(lineUserId, text) {
  if (LINK_CODE_PATTERN.test(text.trim())) {
    const email = await consumeLinkCode(text.trim());
    if (!email) {
      return `コードが無効か期限切れです。こちらでもう一度発行してください。\n${LINE_LINK_PAGE_URL}`;
    }
    if (!(await getAllowedEmailRecord(email))) {
      return "このアカウントはサイトの閲覧許可がありません。管理者に確認してください。";
    }
    await linkLineAccount(lineUserId, email);
    return "連携が完了しました。「面接練習」または「質問を登録」と送ってください。";
  }
  return (
    "このLINEアカウントはまだ連携されていません。下記のページでワンタイムコードを発行し、" +
    `6桁の数字をこのトークに送ってください。\n${LINE_LINK_PAGE_URL}`
  );
}

async function handleTextMessage(lineUserId, text, ctx = {}) {
  const linkedEmail = await getLinkedEmail(lineUserId);
  // 入出力の履歴（examination#930）のアカウント。連携済みはメール、未連携はLINEのユーザーID
  ctx.account = accountOf(linkedEmail, lineUserId);
  if (!linkedEmail) {
    return handleUnlinkedMessage(lineUserId, text);
  }
  const allowedRecord = await getAllowedEmailRecord(linkedEmail);
  if (!allowedRecord) {
    return "このアカウントはサイトの閲覧許可がありません。管理者に確認してください。";
  }
  // 模擬面接記録の家族スコープ化はexamination#241で対応

  const session = await getSession(lineUserId);

  // 「メニュー」だけを送ったときに、ボタンを出す。会話中（面接練習・質問登録・小学校選び）は、
  // 「メニュー」を回答や、小学校選びのコマンドとして扱うため、何も始まっていないときだけ
  if (text === MENU_KEYWORD && (session.mode === "idle" || session.mode === FREE_QUESTION_MODE)) {
    if (session.mode === FREE_QUESTION_MODE || session.freeHistory?.length > 0) await clearSession(lineUserId);
    return MENU_REPLY;
  }
  const questionReply = await handleQuestionCommand({ lineUserId, text, linkedEmail, familySlug: allowedRecord.familySlug });
  if (questionReply !== null) return questionReply;
  if (text.includes("面接練習")) {
    return handlePracticeAskRole(lineUserId);
  }
  if (text.includes("質問を登録") || text.includes("質問登録")) {
    return handleRegisterStart(lineUserId);
  }
  const schoolEntry = schoolEntryText(text);
  if (schoolEntry !== null) {
    return handleSchool(lineUserId, null, schoolEntry, linkedEmail, allowedRecord.familySlug);
  }
  return handleBySession({ lineUserId, session, text, linkedEmail, familySlug: allowedRecord.familySlug });
}

// 会話中の状態（mode）ごとの処理。どれにも当てはまらなければ、自由な質問（直近の往復の文脈つき）
async function handleBySession({ lineUserId, session, text, linkedEmail, familySlug }) {
  switch (session.mode) {
    case "school":
      return handleSchool(lineUserId, session.schoolState, text, linkedEmail, familySlug);
    case "practice_select_role":
      return handlePracticeRoleSelected(lineUserId, text, linkedEmail, familySlug);
    case "practice":
      return handlePracticeTurn(lineUserId, session, text, linkedEmail);
    case "register":
      return handleRegisterExtract(lineUserId, text, lineUserId, familySlug);
    case "register_confirm":
      return handleRegisterConfirm(lineUserId, session, text);
    case FREE_QUESTION_MODE:
      return handleFreeQuestionTurn({ lineUserId, session, text, linkedEmail, familySlug });
    default:
      return handleIdle({ lineUserId, session, text, linkedEmail, familySlug });
  }
}

// 何も始まっていないとき（examination#1201）。学校・受験の話題の発言は、質問として答える。
// したいことが読み取れない発言（あいさつ・独り言など）は、AIを呼ばず、選択肢を出す。選択肢の1つで、質問を選べる
async function handleIdle({ lineUserId, session, text, linkedEmail, familySlug }) {
  if (session.freeHistory?.length > 0 && FREE_EXIT_PATTERN.test(text)) {
    return endFreeQuestion({ lineUserId, session, linkedEmail, familySlug });
  }
  if (session.freeHistory?.length > 0 || looksLikeSchoolQuestion(text, loadSchools())) {
    return handleFreeQuestion({ lineUserId, session, text, linkedEmail, familySlug });
  }
  return FREE_QUESTION_CHOICES_REPLY;
}

// 質問の待ち受け中（選択肢で「学校について質問する」を選んだあと）。話題は問わず、質問として答える。終える言葉で抜ける
async function handleFreeQuestionTurn({ lineUserId, session, text, linkedEmail, familySlug }) {
  if (FREE_EXIT_PATTERN.test(text)) {
    return endFreeQuestion({ lineUserId, session, linkedEmail, familySlug });
  }
  return handleFreeQuestion({ lineUserId, session, text, linkedEmail, familySlug });
}

// 学校についての質問まわりの、選択肢のことば。当てはまらなければ null（examination#1201・#1204）
// - 「学校について質問する」: 質問の待ち受けに入る
// - 「条件を見直す:項目名」: 質問を終えたときの提案から、その項目を聞き直す
// - 「見直さない」: そのままにする
async function handleQuestionCommand({ lineUserId, text, linkedEmail, familySlug }) {
  if (text === FREE_QUESTION_ENTRY) return handleFreeQuestionEntry(lineUserId);
  if (Object.values(REVIEW_PREFIX).some((prefix) => text.startsWith(prefix))) return handleSchool(lineUserId, null, text, linkedEmail, familySlug);
  if (text === REVIEW_DECLINE) return { text: "条件は、そのままにします。", menu: true };
  return null;
}

// 質問の会話を終えたとき（examination#1204）。会話の内容と、保存済みの条件に、ずれが無いか確かめ、あれば、見直しを提案する。
// 提案には、選択肢（その項目を聞き直す）を付ける。ずれが無い・条件が未設定・確認に失敗したときは、従来どおり、終えた旨だけ返す
async function endFreeQuestion({ lineUserId, session, linkedEmail, familySlug }) {
  await clearSession(lineUserId);
  const history = session.freeHistory ?? [];
  if (history.length === 0) return FREE_QUESTION_ENDED;
  let suggestions = [];
  try {
    const selection = await getSchoolSelection(familySlug, linkedEmail);
    suggestions = analyzeDrift({ history, selection, schools: loadSchools(), labels: SCHOOL_CONDITION_LABELS, suggested: session.freeSuggested ?? [] });
  } catch (error) {
    console.error("Failed to check condition drift", error.message);
  }
  if (suggestions.length === 0) return FREE_QUESTION_ENDED;
  const lines = suggestions.map((s) => `・${s.reason}`).join("\n");
  return {
    text: `質問を終えました。\n\nお話の内容と、いまの条件に、ずれがないか確認しました。見直したほうがよい項目があります。\n${lines}\n\n見直したい項目を、選んでください。`,
    choices: [...suggestions.map(reviewChoice), REVIEW_DECLINE],
  };
}

// 「学校について質問する」を選んだとき。次の発言から、質問として答える
async function handleFreeQuestionEntry(lineUserId) {
  await saveSession(lineUserId, { mode: FREE_QUESTION_MODE });
  return {
    text: "学校や受験について、聞きたいことを送ってください。学校のデータ（出典つき）を根拠に答えます。\n続けて質問できます。終えるときは「終了」と送ってください。",
  };
}

// 質問の答えを作るAIの呼び出し。テストで、差し替えるための入れ物（CommonJSのrequireは、vi.mockで差し替えられない。examination#1210）
const freeQuestionDeps = { callGemini };

// 質問の答えのあとに、条件・診断の志向とのずれを確認する（examination#1210）。すでに提案した項目は、繰り返さない。
// 確認に失敗しても、答えは返す（提案なしにする）
async function driftSuggestionsFor({ history, linkedEmail, familySlug, suggested }) {
  try {
    const selection = await getSchoolSelection(familySlug, linkedEmail);
    return analyzeDrift({ history, selection, schools: loadSchools(), labels: SCHOOL_CONDITION_LABELS, suggested });
  } catch (error) {
    console.error("Failed to check drift in conversation", error.message);
    return [];
  }
}

// 答えの後ろに添える、見直しの提案の文
const driftNotice = (suggestions) => {
  const lines = suggestions.map((s) => "・" + s.reason).join("\n");
  return `──────\nお話の内容と、これまでの条件・志向に、ずれがあるかもしれません。\n${lines}\n見直すときは、下から選んでください。そのまま、質問を続けても大丈夫です。`;
};

// どのコマンド・会話中の状態にも当てはまらない発言は、受験や学校についての自由な質問として扱う（examination#1017）。
// コマンド・会話中の動作は、変えない。AIの1日の上限の対象。入力が空のときだけ、選択肢を返す。
// 答えたあと、会話の内容と、保存済みの条件・診断の志向に、ずれがあれば、その場で、見直しの提案（選択肢つき）を添える（examination#1210）
async function handleFreeQuestion({ lineUserId, session, text, linkedEmail, familySlug }) {
  // 直近の学校選びの結果（上位3校・点数の内訳）も、答えの根拠にする（examination#1318）。取れなければ、結果なしで答える
  let latestResult = null;
  try {
    latestResult = (await getSchoolSelection(familySlug, linkedEmail)).results?.[0] ?? null;
  } catch (error) {
    console.error("Failed to load latest school result for free question", error.message);
  }
  const result = await askFreeQuestion(
    { text, email: linkedEmail, history: session.freeHistory, latestResult },
    { schools: loadSchools(), callGemini: (messages) => freeQuestionDeps.callGemini(messages), checkLimit: incrementAndCheckAiApiUsage, dailyLimit: AI_API_DAILY_LIMIT },
  );
  if (!result) return FREE_QUESTION_CHOICES_REPLY;
  if (!result.ok) return { text: result.text, menu: true };
  // 答えられたときだけ、直近の往復を残す（「そこは、どう？」のような続きの質問のため。examination#1175）。上限・エラーでは、残っている文脈は、そのまま
  const suggestions = await driftSuggestionsFor({ history: result.history, linkedEmail, familySlug, suggested: session.freeSuggested ?? [] });
  const freeSuggested = [...(session.freeSuggested ?? []), ...suggestions.map((s) => s.id)];
  await saveSession(lineUserId, { mode: FREE_QUESTION_MODE, freeHistory: result.history, freeSuggested });
  if (suggestions.length > 0) return { text: `${result.text}\n\n${driftNotice(suggestions)}`, choices: [...suggestions.map(reviewChoice), REVIEW_DECLINE] };
  const hint = result.history.length === 1 ? "\n\n（続けて質問できます。終えるときは「終了」と送ってください）" : "";
  return { text: `${result.text}${hint}`, menu: true };
}

// 結果カードの反応ボタン（postback）。形式が違う・連携していない場合は、案内を返す。戻り値が null なら、返信しない
async function handleReactionPostback(lineUserId, data) {
  const reaction = parseReactionPostback(data);
  if (!reaction) return null;
  const linkedEmail = await getLinkedEmail(lineUserId);
  if (!linkedEmail) return handleUnlinkedMessage(lineUserId, "");
  const allowedRecord = await getAllowedEmailRecord(linkedEmail);
  if (!allowedRecord) return "このアカウントはサイトの閲覧許可がありません。管理者に確認してください。";
  return applySchoolReaction(
    { familySlug: allowedRecord.familySlug, email: linkedEmail, ...reaction },
    { schools: loadSchools(), getSelection: getSchoolSelection, applyChanges, saveSelection: saveSchoolSelection },
  );
}

// イベントの種類ごとに、入力と、返信を求める。反応ボタン（postback）は、データが形式どおりでなければ、返信なし（null）
async function respondToEvent(lineEvent, lineUserId, ctx) {
  if (lineEvent.type === "postback") {
    const input = String(lineEvent.postback?.data ?? "");
    return { input, replyText: await handleReactionPostback(lineUserId, input) };
  }
  const input = lineEvent.message.text.trim();
  return { input, replyText: await handleTextMessage(lineUserId, input, ctx) };
}

// イベント1件を処理して、返信する。テキストメッセージと、反応ボタン（postback）以外は、何もしない
async function processLineEvent(lineEvent) {
  const isText = lineEvent.type === "message" && lineEvent.message?.type === "text";
  if (!isText && lineEvent.type !== "postback") return;
  const lineUserId = lineEvent.source?.userId;
  const replyToken = lineEvent.replyToken;
  if (!lineUserId || !replyToken) return;
  // 同じイベントを2回処理しない（LINEは、同じイベントを、複数回送ることがある）
  if (!(await claimEvent({ ddb, table: BOT_SESSIONS_TABLE, eventId: lineEvent.webhookEventId }))) return;

  try {
    const ctx = {};
    const { input, replyText } = await respondToEvent(lineEvent, lineUserId, ctx);
    if (replyText === null) return;
    await sendReply(replyToken, lineUserId, replyText);
    // 入出力の履歴（examination#930）。失敗しても、返信は済んでいる（recordIoは例外にしない）
    await recordIo({ account: ctx.account || lineUserId, channel: "line", input, output: replyToText(replyText) });
  } catch (error) {
    console.error("Failed to handle LINE event", error);
    try {
      await sendReply(replyToken, lineUserId, "エラーが発生しました。もう一度お試しください。");
    } catch (replyError) {
      console.error("Failed to send error reply", replyError);
    }
  }
}

// テスト用に公開する（examination#1201）。LINEの署名検証・返信を通さず、発言から返信の値までを確かめる
exports.handleTextMessage = handleTextMessage;
exports.freeQuestionDeps = freeQuestionDeps;

exports.handler = async (event) => {
  const method = event.requestContext?.http?.method;
  if (method !== "POST") {
    return { statusCode: 405, body: "このメソッドは使えません" };
  }

  const rawBody = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf-8") : event.body || "";
  const signature = event.headers?.["x-line-signature"];
  if (!verifySignature(rawBody, signature)) {
    console.warn("invalid LINE signature");
    return { statusCode: 403, body: "invalid signature" };
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { statusCode: 400, body: "リクエストの形式（JSON）が正しくありません" };
  }

  for (const lineEvent of payload.events || []) {
    await processLineEvent(lineEvent);
  }

  return { statusCode: 200, body: "OK" };
};
