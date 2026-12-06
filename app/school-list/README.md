# 学校情報一覧（examination app）

登録済みの学校情報を一覧で見る画面（[Issue #973](https://github.com/bamiyanapp/examination/issues/973)）。校名・所在地・最寄駅・設置形態などと、出典・Googleマップへのリンクを出す。

MkDocs静的サイトの`/education/school-list/`パスへビルド成果物を上書き配置する。実装本体は`src/pages/SchoolListPage.tsx`。データは、bot-stackの`GET /schools`。
