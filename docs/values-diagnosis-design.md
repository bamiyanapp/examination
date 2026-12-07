# 価値観診断の設計

小学校選びに、教育方針・校風の価値観診断を組み込む設計をまとめる。親Issueは[#939](https://github.com/bamiyanapp/examination/issues/939)である。

前提は「保護者自身も、教育方針の答えを持っていない」ことである。抽象的な方針を聞いて答えてもらうのではなく、具体的な場面と、名前を伏せた学校像への反応から、傾向を一緒に見つける。

## 現状の実装（段階1・1b）

実装済みなのは、データモデルと保存だけである。LINE bot・アプリの画面・相性評価は、まだない。

- 段階1（#940）: 固定のQ1〜Q9と、重視度の導出。保護者の回答として保存する（`values.parent`）
- 段階1b（#996）: 誘導つきのモデル（`valuesDiagnosis.js`）。場面の質問12問、学校像カード8枚、「わからない」、確信度、次の質問の選び方、Must・Avoidの提案。回答・反応を `values.diagnosis` に保存し、プロフィールは、サーバー側で導出する

<details>
<summary>実装済みの範囲（mermaid図）</summary>

```mermaid
flowchart TD
  subgraph done1["段階1（#940）"]
    Q["valuesQuestions.js<br/>10領域とQ1〜Q9"] --> D["valuesProfile.js<br/>重視度・学校像"]
    D --> SP[("values.parent")]
  end
  subgraph done1b["段階1b（#996）"]
    SC["場面12問 / 学校像カード8枚"] --> R["recordAnswer / recordReaction<br/>わからない・どちらも"]
    R --> P["computeProfile<br/>重視度 + 確信度"]
    P --> NS["nextStep<br/>次の質問 / 聞き直し / 提案 / 完了"]
    P --> MA["proposeMustAvoid"]
    R --> SD[("values.diagnosis<br/>POST /school-selection")]
  end
  subgraph todo["未実装"]
    L["LINEの診断フロー"]
    A["アプリの画面"]
    M["相性評価"]
    SC2["学校側の教育内容データ"]
  end
  SD -.-> L
  SD -.-> A
  SD -.-> M
  SC2 -.-> M
```

</details>

![現状の実装 (rendered)](https://raw.githubusercontent.com/bamiyanapp/examination/docs-diagrams/latest/values-diagnosis-design-1.png)

## 決まったこと

- 入口はLINEが先である。アプリは後で、結果の確認・調整に使う
- 学校像カードは、名前を伏せたものが先である。実在校への反応は、結果の後の反応ループで扱う
- 夫婦の別回答は、後の段階である
- 子どもの様子は、先に聞く（STEP 0）
- 所要時間は選ばせない。確信度が足りるまで、必要な問いを重ねる（上限あり）
- 給食・学費・通学などの条件は別である。診断では、思考・志向だけを問う

## 設計の原則

1. 答えがなくて当たり前、と最初に伝える
2. 抽象的な方針を聞かない。「こんな場面なら、どちらが嬉しいか」と聞く
3. 「わからない」は正式な答えである。言い換えて1回だけ聞き直し、不明なら「未確認」にして、点数の分母に入れない
4. 結果は「仮の傾向」として、確信度つきで見せる。確認・修正してもらってから使う
5. 途中でも結果を出せる。学校への反応で、傾向を更新し続ける
6. Must・Avoidは、強い反応があった領域だけを提案し、確認のうえ確定する。確信度が低い領域は、Want（希望）でしか使わない

## 全体の流れ（LINE）

いつ止めても、続きから再開できる。STEP 1は上限12問、STEP 2は上限8枚である。

<details>
<summary>全体の流れ（mermaid図）</summary>

```mermaid
flowchart TD
  S(["開始: 価値観診断"]) --> I["前提を伝える<br/>答えがなくて大丈夫"]
  I --> Q0["STEP 0: 子どもの様子<br/>スキップ可"]
  Q0 --> Q1["STEP 1: 場面で選ぶ<br/>二択 + どちらも / わからない<br/>確信度が低い領域から1問ずつ"]
  Q1 --> C1{"確信度が足りた?<br/>または上限12問"}
  C1 -->|"まだ"| Q1
  C1 -->|"足りた"| Q2
  Q2["STEP 2: 学校像カード<br/>名前を伏せる<br/>◎いい △気になる ×違う ?わからない"] --> C2{"確信度が足りた?<br/>または上限8枚"}
  C2 -->|"まだ"| Q2
  C2 -->|"足りた"| P["傾向を推定<br/>10領域の重視度 + 確信度"]
  P --> R["要約を見せる"]
  R --> OK{"合っている?"}
  OK -->|"ちょっと違う"| ADJ["領域を選んで<br/>強く / 弱く調整"]
  OK -->|"はい / わからない"| M
  ADJ --> M["Must / Avoidの提案<br/>強い反応があった領域だけ"]
  M --> SAVE["プロフィールを保存<br/>確信度が低い領域はWantのみ"]
  SAVE --> RES(["相性評価の結果へ"])
```

</details>

![全体の流れ (rendered)](https://raw.githubusercontent.com/bamiyanapp/examination/docs-diagrams/latest/values-diagnosis-design-2.png)

## 1問ごとの扱い

「わからない」は、場面を変えて1回だけ聞き直す。連続して3回「わからない」なら、質問をやめて、学校像カードか、あとで再開を提案する。

<details>
<summary>1問ごとの扱い（mermaid図）</summary>

```mermaid
flowchart TD
  A(["質問を出す<br/>具体的な場面"]) --> B{"回答"}
  B -->|"どちらかを選んだ"| R1["記録: 確信度 中"]
  B -->|"どちらも同程度"| R2["記録: 中立。重みは弱く"]
  B -->|"わからない"| W{"言い換えは<br/>済んだ?"}
  W -->|"まだ"| RE["場面を変えて<br/>もう1回だけ聞く"]
  RE --> B
  W -->|"済んだ"| U["未確認にする<br/>点数の分母に入れない"]
  R1 --> N{"連続して<br/>わからない?"}
  R2 --> N
  U --> N
  N -->|"3回続いた"| BR["質問をやめて提案<br/>学校像カード / あとで再開"]
  N -->|"いいえ"| NX(["次の質問へ"])
```

</details>

![1問ごとの扱い (rendered)](https://raw.githubusercontent.com/bamiyanapp/examination/docs-diagrams/latest/values-diagnosis-design-3.png)

## 確信度と使い方

領域ごとに、回答の数と一貫性から、確信度（高・中・低）を出す。問いを重ねるかどうかも、確信度で決める。

| 確信度 | 条件 | 結果での使い方 |
|---|---|---|
| 高 | 回答が複数あり一致している。または強い反応（◎・×）が重なった | Must・Avoidにできる（確認のうえ） |
| 中 | 回答が1〜2つ。または一部が食い違う | Wantとして使う。「仮」と表示する |
| 低・未確認 | 「わからない」が中心。反応がない | 使わない。分母に入れない |

## 結果と反応ループ

結果の学校への反応で、傾向を更新する。実在校への反応は、ここで扱う。

<details>
<summary>結果と反応ループ（mermaid図）</summary>

```mermaid
flowchart TD
  S(["相性評価を計算"]) --> H["条件と価値観を合わせて点数化"]
  H --> E["上位3校のカード<br/>合う点 / 合わない点 / 要確認の点"]
  E --> F{"この学校は?"}
  F -->|"◎ いい"| U1["特徴の領域の<br/>重視度・確信度を上げる"]
  F -->|"× 違う"| U2["特徴の領域を下げる<br/>強ければAvoidを提案"]
  F -->|"? わからない"| U3["更新しない<br/>別の質問を提案"]
  U1 --> L{"傾向が変わった?"}
  U2 --> L
  L -->|"はい"| REC["結果を更新して保存<br/>履歴に残す"]
  L -->|"いいえ"| END(["終了 / また聞く"])
  U3 --> END
  REC --> E
```

</details>

![結果と反応ループ (rendered)](https://raw.githubusercontent.com/bamiyanapp/examination/docs-diagrams/latest/values-diagnosis-design-4.png)

## 段階

| 段階 | 内容 | Issue |
|---|---|---|
| 1 | データモデルと質問の定義（固定のQ1〜Q9） | #940（済み） |
| 1b | データモデルの改修（確信度・未確認・場面の質問・学校像カード・反応） | #996（済み） |
| 2 | LINEの診断フロー | #941 |
| 3 | 相性評価と説明、結果への反応ループ | #944 |
| 4 | 学校側の教育内容データ | #943 |
| 5 | アプリの画面 | #942 |
| 6 | 子どもの様子の保存・表示 | #945 |
| 7 | 夫婦の別回答と比較（後） | #997 |
