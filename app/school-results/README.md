# おすすめの学校（examination app）

小学校選びサポート（[Issue #825](https://github.com/bamiyanapp/examination/issues/825)）の「おすすめの学校」を見る画面。最新の結果と、直近5回の履歴、今の条件でおすすめを出すボタン、Googleマップ・出典のリンクを出す（[Issue #958](https://github.com/bamiyanapp/examination/issues/958)）。

MkDocs静的サイトの`/education/school-results/`パスへビルド成果物を上書き配置する。実装本体は`src/pages/SchoolResultsPage.tsx`と`src/pages/SchoolResults.tsx`。

- データは、DynamoDB（`examination-school-selection`、bot-stackの`/school-selection`・`/school-selection/recommend`）が正本。LINE botで「結果」を出した分と、この画面のボタンで出した分が、同じ履歴に残る
- 条件の編集は、学校選びの条件（`/settings/school-conditions/`）で行う

見た目はBootstrap 5.3で整えている。

## ローカル確認

```sh
npm ci
npm run dev
npm test
```
