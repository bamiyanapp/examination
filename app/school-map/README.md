# 学校の地図（examination app）

学校をGoogleマップにプロットし、地図から選ぶ画面（[Issue #1020](https://github.com/bamiyanapp/examination/issues/1020)）。前回の結果（上位3校）を順位つきで目立たせ、マーカーをタップすると、学校の概要を出す。

MkDocs静的サイトの`/education/school-map/`パスへビルド成果物を上書き配置する。実装本体は`src/pages/SchoolMapPage.tsx`・`src/pages/SchoolMap.tsx`・`src/lib/googleMaps.ts`。データは、bot-stackの`GET /school-map`（学校の位置・前回の結果の順位・ブラウザ用のAPIキー）。キーが無いときは、地図の代わりに、学校の一覧を出す。
