# examination

家族向けナレッジベース（[Issue #4](https://github.com/bamiyanapp/examination/issues/4)）

## 概要

このリポジトリはGitを正本（Single Source of Truth）とした家族向けナレッジベースです。小学校受験対策のほか、家族マニュアル等の情報を`app/`配下の各React（Vite）アプリで管理します。`docs/`はdev-standards共通規約のCI/CD仕様ドキュメントと、AI応答の精度向上のための面接ノウハウ（匿名化済み）を置きます。サイトコンテンツとは分離しています。

コンテンツはClaude Codeと自分が更新し、GitHub Pushで反映します。妻・子どもなど閲覧側はGitを意識せず、ブラウザからサイトを見るだけで最新の内容を確認できることを目指しています（サイトの公開先・認証は[Issue #6](https://github.com/bamiyanapp/examination/issues/6)で別途整備予定）。

トップページ・音声対話・管理画面等、全ページがReactアプリとして実装済みです（[Issue #78](https://github.com/bamiyanapp/examination/issues/78)、[Issue #82](https://github.com/bamiyanapp/examination/issues/82)）。旧MkDocs Material静的サイト層は[Issue #585](https://github.com/bamiyanapp/examination/issues/585)で廃止済みです。`app/`配下にページごとの独立したReact（Vite）アプリとしてビルドし、`cd.yml`（`deploy`ジョブ）でS3へ配置します。

## インセプションデッキ

このプロダクトの目的・範囲・前提を、10の問いで、短くまとめる。迷ったときは、ここに戻る。

### 1. 我々はなぜここにいるのか

- 小学校受験の準備では、情報が散らばる。想定問答・模擬面接の記録・学校の情報・家族の決めごとが、別々の場所にある
- 夫婦で同じ情報を見て、話し合える場所が欲しい
- 面接の練習と学校選びを、AIの助けを借りて、手軽に進めたい

### 2. エレベーターピッチ

- 小学校受験に取り組む家族のための、「おうち受験ラボ」である
- 想定問答・模擬面接・志望校選びを、スマホで使える1か所にまとめる
- 音声で面接を練習でき、LINEでも、学校選びや質問を相談できる
- 家族だけが使える、公開しないサービスである

### 3. パッケージデザイン

- キャッチコピー: 受験の準備を、家族みんなのスマホで
- 売りは、3つ: 面接練習・志望校選び・家族での共有
- 学校の情報には、出典と取得日を付ける。確かめた情報と、そうでない情報を、見分けられる

### 4. やらないことリスト

- 一般に公開するサービスにしない。家族だけが使う
- 合否を保証・予測しない。学校の公式情報の代わりにもならない（最終確認は公式で行う）
- 実在の個人情報（氏名・住所・メール等）を、リポジトリに入れない
- パソコンでの操作を、前提にしない。運用は、スマホだけで完結させる

### 5. ご近所さん（巻き込む相手）

- 夫婦: 利用者であり、管理者。使い勝手と、情報の正しさを、最終的に決める
- 子ども: 閲覧側。操作に迷わないことが大切
- Claude Code: 開発を担う。変更は、すべて、Issueと PR を通す。承認とマージは、人が行う
- 外部サービス: Google（認証・地図）・LINE・Gemini（AI）。学校情報の源は、各校の公式サイトと、二次情報（学校情報サイト等）である。公式で確かめた項目を、増やしている

### 6. 技術的な解決案

- 画面: ページごとに独立した、React（Vite）のアプリ。`app/`配下に置く
- 配信: S3 と CloudFront。ログインは、Cognito の Google 認証
- API・LINE bot: Lambda と DynamoDB（`infra/bot-stack`）
- AI: Gemini。面接の応答・学校選びの相談に使う。1日の呼び出しに、上限を設ける
- 共通の規約・CI/CD: [dev-standards](https://github.com/bamiyanapp/dev-standards)に従う

### 7. 夜も眠れなくなる問題（不安要素）

- 公開リポジトリへの、個人情報の混入。一度コミットすると、事実上、消せない
- AI の誤った回答。学校データの誤りと、情報の古さ
- 本番の障害と、利用料金の増加。AWS の同時実行の上限は、いまのところ10である
- 開発も運用も、スマホだけ。確認できない作業が、残りやすい

### 8. 期間を見極める

- 受験の本番（願書・考査の時期）に、間に合わせる
- 一度に大きく作らず、小さな変更を、毎日のように、本番へ出す
- 学校の情報は、願書・考査の時期の前に、見直す

### 9. トレードオフ

- 譲らない: 個人情報の保護と、家族だけが使えること
- 次に大切: スマホでの使いやすさと、情報の正しさ
- 調整できる: 機能の量・見た目の作り込み・学校データの網羅

### 10. 何がどれだけ必要か

- 人: 夫婦と、Claude Code
- 費用: AWS は、小さく保つ。Gemini と Google マップの API は、上限を付けて使う
- 時間: 開発はスマホだけでできる範囲に絞る。保守の手間を、増やさない

## ディレクトリ構成

```
.
├── app/                                 # ページごとのReact（Vite）アプリ（Issue #78、#82）
│   ├── top/                             # トップページ（/）
│   ├── line-link/                       # LINE連携（/settings/line-link/）
│   ├── allowed-emails/                  # 閲覧許可メールアドレス管理（/settings/allowed-emails/）
│   ├── voice-practice/                  # 音声で面接練習（/education/voice-practice/）
│   ├── interview-questions/             # 想定問答（/education/interview-questions/、Issue #77）
│   ├── education-overview/              # 教育セクションの概要（/education/、Issue #92）
│   └── mock-interviews/                 # 模擬面接記録（/education/mock-interviews/、Issue #103）
└── docs/
    ├── cicd-pipeline-specification.md  # CI/CD仕様（dev-standards共通規約）
    ├── error-messages.md               # エラーメッセージ一覧（原因・対応、Issue #1129）
    ├── interview-knowledge.md          # 面接ノウハウの概要と索引（Issue #811）
    ├── interview-evaluation-criteria.md # 評価の観点
    ├── interview-question-taxonomy.md  # 質問の分類
    ├── interview-answer-patterns.md    # 回答の型
    ├── interview-ng-examples.md        # NG例
    ├── interview-feedback-guidelines.md # フィードバックの観点
    └── interview-knowledge-sources.md  # Web記事の出典一覧
```

## ドキュメント目次

このリポジトリの文書は、すべて、ここからたどれる。文書を足したときは、この目次にも足す。

### 設計・運用（docs/）

| 文書 | 内容 |
| --- | --- |
| [エラーメッセージ一覧](docs/error-messages.md) | 画面・API・LINE・運用アラームの文言と、原因・対応 |
| [価値観診断の設計](docs/values-diagnosis-design.md) | 診断の流れ・領域・データ・段階 |
| [自由な質問の設計](docs/free-question-design.md) | LINEの雑談・質問に答える機能 |
| [学校の地図の設計](docs/school-map-design.md) | 学校のプロットと、地図から選ぶ画面 |
| [CI/CD仕様](docs/cicd-pipeline-specification.md) | dev-standards共通規約に沿ったCI/CD |
| [Claudeの自動着手](docs/claude-auto-pickup.md) | ラベルで着手し、PRまで作る仕組みの設定 |

### 面接ノウハウ（docs/）

| 文書 | 内容 |
| --- | --- |
| [概要と索引](docs/interview-knowledge.md) | 面接ノウハウの入口 |
| [評価の観点](docs/interview-evaluation-criteria.md) | 面接の評価の観点 |
| [質問の分類](docs/interview-question-taxonomy.md) | 質問の種類 |
| [回答の型](docs/interview-answer-patterns.md) | 回答のパターン |
| [NG例](docs/interview-ng-examples.md) | 避けたい受け答え |
| [フィードバックの観点](docs/interview-feedback-guidelines.md) | 振り返りの書き方 |
| [出典一覧](docs/interview-knowledge-sources.md) | Web記事の出典 |

### 各アプリ（app/）

| アプリ | 内容 |
| --- | --- |
| [トップ](app/top/README.md) | トップページ |
| [教育の概要](app/education-overview/README.md) | 受験の面接対策の入口 |
| [想定問答](app/interview-questions/README.md) | 想定問答の閲覧・編集 |
| [音声で面接練習](app/voice-practice/README.md) | 声に出す練習 |
| [模擬面接記録](app/mock-interviews/README.md) | 練習の記録 |
| [プロフィール編集](app/profile-edit/README.md) | 家族のプロフィール |
| [学校選びの条件](app/school-conditions/README.md) | 条件と価値観診断の結果 |
| [おすすめの学校](app/school-results/README.md) | 条件に合う学校の結果 |
| [学校情報一覧](app/school-list/README.md) | 登録した学校の一覧 |
| [学校の地図](app/school-map/README.md) | 地図で学校を見る |
| [LINE連携](app/line-link/README.md) | LINEとの連携 |
| [家族の作成](app/family-create/README.md) | 新しい家族の登録 |
| [閲覧許可メール](app/allowed-emails/README.md) | 閲覧できるメールの管理 |

### インフラ・変更履歴・共通規約

| 文書 | 内容 |
| --- | --- |
| [infra/README.md](infra/README.md) | AWS配信基盤とデプロイ手順 |
| [CHANGELOG.md](CHANGELOG.md) | リリースごとの変更履歴 |
| [SECURITY.md](SECURITY.md) | 脆弱性の報告先（セキュリティポリシー） |
| [CLAUDE.md](CLAUDE.md) | Claudeが守るルール（共通規約を含む） |
| [dev-standards](https://github.com/bamiyanapp/dev-standards) | 共通規約・共通部品のリポジトリ |

## Reactアプリ（app/配下）のローカル確認

```
cd app/top       # または app/line-link、app/allowed-emails、app/voice-practice
npm install
npm run dev
```

## 教育（小学校受験対策）の運用フロー

1. `/education/interview-questions/`（React、本人/父/母を1画面に統合）で想定問題と回答案を登録・編集する。データはDynamoDB（`examination-interview-questions`）が唯一の正本（[Issue #77](https://github.com/bamiyanapp/examination/issues/77)・[Issue #582](https://github.com/bamiyanapp/examination/issues/582)）
2. 想定問題をもとにLINE bot／音声練習ページで模擬面接を実施する
3. 練習セッションを終えると、AIが会話を振り返ったサマリー（よかった点・改善が必要な点・次回までのアクション）を自動生成する。DynamoDB（`examination-mock-interviews`）へ記録する（[Issue #93](https://github.com/bamiyanapp/examination/issues/93)）。閲覧は`/education/mock-interviews/`（React）で行う（[Issue #103](https://github.com/bamiyanapp/examination/issues/103)）
4. 記録をもとに想定問答の回答案を更新する
5. 2〜4を本番まで繰り返す
