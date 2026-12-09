"use strict";

// DynamoDBのQuery・Scanは、1回の応答を最大1MBで打ち切り、続きがあれば LastEvaluatedKey を返す。
// これを見ずに先頭の1ページだけを使うと、データが増えたとき、結果が黙って欠ける（examination#699）。
// FilterExpression付きのScan・Queryは、フィルタの前の読み取り量で打ち切られるため、特に起きやすい。
// ここでは、LastEvaluatedKey が無くなるまで、続きを取得して、全件を返す。
// maxPages は、無限ループの安全弁（超えたら、例外にして、黙って欠けさせない）
const MAX_PAGES = 100;

async function collectItems(ddb, CommandClass, input) {
  const items = [];
  let startKey;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await ddb.send(new CommandClass(startKey ? { ...input, ExclusiveStartKey: startKey } : input));
    items.push(...(result.Items ?? []));
    startKey = result.LastEvaluatedKey;
    if (!startKey) return items;
  }
  throw new Error(`DynamoDBの取得が${MAX_PAGES}ページを超えました（${input.TableName}）`);
}

module.exports = { collectItems, MAX_PAGES };
