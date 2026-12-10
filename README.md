# examination

家族向けナレッジベース（[Issue #4](https://github.com/bamiyanapp/examination/issues/4)）

## 概要

このリポジトリはGitを正本（Single Source of Truth）とした家族向けナレッジベースです。小学校受験対策のほか、家族マニュアル等の情報を`app/`配下の各React（Vite）アプリで管理します。`docs/`はdev-standards共通規約のCI/CD仕様ドキュメントと、AI応答の精度向上のための面接ノウハウ（匿名化済み）を置きます。サイトコンテンツとは分離しています。

コンテンツはClaude Codeと自分が更新し、GitHub Pushで反映します。妻・子どもなど閲覧側はGitを意識せず、ブラウザからサイトを見るだけで最新の内容を確認できることを目指しています（サイトの公開先・認証は[Issue #6](https://github.com/bamiyanapp/examination/issues/6)で別途整備予定）。

トップページ・音声対話・管理画面等、全ページがReactアプリとして実装済みです（[Issue #78](https://github.com/bamiyanapp/examination/issues/78)、[Issue #82](https://github.com/bamiyanapp/examination/issues/82)）。旧MkDocs Material静的サイト層は[Issue #585](https://github.com/bamiyanapp/examination/issues/585)で廃止済みです。`app/`配下にページごとの独立したReact（Vite）アプリとしてビルドし、`cd.yml`（`deploy`ジョブ）でS3へ配置します。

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
