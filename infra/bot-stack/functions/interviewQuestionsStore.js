"use strict";

const { collectItems } = require("./ddbPages");
const crypto = require("crypto");
const { DynamoDBClient, PutItemCommand, QueryCommand, GetItemCommand } = require("@aws-sdk/client-dynamodb");

const INTERVIEW_QUESTIONS_TABLE = "examination-interview-questions";

const ddb = new DynamoDBClient({ region: "us-east-1" });

// familySlugは呼び出し元が認証情報から解決した値を渡す（複数家族対応、examination#44・#240）

// categoryは「本人面接」「父の保護者面接」「母の保護者面接」のいずれかとして
// LINE botの登録モード（lineWebhook.js）がGeminiに抽出させている。対象者
// （examination#77）はこのcategoryから機械的に導出し、AIに別途出力させて
// 食い違うリスクを避ける
const CATEGORY_TARGET_PERSON = {
  本人面接: "本人",
  父の保護者面接: "父",
  母の保護者面接: "母",
};

// 上記の逆引き。練習セッションの照合（examination#147）で新規の質問を追加する際、
// roleは既にtargetPersonと同じ語彙（本人/父/母）で分かっているため、AIには
// categoryを出力させず決定的に導出する
const TARGET_PERSON_CATEGORY = Object.fromEntries(
  Object.entries(CATEGORY_TARGET_PERSON).map(([category, targetPerson]) => [targetPerson, category])
);

function deriveTargetPerson(category) {
  return CATEGORY_TARGET_PERSON[category] || "";
}

// 既存ロジックのテスト未整備のため、lint導入時点（examination#401）では
// 挙動を変えるリファクタリングは見送る
// eslint-disable-next-line complexity
function toQuestionItem(item) {
  return {
    questionId: item.questionId?.S || "",
    category: item.category?.S || "",
    targetPerson: item.targetPerson?.S || "",
    question: item.question?.S || "",
    answer: item.answer?.S || "",
    example: item.example?.S || "",
    impression: item.impression?.S || "",
    modelAnswer: item.modelAnswer?.S || "",
    createdBy: item.createdBy?.S || "",
    createdAt: item.createdAt?.S || "",
  };
}

async function saveQuestion({ familySlug, category, question, answer, createdBy }) {
  const questionId = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  await ddb.send(
    new PutItemCommand({
      TableName: INTERVIEW_QUESTIONS_TABLE,
      Item: {
        familySlug: { S: familySlug },
        questionId: { S: questionId },
        category: { S: category },
        targetPerson: { S: deriveTargetPerson(category) },
        question: { S: question },
        answer: { S: answer },
        createdBy: { S: createdBy },
        createdAt: { S: new Date().toISOString() },
      },
    })
  );
  return questionId;
}

// 練習セッションの照合（examination#147）で、対象者（本人/父/母）に紐づく既存の
// 想定問答をGeminiへの候補リストとして渡すために取得する。familySlugのみが
// キーのためQuery＋FilterExpressionで絞り込む（GSIを追加するほどの規模ではない）
async function queryQuestionsByTargetPerson(targetPerson, familySlug) {
  const items = await collectItems(ddb, QueryCommand, {
    TableName: INTERVIEW_QUESTIONS_TABLE,
    KeyConditionExpression: "familySlug = :slug",
    FilterExpression: "targetPerson = :targetPerson",
    ExpressionAttributeValues: {
      ":slug": { S: familySlug },
      ":targetPerson": { S: targetPerson },
    },
  });
  return items.map(toQuestionItem);
}

// summarizeMockInterview（geminiConversation.js）が生成したquestions配列を
// examination-interview-questionsへ反映する（examination#77要望3、#147）。
// UpdateItem権限を新たに付与せずに済むよう、matchedQuestionIdがある場合は
// 事前に取得済みの既存アイテム全体を使ってPutItemで該当フィールドのみ差し替えて
// 書き戻す（他のフィールドは維持される）
async function applyReconciliationResults(items, targetPerson, existingQuestions, familySlug) {
  const existingById = new Map((existingQuestions || []).map((q) => [q.questionId, q]));

  for (const item of items || []) {
    if (!item.shouldPersist) continue;

    if (item.matchedQuestionId) {
      if (!item.shouldUpdateModelAnswer) continue;
      const existing = existingById.get(item.matchedQuestionId);
      // AIが存在しないIDを幻覚で返した場合は更新のしようが無いためスキップする
      if (!existing) continue;
      await ddb.send(
        new PutItemCommand({
          TableName: INTERVIEW_QUESTIONS_TABLE,
          Item: {
            familySlug: { S: familySlug },
            questionId: { S: existing.questionId },
            category: { S: existing.category },
            targetPerson: { S: existing.targetPerson },
            question: { S: existing.question },
            answer: { S: existing.answer },
            example: { S: existing.example },
            createdBy: { S: existing.createdBy },
            createdAt: { S: existing.createdAt },
            modelAnswer: { S: item.modelAnswer },
            impression: { S: item.impression },
          },
        })
      );
      continue;
    }

    if (!item.question) continue;
    const questionId = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    await ddb.send(
      new PutItemCommand({
        TableName: INTERVIEW_QUESTIONS_TABLE,
        Item: {
          familySlug: { S: familySlug },
          questionId: { S: questionId },
          category: { S: TARGET_PERSON_CATEGORY[targetPerson] || "" },
          targetPerson: { S: targetPerson },
          question: { S: item.question },
          answer: { S: item.answer || "" },
          modelAnswer: { S: item.modelAnswer },
          impression: { S: item.impression },
          createdBy: { S: "practice" },
          createdAt: { S: new Date().toISOString() },
        },
      })
    );
  }
}

async function getQuestionById(questionId, familySlug) {
  const result = await ddb.send(
    new GetItemCommand({
      TableName: INTERVIEW_QUESTIONS_TABLE,
      Key: { familySlug: { S: familySlug }, questionId: { S: questionId } },
    })
  );
  return result.Item ? toQuestionItem(result.Item) : null;
}

// 想定問答画面（examination#165）からの手動追加。対象者はLINE bot経由の登録
// （saveQuestion）・練習セッションの照合（applyReconciliationResults）と同じく、
// categoryをユーザーに自由入力させず対象者から機械的に導出し食い違いを防ぐ
async function createQuestion({ familySlug, targetPerson, question, answer, example, impression, modelAnswer, createdBy }) {
  const questionId = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const item = {
    familySlug: { S: familySlug },
    questionId: { S: questionId },
    category: { S: TARGET_PERSON_CATEGORY[targetPerson] || "" },
    targetPerson: { S: targetPerson },
    question: { S: question },
    answer: { S: answer },
    example: { S: example || "" },
    impression: { S: impression || "" },
    modelAnswer: { S: modelAnswer || "" },
    createdBy: { S: createdBy },
    createdAt: { S: new Date().toISOString() },
  };
  await ddb.send(new PutItemCommand({ TableName: INTERVIEW_QUESTIONS_TABLE, Item: item }));
  return toQuestionItem(item);
}

// 想定問答画面（examination#165）からの手動編集。UpdateItem権限を新たに付与
// せずに済むよう、applyReconciliationResults（examination#147）と同じく既存
// アイテムを取得しPutItemで書き戻す。createdBy/createdAtは変更しない
async function updateQuestion({ questionId, familySlug, targetPerson, question, answer, example, impression, modelAnswer }) {
  const existing = await getQuestionById(questionId, familySlug);
  if (!existing) return null;
  const item = {
    familySlug: { S: familySlug },
    questionId: { S: questionId },
    category: { S: TARGET_PERSON_CATEGORY[targetPerson] || existing.category },
    targetPerson: { S: targetPerson },
    question: { S: question },
    answer: { S: answer },
    example: { S: example || "" },
    impression: { S: impression || "" },
    modelAnswer: { S: modelAnswer || "" },
    createdBy: { S: existing.createdBy },
    createdAt: { S: existing.createdAt },
  };
  await ddb.send(new PutItemCommand({ TableName: INTERVIEW_QUESTIONS_TABLE, Item: item }));
  return toQuestionItem(item);
}

module.exports = {
  deriveTargetPerson,
  saveQuestion,
  queryQuestionsByTargetPerson,
  applyReconciliationResults,
  createQuestion,
  updateQuestion,
};
