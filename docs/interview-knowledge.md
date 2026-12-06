# 面接ノウハウの体系化（概要）

小学校受験の面接について、知識を整理する。AIの応答とフィードバックの精度を上げるためである（[Issue #811](https://github.com/bamiyanapp/examination/issues/811)）。

## 目的

- 模擬面接でAIが返す質問・評価・助言の質を揃える
- 観点、質問の分類、回答の型、NG例、フィードバックの観点を一箇所に集める
- 将来プロンプトへ組み込める形に保つ（組み込みの設計は別Issueで行う）

## 知識の出どころ

1. 模擬面接の記録と想定問答の件数・傾向（家庭固有の情報は除外し、傾向だけを抽出した）
2. Web上の面接ノウハウ記事35件（要約のみ。本文は転載しない。出典は[出典一覧](interview-knowledge-sources.md)）

## 匿名化の方針

このリポジトリは公開である。次の情報は載せない。

- 氏名、園名、学校名、住所、電話番号
- 家庭固有のエピソードや職業
- 記事本文の長い引用

示す例文は、すべて一般化した架空のものである。

## ドキュメント一覧

| 文書 | 内容 |
| --- | --- |
| [評価の観点](interview-evaluation-criteria.md) | 学校が面接で見ていること |
| [質問の分類](interview-question-taxonomy.md) | 質問の種類と意図 |
| [回答の型](interview-answer-patterns.md) | 良い回答の組み立て方 |
| [NG例](interview-ng-examples.md) | 避けたい回答と振る舞い |
| [フィードバックの観点](interview-feedback-guidelines.md) | 助言の出し方と記録の型 |
| [出典一覧](interview-knowledge-sources.md) | 参照したWeb記事のURL |

## プロンプトへの組み込み

- 設計は[Issue #812](https://github.com/bamiyanapp/examination/issues/812)にある
- AIへ渡す話者別の知識は、`infra/bot-stack/functions/interviewKnowledge.generated.js`である
- 本書の各文書を変えたら、`infra/bot-stack`で`npm run generate-knowledge`を実行して、生成物をコミットする
- 実行を忘れると、同期テストがCIで失敗する

## 関連

- [CI/CD仕様](cicd-pipeline-specification.md)
