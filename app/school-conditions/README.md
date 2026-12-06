# 学校選びの条件（examination app）

小学校選びサポート（[Issue #825](https://github.com/bamiyanapp/examination/issues/825)）の、最寄駅・子どもの性別・条件（必須／希望・重み）を編集・保存する画面（[Issue #965](https://github.com/bamiyanapp/examination/issues/965)）。プロフィール（志望先の特色・氏名など）とは別のため、独立した画面にした。

MkDocs静的サイトの`/settings/school-conditions/`パスへビルド成果物を上書き配置する。実装本体は`src/pages/SchoolConditionsPage.tsx`と`src/pages/SchoolSelectionSection.tsx`。

- データは、DynamoDB（`examination-school-selection`、bot-stackの`/school-selection` API）が正本。LINE botと、この画面が、同じデータを読み書きする
- 条件に合う学校は、「おすすめの学校」（`/education/school-results/`）で見る

見た目はBootstrap 5.3で整えている。

## ローカル確認

```sh
npm ci
npm run dev
npm test
```
