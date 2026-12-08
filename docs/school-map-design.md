# 学校の地図の設計

学校をGoogleマップにプロットし、地図から選べるようにする設計をまとめる。Issueは[#1020](https://github.com/bamiyanapp/examination/issues/1020)である。

## 構成

アプリは`app/school-map`（`/education/school-map/`）である。データは、bot-stackの`GET /school-map`が返す。

<details>
<summary>データの流れ（mermaid図）</summary>

```mermaid
flowchart TD
  A["アプリ: 学校の地図"] --> T["短期トークンを取得<br/>/_voice-token"]
  T --> API["GET /school-map"]
  API --> L["学校データ<br/>place_idだけを持つ"]
  API --> R["前回の結果<br/>上位3校の順位"]
  L --> P{"位置は<br/>30日以内に保存済み?"}
  P -->|"はい"| C[("座標キャッシュ<br/>TTL 30日")]
  P -->|"いいえ"| G["Places API (New)<br/>place_idから位置を取得"]
  G --> C
  C --> OUT["学校 + 位置 + 順位 + ブラウザ用キー"]
  R --> OUT
  OUT --> A
  A --> K{"ブラウザ用キーが<br/>ある?"}
  K -->|"ある"| M["Maps JavaScript API<br/>マーカーを置く"]
  K -->|"ない / 読み込み失敗"| F["学校の一覧を出す"]
```

</details>

![データの流れ (rendered)](https://raw.githubusercontent.com/bamiyanapp/examination/docs-diagrams/latest/school-map-design-1.png)

## 決めていること

- 学校データには、`place_id`だけを持つ。緯度経度は、Googleの規約で、最長30日までしかキャッシュできないため、サーバーが取得して、TTL付きで保存する
- ブラウザ用のAPIキーは、サーバー用のキーとは別である。HTTPリファラー（サイトのドメイン）とMaps JavaScript APIに制限する。ログイン済みの利用者だけが取れるAPIから渡し、リポジトリ・ビルド成果物へは埋めない
- キーが無い、または読み込みに失敗したときは、地図の代わりに学校の一覧を出す
- 前回の結果の上位3校は、順位つきの色で目立たせる。マーカーをタップすると、概要を出す

## 人が行う作業

1. Google Cloud ConsoleでMaps JavaScript APIを有効にする
2. ブラウザ用のAPIキーを作る。アプリケーションの制限はHTTPリファラー、APIの制限はMaps JavaScript APIだけにする
3. GitHubのリポジトリSecretsへ`GOOGLE_MAPS_BROWSER_API_KEY`を登録する

キーが無くても、デプロイは止まらない。設定状況は、CDのJob Summaryで確認できる。

## 段階

| 段階 | 内容 |
|---|---|
| 1 | 地図にプロットし、タップで概要を出す。上位3校の強調。トップからのリンク |
| 2 | 自宅の最寄駅の位置と、距離の目安。条件・結果での絞り込み |
| 3 | 地図から学校を候補に入れる（比較・LINEの結果へ反映） |
