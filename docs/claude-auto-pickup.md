# Claudeの自動着手と@claude応答

イシューにラベル`ready-for-auto`を付けると、Claudeが着手し、PRまで作る。
コメントの先頭に`@claude`と書くと、Claudeが応答し、実装する。
仕組みの正本は、dev-standardsの次の3つである（[#1380](https://github.com/bamiyanapp/examination/issues/1380)）。

- [自動着手](https://github.com/bamiyanapp/dev-standards/blob/main/docs/claude-auto-pickup.md)
- [導入手順と運用](https://github.com/bamiyanapp/dev-standards/blob/main/docs/claude-auto-pickup-setup.md)
- [@claude応答](https://github.com/bamiyanapp/dev-standards/blob/main/docs/claude-code-github-actions.md)

本書は、このプロダクトの設定だけをまとめる。

## 置いたworkflow

| ファイル | 役割 |
| --- | --- |
| `claude-pickup.yml` | ラベル`ready-for-auto`で着手し、PRを作る |
| `claude.yml` | コメントの先頭の`@claude`に、応答・実装する |
| `claude-repick.yml` | 待機したイシューを、毎時（日本時間の9〜21時台）、1件ずつ拾い直す |

共通workflowは、`@v2.239.0`で固定している。更新は、Renovateが追随する。

## このプロダクト固有の設定

- 準備のコマンドで、`dev-standards`のsubmoduleを取得し、`npm ci`を動かす。CLAUDE.mdと`.claude/skills`の実体が、submoduleにあるためである
- Claudeに許可する検査は、`textlint`・`node --test`・`npm run lint:css`である。アプリごとのテストは、CIで確認する
- ラベル`ready-for-auto`・`auto-running`・`needs-human`は、作成済みである
- Claudeが作ったPRは、通常のCIと、自前のマージ判定（`ci.yml`の`merge`）を通る
- workflow・インフラ・認証を変えるイシューは、向かない。手動確認の対象（`risk: high`）になる

## 人の作業（スマホでできる）

1. [Claudeのアプリ](https://github.com/apps/claude)を、このリポジトリへ入れる
2. リポジトリの Settings → Secrets and variables → Actions を開く。`CLAUDE_CODE_OAUTH_TOKEN`（または`ANTHROPIC_API_KEY`）を登録する
3. 完了条件を書いたイシューに、ラベル`ready-for-auto`を付ける

拾い直しには、`BOT_TOKEN`が要る。CIの自動マージで登録済みのものを、そのまま使う。
`BOT_TOKEN`の持ち主は、リポジトリの管理者で、イシューの投稿者と同じにする。

## 動作確認

1. 小さな完了条件のイシューを作り、ラベル`ready-for-auto`を付ける
2. ActionsタブのClaude Pickupで、着手の判定が走ることを確認する
3. 認証情報が未登録のときは、実行の記録に、登録の手順が出る
4. 登録後に、数分で、PRができることを確認する
5. 着手の記録は、ActionsタブのClaude Pickupで、スマホから見られる。実行を開き、「着手の判定」ジョブの要約を読む
