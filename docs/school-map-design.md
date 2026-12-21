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
- ブラウザ用のAPIキーは、専用のキー（`GOOGLE_MAPS_BROWSER_API_KEY`。HTTPリファラーとMaps JavaScript APIに制限）が望ましい。無ければ、サーバー用の`GOOGLE_MAPS_API_KEY`を共用する。共用のときは、キーが、ログイン済みの利用者に渡る。そのため、キーの「APIの制限」で、使うAPI（Routes・Places・Maps JavaScript）だけに絞る。`GEMINI_API_KEY`での代用は、ブラウザへ渡さない
- キーは、ログイン済みの利用者だけが取れるAPIから渡し、リポジトリ・ビルド成果物へは埋めない
- キーが無い、または読み込みに失敗したときは、地図の代わりに学校の一覧を出す
- 前回の結果の上位3校は、順位つきの色で目立たせる。マーカーをタップすると、概要を出す
- 現在の条件で、必須条件に外れた学校は、薄い印で出す（段階2の一部）。タップすると、「条件外」と、外れた理由が出る。条件が未設定のときは、薄くしない。採点は、学校情報一覧と同じ
- 候補は、家族ごと（夫婦で共有）に、学校の idだけを保存する。家族の項目（最寄駅・性別と同じ）に書き、上限は10校。地図の概要で、入れ外しする。候補の学校には、地図に「★」、学校情報一覧に「★候補」、LINEの結果カードに「★候補」の印を出す（examination#1348）
- 自宅側の最寄駅は、すでに家族の項目として保存している駅名だけを使う。住所・緯度経度は、保存しない。サーバーが、駅名から位置を引き（Places APIのテキスト検索）、駅名を鍵に、最長30日だけキャッシュする。地図には、青い「駅」の印を置き、学校の概要に、直線距離の目安を出す。距離は、道のりではない（examination#1345）

## 人が行う作業

最小限は、次の1つである。既存の`GOOGLE_MAPS_API_KEY`のキーに、Maps JavaScript APIを許可する（Google Cloud Consoleの「APIの制限」）。そのうえでCDを再実行する。

専用のキーを使う場合は、次の3つを行う。

1. Google Cloud ConsoleでMaps JavaScript APIを有効にする
2. ブラウザ用のAPIキーを作る。アプリケーションの制限はHTTPリファラー、APIの制限はMaps JavaScript APIだけにする
3. GitHubのリポジトリSecretsへ`GOOGLE_MAPS_BROWSER_API_KEY`を登録する

キーが無くても、デプロイは止まらない。設定状況は、CDのJob Summaryで確認できる。

## 段階

| 段階 | 内容 |
|---|---|
| 1 | 地図にプロットし、タップで概要を出す。上位3校の強調。トップからのリンク |
| 2 | 自宅の最寄駅の位置と、距離の目安。条件・結果での絞り込み。**外れた学校を薄くする部分と、最寄駅の位置・直線距離の目安は、実装済み** |
| 3 | 地図から学校を候補に入れる。**実装済み**: 候補の入れ外し、地図・学校情報一覧・LINEの結果の印。比較は、学校情報一覧の「★候補だけ」で、項目ごとに並べた表を出す（examination#1351） |
