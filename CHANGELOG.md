## [1.189.2](https://github.com/bamiyanapp/examination/compare/v1.189.1...v1.189.2) (2026-12-31)


### Bug Fixes

* **deps:** update dependency @fontsource/m-plus-rounded-1c to v6 ([23d479f](https://github.com/bamiyanapp/examination/commit/23d479fcbb0e38b476011dc42c5df03b0a80040f))

## [1.189.1](https://github.com/bamiyanapp/examination/compare/v1.189.0...v1.189.1) (2026-12-24)


### Bug Fixes

* **partner:** 重視度がNaNや文字列の領域を「ふつう」と誤って比べないようにする ([#1376](https://github.com/bamiyanapp/examination/issues/1376)) ([#1377](https://github.com/bamiyanapp/examination/issues/1377)) ([61c0ea2](https://github.com/bamiyanapp/examination/commit/61c0ea29531f690b0bf72d2087673a6c672a55a2))

# [1.189.0](https://github.com/bamiyanapp/examination/compare/v1.188.1...v1.189.0) (2026-12-23)


### Features

* **profile-edit:** 候補の学校から、志望先の特色の下書きを作る ([#1374](https://github.com/bamiyanapp/examination/issues/1374)) ([044f90b](https://github.com/bamiyanapp/examination/commit/044f90b0234be594a02897fc5b923b43fdabd9b7)), closes [#1373](https://github.com/bamiyanapp/examination/issues/1373)

## [1.188.1](https://github.com/bamiyanapp/examination/compare/v1.188.0...v1.188.1) (2026-12-23)


### Bug Fixes

* **commute:** 対蹠点付近で直線距離がNaNにならないよう中間値hを丸める ([#1369](https://github.com/bamiyanapp/examination/issues/1369)) ([afeee6d](https://github.com/bamiyanapp/examination/commit/afeee6dbcc1a86b333b92ca0df59fea61fdb77bb)), closes [#1368](https://github.com/bamiyanapp/examination/issues/1368)

# [1.188.0](https://github.com/bamiyanapp/examination/compare/v1.187.0...v1.188.0) (2026-12-21)


### Features

* **school-data:** 校章が取れた2校（桐朋学園・和光）に校章を足す ([#1358](https://github.com/bamiyanapp/examination/issues/1358)) ([24a9481](https://github.com/bamiyanapp/examination/commit/24a948184ccbd13b852c4f323068e89d99f4c181)), closes [#1357](https://github.com/bamiyanapp/examination/issues/1357) [#1080](https://github.com/bamiyanapp/examination/issues/1080)

# [1.187.0](https://github.com/bamiyanapp/examination/compare/v1.186.0...v1.187.0) (2026-12-21)


### Features

* **school-data:** 7校に教育内容（10領域）を、公式サイトの出典つきで足す（段階4b・第4弾） ([#1355](https://github.com/bamiyanapp/examination/issues/1355)) ([70dea85](https://github.com/bamiyanapp/examination/commit/70dea850ebba95f86dcb16e380d11b21ade6e698)), closes [#943](https://github.com/bamiyanapp/examination/issues/943) [#1354](https://github.com/bamiyanapp/examination/issues/1354)

# [1.186.0](https://github.com/bamiyanapp/examination/compare/v1.185.0...v1.186.0) (2026-12-21)


### Features

* **school-list:** 候補に入れた学校を、並べて比べられるようにする ([#1352](https://github.com/bamiyanapp/examination/issues/1352)) ([8749caa](https://github.com/bamiyanapp/examination/commit/8749caadaa82af82831e2a1ea0289d6c5b9c31f2)), closes [#1351](https://github.com/bamiyanapp/examination/issues/1351) [#1020](https://github.com/bamiyanapp/examination/issues/1020)

# [1.185.0](https://github.com/bamiyanapp/examination/compare/v1.184.0...v1.185.0) (2026-12-21)


### Features

* **school-map:** 地図から学校を候補に入れ、一覧とLINEの結果に印を出す（段階3） ([#1349](https://github.com/bamiyanapp/examination/issues/1349)) ([0523905](https://github.com/bamiyanapp/examination/commit/0523905080b67736cb53f9d1a6b8c4776dff4af8)), closes [#1348](https://github.com/bamiyanapp/examination/issues/1348) [#1020](https://github.com/bamiyanapp/examination/issues/1020)

# [1.184.0](https://github.com/bamiyanapp/examination/compare/v1.183.4...v1.184.0) (2026-12-20)


### Features

* **school-map:** 自宅側の最寄駅の位置と、学校までの直線距離の目安を、地図に出す（段階2） ([#1346](https://github.com/bamiyanapp/examination/issues/1346)) ([5f12346](https://github.com/bamiyanapp/examination/commit/5f123464b3763867397b9f4ea85937854dfc814b)), closes [#1345](https://github.com/bamiyanapp/examination/issues/1345) [#1020](https://github.com/bamiyanapp/examination/issues/1020)

## [1.183.4](https://github.com/bamiyanapp/examination/compare/v1.183.3...v1.183.4) (2026-12-20)


### Bug Fixes

* **ai-limit:** メールの大文字・空白の表記ゆれでAI日次上限カウンタが分かれないよう正規化する ([#1341](https://github.com/bamiyanapp/examination/issues/1341)) ([#1342](https://github.com/bamiyanapp/examination/issues/1342)) ([aedff1a](https://github.com/bamiyanapp/examination/commit/aedff1aeec2efe3d066f6b848a0e0eee4010fe72))

## [1.183.3](https://github.com/bamiyanapp/examination/compare/v1.183.2...v1.183.3) (2026-12-20)


### Bug Fixes

* **school-data:** 徒歩分・給食日数・検定料の負数や小数を学校データ検証で弾く ([#1337](https://github.com/bamiyanapp/examination/issues/1337)) ([#1338](https://github.com/bamiyanapp/examination/issues/1338)) ([f833e0f](https://github.com/bamiyanapp/examination/commit/f833e0fc9ca18585d3d67c65e44e7cc4a26b1c25))

## [1.183.2](https://github.com/bamiyanapp/examination/compare/v1.183.1...v1.183.2) (2026-12-19)


### Bug Fixes

* **ci:** PWA起動の診断workflowが、us-east-1以外のログを見つけられない不具合を直す（[#175](https://github.com/bamiyanapp/examination/issues/175)） ([42dfe7b](https://github.com/bamiyanapp/examination/commit/42dfe7b131415880b1ad7cf9a36bd695cc4e7f80))

## [1.183.1](https://github.com/bamiyanapp/examination/compare/v1.183.0...v1.183.1) (2026-12-19)


### Bug Fixes

* **interview:** 評価workflowが、parseReconciliationReplyを使えず失敗する不具合を直す ([#1329](https://github.com/bamiyanapp/examination/issues/1329)) ([987f0d8](https://github.com/bamiyanapp/examination/commit/987f0d843327e396afdd0006469b4992112d6b5c)), closes [#820](https://github.com/bamiyanapp/examination/issues/820)

# [1.183.0](https://github.com/bamiyanapp/examination/compare/v1.182.0...v1.183.0) (2026-12-19)


### Features

* **interview:** 面接ノウハウの有無で、模擬面接の記録を比べる評価workflowを足す ([#1327](https://github.com/bamiyanapp/examination/issues/1327)) ([610c15a](https://github.com/bamiyanapp/examination/commit/610c15a766cfa529cfa203c482cf3f953b81a735)), closes [#820](https://github.com/bamiyanapp/examination/issues/820)

# [1.182.0](https://github.com/bamiyanapp/examination/compare/v1.181.1...v1.182.0) (2026-12-19)


### Features

* **mock-interviews:** 模擬面接記録から、次の想定問答の案をAIで作り、確認して登録する ([#1324](https://github.com/bamiyanapp/examination/issues/1324)) ([9314dfe](https://github.com/bamiyanapp/examination/commit/9314dfe517b29f5d30e2cc2f581c53ac30c8662e)), closes [#645](https://github.com/bamiyanapp/examination/issues/645)

## [1.181.1](https://github.com/bamiyanapp/examination/compare/v1.181.0...v1.181.1) (2026-12-19)


### Bug Fixes

* **api:** VITE_API_BASE_URLの末尾スラッシュと空白を正規化しAPI URLの二重スラッシュを防ぐ ([#700](https://github.com/bamiyanapp/examination/issues/700)) ([#1322](https://github.com/bamiyanapp/examination/issues/1322)) ([73e9cd5](https://github.com/bamiyanapp/examination/commit/73e9cd52e14d46ea7b86c4e82472479abf5203ef))

# [1.181.0](https://github.com/bamiyanapp/examination/compare/v1.180.0...v1.181.0) (2026-12-19)


### Features

* **line-bot:** 学校についての質問に、直近の学校選びの結果（上位3校・点数の内訳）も、根拠として渡す ([#1319](https://github.com/bamiyanapp/examination/issues/1319)) ([f2ebc37](https://github.com/bamiyanapp/examination/commit/f2ebc37ab3dde7e4521f8c062ec1e6ff6ee7a7ac)), closes [#1318](https://github.com/bamiyanapp/examination/issues/1318) [#834](https://github.com/bamiyanapp/examination/issues/834) [#1017](https://github.com/bamiyanapp/examination/issues/1017)

# [1.180.0](https://github.com/bamiyanapp/examination/compare/v1.179.0...v1.180.0) (2026-12-19)


### Features

* **school-data:** 都内の小学校を2校追加する（第3弾。啓明学園初等学校・桐朋学園小学校） ([#1316](https://github.com/bamiyanapp/examination/issues/1316)) ([9e744f5](https://github.com/bamiyanapp/examination/commit/9e744f5185dae3c6d4803f9fc13305d3227bc744)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080)

# [1.179.0](https://github.com/bamiyanapp/examination/compare/v1.178.0...v1.179.0) (2026-12-19)


### Features

* **school-list:** 学校の詳細から、その学校についてLINEで質問できるリンクを足す ([#1312](https://github.com/bamiyanapp/examination/issues/1312)) ([15976c6](https://github.com/bamiyanapp/examination/commit/15976c6f6276bffca5761d42b9a8c1709291fd69)), closes [#1017](https://github.com/bamiyanapp/examination/issues/1017) [#1311](https://github.com/bamiyanapp/examination/issues/1311)

# [1.178.0](https://github.com/bamiyanapp/examination/compare/v1.177.0...v1.178.0) (2026-12-19)


### Features

* **school-data:** 第2弾までに追加した7校に、place_idと、取得できた4校に校章を足す ([#1310](https://github.com/bamiyanapp/examination/issues/1310)) ([a54570a](https://github.com/bamiyanapp/examination/commit/a54570a85708be7e39172b71942bfd63451f2993)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080)

# [1.177.0](https://github.com/bamiyanapp/examination/compare/v1.176.1...v1.177.0) (2026-12-19)


### Features

* **school-data:** 都内・首都圏の小学校を6校追加する（第2弾。公式サイトで確認できた項目のみ） ([#1308](https://github.com/bamiyanapp/examination/issues/1308)) ([a54af60](https://github.com/bamiyanapp/examination/commit/a54af60e547710fa4f4cedd16c7c573cc8a858cb)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080)

## [1.176.1](https://github.com/bamiyanapp/examination/compare/v1.176.0...v1.176.1) (2026-12-19)


### Performance Improvements

* **pwa:** ページ移動を、保存済みHTMLの先出し（stale-while-revalidate）にする ([#1305](https://github.com/bamiyanapp/examination/issues/1305)) ([ae73433](https://github.com/bamiyanapp/examination/commit/ae7343301419d253880f451bd18914bd2082ee0b)), closes [#175](https://github.com/bamiyanapp/examination/issues/175)

# [1.176.0](https://github.com/bamiyanapp/examination/compare/v1.175.0...v1.176.0) (2026-12-19)


### Features

* **ops:** CloudFrontの5xxを検知するアラームを足す（checkAuthの実行時の失敗）（[#652](https://github.com/bamiyanapp/examination/issues/652)） ([#1298](https://github.com/bamiyanapp/examination/issues/1298)) ([b08d057](https://github.com/bamiyanapp/examination/commit/b08d0572011c7af7693d02fa10ab7d4c9d81d2a1))

# [1.175.0](https://github.com/bamiyanapp/examination/compare/v1.174.1...v1.175.0) (2026-12-19)


### Features

* **school-data:** 聖徳学園小学校を、公式で確認できた項目だけで追加する（第2弾） ([#1283](https://github.com/bamiyanapp/examination/issues/1283)) ([7a462d4](https://github.com/bamiyanapp/examination/commit/7a462d46cc304a078490031ee999734272627363)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080) [#1080](https://github.com/bamiyanapp/examination/issues/1080)

## [1.174.1](https://github.com/bamiyanapp/examination/compare/v1.174.0...v1.174.1) (2026-12-18)


### Bug Fixes

* **deps:** dev-standardsのsubmoduleをv2.219.3へ戻し、axeのregionを、デプロイまで既知登録する ([#1276](https://github.com/bamiyanapp/examination/issues/1276)) ([8efe9d8](https://github.com/bamiyanapp/examination/commit/8efe9d8ab2407b19d2bf3d34467c07ef264fa31c)), closes [#1275](https://github.com/bamiyanapp/examination/issues/1275)

# [1.174.0](https://github.com/bamiyanapp/examination/compare/v1.173.0...v1.174.0) (2026-12-18)


### Features

* **e2e:** axeによる動的アクセシビリティ検査を、app/topで、記録のみで導入する（[#1229](https://github.com/bamiyanapp/examination/issues/1229)・[#1263](https://github.com/bamiyanapp/examination/issues/1263)） ([#1264](https://github.com/bamiyanapp/examination/issues/1264)) ([060a93f](https://github.com/bamiyanapp/examination/commit/060a93fa0e47d6046a9ee8f3ea5785e6f84689b0))

# [1.173.0](https://github.com/bamiyanapp/examination/compare/v1.172.0...v1.173.0) (2026-12-18)


### Features

* 進められる変更をまとめる ([#1250](https://github.com/bamiyanapp/examination/issues/1250)) ([7807a57](https://github.com/bamiyanapp/examination/commit/7807a57953028a29d0e19d362ef2c6ad9279f220)), closes [#708](https://github.com/bamiyanapp/examination/issues/708)

# [1.172.0](https://github.com/bamiyanapp/examination/compare/v1.171.0...v1.172.0) (2026-12-18)


### Features

* 進められる変更をまとめる ([#1246](https://github.com/bamiyanapp/examination/issues/1246)) ([f22fefb](https://github.com/bamiyanapp/examination/commit/f22fefbfba0ec51ceeb9bfaaeb868cd27d75840d)), closes [#708](https://github.com/bamiyanapp/examination/issues/708)

# [1.171.0](https://github.com/bamiyanapp/examination/compare/v1.170.0...v1.171.0) (2026-12-17)


### Features

* 進められる変更をまとめる ([#1240](https://github.com/bamiyanapp/examination/issues/1240)) ([d0d05eb](https://github.com/bamiyanapp/examination/commit/d0d05ebe6418ff93a8c42d0dfaaad24766735a6d)), closes [#708](https://github.com/bamiyanapp/examination/issues/708)

# [1.170.0](https://github.com/bamiyanapp/examination/compare/v1.169.1...v1.170.0) (2026-12-17)


### Features

* 進められる変更をまとめる ([#1235](https://github.com/bamiyanapp/examination/issues/1235)) ([0dc37ea](https://github.com/bamiyanapp/examination/commit/0dc37ea72c222df8e6ebe9cf4ca84ff8367a3a62)), closes [#708](https://github.com/bamiyanapp/examination/issues/708)

## [1.169.1](https://github.com/bamiyanapp/examination/compare/v1.169.0...v1.169.1) (2026-12-17)


### Bug Fixes

* セーフエリア対応と陳腐化コメント・docs参照修正をまとめる ([#1225](https://github.com/bamiyanapp/examination/issues/1225)) ([f24091c](https://github.com/bamiyanapp/examination/commit/f24091c52521c38c4040f3b0ac3ae259adca63b2)), closes [#993](https://github.com/bamiyanapp/examination/issues/993) [#700](https://github.com/bamiyanapp/examination/issues/700)

# [1.169.0](https://github.com/bamiyanapp/examination/compare/v1.168.1...v1.169.0) (2026-12-17)


### Features

* 棚卸しで進められる変更をまとめる ([#1230](https://github.com/bamiyanapp/examination/issues/1230)) ([c8424bb](https://github.com/bamiyanapp/examination/commit/c8424bb10109bf0b0f5b185ecc22837fe7d90be7)), closes [#1229](https://github.com/bamiyanapp/examination/issues/1229)

## [1.168.1](https://github.com/bamiyanapp/examination/compare/v1.168.0...v1.168.1) (2026-12-13)


### Bug Fixes

* **csp:** script-src に 'inline-speculation-rules' を足す（[#719](https://github.com/bamiyanapp/examination/issues/719)） ([#1212](https://github.com/bamiyanapp/examination/issues/1212)) ([132e0db](https://github.com/bamiyanapp/examination/commit/132e0dbbc49a2bc3719472ec2592ff37a70c9f06))

# [1.168.0](https://github.com/bamiyanapp/examination/compare/v1.167.0...v1.168.0) (2026-12-12)


### Features

* **line-bot:** 質問の会話の途中で、条件・過去の志向とのずれを確認し、訂正を提案する（[#1017](https://github.com/bamiyanapp/examination/issues/1017)） ([#1211](https://github.com/bamiyanapp/examination/issues/1211)) ([2c1ff94](https://github.com/bamiyanapp/examination/commit/2c1ff940026628c06d1901a493a27218ae6a713d)), closes [#1210](https://github.com/bamiyanapp/examination/issues/1210)

# [1.167.0](https://github.com/bamiyanapp/examination/compare/v1.166.0...v1.167.0) (2026-12-12)


### Features

* **line-bot:** 質問の会話を終えたとき、条件との乖離を確認し、見直しを提案する（[#1017](https://github.com/bamiyanapp/examination/issues/1017)） ([#1205](https://github.com/bamiyanapp/examination/issues/1205)) ([29a11db](https://github.com/bamiyanapp/examination/commit/29a11dbce634f977216e701d6ebe50339d6b04e3)), closes [#1204](https://github.com/bamiyanapp/examination/issues/1204)

# [1.166.0](https://github.com/bamiyanapp/examination/compare/v1.165.0...v1.166.0) (2026-12-12)


### Features

* **line-bot:** 学校についての質問を、LINE botに集約し、意図が読み取れないときは選択肢を出す（[#1017](https://github.com/bamiyanapp/examination/issues/1017)） ([#1202](https://github.com/bamiyanapp/examination/issues/1202)) ([c8a1d32](https://github.com/bamiyanapp/examination/commit/c8a1d324a48caab19eb7c6311f34f4f0755bd5db)), closes [#1201](https://github.com/bamiyanapp/examination/issues/1201)

# [1.165.0](https://github.com/bamiyanapp/examination/compare/v1.164.0...v1.165.0) (2026-12-11)


### Features

* **school-data:** 慶應義塾幼稚舎・日出学園の年間の学費を、公式サイトで確認して入れる（[#989](https://github.com/bamiyanapp/examination/issues/989) 第2弾） ([#1199](https://github.com/bamiyanapp/examination/issues/1199)) ([242a9b7](https://github.com/bamiyanapp/examination/commit/242a9b7d0974cc9c427ac3e881c770d970591089))

# [1.164.0](https://github.com/bamiyanapp/examination/compare/v1.163.0...v1.164.0) (2026-12-11)


### Features

* **school-selection:** 結果カードに、子どもの様子と学校の特色を結びつけた一言を足す（[#945](https://github.com/bamiyanapp/examination/issues/945) 残り・[#1196](https://github.com/bamiyanapp/examination/issues/1196)） ([#1197](https://github.com/bamiyanapp/examination/issues/1197)) ([65564df](https://github.com/bamiyanapp/examination/commit/65564df134da896318da815ac3aca30bec93aab9))

# [1.163.0](https://github.com/bamiyanapp/examination/compare/v1.162.0...v1.163.0) (2026-12-11)


### Features

* **school-data:** 未確認項目を、公式サイトで補完する（共学・保護者面接。[#864](https://github.com/bamiyanapp/examination/issues/864) 第1弾） ([#1192](https://github.com/bamiyanapp/examination/issues/1192)) ([b3b6ee0](https://github.com/bamiyanapp/examination/commit/b3b6ee065dd86453ddc05af2a5eb65aced819d10)), closes [#1191](https://github.com/bamiyanapp/examination/issues/1191)

# [1.162.0](https://github.com/bamiyanapp/examination/compare/v1.161.0...v1.162.0) (2026-12-11)


### Features

* **school-map:** 必須条件で外れた学校を、地図上で薄く出す（[#1020](https://github.com/bamiyanapp/examination/issues/1020) 段階2の一部） ([#1188](https://github.com/bamiyanapp/examination/issues/1188)) ([c1b049d](https://github.com/bamiyanapp/examination/commit/c1b049d0b49da336f32198b85ecadeb7ac85f34f)), closes [#1187](https://github.com/bamiyanapp/examination/issues/1187)

# [1.161.0](https://github.com/bamiyanapp/examination/compare/v1.160.0...v1.161.0) (2026-12-11)


### Features

* **csp:** CSPをReport-Onlyで付け、E2EでCSP違反を検知する（[#719](https://github.com/bamiyanapp/examination/issues/719) 段階2b） ([#1185](https://github.com/bamiyanapp/examination/issues/1185)) ([5a20728](https://github.com/bamiyanapp/examination/commit/5a207281b0232dd3d4141e4d10dfcc2f8a19becb))

# [1.160.0](https://github.com/bamiyanapp/examination/compare/v1.159.0...v1.160.0) (2026-12-11)


### Features

* **csp:** 各アプリのインラインscriptを、共有の外部ファイルに移す（[#719](https://github.com/bamiyanapp/examination/issues/719) 段階2a） ([#1180](https://github.com/bamiyanapp/examination/issues/1180)) ([ea28fde](https://github.com/bamiyanapp/examination/commit/ea28fdef82f61e63f33b94a7486fa3065950361a))

# [1.159.0](https://github.com/bamiyanapp/examination/compare/v1.158.0...v1.159.0) (2026-12-11)


### Features

* **app:** アプリの画面から、学校・受験について質問できるようにする（[#1017](https://github.com/bamiyanapp/examination/issues/1017) 段階3） ([#1179](https://github.com/bamiyanapp/examination/issues/1179)) ([3d71e8d](https://github.com/bamiyanapp/examination/commit/3d71e8d91f70b5d1e89324b23890a080b9a32816)), closes [#1175](https://github.com/bamiyanapp/examination/issues/1175) [#1177](https://github.com/bamiyanapp/examination/issues/1177)

# [1.158.0](https://github.com/bamiyanapp/examination/compare/v1.157.0...v1.158.0) (2026-12-11)


### Features

* **line-bot:** 自由な質問で、直近の数往復の文脈を持つ（[#1017](https://github.com/bamiyanapp/examination/issues/1017) 段階2） ([#1176](https://github.com/bamiyanapp/examination/issues/1176)) ([d50f35f](https://github.com/bamiyanapp/examination/commit/d50f35f7167ba2f6627ab059d42c02eb108b54aa)), closes [#1175](https://github.com/bamiyanapp/examination/issues/1175)

# [1.157.0](https://github.com/bamiyanapp/examination/compare/v1.156.0...v1.157.0) (2026-12-11)


### Features

* **school-selection:** ×の反応を重ねて、避けたい傾向がはっきりしたら、Avoidに設定できる旨を案内する（[#1008](https://github.com/bamiyanapp/examination/issues/1008)） ([#1173](https://github.com/bamiyanapp/examination/issues/1173)) ([09f2c31](https://github.com/bamiyanapp/examination/commit/09f2c31a3cbf75295faee8d25101155536fac797))

# [1.156.0](https://github.com/bamiyanapp/examination/compare/v1.155.0...v1.156.0) (2026-12-11)


### Features

* **school-results:** アプリの結果カードに、学校への反応ボタン（◎・×・?）を足す ([#1171](https://github.com/bamiyanapp/examination/issues/1171)) ([6a1698a](https://github.com/bamiyanapp/examination/commit/6a1698a3e6e124c27a1b5423a6e2ddab7a28205f)), closes [#1170](https://github.com/bamiyanapp/examination/issues/1170) [#942](https://github.com/bamiyanapp/examination/issues/942) [#1008](https://github.com/bamiyanapp/examination/issues/1008)

# [1.155.0](https://github.com/bamiyanapp/examination/compare/v1.154.0...v1.155.0) (2026-12-11)


### Features

* **school-results:** アプリの画面に、夫婦の価値観の比較（一致・違う点）を出す（[#997](https://github.com/bamiyanapp/examination/issues/997)） ([#1168](https://github.com/bamiyanapp/examination/issues/1168)) ([d09f25d](https://github.com/bamiyanapp/examination/commit/d09f25d348ce0854d9ce561186140e75aa614a5a))

# [1.154.0](https://github.com/bamiyanapp/examination/compare/v1.153.0...v1.154.0) (2026-12-11)


### Features

* **school-selection:** 夫婦の価値観を比べ、一致する点と話し合いのポイントを出す（[#997](https://github.com/bamiyanapp/examination/issues/997)） ([#1166](https://github.com/bamiyanapp/examination/issues/1166)) ([b27b5fc](https://github.com/bamiyanapp/examination/commit/b27b5fc17cd6dbba17886822af94cdc6ea64e46b)), closes [#1024](https://github.com/bamiyanapp/examination/issues/1024)

# [1.153.0](https://github.com/bamiyanapp/examination/compare/v1.152.0...v1.153.0) (2026-12-11)


### Features

* **school-selection:** 子どもの様子を、アプリの画面で入力・編集する（[#945](https://github.com/bamiyanapp/examination/issues/945)） ([#1164](https://github.com/bamiyanapp/examination/issues/1164)) ([bb0042b](https://github.com/bamiyanapp/examination/commit/bb0042ba2ad667d9872f81849d920298575edb12))

# [1.152.0](https://github.com/bamiyanapp/examination/compare/v1.151.0...v1.152.0) (2026-12-11)


### Features

* **school-selection:** 領域ごとのMust・Want・Avoidを、アプリの画面で編集する（段階5c） ([#1162](https://github.com/bamiyanapp/examination/issues/1162)) ([a1e1931](https://github.com/bamiyanapp/examination/commit/a1e19310256b09c593ea566f079eb6aa160faa4b)), closes [#1161](https://github.com/bamiyanapp/examination/issues/1161) [#942](https://github.com/bamiyanapp/examination/issues/942)

# [1.151.0](https://github.com/bamiyanapp/examination/compare/v1.150.0...v1.151.0) (2026-12-11)


### Features

* **school-conditions:** アプリの画面から、価値観診断に答える（段階5c） ([#1159](https://github.com/bamiyanapp/examination/issues/1159)) ([0a388d3](https://github.com/bamiyanapp/examination/commit/0a388d3c4f3c3ca34a74521b0dc580f2091945bb)), closes [#1158](https://github.com/bamiyanapp/examination/issues/1158) [#942](https://github.com/bamiyanapp/examination/issues/942)

# [1.150.0](https://github.com/bamiyanapp/examination/compare/v1.149.0...v1.150.0) (2026-12-11)


### Features

* **school-selection:** アプリから診断に答えるAPIを足す（段階5b） ([#1156](https://github.com/bamiyanapp/examination/issues/1156)) ([84d81f7](https://github.com/bamiyanapp/examination/commit/84d81f74eb24688bd539d95330a8d7d59485d543)), closes [#1155](https://github.com/bamiyanapp/examination/issues/1155) [#942](https://github.com/bamiyanapp/examination/issues/942)

# [1.149.0](https://github.com/bamiyanapp/examination/compare/v1.148.0...v1.149.0) (2026-12-11)


### Features

* **school-data:** 3校に教育内容（10領域）を、公式サイトの出典つきで足す（段階4b・第7弾・[#943](https://github.com/bamiyanapp/examination/issues/943)） ([#1153](https://github.com/bamiyanapp/examination/issues/1153)) ([884ead2](https://github.com/bamiyanapp/examination/commit/884ead29d0dda321ac3b5134966aae693efac310))

# [1.148.0](https://github.com/bamiyanapp/examination/compare/v1.147.0...v1.148.0) (2026-12-11)


### Features

* **school-data:** 7校に教育内容（10領域）を、公式サイトの出典つきで足す（段階4b・第6弾） ([#1151](https://github.com/bamiyanapp/examination/issues/1151)) ([23c1174](https://github.com/bamiyanapp/examination/commit/23c11742999e7291b814f13f4ad2322eeff40ede)), closes [#943](https://github.com/bamiyanapp/examination/issues/943)

# [1.147.0](https://github.com/bamiyanapp/examination/compare/v1.146.0...v1.147.0) (2026-12-11)


### Features

* **school-data:** 5校に教育内容（10領域）を、公式サイトの出典つきで足す（段階4b・第5弾） ([#1149](https://github.com/bamiyanapp/examination/issues/1149)) ([8fbb7e3](https://github.com/bamiyanapp/examination/commit/8fbb7e3b39f60ae5f44db4d82e0b8a43bf248035)), closes [#943](https://github.com/bamiyanapp/examination/issues/943)

# [1.146.0](https://github.com/bamiyanapp/examination/compare/v1.145.0...v1.146.0) (2026-12-11)


### Features

* **school-data:** 6校に教育内容（10領域）を、公式サイトの出典つきで足す（段階4b・第4弾） ([#1147](https://github.com/bamiyanapp/examination/issues/1147)) ([750852a](https://github.com/bamiyanapp/examination/commit/750852aca451578410ba1ed7df5211b206fb9d3a)), closes [#943](https://github.com/bamiyanapp/examination/issues/943)

# [1.145.0](https://github.com/bamiyanapp/examination/compare/v1.144.0...v1.145.0) (2026-12-11)


### Features

* **school-selection:** 反応で傾向が変わったら、結果を計算し直して履歴に残す（段階3b-2） ([#1145](https://github.com/bamiyanapp/examination/issues/1145)) ([441e409](https://github.com/bamiyanapp/examination/commit/441e409e4572cf8c7cb52c7265673d03076be6a6)), closes [#1008](https://github.com/bamiyanapp/examination/issues/1008)

# [1.144.0](https://github.com/bamiyanapp/examination/compare/v1.143.0...v1.144.0) (2026-12-10)


### Features

* **school-selection:** LINEの結果カードに、年間の学費を出す ([#1142](https://github.com/bamiyanapp/examination/issues/1142)) ([8886912](https://github.com/bamiyanapp/examination/commit/888691202417d5dc62dd16334fe7af8b82eedbcb)), closes [#986](https://github.com/bamiyanapp/examination/issues/986) [#986](https://github.com/bamiyanapp/examination/issues/986)

# [1.143.0](https://github.com/bamiyanapp/examination/compare/v1.142.0...v1.143.0) (2026-12-10)


### Features

* **school-data:** 8校に教育内容（10領域）を、公式サイトの出典つきで足す（段階4b・第3弾） ([#1139](https://github.com/bamiyanapp/examination/issues/1139)) ([20649c3](https://github.com/bamiyanapp/examination/commit/20649c39b67fb5baf0cedac21d12a251a26b31d5)), closes [#943](https://github.com/bamiyanapp/examination/issues/943)

# [1.142.0](https://github.com/bamiyanapp/examination/compare/v1.141.0...v1.142.0) (2026-12-10)


### Features

* **school-data:** 3校に教育内容（10領域）を、公式サイトの出典つきで足す（段階4b・第2弾） ([#1134](https://github.com/bamiyanapp/examination/issues/1134)) ([64e2a3c](https://github.com/bamiyanapp/examination/commit/64e2a3c26b6be8d10e2286ac56c4a34c5473bfb8)), closes [#943](https://github.com/bamiyanapp/examination/issues/943)

# [1.141.0](https://github.com/bamiyanapp/examination/compare/v1.140.0...v1.141.0) (2026-12-10)


### Features

* **school-data:** 6校に教育内容（10領域）を、公式サイトの出典つきで足す（段階4b・第1弾） ([#1128](https://github.com/bamiyanapp/examination/issues/1128)) ([01f438d](https://github.com/bamiyanapp/examination/commit/01f438db69b545df695a2107b48d0d0f90a2afc2)), closes [#943](https://github.com/bamiyanapp/examination/issues/943)

# [1.140.0](https://github.com/bamiyanapp/examination/compare/v1.139.0...v1.140.0) (2026-12-10)


### Features

* **school-data:** 学校データに教育内容（10領域）のスキーマを足し、相性評価で優先して使う（段階4a） ([#1124](https://github.com/bamiyanapp/examination/issues/1124)) ([b969ca3](https://github.com/bamiyanapp/examination/commit/b969ca3410f871a604bc68c06c4fc340b21755ee)), closes [#1121](https://github.com/bamiyanapp/examination/issues/1121)

# [1.139.0](https://github.com/bamiyanapp/examination/compare/v1.138.0...v1.139.0) (2026-12-10)


### Features

* **line-bot:** 結果カードに、学校への反応ボタン（◎いい・×違う・?わからない）を付け、診断の傾向を更新する ([#1123](https://github.com/bamiyanapp/examination/issues/1123)) ([d949032](https://github.com/bamiyanapp/examination/commit/d949032cd5d03b90fc6d23bfeba090aee1076d9a)), closes [#1122](https://github.com/bamiyanapp/examination/issues/1122)

# [1.138.0](https://github.com/bamiyanapp/examination/compare/v1.137.0...v1.138.0) (2026-12-10)


### Features

* **ops-alert:** エラーの表示を日本語にし、通知を「原因・影響・対応」に分ける ([#1116](https://github.com/bamiyanapp/examination/issues/1116)) ([6b5453c](https://github.com/bamiyanapp/examination/commit/6b5453ce65bf3cc64638810504c13a2491c70743)), closes [#1115](https://github.com/bamiyanapp/examination/issues/1115)

# [1.137.0](https://github.com/bamiyanapp/examination/compare/v1.136.0...v1.137.0) (2026-12-10)


### Features

* **line-bot:** 受験や学校についての自由な質問に、答えられるようにする（段階1） ([#1111](https://github.com/bamiyanapp/examination/issues/1111)) ([ce587d0](https://github.com/bamiyanapp/examination/commit/ce587d0b8196b290de1b5224377cb42d1eae61ba)), closes [#1017](https://github.com/bamiyanapp/examination/issues/1017)

# [1.136.0](https://github.com/bamiyanapp/examination/compare/v1.135.0...v1.136.0) (2026-12-10)


### Features

* **school-data:** 3校の年間学費（cost）を、公式サイトから追加する ([#1110](https://github.com/bamiyanapp/examination/issues/1110)) ([f1e9a5e](https://github.com/bamiyanapp/examination/commit/f1e9a5e3b90ce392505279ca556306b2e3dacc4c)), closes [#989](https://github.com/bamiyanapp/examination/issues/989)

# [1.135.0](https://github.com/bamiyanapp/examination/compare/v1.134.0...v1.135.0) (2026-12-10)


### Features

* **school-data:** 公式サイトで確認できた最寄駅・中学受験・内部進学を、5校分、補完する ([#1108](https://github.com/bamiyanapp/examination/issues/1108)) ([b950994](https://github.com/bamiyanapp/examination/commit/b950994d70c510ec692831b6bf729445fd9c0ed8)), closes [#864](https://github.com/bamiyanapp/examination/issues/864)

# [1.134.0](https://github.com/bamiyanapp/examination/compare/v1.133.0...v1.134.0) (2026-12-10)


### Features

* **school-data:** 公式サイトで確認できた未確認項目を、10校分、補完する ([#1106](https://github.com/bamiyanapp/examination/issues/1106)) ([2bb976f](https://github.com/bamiyanapp/examination/commit/2bb976f277c0319b03d9ae054343bd38e81cd52c)), closes [#864](https://github.com/bamiyanapp/examination/issues/864)

# [1.133.0](https://github.com/bamiyanapp/examination/compare/v1.132.0...v1.133.0) (2026-12-10)


### Features

* **school-data:** 追加した都内・首都圏の小学校18校に、Googleマップのplace_idを足す ([#1104](https://github.com/bamiyanapp/examination/issues/1104)) ([5048872](https://github.com/bamiyanapp/examination/commit/5048872ca1cfbded0a5f270a15363e6649cbf4c4)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080)

# [1.132.0](https://github.com/bamiyanapp/examination/compare/v1.131.0...v1.132.0) (2026-12-10)


### Features

* **school-data:** 第2弾で追加した小学校のうち7校に、校章（サムネイル）を足す ([#1102](https://github.com/bamiyanapp/examination/issues/1102)) ([2ef2954](https://github.com/bamiyanapp/examination/commit/2ef2954610257f2dd0fd29673766cdfe4377f01e)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080)

# [1.131.0](https://github.com/bamiyanapp/examination/compare/v1.130.1...v1.131.0) (2026-12-10)


### Features

* **school-data:** 都内・首都圏の小学校8校を追加（第2弾） ([#1100](https://github.com/bamiyanapp/examination/issues/1100)) ([7170d12](https://github.com/bamiyanapp/examination/commit/7170d121eb23fd41877d3b7d1b52b43d956028af)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080)

## [1.130.1](https://github.com/bamiyanapp/examination/compare/v1.130.0...v1.130.1) (2026-12-10)


### Bug Fixes

* **restore:** 直近の時点への復元のオプション名を直す ([#1093](https://github.com/bamiyanapp/examination/issues/1093)) ([66fadfd](https://github.com/bamiyanapp/examination/commit/66fadfddf567b8041821264290ddab91bdcc8d03)), closes [#694](https://github.com/bamiyanapp/examination/issues/694)

# [1.130.0](https://github.com/bamiyanapp/examination/compare/v1.129.3...v1.130.0) (2026-12-10)


### Features

* **school-data:** 追加した都内の小学校のうち9校に、校章（サムネイル）を足す ([#1095](https://github.com/bamiyanapp/examination/issues/1095)) ([74de5f5](https://github.com/bamiyanapp/examination/commit/74de5f57d6682a5fb71056b5a18f121f4359cd98)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080)

## [1.129.3](https://github.com/bamiyanapp/examination/compare/v1.129.2...v1.129.3) (2026-12-10)


### Bug Fixes

* **ops-alert:** ADMIN_NOTIFY_EMAILは、VariableでもSecretでもよくする ([#1090](https://github.com/bamiyanapp/examination/issues/1090)) ([be0ca7e](https://github.com/bamiyanapp/examination/commit/be0ca7ed32f85013f12d29b6fbbf68ea92b7d3dd)), closes [#1086](https://github.com/bamiyanapp/examination/issues/1086)

## [1.129.2](https://github.com/bamiyanapp/examination/compare/v1.129.1...v1.129.2) (2026-12-10)


### Bug Fixes

* **ops-alert:** 5xxアラームを、2期間続けて出たときだけ発報する ([#1089](https://github.com/bamiyanapp/examination/issues/1089)) ([36d8cca](https://github.com/bamiyanapp/examination/commit/36d8cca02c0453b68b28fd21d674a5a58f7478d2)), closes [#1074](https://github.com/bamiyanapp/examination/issues/1074)

## [1.129.1](https://github.com/bamiyanapp/examination/compare/v1.129.0...v1.129.1) (2026-12-10)


### Bug Fixes

* **ops-alert:** 管理者メール未設定でフォールバックしたとき、デプロイに警告を出す ([#1087](https://github.com/bamiyanapp/examination/issues/1087)) ([9e669c5](https://github.com/bamiyanapp/examination/commit/9e669c5c05f2524d4355349b15429f868cd2f860)), closes [#1086](https://github.com/bamiyanapp/examination/issues/1086)

# [1.129.0](https://github.com/bamiyanapp/examination/compare/v1.128.0...v1.129.0) (2026-12-10)


### Features

* **school-list:** 詳細に条件ごとの照合を出し、各項目の頭に絵文字を付ける ([#1084](https://github.com/bamiyanapp/examination/issues/1084)) ([012d425](https://github.com/bamiyanapp/examination/commit/012d4250f3fed8cc678505ca0fc771c313842aa4)), closes [#1083](https://github.com/bamiyanapp/examination/issues/1083)

# [1.128.0](https://github.com/bamiyanapp/examination/compare/v1.127.0...v1.128.0) (2026-12-10)


### Features

* **school-data:** 都内・首都圏の小学校10校を追加（第1弾） ([#1081](https://github.com/bamiyanapp/examination/issues/1081)) ([5823282](https://github.com/bamiyanapp/examination/commit/5823282c6f7cd35ff63dc7b46d5c0a2fd8bd0084)), closes [#1080](https://github.com/bamiyanapp/examination/issues/1080)

# [1.127.0](https://github.com/bamiyanapp/examination/compare/v1.126.0...v1.127.0) (2026-12-10)


### Features

* **school-data:** 5校の年間学費（cost）を公式の募集要項から追加 ([#1078](https://github.com/bamiyanapp/examination/issues/1078)) ([ff54cbc](https://github.com/bamiyanapp/examination/commit/ff54cbc694961dea20a4dab182bffec73be33424)), closes [#989](https://github.com/bamiyanapp/examination/issues/989)

# [1.126.0](https://github.com/bamiyanapp/examination/compare/v1.125.0...v1.126.0) (2026-12-10)


### Features

* **api:** restrict CORS to the site origin and add HTTP API throttling ([#1076](https://github.com/bamiyanapp/examination/issues/1076)) ([dc72664](https://github.com/bamiyanapp/examination/commit/dc72664876e616e61ccc849aaa723fa2aa318312)), closes [#698](https://github.com/bamiyanapp/examination/issues/698)

# [1.125.0](https://github.com/bamiyanapp/examination/compare/v1.124.0...v1.125.0) (2026-12-10)


### Features

* **fonts:** M PLUS Rounded 1cを、Google FontsのCDNではなく、サイトに同梱する（[#739](https://github.com/bamiyanapp/examination/issues/739)） ([#1071](https://github.com/bamiyanapp/examination/issues/1071)) ([5249ca6](https://github.com/bamiyanapp/examination/commit/5249ca6e2aab84e392ca485dbd2955fca52712a4))

# [1.124.0](https://github.com/bamiyanapp/examination/compare/v1.123.0...v1.124.0) (2026-12-10)


### Features

* **vendor:** serve Bootstrap CSS from the site instead of jsDelivr CDN ([#1072](https://github.com/bamiyanapp/examination/issues/1072)) ([93ca89a](https://github.com/bamiyanapp/examination/commit/93ca89a8600263693a3ad93510ad55db00c06d45)), closes [#704](https://github.com/bamiyanapp/examination/issues/704)

# [1.123.0](https://github.com/bamiyanapp/examination/compare/v1.122.2...v1.123.0) (2026-12-09)


### Features

* **ops:** alarm on API 5xx and on logged LINE webhook errors ([#1064](https://github.com/bamiyanapp/examination/issues/1064)) ([29dbbcb](https://github.com/bamiyanapp/examination/commit/29dbbcb662b1ab616239aadb9ef29da7b73cc3a4)), closes [#718](https://github.com/bamiyanapp/examination/issues/718)
* **site:** add security response headers to all CloudFront behaviors ([#1066](https://github.com/bamiyanapp/examination/issues/1066)) ([54ec709](https://github.com/bamiyanapp/examination/commit/54ec70941f44b131eabb1f3586c53c3d1b8e3b2b)), closes [#719](https://github.com/bamiyanapp/examination/issues/719)

## [1.122.2](https://github.com/bamiyanapp/examination/compare/v1.122.1...v1.122.2) (2026-12-09)


### Bug Fixes

* **a11y:** associate form labels with inputs via htmlFor/id ([#1061](https://github.com/bamiyanapp/examination/issues/1061)) ([19d2cc9](https://github.com/bamiyanapp/examination/commit/19d2cc97f54b48c255a86ae5d57f092884543e09)), closes [#696](https://github.com/bamiyanapp/examination/issues/696)

## [1.122.1](https://github.com/bamiyanapp/examination/compare/v1.122.0...v1.122.1) (2026-12-09)


### Bug Fixes

* **security:** keep Gemini API key out of URLs and error logs ([#1060](https://github.com/bamiyanapp/examination/issues/1060)) ([ed3e800](https://github.com/bamiyanapp/examination/commit/ed3e800fe16b3dc47bd5c7e7c1d2d519bf5c1dc9)), closes [#1057](https://github.com/bamiyanapp/examination/issues/1057) [#1059](https://github.com/bamiyanapp/examination/issues/1059)

# [1.122.0](https://github.com/bamiyanapp/examination/compare/v1.121.2...v1.122.0) (2026-12-09)


### Bug Fixes

* **dynamodb:** follow LastEvaluatedKey on Query/Scan ([#1056](https://github.com/bamiyanapp/examination/issues/1056)) ([a88d5bb](https://github.com/bamiyanapp/examination/commit/a88d5bb4cf430b7287e1490c469946a163d12431)), closes [#699](https://github.com/bamiyanapp/examination/issues/699)


### Features

* **gemini:** add request timeout and one retry on 429/5xx ([#1057](https://github.com/bamiyanapp/examination/issues/1057)) ([7ae6bde](https://github.com/bamiyanapp/examination/commit/7ae6bde5f17fe684160990c1ddafa2f86e16cd0b)), closes [#697](https://github.com/bamiyanapp/examination/issues/697)
* **infra:** protect user-data tables and add restore/backup workflows ([#1052](https://github.com/bamiyanapp/examination/issues/1052)) ([6889a0b](https://github.com/bamiyanapp/examination/commit/6889a0b80f49e1864b628fb063139e71abf2bb64)), closes [#694](https://github.com/bamiyanapp/examination/issues/694)

## [1.121.2](https://github.com/bamiyanapp/examination/compare/v1.121.1...v1.121.2) (2026-12-09)


### Bug Fixes

* **cd:** read initial allowed emails from variable, not hardcoded ([#1051](https://github.com/bamiyanapp/examination/issues/1051)) ([c1e147d](https://github.com/bamiyanapp/examination/commit/c1e147d2bc7e3d5731cd37c9c9056c197955dc24)), closes [#724](https://github.com/bamiyanapp/examination/issues/724)

## [1.121.1](https://github.com/bamiyanapp/examination/compare/v1.121.0...v1.121.1) (2026-12-09)


### Bug Fixes

* **ui:** make share modal appear; allow sharing when logged out ([#1048](https://github.com/bamiyanapp/examination/issues/1048)) ([1218776](https://github.com/bamiyanapp/examination/commit/1218776c16a9ccb70d207c77a843621004577e15)), closes [#1047](https://github.com/bamiyanapp/examination/issues/1047)

# [1.121.0](https://github.com/bamiyanapp/examination/compare/v1.120.0...v1.121.0) (2026-12-09)


### Features

* **school-list:** use school emblems as list thumbnails ([#1044](https://github.com/bamiyanapp/examination/issues/1044)) ([2d03355](https://github.com/bamiyanapp/examination/commit/2d0335506e9cf764b4145fa65bd12b912775f20b)), closes [#1041](https://github.com/bamiyanapp/examination/issues/1041)

# [1.120.0](https://github.com/bamiyanapp/examination/compare/v1.119.0...v1.120.0) (2026-12-09)


### Features

* **ui:** fix app name, page titles and headings to おうち受験ラボ ([#1042](https://github.com/bamiyanapp/examination/issues/1042)) ([8dacabf](https://github.com/bamiyanapp/examination/commit/8dacabf7b5a63a9b8fc1e90e32bc874470a59e05)), closes [157/#305](https://github.com/bamiyanapp/examination/issues/305) [#1040](https://github.com/bamiyanapp/examination/issues/1040)

# [1.119.0](https://github.com/bamiyanapp/examination/compare/v1.118.0...v1.119.0) (2026-12-08)


### Features

* **school-list:** rank by conditions, thumbnails, tap for details ([#1038](https://github.com/bamiyanapp/examination/issues/1038)) ([5a98f57](https://github.com/bamiyanapp/examination/commit/5a98f576f884cac4be24df171cf89dbe4b3ad351)), closes [#1024](https://github.com/bamiyanapp/examination/issues/1024)

# [1.118.0](https://github.com/bamiyanapp/examination/compare/v1.117.0...v1.118.0) (2026-12-08)


### Features

* **school-bot:** add "パートナー" command to view partner's summary ([#1034](https://github.com/bamiyanapp/examination/issues/1034)) ([9dc9ed3](https://github.com/bamiyanapp/examination/commit/9dc9ed3f0ff4a8fdbd029856eccd5df635fb8f5e)), closes [hi#confidence](https://github.com/hi/issues/confidence) [#1024](https://github.com/bamiyanapp/examination/issues/1024)
* **school-results:** compare own and partner selections ([#1032](https://github.com/bamiyanapp/examination/issues/1032)) ([d3f7e21](https://github.com/bamiyanapp/examination/commit/d3f7e2116bb95d38a7841492c352b9d2a6e24a40)), closes [#1024](https://github.com/bamiyanapp/examination/issues/1024)

# [1.117.0](https://github.com/bamiyanapp/examination/compare/v1.116.0...v1.117.0) (2026-12-08)


### Features

* **school-selection:** パートナーの選択を見られるようにする（[#1024](https://github.com/bamiyanapp/examination/issues/1024) 段階2） ([#1031](https://github.com/bamiyanapp/examination/issues/1031)) ([49b2d69](https://github.com/bamiyanapp/examination/commit/49b2d69df75d51eea2c72ed6e16b86ffaf08652d)), closes [hi#confidence](https://github.com/hi/issues/confidence)

# [1.116.0](https://github.com/bamiyanapp/examination/compare/v1.115.0...v1.116.0) (2026-12-08)


### Features

* **school-selection:** store conditions, values and results per user ([#1029](https://github.com/bamiyanapp/examination/issues/1029)) ([2d4e4a2](https://github.com/bamiyanapp/examination/commit/2d4e4a26f5b41e22587647e76e8ee2873b431e3d)), closes [#1024](https://github.com/bamiyanapp/examination/issues/1024)

# [1.115.0](https://github.com/bamiyanapp/examination/compare/v1.114.0...v1.115.0) (2026-12-08)


### Features

* **app-icon:** アプリアイコンを、家にチェックの黒地（案A1）へ差し替える ([#1027](https://github.com/bamiyanapp/examination/issues/1027)) ([265e763](https://github.com/bamiyanapp/examination/commit/265e76386991c8292dc486798edb824d2df42d27)), closes [#1026](https://github.com/bamiyanapp/examination/issues/1026) [#1026](https://github.com/bamiyanapp/examination/issues/1026)

# [1.114.0](https://github.com/bamiyanapp/examination/compare/v1.113.0...v1.114.0) (2026-12-08)


### Features

* **school-map:** ブラウザ用のキーが無ければ、GOOGLE_MAPS_API_KEYを共用する ([#1023](https://github.com/bamiyanapp/examination/issues/1023)) ([f2e026f](https://github.com/bamiyanapp/examination/commit/f2e026f75482269ce3fdd55117f93d84dcac4c35)), closes [#1020](https://github.com/bamiyanapp/examination/issues/1020)

# [1.113.0](https://github.com/bamiyanapp/examination/compare/v1.112.1...v1.113.0) (2026-12-08)


### Features

* **school-map:** 学校をGoogleマップにプロットし、地図から選べるようにする（段階1） ([#1021](https://github.com/bamiyanapp/examination/issues/1021)) ([e49521c](https://github.com/bamiyanapp/examination/commit/e49521c3d99858681ad2c5ed538e4f2cfb7070c5)), closes [#1020](https://github.com/bamiyanapp/examination/issues/1020)

## [1.112.1](https://github.com/bamiyanapp/examination/compare/v1.112.0...v1.112.1) (2026-12-08)


### Bug Fixes

* **line-bot:** 返信が止まる不具合を直す（同じイベントの二重処理を防ぎ、プッシュで代替する） ([#1014](https://github.com/bamiyanapp/examination/issues/1014)) ([f72b3ce](https://github.com/bamiyanapp/examination/commit/f72b3cec79343d2cb843422e0705858f55394e68)), closes [#1013](https://github.com/bamiyanapp/examination/issues/1013)

# [1.112.0](https://github.com/bamiyanapp/examination/compare/v1.111.0...v1.112.0) (2026-12-07)


### Features

* **school-selection:** 価値観診断と学校の相性評価を追加する（段階3） ([#1009](https://github.com/bamiyanapp/examination/issues/1009)) ([395abed](https://github.com/bamiyanapp/examination/commit/395abed5ae9872464d1d0295268da8dc569c885b)), closes [#944](https://github.com/bamiyanapp/examination/issues/944)

# [1.111.0](https://github.com/bamiyanapp/examination/compare/v1.110.0...v1.111.0) (2026-12-07)


### Features

* **line-bot:** 価値観診断のLINEフローを追加する（段階2） ([#1004](https://github.com/bamiyanapp/examination/issues/1004)) ([1f603d5](https://github.com/bamiyanapp/examination/commit/1f603d5ef4ddb35e489a4a780a49463e22be5be7)), closes [#941](https://github.com/bamiyanapp/examination/issues/941)

# [1.110.0](https://github.com/bamiyanapp/examination/compare/v1.109.0...v1.110.0) (2026-12-07)


### Features

* **school-selection:** 誘導つきの価値観診断のデータモデルを追加する（段階1b） ([#1002](https://github.com/bamiyanapp/examination/issues/1002)) ([b7a7b2e](https://github.com/bamiyanapp/examination/commit/b7a7b2eca416fb066492df2a9621729d23454ee3)), closes [#996](https://github.com/bamiyanapp/examination/issues/996)

# [1.109.0](https://github.com/bamiyanapp/examination/compare/v1.108.0...v1.109.0) (2026-12-06)


### Features

* **school-selection:** 桐蔭学園小学校の年間の学費を追加し、出典にcostを書けるようにする ([#990](https://github.com/bamiyanapp/examination/issues/990)) ([b21e9d0](https://github.com/bamiyanapp/examination/commit/b21e9d04e1f1e20ab387edf8f7783d472302e5d3)), closes [#989](https://github.com/bamiyanapp/examination/issues/989) [#986](https://github.com/bamiyanapp/examination/issues/986)

# [1.108.0](https://github.com/bamiyanapp/examination/compare/v1.107.0...v1.108.0) (2026-12-06)


### Features

* **school-selection:** 条件に年間の学費を追加する（仕組み） ([#987](https://github.com/bamiyanapp/examination/issues/987)) ([8f6853a](https://github.com/bamiyanapp/examination/commit/8f6853abf84b6396b79f06e2cd3e8d06af9bb0d8)), closes [#986](https://github.com/bamiyanapp/examination/issues/986)

# [1.107.0](https://github.com/bamiyanapp/examination/compare/v1.106.0...v1.107.0) (2026-12-06)


### Features

* **school-conditions:** 条件に給食の有無を追加し、条件画面の説明文を整理する ([#984](https://github.com/bamiyanapp/examination/issues/984)) ([ee8ea36](https://github.com/bamiyanapp/examination/commit/ee8ea36fab2f80b5cdf8ef745090916a3bafa3cd)), closes [#983](https://github.com/bamiyanapp/examination/issues/983)

# [1.106.0](https://github.com/bamiyanapp/examination/compare/v1.105.1...v1.106.0) (2026-12-06)


### Features

* **top:** 大項目を並べ替え、小学校選びを最上部にする ([#981](https://github.com/bamiyanapp/examination/issues/981)) ([9c2a8b1](https://github.com/bamiyanapp/examination/commit/9c2a8b161beaed680d2a93e8cba426f0cce06d10)), closes [#980](https://github.com/bamiyanapp/examination/issues/980) [#980](https://github.com/bamiyanapp/examination/issues/980)

## [1.105.1](https://github.com/bamiyanapp/examination/compare/v1.105.0...v1.105.1) (2026-12-06)


### Bug Fixes

* **school-list:** 学校情報一覧の取得が500になる不具合を直す ([#978](https://github.com/bamiyanapp/examination/issues/978)) ([3f4b96c](https://github.com/bamiyanapp/examination/commit/3f4b96c7e02c918485b532a511b6d73ade05e351)), closes [#977](https://github.com/bamiyanapp/examination/issues/977)

# [1.105.0](https://github.com/bamiyanapp/examination/compare/v1.104.0...v1.105.0) (2026-12-06)


### Features

* **school-list:** 学校情報の一覧画面を追加し、トップの「学校選び」に載せる ([#975](https://github.com/bamiyanapp/examination/issues/975)) ([7bffd4b](https://github.com/bamiyanapp/examination/commit/7bffd4b0c1513e502c99d4c36cadf27b63ac42d1)), closes [#973](https://github.com/bamiyanapp/examination/issues/973) [#973](https://github.com/bamiyanapp/examination/issues/973)

# [1.104.0](https://github.com/bamiyanapp/examination/compare/v1.103.0...v1.104.0) (2026-12-06)


### Features

* **school-selection:** 通学時間を最寄駅と学校の直線距離から求める ([#972](https://github.com/bamiyanapp/examination/issues/972)) ([229b707](https://github.com/bamiyanapp/examination/commit/229b707e277e228500b9398f6aed3eafe3af7add)), closes [#964](https://github.com/bamiyanapp/examination/issues/964)

# [1.103.0](https://github.com/bamiyanapp/examination/compare/v1.102.0...v1.103.0) (2026-12-06)


### Features

* **school:** 学校情報に最寄駅・路線を永続化し、カードに表示する ([#970](https://github.com/bamiyanapp/examination/issues/970)) ([c4d2a8f](https://github.com/bamiyanapp/examination/commit/c4d2a8ff64ccaadbed94d0f0de8bac68001e4019)), closes [#968](https://github.com/bamiyanapp/examination/issues/968)

# [1.102.0](https://github.com/bamiyanapp/examination/compare/v1.101.0...v1.102.0) (2026-12-06)


### Features

* **school-selection:** 学校選びの条件を別画面にし、トップに大項目「学校選び」を作る ([#967](https://github.com/bamiyanapp/examination/issues/967)) ([c3f3f83](https://github.com/bamiyanapp/examination/commit/c3f3f8375e627f3c9bd73c66942ce3ebe0de0c38))

# [1.101.0](https://github.com/bamiyanapp/examination/compare/v1.100.1...v1.101.0) (2026-12-06)


### Features

* **school-selection:** 「おすすめの学校」を別画面（新しいアプリ）にして、トップに項目を足す ([#963](https://github.com/bamiyanapp/examination/issues/963)) ([7fbd156](https://github.com/bamiyanapp/examination/commit/7fbd156acd8c53fd5fed82ec07f051a8e625a2f3))

## [1.100.1](https://github.com/bamiyanapp/examination/compare/v1.100.0...v1.100.1) (2026-12-06)


### Bug Fixes

* **school-selection:** 通学時間の概算が残りの学校へ進むようにし、効かない地図の呼び出しを既定で止める ([#961](https://github.com/bamiyanapp/examination/issues/961)) ([e516a3d](https://github.com/bamiyanapp/examination/commit/e516a3d44cba205553d46423bde11f6b6a83844a))

# [1.100.0](https://github.com/bamiyanapp/examination/compare/v1.99.0...v1.100.0) (2026-12-06)


### Features

* **school-selection:** 26校へ、Googleマップのplace_idを足す ([#956](https://github.com/bamiyanapp/examination/issues/956)) ([f2e5ad5](https://github.com/bamiyanapp/examination/commit/f2e5ad5433d365c5c5c7b9a72988867a68020ffe))

# [1.99.0](https://github.com/bamiyanapp/examination/compare/v1.98.0...v1.99.0) (2026-12-06)


### Features

* **school-selection:** 学校情報にGoogleマップのURLを持たせ、結果カードにリンクを付ける ([#955](https://github.com/bamiyanapp/examination/issues/955)) ([03bea35](https://github.com/bamiyanapp/examination/commit/03bea3569dcc91121129c6daebc17973dbc72c0d))

# [1.98.0](https://github.com/bamiyanapp/examination/compare/v1.97.0...v1.98.0) (2026-12-06)


### Features

* **school-selection:** 学校の写真を、Googleマップ（Places API）から、その場で取れるようにする ([#950](https://github.com/bamiyanapp/examination/issues/950)) ([9a40ab8](https://github.com/bamiyanapp/examination/commit/9a40ab8320207f6619a086f13ced796c76336940))

# [1.97.0](https://github.com/bamiyanapp/examination/compare/v1.96.0...v1.97.0) (2026-12-06)


### Features

* **school-selection:** 価値観診断のデータモデルと質問の定義（段階1） ([#946](https://github.com/bamiyanapp/examination/issues/946)) ([5a14859](https://github.com/bamiyanapp/examination/commit/5a14859a5ef23af5097645f868404f4296d55a3e))

# [1.96.0](https://github.com/bamiyanapp/examination/compare/v1.95.0...v1.96.0) (2026-12-06)


### Features

* **school-selection:** アプリ画面から、今の条件でおすすめを出して保存できるようにする ([#937](https://github.com/bamiyanapp/examination/issues/937)) ([dd845e2](https://github.com/bamiyanapp/examination/commit/dd845e2452904f658106f0119422c1e42b99f821))

# [1.95.0](https://github.com/bamiyanapp/examination/compare/v1.94.0...v1.95.0) (2026-12-06)


### Features

* **school-selection:** 10校へ、公式サイトの紹介画像のURLを、出典つきで足す ([#934](https://github.com/bamiyanapp/examination/issues/934)) ([a2d3bd0](https://github.com/bamiyanapp/examination/commit/a2d3bd0dc512d16b7878c53fbb0aa46c5c7cd94b))

# [1.94.0](https://github.com/bamiyanapp/examination/compare/v1.93.0...v1.94.0) (2026-12-06)


### Features

* **audit:** ユーザーの入出力を永続化し、管理者だけが画面で全量を見られるようにする ([#931](https://github.com/bamiyanapp/examination/issues/931)) ([8159619](https://github.com/bamiyanapp/examination/commit/815961920af966bb9bae82de824a069e388156d0))

# [1.93.0](https://github.com/bamiyanapp/examination/compare/v1.92.0...v1.93.0) (2026-12-06)


### Features

* **line-bot:** ボタンの並びを、左から「アプリを開く」「学校選び」「面接練習」にする ([#928](https://github.com/bamiyanapp/examination/issues/928)) ([44fbfc8](https://github.com/bamiyanapp/examination/commit/44fbfc8e3d1a5abf124fe92043a6f8f0f6fd28a1))

# [1.92.0](https://github.com/bamiyanapp/examination/compare/v1.91.0...v1.92.0) (2026-12-06)


### Features

* **school-selection:** 結果をカード形式（画像つき）で出す。開始時に前回の結果を出す ([#924](https://github.com/bamiyanapp/examination/issues/924)) ([76d5463](https://github.com/bamiyanapp/examination/commit/76d5463d9c03fdc89c2b524ba203da294d2dd3a3))

# [1.91.0](https://github.com/bamiyanapp/examination/compare/v1.90.0...v1.91.0) (2026-12-06)


### Features

* **school-selection:** おすすめの学校の結果を保存し、アプリ画面から見られるようにする ([#921](https://github.com/bamiyanapp/examination/issues/921)) ([913e0b8](https://github.com/bamiyanapp/examination/commit/913e0b8be27d906e6e2a9666cf6dcd0919c22197))

# [1.90.0](https://github.com/bamiyanapp/examination/compare/v1.89.0...v1.90.0) (2026-12-06)


### Features

* **school-selection:** 条件を使わない選択肢の呼び名を「どちらでもよい」に統一する ([#918](https://github.com/bamiyanapp/examination/issues/918)) ([252592e](https://github.com/bamiyanapp/examination/commit/252592e1088e91d52bc55c298ef2037dc27b2e99))

# [1.89.0](https://github.com/bamiyanapp/examination/compare/v1.88.0...v1.89.0) (2026-12-06)


### Features

* **line-bot:** 学校選びの質問ごとに、クイックリプライ（選択肢ボタン）を出す ([#915](https://github.com/bamiyanapp/examination/issues/915)) ([c568984](https://github.com/bamiyanapp/examination/commit/c5689848c3033208458cfa0699ed1e562c1ecc8b))

# [1.88.0](https://github.com/bamiyanapp/examination/compare/v1.87.0...v1.88.0) (2026-12-06)


### Features

* アプリ名を「おうち受験ラボ」に変更する ([#889](https://github.com/bamiyanapp/examination/issues/889)) ([8ed6c0f](https://github.com/bamiyanapp/examination/commit/8ed6c0ff17592a1ef46ae3adef14d3830de9b4eb)), closes [#888](https://github.com/bamiyanapp/examination/issues/888)

# [1.87.0](https://github.com/bamiyanapp/examination/compare/v1.86.0...v1.87.0) (2026-12-06)


### Features

* **voice-practice:** 音声認識に対応しない環境でも、文字入力で面接練習できるようにする ([#906](https://github.com/bamiyanapp/examination/issues/906)) ([e5258c6](https://github.com/bamiyanapp/examination/commit/e5258c67cfe16374d8eda93830fe334d4e186952)), closes [#893](https://github.com/bamiyanapp/examination/issues/893)

# [1.86.0](https://github.com/bamiyanapp/examination/compare/v1.85.0...v1.86.0) (2026-12-06)


### Features

* **auth:** LINEアプリ内で開いたとき、LINEログインへ自動で進める ([#902](https://github.com/bamiyanapp/examination/issues/902)) ([a815c21](https://github.com/bamiyanapp/examination/commit/a815c21d5b454e83897058004b78b58d4665cc7e))

# [1.85.0](https://github.com/bamiyanapp/examination/compare/v1.84.2...v1.85.0) (2026-12-06)


### Features

* **bot-stack:** リッチメニューに、ミニアプリを開くボタンを足す ([#898](https://github.com/bamiyanapp/examination/issues/898)) ([7ba3e57](https://github.com/bamiyanapp/examination/commit/7ba3e57a2c440c270e00d1a1746828bfbde43451)), closes [#897](https://github.com/bamiyanapp/examination/issues/897) [#897](https://github.com/bamiyanapp/examination/issues/897)

## [1.84.2](https://github.com/bamiyanapp/examination/compare/v1.84.1...v1.84.2) (2026-12-06)


### Bug Fixes

* **auth:** LINEのIdPを先に作り、あとでクライアントに加える（作成順の失敗を直す） ([8e7bac3](https://github.com/bamiyanapp/examination/commit/8e7bac35652602979235413b93a847bc7799e906)), closes [#895](https://github.com/bamiyanapp/examination/issues/895)

## [1.84.1](https://github.com/bamiyanapp/examination/compare/v1.84.0...v1.84.1) (2026-12-06)


### Bug Fixes

* **bot-stack:** E2Eテストユーザーだけ、AI応答の1日上限を大きくする ([4c231d3](https://github.com/bamiyanapp/examination/commit/4c231d3dbb3dcafee760c43b1f7443d0f56eb702)), closes [#891](https://github.com/bamiyanapp/examination/issues/891)

# [1.84.0](https://github.com/bamiyanapp/examination/compare/v1.83.2...v1.84.0) (2026-12-06)


### Features

* **bot-stack:** 通学時間を、Googleマップ（Routes API）の経路検索で計算し、値を永続化する ([#885](https://github.com/bamiyanapp/examination/issues/885)) ([1afa5c4](https://github.com/bamiyanapp/examination/commit/1afa5c40afe7631aac9f023bd56b881a7fa16c75)), closes [#884](https://github.com/bamiyanapp/examination/issues/884)

## [1.83.2](https://github.com/bamiyanapp/examination/compare/v1.83.1...v1.83.2) (2026-12-06)


### Bug Fixes

* **bot-stack:** SNSイベントにtopicNameを足し、デプロイの失敗を直す ([#882](https://github.com/bamiyanapp/examination/issues/882)) ([6f6e09d](https://github.com/bamiyanapp/examination/commit/6f6e09dc38be746a51c2c0ff324e239f95822e9d)), closes [#881](https://github.com/bamiyanapp/examination/issues/881)

## [1.83.1](https://github.com/bamiyanapp/examination/compare/v1.83.0...v1.83.1) (2026-12-06)


### Bug Fixes

* **auth:** LINEのIdPへの無条件の依存を外し、CDの失敗を直す ([#879](https://github.com/bamiyanapp/examination/issues/879)) ([0bb71e3](https://github.com/bamiyanapp/examination/commit/0bb71e3c60c75e749bd1a217bd0f1887ec642d22)), closes [#878](https://github.com/bamiyanapp/examination/issues/878)

# [1.83.0](https://github.com/bamiyanapp/examination/compare/v1.82.1...v1.83.0) (2026-12-06)


### Features

* **auth:** サイトへのログインを、LINEアカウントでもできるようにする ([#875](https://github.com/bamiyanapp/examination/issues/875)) ([82245ff](https://github.com/bamiyanapp/examination/commit/82245fff74b1f3088a6c3b0a904ffbc30f10ce66)), closes [#872](https://github.com/bamiyanapp/examination/issues/872)
* **bot-stack:** システムのエラーを、管理者のLINEへ通知する ([#867](https://github.com/bamiyanapp/examination/issues/867)) ([6918fbc](https://github.com/bamiyanapp/examination/commit/6918fbcce2c5271c8c37276ffcd7db331be01eb6)), closes [#866](https://github.com/bamiyanapp/examination/issues/866)

## [1.82.1](https://github.com/bamiyanapp/examination/compare/v1.82.0...v1.82.1) (2026-12-06)


### Bug Fixes

* **site-stack:** E2Eテストユーザーだけ、トークン発行の1日上限を大きくする ([b9ec0a7](https://github.com/bamiyanapp/examination/commit/b9ec0a7589a0ef90221aa95ab7cac35f2d8d07ca)), closes [#873](https://github.com/bamiyanapp/examination/issues/873)

# [1.82.0](https://github.com/bamiyanapp/examination/compare/v1.81.0...v1.82.0) (2026-12-06)


### Features

* **bot-stack:** LINE botに、リッチメニュー（常に出る3つのボタン）を登録する仕組みを追加する ([#863](https://github.com/bamiyanapp/examination/issues/863)) ([ee6fa3b](https://github.com/bamiyanapp/examination/commit/ee6fa3b95f29424019841b8b77115d9ffa4601ed)), closes [#860](https://github.com/bamiyanapp/examination/issues/860)
* **bot-stack:** 学校データを6校分拡充する（3回目） ([#852](https://github.com/bamiyanapp/examination/issues/852)) ([d68d220](https://github.com/bamiyanapp/examination/commit/d68d2201d262a21b26000e65e72c299785be1f14)), closes [#835](https://github.com/bamiyanapp/examination/issues/835)

# [1.81.0](https://github.com/bamiyanapp/examination/compare/v1.80.0...v1.81.0) (2026-12-06)


### Features

* **bot-stack:** LINE botに、メニュー（クイックリプライのボタン）を追加する ([#861](https://github.com/bamiyanapp/examination/issues/861)) ([f02f46e](https://github.com/bamiyanapp/examination/commit/f02f46e35a581b47a7d30b1a15778638bba997a7)), closes [#860](https://github.com/bamiyanapp/examination/issues/860)

# [1.80.0](https://github.com/bamiyanapp/examination/compare/v1.79.0...v1.80.0) (2026-12-06)


### Features

* **top:** トップページに、LINE botへ移るボタンを追加する ([#857](https://github.com/bamiyanapp/examination/issues/857)) ([23a34b1](https://github.com/bamiyanapp/examination/commit/23a34b114b633414f2909b4e04c74643ea8f8144)), closes [#856](https://github.com/bamiyanapp/examination/issues/856)

# [1.79.0](https://github.com/bamiyanapp/examination/compare/v1.78.0...v1.79.0) (2026-12-06)


### Features

* **bot-stack:** 学校データを5校分拡充する（4回目） ([#853](https://github.com/bamiyanapp/examination/issues/853)) ([37ccd91](https://github.com/bamiyanapp/examination/commit/37ccd917f8fc56f6f438aac4ca367d41ec26593a)), closes [#835](https://github.com/bamiyanapp/examination/issues/835)

# [1.78.0](https://github.com/bamiyanapp/examination/compare/v1.77.0...v1.78.0) (2026-12-06)


### Features

* **profile-edit:** プロフィール編集画面に、小学校選びの条件の編集欄を追加する ([#850](https://github.com/bamiyanapp/examination/issues/850)) ([eeae62a](https://github.com/bamiyanapp/examination/commit/eeae62ab5bb8b117dcb7da640b62e7bbbbf306f6)), closes [#836](https://github.com/bamiyanapp/examination/issues/836)

# [1.77.0](https://github.com/bamiyanapp/examination/compare/v1.76.0...v1.77.0) (2026-12-06)


### Features

* **bot-stack:** LINE botで、小学校選びの条件を聞き、上位3校を返す ([#848](https://github.com/bamiyanapp/examination/issues/848)) ([b7bc84a](https://github.com/bamiyanapp/examination/commit/b7bc84a367fcc6f89974b8a9c42cba0de95d318f)), closes [#833](https://github.com/bamiyanapp/examination/issues/833)

# [1.76.0](https://github.com/bamiyanapp/examination/compare/v1.75.0...v1.76.0) (2026-12-06)


### Features

* **bot-stack:** 学校データを6校分拡充する（2回目） ([#845](https://github.com/bamiyanapp/examination/issues/845)) ([24276d3](https://github.com/bamiyanapp/examination/commit/24276d30b1756fbc3b872068db4908ff5f941d27)), closes [#835](https://github.com/bamiyanapp/examination/issues/835)

# [1.75.0](https://github.com/bamiyanapp/examination/compare/v1.74.0...v1.75.0) (2026-12-06)


### Features

* **bot-stack:** 学校データを6校分拡充する（1回目） ([#842](https://github.com/bamiyanapp/examination/issues/842)) ([d8b3508](https://github.com/bamiyanapp/examination/commit/d8b35080c8ff425d39333a007d161ce92b5c1bef)), closes [#831](https://github.com/bamiyanapp/examination/issues/831) [#835](https://github.com/bamiyanapp/examination/issues/835)
* **bot-stack:** 通学時間をAIで概算するAPIを追加する ([#844](https://github.com/bamiyanapp/examination/issues/844)) ([2349892](https://github.com/bamiyanapp/examination/commit/23498924fd28a2340d3efafe3a2383613f6d1588)), closes [#832](https://github.com/bamiyanapp/examination/issues/832)

# [1.74.0](https://github.com/bamiyanapp/examination/compare/v1.73.0...v1.74.0) (2026-12-06)


### Features

* **bot-stack:** 小学校選びの条件・最寄駅・通学時間を、家族単位で保存するAPIを追加する ([#840](https://github.com/bamiyanapp/examination/issues/840)) ([642163e](https://github.com/bamiyanapp/examination/commit/642163e817ef93987efbf0ad1f4889643a2d4f84)), closes [#831](https://github.com/bamiyanapp/examination/issues/831) [#832](https://github.com/bamiyanapp/examination/issues/832)

# [1.73.0](https://github.com/bamiyanapp/examination/compare/v1.72.0...v1.73.0) (2026-12-06)


### Features

* **bot-stack:** 小学校の絞り込みと点数計算の純粋関数を追加する ([#839](https://github.com/bamiyanapp/examination/issues/839)) ([e393001](https://github.com/bamiyanapp/examination/commit/e393001b2b4c91caec24391bc3cb823ec0b8b72c)), closes [#831](https://github.com/bamiyanapp/examination/issues/831)

# [1.72.0](https://github.com/bamiyanapp/examination/compare/v1.71.1...v1.72.0) (2026-12-06)


### Features

* **bot-stack:** 小学校選びサポートの学校データのスキーマと、3校分のデータを追加する ([#837](https://github.com/bamiyanapp/examination/issues/837)) ([f3e0781](https://github.com/bamiyanapp/examination/commit/f3e0781f132d864f5281686da5ba67a9a87487c8)), closes [#830](https://github.com/bamiyanapp/examination/issues/830)

## [1.71.1](https://github.com/bamiyanapp/examination/compare/v1.71.0...v1.71.1) (2026-12-06)


### Bug Fixes

* **e2e:** 失敗したテストの理由を出すjsonレポーターを足す ([#827](https://github.com/bamiyanapp/examination/issues/827)) ([0833eaf](https://github.com/bamiyanapp/examination/commit/0833eafdac89d3cb7eb4008aa26c06c9b037a853)), closes [#826](https://github.com/bamiyanapp/examination/issues/826)

# [1.71.0](https://github.com/bamiyanapp/examination/compare/v1.70.0...v1.71.0) (2026-12-06)


### Features

* **bot-stack:** 面接官の応答のプロンプトへ面接ノウハウを組み込む ([#824](https://github.com/bamiyanapp/examination/issues/824)) ([0d63b4b](https://github.com/bamiyanapp/examination/commit/0d63b4bce0d026105144edd8531f897058f36b69)), closes [#819](https://github.com/bamiyanapp/examination/issues/819)

# [1.70.0](https://github.com/bamiyanapp/examination/compare/v1.69.0...v1.70.0) (2026-12-05)


### Features

* **bot-stack:** 模擬面接の記録のプロンプトへ面接ノウハウを組み込む ([#818](https://github.com/bamiyanapp/examination/issues/818)) ([22c4e18](https://github.com/bamiyanapp/examination/commit/22c4e181fcc55e658060df263b43a43238f00b54)), closes [#814](https://github.com/bamiyanapp/examination/issues/814)

# [1.69.0](https://github.com/bamiyanapp/examination/compare/v1.68.0...v1.69.0) (2026-12-05)


### Features

* **bot-stack:** 面接ノウハウから話者別の知識を生成するスクリプトを追加する ([#815](https://github.com/bamiyanapp/examination/issues/815)) ([6f07a24](https://github.com/bamiyanapp/examination/commit/6f07a24f6ad55b28968636aadb82b82f69f9f83a)), closes [#814](https://github.com/bamiyanapp/examination/issues/814)

# [1.68.0](https://github.com/bamiyanapp/examination/compare/v1.67.0...v1.68.0) (2026-11-27)


### Features

* **renovate:** self_refをdev-standardsのタグとして自動更新する ([#781](https://github.com/bamiyanapp/examination/issues/781)) ([0e9fa6b](https://github.com/bamiyanapp/examination/commit/0e9fa6b3eb23f60360bb9d2d33b0d3e338bb333a)), closes [#753](https://github.com/bamiyanapp/examination/issues/753)

# [1.67.0](https://github.com/bamiyanapp/examination/compare/v1.66.6...v1.67.0) (2026-11-27)


### Features

* **ci:** e2e_packagesで、6アプリのE2Eを1回のreusable-ci.yml呼び出しにまとめる ([#773](https://github.com/bamiyanapp/examination/issues/773)) ([3195cb7](https://github.com/bamiyanapp/examination/commit/3195cb7b169848be3877c133bc6a8bde9112ecc2)), closes [#772](https://github.com/bamiyanapp/examination/issues/772) [#772](https://github.com/bamiyanapp/examination/issues/772)

## [1.66.6](https://github.com/bamiyanapp/examination/compare/v1.66.5...v1.66.6) (2026-11-22)


### Bug Fixes

* **ci:** ALLOWED_EMAILSは、VariableでもSecretでも読めるようにする ([#749](https://github.com/bamiyanapp/examination/issues/749)) ([4b3ba23](https://github.com/bamiyanapp/examination/commit/4b3ba231168279d1166e9277405c752779b1cca8))

## [1.66.5](https://github.com/bamiyanapp/examination/compare/v1.66.4...v1.66.5) (2026-11-22)


### Bug Fixes

* **ci:** ADMIN_NOTIFY_EMAILが未設定なら、ALLOWED_EMAILSの先頭の1件を使う ([#747](https://github.com/bamiyanapp/examination/issues/747)) ([2f4d639](https://github.com/bamiyanapp/examination/commit/2f4d639546746cc9ac5cb2a083fe949957058971))

## [1.66.4](https://github.com/bamiyanapp/examination/compare/v1.66.3...v1.66.4) (2026-11-18)


### Bug Fixes

* **ci:** cd.ymlの変数フォールバックから実在のメールアドレスを削除する ([#723](https://github.com/bamiyanapp/examination/issues/723)) ([4505afa](https://github.com/bamiyanapp/examination/commit/4505afac1f122829935dbe8ee72c3c22a3744ac6))

## [1.66.3](https://github.com/bamiyanapp/examination/compare/v1.66.2...v1.66.3) (2026-11-15)


### Bug Fixes

* use constant-time secret compare and shared Lambda helpers ([#712](https://github.com/bamiyanapp/examination/issues/712)) ([21f496c](https://github.com/bamiyanapp/examination/commit/21f496c6772793dda8080a5d0808dbf3c9dd732e))

## [1.66.2](https://github.com/bamiyanapp/examination/compare/v1.66.1...v1.66.2) (2026-11-14)


### Bug Fixes

* **e2e:** カバレッジentryFilterを自アプリの成果物のみに厳密化する ([#688](https://github.com/bamiyanapp/examination/issues/688)) ([9dfaad1](https://github.com/bamiyanapp/examination/commit/9dfaad109491751f32d0d0f81d38443170ecfdd3))

## [1.66.1](https://github.com/bamiyanapp/examination/compare/v1.66.0...v1.66.1) (2026-11-13)


### Bug Fixes

* self_refをuses:と同じv2.115.2に合わせる ([#680](https://github.com/bamiyanapp/examination/issues/680)) ([ceaaac1](https://github.com/bamiyanapp/examination/commit/ceaaac100a1b7a834c630bb2b21773878f9f9360))

# [1.66.0](https://github.com/bamiyanapp/examination/compare/v1.65.0...v1.66.0) (2026-11-06)


### Features

* **infra:** bot-stackのLambdaにエラー監視CloudWatch Alarmを追加する ([#649](https://github.com/bamiyanapp/examination/issues/649)) ([e916a33](https://github.com/bamiyanapp/examination/commit/e916a3350b40bb6964773727fff0c374eb56cdff))

# [1.65.0](https://github.com/bamiyanapp/examination/compare/v1.64.0...v1.65.0) (2026-11-06)


### Features

* **ci:** E2Eカバレッジ閾値を実測値に基づきラチェット引き上げする ([#465](https://github.com/bamiyanapp/examination/issues/465)) ([#646](https://github.com/bamiyanapp/examination/issues/646)) ([b6d56e1](https://github.com/bamiyanapp/examination/commit/b6d56e14ef0580c4ef013d6eddea341b76e73139))

# [1.64.0](https://github.com/bamiyanapp/examination/compare/v1.63.0...v1.64.0) (2026-11-05)


### Features

* knowledge/・mkdocs.yml・requirements.txtを削除する ([#637](https://github.com/bamiyanapp/examination/issues/637)) ([#642](https://github.com/bamiyanapp/examination/issues/642)) ([987d02b](https://github.com/bamiyanapp/examination/commit/987d02bac264cbd6835474bb9c3fcdadc1932292))

# [1.63.0](https://github.com/bamiyanapp/examination/compare/v1.62.0...v1.63.0) (2026-11-05)


### Features

* **ci:** CI・開発手順からMkDocsビルド検証を外す ([#640](https://github.com/bamiyanapp/examination/issues/640)) ([36792ec](https://github.com/bamiyanapp/examination/commit/36792ec7d452ae6ca694abca0909a109b9f8e580)), closes [#636](https://github.com/bamiyanapp/examination/issues/636)

# [1.62.0](https://github.com/bamiyanapp/examination/compare/v1.61.0...v1.62.0) (2026-11-05)


### Features

* **cd:** mkdocs buildへの依存を無くす ([#635](https://github.com/bamiyanapp/examination/issues/635)) ([#638](https://github.com/bamiyanapp/examination/issues/638)) ([06c4204](https://github.com/bamiyanapp/examination/commit/06c4204337a44ca1255d470388f63ab3e89c7b75))

# [1.61.0](https://github.com/bamiyanapp/examination/compare/v1.60.1...v1.61.0) (2026-11-04)


### Features

* **ci:** textlintを有効化する ([#619](https://github.com/bamiyanapp/examination/issues/619)) ([cd66689](https://github.com/bamiyanapp/examination/commit/cd666897708a27e38a4210f80529e65034b736d5))

## [1.60.1](https://github.com/bamiyanapp/examination/compare/v1.60.0...v1.60.1) (2026-11-04)


### Bug Fixes

* **ci:** E2Eテスト用Cognito refresh_tokenを週次で定期再発行する ([#620](https://github.com/bamiyanapp/examination/issues/620)) ([458a09e](https://github.com/bamiyanapp/examination/commit/458a09e120721091e8c1691b5822d6a106e8c4d5)), closes [examination#562](https://github.com/examination/issues/562)

# [1.60.0](https://github.com/bamiyanapp/examination/compare/v1.59.0...v1.60.0) (2026-11-04)


### Features

* **ci:** stylelintを導入する ([#614](https://github.com/bamiyanapp/examination/issues/614)) ([7fc6994](https://github.com/bamiyanapp/examination/commit/7fc6994f5a158291cc3db0d5c1e729b0cfb38bb4))

# [1.59.0](https://github.com/bamiyanapp/examination/compare/v1.58.0...v1.59.0) (2026-11-04)


### Features

* **ci:** 依存更新PRへのRisk Summary・SBOM投稿を有効化する ([#610](https://github.com/bamiyanapp/examination/issues/610)) ([420d9f1](https://github.com/bamiyanapp/examination/commit/420d9f1f7a0f2448f5dd0fdb7a26e88e20d8485e))

# [1.58.0](https://github.com/bamiyanapp/examination/compare/v1.57.9...v1.58.0) (2026-11-04)


### Features

* **ci:** secret-scan（gitleaks）を有効化する ([#606](https://github.com/bamiyanapp/examination/issues/606)) ([8b4a02e](https://github.com/bamiyanapp/examination/commit/8b4a02e4c048c108690a12a9ed90e62a4663552e))

## [1.57.9](https://github.com/bamiyanapp/examination/compare/v1.57.8...v1.57.9) (2026-11-04)


### Bug Fixes

* **deps:** Renovateのgit-submodulesマネージャーを有効化する ([#605](https://github.com/bamiyanapp/examination/issues/605)) ([f08375d](https://github.com/bamiyanapp/examination/commit/f08375d7bddee6e1f0b6d46a82f247a2e6b893e8))

## [1.57.8](https://github.com/bamiyanapp/examination/compare/v1.57.7...v1.57.8) (2026-10-31)


### Bug Fixes

* dev-standards管理のsymlink欠落を解消する ([#588](https://github.com/bamiyanapp/examination/issues/588)) ([b929847](https://github.com/bamiyanapp/examination/commit/b9298472e548d8a8eabead965fb7b7ef660243a8))

## [1.57.7](https://github.com/bamiyanapp/examination/compare/v1.57.6...v1.57.7) (2026-10-31)


### Bug Fixes

* **privacy:** 想定問答Markdownのファイル名PIIを解消し、DynamoDBのみを正本にする ([#583](https://github.com/bamiyanapp/examination/issues/583)) ([75987db](https://github.com/bamiyanapp/examination/commit/75987dbe8ce8d46449fc58c2ab4e8b05f633df77))

## [1.57.6](https://github.com/bamiyanapp/examination/compare/v1.57.5...v1.57.6) (2026-10-28)


### Bug Fixes

* **ci:** reusable-ci.yml呼び出しへ必須入力self_refを追加する ([#571](https://github.com/bamiyanapp/examination/issues/571)) ([f2eb1de](https://github.com/bamiyanapp/examination/commit/f2eb1de613cc763aa56852e64ed3e6005e3330f3))

## [1.57.5](https://github.com/bamiyanapp/examination/compare/v1.57.4...v1.57.5) (2026-10-27)


### Bug Fixes

* **ci:** 調査用workflowのエラー抽出をファイル一覧表示+小サイズファイル限定に改善する ([ba61a4b](https://github.com/bamiyanapp/examination/commit/ba61a4bff407d9ae51e1559cbae651fa8fef64ca))

## [1.57.4](https://github.com/bamiyanapp/examination/compare/v1.57.3...v1.57.4) (2026-09-20)


### Bug Fixes

* **ci:** E2Eテスト用refresh_tokenを公開Job Summaryへ平文表示しない ([#515](https://github.com/bamiyanapp/examination/issues/515)) ([9d1511f](https://github.com/bamiyanapp/examination/commit/9d1511f34e7a456a3d105f939e2e2b408de255a5)), closes [#514](https://github.com/bamiyanapp/examination/issues/514)

## [1.57.3](https://github.com/bamiyanapp/examination/compare/v1.57.2...v1.57.3) (2026-09-19)


### Bug Fixes

* **ci:** E2Eカバレッジしきい値のマージンを全6jobでまとめて拡大する ([#509](https://github.com/bamiyanapp/examination/issues/509)) ([05a3dd0](https://github.com/bamiyanapp/examination/commit/05a3dd05b57b0a537f1c88253ff2f32ce1fc866b)), closes [#498](https://github.com/bamiyanapp/examination/issues/498) [#502](https://github.com/bamiyanapp/examination/issues/502) [#465](https://github.com/bamiyanapp/examination/issues/465)

## [1.57.2](https://github.com/bamiyanapp/examination/compare/v1.57.1...v1.57.2) (2026-09-19)


### Bug Fixes

* **ci:** allowed-emailsのE2Eカバレッジしきい値のマージンを拡大する ([#507](https://github.com/bamiyanapp/examination/issues/507)) ([06a91a1](https://github.com/bamiyanapp/examination/commit/06a91a140a1a15ec8c3d8a94901d2b9647dc6280)), closes [#465](https://github.com/bamiyanapp/examination/issues/465)

## [1.57.1](https://github.com/bamiyanapp/examination/compare/v1.57.0...v1.57.1) (2026-09-18)


### Bug Fixes

* **ci:** interview-questionsのE2Eカバレッジしきい値のマージンを拡大する ([#502](https://github.com/bamiyanapp/examination/issues/502)) ([ab34f63](https://github.com/bamiyanapp/examination/commit/ab34f6373bfacd44e1cb0f92cd8436026e32a26d)), closes [#465](https://github.com/bamiyanapp/examination/issues/465)

# [1.57.0](https://github.com/bamiyanapp/examination/compare/v1.56.3...v1.57.0) (2026-09-18)


### Features

* **ui:** Error Boundary＋サーバーサイドロギングを導入する ([#498](https://github.com/bamiyanapp/examination/issues/498)) ([bd665e4](https://github.com/bamiyanapp/examination/commit/bd665e42fdaad7b40da4452aa6acc0ea35eba63a)), closes [#449](https://github.com/bamiyanapp/examination/issues/449) [#449](https://github.com/bamiyanapp/examination/issues/449) [examination#465](https://github.com/examination/issues/465)

## [1.56.3](https://github.com/bamiyanapp/examination/compare/v1.56.2...v1.56.3) (2026-09-18)


### Bug Fixes

* **ci:** e2e_coverage_thresholdを実測値に基づきラチェット引き上げする ([#499](https://github.com/bamiyanapp/examination/issues/499)) ([b056ab3](https://github.com/bamiyanapp/examination/commit/b056ab3fd15536c46552897d1323b3ad2bb11fdd)), closes [#465](https://github.com/bamiyanapp/examination/issues/465)

## [1.56.2](https://github.com/bamiyanapp/examination/compare/v1.56.1...v1.56.2) (2026-09-17)


### Bug Fixes

* **ci:** 全6job完了を待つgate mergeジョブを追加する ([#493](https://github.com/bamiyanapp/examination/issues/493)) ([20bacf6](https://github.com/bamiyanapp/examination/commit/20bacf64dae09e20b13b44c7b59fff7faf5943a7)), closes [#492](https://github.com/bamiyanapp/examination/issues/492)

## [1.56.1](https://github.com/bamiyanapp/examination/compare/v1.56.0...v1.56.1) (2026-09-17)


### Bug Fixes

* **bot-stack:** unused eslint-disable directiveを削除する ([#490](https://github.com/bamiyanapp/examination/issues/490)) ([b187f40](https://github.com/bamiyanapp/examination/commit/b187f40d2fca4dbe4aca73955519fadccf2e854c)), closes [#489](https://github.com/bamiyanapp/examination/issues/489)

# [1.56.0](https://github.com/bamiyanapp/examination/compare/v1.55.0...v1.56.0) (2026-09-16)


### Features

* **ci:** CodeQLを導入する ([#484](https://github.com/bamiyanapp/examination/issues/484)) ([a41e45f](https://github.com/bamiyanapp/examination/commit/a41e45fbf53bc151107e213ada689075d7c3d3e4)), closes [#475](https://github.com/bamiyanapp/examination/issues/475)

# [1.55.0](https://github.com/bamiyanapp/examination/compare/v1.54.0...v1.55.0) (2026-09-13)


### Features

* **e2e:** app/family-createへPlaywright E2Eテストを導入する ([#472](https://github.com/bamiyanapp/examination/issues/472)) ([e742cab](https://github.com/bamiyanapp/examination/commit/e742cabebb7397964fbd721ea2f8800df4f61016))

# [1.54.0](https://github.com/bamiyanapp/examination/compare/v1.53.0...v1.54.0) (2026-09-13)


### Features

* **e2e:** app/allowed-emailsへPlaywright E2Eテストを導入する ([#466](https://github.com/bamiyanapp/examination/issues/466)) ([d714edb](https://github.com/bamiyanapp/examination/commit/d714edbd5b97c6034a429b7812c856254c54d3e4))

# [1.53.0](https://github.com/bamiyanapp/examination/compare/v1.52.0...v1.53.0) (2026-09-13)


### Features

* **e2e:** app/mock-interviewsへPlaywright E2Eテストを導入する ([#463](https://github.com/bamiyanapp/examination/issues/463)) ([0f7ee71](https://github.com/bamiyanapp/examination/commit/0f7ee71619ac963954c77f7fba446515f60bb69d))

# [1.52.0](https://github.com/bamiyanapp/examination/compare/v1.51.2...v1.52.0) (2026-09-13)


### Features

* **e2e:** app/interview-questionsへPlaywright E2Eテストを導入する ([#461](https://github.com/bamiyanapp/examination/issues/461)) ([00169ba](https://github.com/bamiyanapp/examination/commit/00169ba5ec1da06788fe7c8f00fedb28e8881f59))

## [1.51.2](https://github.com/bamiyanapp/examination/compare/v1.51.1...v1.51.2) (2026-09-13)


### Bug Fixes

* **ci:** e2e-voice-practiceでenable_standards_checkを有効化しsubmodulesをチェックアウトする ([#459](https://github.com/bamiyanapp/examination/issues/459)) ([b3409cd](https://github.com/bamiyanapp/examination/commit/b3409cd4ca78cd36620528e46783922db0992127))

## [1.51.1](https://github.com/bamiyanapp/examination/compare/v1.51.0...v1.51.1) (2026-09-13)


### Bug Fixes

* **ci:** e2e-voice-practiceジョブでフロントエンド/バックエンドレガシージョブを無効化する ([#457](https://github.com/bamiyanapp/examination/issues/457)) ([1d1d5ee](https://github.com/bamiyanapp/examination/commit/1d1d5ee3a5d27217acea4eba7763c00ded95128b))

# [1.51.0](https://github.com/bamiyanapp/examination/compare/v1.50.0...v1.51.0) (2026-09-13)


### Features

* **e2e:** app/voice-practiceへPlaywright E2Eテストを導入する ([#454](https://github.com/bamiyanapp/examination/issues/454)) ([48bb117](https://github.com/bamiyanapp/examination/commit/48bb117530a2547528dedc91f642107d026367c8)), closes [#415](https://github.com/bamiyanapp/examination/issues/415)

# [1.50.0](https://github.com/bamiyanapp/examination/compare/v1.49.0...v1.50.0) (2026-09-13)


### Features

* **e2e:** Playwright E2EのJS/CSSカバレッジ収集を導入する ([#451](https://github.com/bamiyanapp/examination/issues/451)) ([99ec3bc](https://github.com/bamiyanapp/examination/commit/99ec3bc2a7150a0b0feaa5371fa3fac107b1ea17)), closes [#450](https://github.com/bamiyanapp/examination/issues/450)

# [1.49.0](https://github.com/bamiyanapp/examination/compare/v1.48.3...v1.49.0) (2026-09-12)


### Features

* **auth:** サイトワイド認証ゲートを廃止しフロントエンドを公開する ([#444](https://github.com/bamiyanapp/examination/issues/444)) ([12fe02c](https://github.com/bamiyanapp/examination/commit/12fe02cf49afd3dd0620fb4759a805b3972ce3a7))

## [1.48.3](https://github.com/bamiyanapp/examination/compare/v1.48.2...v1.48.3) (2026-09-12)


### Bug Fixes

* **infra:** oslsをv3系へ戻しframeworkVersion不一致によるデプロイ失敗を修正する ([#442](https://github.com/bamiyanapp/examination/issues/442)) ([abc8706](https://github.com/bamiyanapp/examination/commit/abc87061c79a3610affccca5d403ed179ed7a094))

## [1.48.2](https://github.com/bamiyanapp/examination/compare/v1.48.1...v1.48.2) (2026-09-12)


### Bug Fixes

* **knowledge:** 想定問答に残っていた実在の学校名・教室名を汎用化する ([#435](https://github.com/bamiyanapp/examination/issues/435)) ([cc3dc10](https://github.com/bamiyanapp/examination/commit/cc3dc1008aaa92ef54363a614e8cc8b886ebe0f4))

## [1.48.1](https://github.com/bamiyanapp/examination/compare/v1.48.0...v1.48.1) (2026-09-12)


### Bug Fixes

* **knowledge:** 家族固有の個人情報を削減し、氏名登録機能を追加する ([#432](https://github.com/bamiyanapp/examination/issues/432)) ([a77a160](https://github.com/bamiyanapp/examination/commit/a77a1606819c5b038a8c7e92ac3b832caf70fd94))

# [1.48.0](https://github.com/bamiyanapp/examination/compare/v1.47.1...v1.48.0) (2026-09-12)


### Features

* **e2e:** app/topへPlaywright E2Eを導入しパイプライン全体を実証する（examination[#414](https://github.com/bamiyanapp/examination/issues/414)） ([#428](https://github.com/bamiyanapp/examination/issues/428)) ([804ed9d](https://github.com/bamiyanapp/examination/commit/804ed9dab9e30be58343b5e3b486cf6d383b8f18))

## [1.47.1](https://github.com/bamiyanapp/examination/compare/v1.47.0...v1.47.1) (2026-09-12)


### Bug Fixes

* **ci:** E2Eフィクスチャ用ワークフローでパスワード設定を作成有無に関わらず実行する ([#424](https://github.com/bamiyanapp/examination/issues/424)) ([d9da91b](https://github.com/bamiyanapp/examination/commit/d9da91bed00a17fd7496751f6b181ccfcdab8fee))

# [1.47.0](https://github.com/bamiyanapp/examination/compare/v1.46.0...v1.47.0) (2026-09-12)


### Features

* **auth-stack:** E2Eテスト用ネイティブCognitoユーザーの準備を追加する（examination[#413](https://github.com/bamiyanapp/examination/issues/413)） ([#422](https://github.com/bamiyanapp/examination/issues/422)) ([4206a08](https://github.com/bamiyanapp/examination/commit/4206a08ba58993a3181a897afabeeb2a0325e551))

# [1.46.0](https://github.com/bamiyanapp/examination/compare/v1.45.0...v1.46.0) (2026-09-10)


### Features

* **voice-practice:** TypeScriptへ移行する ([#393](https://github.com/bamiyanapp/examination/issues/393)) ([d1b1340](https://github.com/bamiyanapp/examination/commit/d1b1340176e0ee27cb5ba3722aa7dc1d00e1a582)), closes [#374](https://github.com/bamiyanapp/examination/issues/374)

# [1.45.0](https://github.com/bamiyanapp/examination/compare/v1.44.0...v1.45.0) (2026-09-10)


### Features

* **top:** TypeScriptへ移行する ([#390](https://github.com/bamiyanapp/examination/issues/390)) ([b2077e9](https://github.com/bamiyanapp/examination/commit/b2077e9eb2f305f789f150f8a62a7083d2a1f2eb)), closes [#373](https://github.com/bamiyanapp/examination/issues/373)

# [1.44.0](https://github.com/bamiyanapp/examination/compare/v1.43.0...v1.44.0) (2026-09-10)


### Features

* **profile-edit:** TypeScriptへ移行する ([#388](https://github.com/bamiyanapp/examination/issues/388)) ([3f1c07c](https://github.com/bamiyanapp/examination/commit/3f1c07c90a183a5dc433649424869b0d53f3659c)), closes [#372](https://github.com/bamiyanapp/examination/issues/372)

# [1.43.0](https://github.com/bamiyanapp/examination/compare/v1.42.0...v1.43.0) (2026-09-10)


### Features

* **mock-interviews:** TypeScriptへ移行する ([#386](https://github.com/bamiyanapp/examination/issues/386)) ([1ab0605](https://github.com/bamiyanapp/examination/commit/1ab0605451ad6a32817ef2477d6d5c14bda47048)), closes [#371](https://github.com/bamiyanapp/examination/issues/371)

# [1.42.0](https://github.com/bamiyanapp/examination/compare/v1.41.0...v1.42.0) (2026-09-10)


### Features

* **line-link:** TypeScriptへ移行する ([#384](https://github.com/bamiyanapp/examination/issues/384)) ([bfd53ac](https://github.com/bamiyanapp/examination/commit/bfd53ac94109fdca19c7fee1fe0f00056bf36806)), closes [#370](https://github.com/bamiyanapp/examination/issues/370)

# [1.41.0](https://github.com/bamiyanapp/examination/compare/v1.40.0...v1.41.0) (2026-09-10)


### Features

* **interview-questions:** TypeScriptへ移行する ([#382](https://github.com/bamiyanapp/examination/issues/382)) ([0a74b84](https://github.com/bamiyanapp/examination/commit/0a74b842def91e9eaa47eaa6f3d52249208131ae)), closes [#369](https://github.com/bamiyanapp/examination/issues/369)

# [1.40.0](https://github.com/bamiyanapp/examination/compare/v1.39.0...v1.40.0) (2026-09-10)


### Features

* **education-overview:** TypeScriptへ移行する ([#380](https://github.com/bamiyanapp/examination/issues/380)) ([c26f56b](https://github.com/bamiyanapp/examination/commit/c26f56b8c0a93357aff1d81f01f1fd8fce270b39)), closes [#368](https://github.com/bamiyanapp/examination/issues/368)

# [1.39.0](https://github.com/bamiyanapp/examination/compare/v1.38.0...v1.39.0) (2026-09-10)


### Features

* **allowed-emails:** TypeScriptへ移行する ([#377](https://github.com/bamiyanapp/examination/issues/377)) ([8fa76fb](https://github.com/bamiyanapp/examination/commit/8fa76fbd79e9d1f78523f5da5d7c55f4590e5e44)), closes [#367](https://github.com/bamiyanapp/examination/issues/367)

# [1.38.0](https://github.com/bamiyanapp/examination/compare/v1.37.1...v1.38.0) (2026-09-09)


### Features

* **family-create:** TypeScriptへ移行する ([#375](https://github.com/bamiyanapp/examination/issues/375)) ([5ac00dc](https://github.com/bamiyanapp/examination/commit/5ac00dc6b5e5edf5306c066e27213b17f61bcc8d)), closes [#366](https://github.com/bamiyanapp/examination/issues/366)

## [1.37.1](https://github.com/bamiyanapp/examination/compare/v1.37.0...v1.37.1) (2026-09-03)


### Bug Fixes

* **user-menu:** iOS Safariでアカウントアイコンタップ時にメニューが開かない不具合を修正 ([#350](https://github.com/bamiyanapp/examination/issues/350)) ([50468af](https://github.com/bamiyanapp/examination/commit/50468af7d414c3bcecf3625f7ee665f9bb5a46ed)), closes [#349](https://github.com/bamiyanapp/examination/issues/349)

# [1.37.0](https://github.com/bamiyanapp/examination/compare/v1.36.0...v1.37.0) (2026-08-30)


### Features

* **top:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#338](https://github.com/bamiyanapp/examination/issues/338)) ([91e7db8](https://github.com/bamiyanapp/examination/commit/91e7db84b7ebfd056b28bb91651a9dd5d78a4d17))

# [1.36.0](https://github.com/bamiyanapp/examination/compare/v1.35.0...v1.36.0) (2026-08-30)


### Features

* **voice-practice:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#336](https://github.com/bamiyanapp/examination/issues/336)) ([59a760a](https://github.com/bamiyanapp/examination/commit/59a760aba9906c647e7b8e32617ad93a7962a45a))

# [1.35.0](https://github.com/bamiyanapp/examination/compare/v1.34.0...v1.35.0) (2026-08-30)


### Features

* **profile-edit:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#333](https://github.com/bamiyanapp/examination/issues/333)) ([3cd42a1](https://github.com/bamiyanapp/examination/commit/3cd42a1dfb5d19eed1b4cd2fdbf6ff2a6476b9d1))

# [1.34.0](https://github.com/bamiyanapp/examination/compare/v1.33.0...v1.34.0) (2026-08-30)


### Features

* **mock-interviews:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#331](https://github.com/bamiyanapp/examination/issues/331)) ([c35ad98](https://github.com/bamiyanapp/examination/commit/c35ad9895ffeb987da9d47ece6a2763f59e1ce6c))

# [1.33.0](https://github.com/bamiyanapp/examination/compare/v1.32.0...v1.33.0) (2026-08-30)


### Features

* **line-link:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#329](https://github.com/bamiyanapp/examination/issues/329)) ([1308dd5](https://github.com/bamiyanapp/examination/commit/1308dd5414b18f94dace630997cdffea95f3d0a8))

# [1.32.0](https://github.com/bamiyanapp/examination/compare/v1.31.0...v1.32.0) (2026-08-30)


### Features

* **interview-questions:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#327](https://github.com/bamiyanapp/examination/issues/327)) ([0d282e8](https://github.com/bamiyanapp/examination/commit/0d282e8fe7fa4026c0a4f24f4683fc60fd9dfff2))

# [1.31.0](https://github.com/bamiyanapp/examination/compare/v1.30.0...v1.31.0) (2026-08-30)


### Features

* **education-overview:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#325](https://github.com/bamiyanapp/examination/issues/325)) ([aeb6c08](https://github.com/bamiyanapp/examination/commit/aeb6c081e714da95742079f7166a62e0b9430288))

# [1.30.0](https://github.com/bamiyanapp/examination/compare/v1.29.0...v1.30.0) (2026-08-30)


### Features

* **allowed-emails:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#323](https://github.com/bamiyanapp/examination/issues/323)) ([d0bd05a](https://github.com/bamiyanapp/examination/commit/d0bd05a41dc0109ec4c20e624fbf7f562a5227e1))

# [1.29.0](https://github.com/bamiyanapp/examination/compare/v1.28.0...v1.29.0) (2026-08-29)


### Features

* **family-create:** CSSフレームワークをdaisyUIからBootstrap 5.3へ移行 ([#319](https://github.com/bamiyanapp/examination/issues/319)) ([8185819](https://github.com/bamiyanapp/examination/commit/8185819c85987c78be19ecbbf46d47252f8f201b))

# [1.28.0](https://github.com/bamiyanapp/examination/compare/v1.27.0...v1.28.0) (2026-08-29)


### Features

* **family-create,top,site-stack,bot-stack:** 家族名とシチュエーションを統合する ([#306](https://github.com/bamiyanapp/examination/issues/306)) ([bf5eab2](https://github.com/bamiyanapp/examination/commit/bf5eab2ab84a582662d86df305a341037ea6900f)), closes [#305](https://github.com/bamiyanapp/examination/issues/305)

# [1.27.0](https://github.com/bamiyanapp/examination/compare/v1.26.0...v1.27.0) (2026-08-24)


### Features

* **site-stack,bot-stack,allowed-emails:** 家族の最後の1人が自分を削除すると家族データを初期化する ([#290](https://github.com/bamiyanapp/examination/issues/290)) ([eef764c](https://github.com/bamiyanapp/examination/commit/eef764c97f8bb5ba727ff736c6c547bdc1634b47)), closes [#284](https://github.com/bamiyanapp/examination/issues/284)

# [1.26.0](https://github.com/bamiyanapp/examination/compare/v1.25.1...v1.26.0) (2026-08-24)


### Features

* **top,site-stack:** トップページの見出しを{家族名}の試験対策にする ([#286](https://github.com/bamiyanapp/examination/issues/286)) ([695cce4](https://github.com/bamiyanapp/examination/commit/695cce48aaded1412854c20778b72229a6892e50)), closes [#285](https://github.com/bamiyanapp/examination/issues/285)

## [1.25.1](https://github.com/bamiyanapp/examination/compare/v1.25.0...v1.25.1) (2026-08-23)


### Bug Fixes

* **top:** Service Workerが認証セッション依存APIをキャッシュしないようにする ([#279](https://github.com/bamiyanapp/examination/issues/279)) ([f0173df](https://github.com/bamiyanapp/examination/commit/f0173df9e0687eba1364b21121ca7a6c6a27795c)), closes [#285](https://github.com/bamiyanapp/examination/issues/285) [#277](https://github.com/bamiyanapp/examination/issues/277)

# [1.25.0](https://github.com/bamiyanapp/examination/compare/v1.24.3...v1.25.0) (2026-08-23)


### Features

* **bot-stack:** 面接特訓講座（2026-08-23）の記録を模擬面接記録として投入する ([#276](https://github.com/bamiyanapp/examination/issues/276)) ([3aa445f](https://github.com/bamiyanapp/examination/commit/3aa445f4c1a370ec14ebf02c4e5245cc37592533)), closes [#274](https://github.com/bamiyanapp/examination/issues/274)

## [1.24.3](https://github.com/bamiyanapp/examination/compare/v1.24.2...v1.24.3) (2026-08-23)


### Bug Fixes

* **site-stack,auth-stack:** ログアウト時にGoogleセッションも終了させる ([#272](https://github.com/bamiyanapp/examination/issues/272)) ([4db89ad](https://github.com/bamiyanapp/examination/commit/4db89ad59e3c62358a5d9644c14f9d7c40a330b8)), closes [#271](https://github.com/bamiyanapp/examination/issues/271)

## [1.24.2](https://github.com/bamiyanapp/examination/compare/v1.24.1...v1.24.2) (2026-08-23)


### Bug Fixes

* **site-stack:** 家族作成直後の反映遅延によるUXの混乱を解消する ([#268](https://github.com/bamiyanapp/examination/issues/268)) ([483c449](https://github.com/bamiyanapp/examination/commit/483c4498e95b86f56c7944e7df865eaaec1ae96d)), closes [#267](https://github.com/bamiyanapp/examination/issues/267)

## [1.24.1](https://github.com/bamiyanapp/examination/compare/v1.24.0...v1.24.1) (2026-08-23)


### Bug Fixes

* **site-stack:** 未登録ユーザーを家族作成ページへ誘導し403の文字化けを解消する ([#265](https://github.com/bamiyanapp/examination/issues/265)) ([6663895](https://github.com/bamiyanapp/examination/commit/666389560bccdf39802b9bb15cb3814beb2325f0)), closes [#264](https://github.com/bamiyanapp/examination/issues/264)

# [1.24.0](https://github.com/bamiyanapp/examination/compare/v1.23.0...v1.24.0) (2026-08-23)


### Features

* **bot-stack,site-stack:** 新規家族登録時にLINEで通知する ([#262](https://github.com/bamiyanapp/examination/issues/262)) ([7d4f47a](https://github.com/bamiyanapp/examination/commit/7d4f47ad15830cc591db9a865323b4310146fe5b)), closes [#259](https://github.com/bamiyanapp/examination/issues/259)

# [1.23.0](https://github.com/bamiyanapp/examination/compare/v1.22.0...v1.23.0) (2026-08-23)


### Features

* **site-stack:** 家族の新規作成を招待制から公開登録制に変更する ([#260](https://github.com/bamiyanapp/examination/issues/260)) ([959e05a](https://github.com/bamiyanapp/examination/commit/959e05a99ad357cc716e783afc7285168fe6245c)), closes [#258](https://github.com/bamiyanapp/examination/issues/258)

# [1.22.0](https://github.com/bamiyanapp/examination/compare/v1.21.0...v1.22.0) (2026-08-23)


### Features

* **site-stack:** 閲覧許可メールアドレス管理を家族単位にスコープ化する ([#255](https://github.com/bamiyanapp/examination/issues/255)) ([ccc2be6](https://github.com/bamiyanapp/examination/commit/ccc2be67af0c8aec4f84e696ee00125fdc2b4034)), closes [#243](https://github.com/bamiyanapp/examination/issues/243)

# [1.21.0](https://github.com/bamiyanapp/examination/compare/v1.20.0...v1.21.0) (2026-08-23)


### Features

* **site-stack,bot-stack:** 家族の新規作成を招待制APIとUIで実装する ([#253](https://github.com/bamiyanapp/examination/issues/253)) ([aac5985](https://github.com/bamiyanapp/examination/commit/aac59859f5ed0375240e44b348d601ff032c43e5)), closes [#242](https://github.com/bamiyanapp/examination/issues/242)

# [1.20.0](https://github.com/bamiyanapp/examination/compare/v1.19.0...v1.20.0) (2026-08-23)


### Features

* **bot-stack:** 模擬面接記録の読み書きをfamilySlugでスコープ化する ([#251](https://github.com/bamiyanapp/examination/issues/251)) ([52e5344](https://github.com/bamiyanapp/examination/commit/52e534464c669a461eec320cec975e45a227f61a)), closes [#241](https://github.com/bamiyanapp/examination/issues/241)

# [1.19.0](https://github.com/bamiyanapp/examination/compare/v1.18.0...v1.19.0) (2026-08-23)


### Features

* **bot-stack:** 想定問答の読み書きをfamilySlugでスコープ化する ([#249](https://github.com/bamiyanapp/examination/issues/249)) ([35379e9](https://github.com/bamiyanapp/examination/commit/35379e95a99c9d9898efd380e288785172210a96)), closes [#240](https://github.com/bamiyanapp/examination/issues/240)

# [1.18.0](https://github.com/bamiyanapp/examination/compare/v1.17.0...v1.18.0) (2026-08-23)


### Features

* **bot-stack:** プロフィール編集・参照をfamilySlugでスコープ化する ([#247](https://github.com/bamiyanapp/examination/issues/247)) ([049ec3e](https://github.com/bamiyanapp/examination/commit/049ec3e5061e6bbd398253f28cc9e016caeca1ed)), closes [#239](https://github.com/bamiyanapp/examination/issues/239)

# [1.17.0](https://github.com/bamiyanapp/examination/compare/v1.16.2...v1.17.0) (2026-08-23)


### Features

* **infra:** 複数家族対応の基盤（データモデル・家族解決ロジック）を追加する ([#245](https://github.com/bamiyanapp/examination/issues/245)) ([62418f7](https://github.com/bamiyanapp/examination/commit/62418f7d75696c4bfebe168853eb89d27e5fe299)), closes [#44](https://github.com/bamiyanapp/examination/issues/44) [#238](https://github.com/bamiyanapp/examination/issues/238)

## [1.16.2](https://github.com/bamiyanapp/examination/compare/v1.16.1...v1.16.2) (2026-08-23)


### Bug Fixes

* **bot-stack:** AI実行回数上限を会話のラリー単位に見直す ([#236](https://github.com/bamiyanapp/examination/issues/236)) ([651c32d](https://github.com/bamiyanapp/examination/commit/651c32d2f4131dc1cd2e51f03e12e23a368b2b6b)), closes [#235](https://github.com/bamiyanapp/examination/issues/235)

## [1.16.1](https://github.com/bamiyanapp/examination/compare/v1.16.0...v1.16.1) (2026-08-23)


### Bug Fixes

* **bot-stack:** LINE bot未連携時の案内メッセージにサイトへの実リンクを追加する ([#233](https://github.com/bamiyanapp/examination/issues/233)) ([fcd5446](https://github.com/bamiyanapp/examination/commit/fcd5446619a8e1ee417061b317bee43d03ad0197)), closes [#232](https://github.com/bamiyanapp/examination/issues/232)

# [1.16.0](https://github.com/bamiyanapp/examination/compare/v1.15.0...v1.16.0) (2026-08-23)


### Features

* **app:** LINE連携ページにLINE公式アカウントのURL・QRコードを追加する ([#230](https://github.com/bamiyanapp/examination/issues/230)) ([8c5f91e](https://github.com/bamiyanapp/examination/commit/8c5f91e1124031d84a89a9fa79ef934d5ed881a2)), closes [#229](https://github.com/bamiyanapp/examination/issues/229)

# [1.15.0](https://github.com/bamiyanapp/examination/compare/v1.14.0...v1.15.0) (2026-08-17)


### Features

* **app:** PWAアイコン（ホーム画面追加時のアイコン）を通学イラストに設定する ([#214](https://github.com/bamiyanapp/examination/issues/214)) ([4008672](https://github.com/bamiyanapp/examination/commit/40086724af0796e25f4094f20662613cefc9e44b)), closes [#213](https://github.com/bamiyanapp/examination/issues/213)

# [1.14.0](https://github.com/bamiyanapp/examination/compare/v1.13.0...v1.14.0) (2026-08-16)


### Features

* **app:** サイトのファビコン・トップページに通学イラストを設定する ([#211](https://github.com/bamiyanapp/examination/issues/211)) ([0239d5a](https://github.com/bamiyanapp/examination/commit/0239d5a3ecaf684db3a1bfe6c392e5ef2a049122)), closes [#210](https://github.com/bamiyanapp/examination/issues/210)

# [1.13.0](https://github.com/bamiyanapp/examination/compare/v1.12.0...v1.13.0) (2026-08-16)


### Features

* **bot-stack:** 面接練習で事前登録済みの想定問答を踏まえて質問する ([#208](https://github.com/bamiyanapp/examination/issues/208)) ([3c639b1](https://github.com/bamiyanapp/examination/commit/3c639b1547760de0aecac5005132399a6fa0e7e5)), closes [#207](https://github.com/bamiyanapp/examination/issues/207)

# [1.12.0](https://github.com/bamiyanapp/examination/compare/v1.11.0...v1.12.0) (2026-08-16)


### Features

* **ci:** PWA起動時の白画面ボトルネック調査用ワークフローを追加する ([#204](https://github.com/bamiyanapp/examination/issues/204)) ([6551411](https://github.com/bamiyanapp/examination/commit/655141177e2710bce9bad55d956ca42333514bd7)), closes [#175](https://github.com/bamiyanapp/examination/issues/175)

# [1.11.0](https://github.com/bamiyanapp/examination/compare/v1.10.0...v1.11.0) (2026-08-16)


### Features

* **app:** 全appへ共通テーマCSS（M PLUS Rounded 1c等）を適用する ([#202](https://github.com/bamiyanapp/examination/issues/202)) ([0bb137e](https://github.com/bamiyanapp/examination/commit/0bb137e0179e224834999664e08a3af7f4ce1463)), closes [#201](https://github.com/bamiyanapp/examination/issues/201)

# [1.10.0](https://github.com/bamiyanapp/examination/compare/v1.9.2...v1.10.0) (2026-08-16)


### Features

* **app:** プロフィール編集画面のtextareaを共有の自動リサイズへ対応させる ([#199](https://github.com/bamiyanapp/examination/issues/199)) ([f751cbe](https://github.com/bamiyanapp/examination/commit/f751cbea4c9143aeaae4b5a47218622027741039)), closes [#194](https://github.com/bamiyanapp/examination/issues/194)

## [1.9.2](https://github.com/bamiyanapp/examination/compare/v1.9.1...v1.9.2) (2026-08-13)


### Bug Fixes

* **bot-stack:** 模擬面接記録要約の文字化けを修正する一回限りのスクリプトを追加する ([#186](https://github.com/bamiyanapp/examination/issues/186)) ([f0bd4bb](https://github.com/bamiyanapp/examination/commit/f0bd4bb2b2796f7f3f9a63087a2fe7d3a0186174))

## [1.9.1](https://github.com/bamiyanapp/examination/compare/v1.9.0...v1.9.1) (2026-08-12)


### Bug Fixes

* **bot-stack,site-stack:** HTTPSレスポンスのチャンク境界でマルチバイト文字が文字化けする不具合を修正する ([#183](https://github.com/bamiyanapp/examination/issues/183)) ([f86b0f5](https://github.com/bamiyanapp/examination/commit/f86b0f57ba4e5d3ec50ecd44175fe4a04c550d89))

# [1.9.0](https://github.com/bamiyanapp/examination/compare/v1.8.1...v1.9.0) (2026-08-08)


### Features

* **interview-questions,mock-interviews:** 初期ローディング表示までの体感速度を改善する ([#174](https://github.com/bamiyanapp/examination/issues/174)) ([c709faa](https://github.com/bamiyanapp/examination/commit/c709faa5cd6d0a2e0fdcd7ac2c1e2121d6603a1e)), closes [#167](https://github.com/bamiyanapp/examination/issues/167)

## [1.8.1](https://github.com/bamiyanapp/examination/compare/v1.8.0...v1.8.1) (2026-08-08)


### Bug Fixes

* **ci:** cd.ymlのdeployジョブでdev-standards submoduleをcheckoutする ([#173](https://github.com/bamiyanapp/examination/issues/173)) ([6e4ed17](https://github.com/bamiyanapp/examination/commit/6e4ed172cab89a94eb0ec982da5412708738e901)), closes [#172](https://github.com/bamiyanapp/examination/issues/172)

# [1.8.0](https://github.com/bamiyanapp/examination/compare/v1.7.1...v1.8.0) (2026-08-08)


### Features

* **app:** 横断的コンポーネントをdev-standards共有ファイルへ切り替える ([#169](https://github.com/bamiyanapp/examination/issues/169)) ([96e2c06](https://github.com/bamiyanapp/examination/commit/96e2c0651ab585ec9f6c83edae321a74fad25011)), closes [dev-standards#165](https://github.com/dev-standards/issues/165) [dev-standards#175](https://github.com/dev-standards/issues/175) [dev-standards#176](https://github.com/dev-standards/issues/176)

## [1.7.1](https://github.com/bamiyanapp/examination/compare/v1.7.0...v1.7.1) (2026-08-08)


### Bug Fixes

* **interview-questions:** 追加・編集フォームの入力欄をテキスト量に応じて可変にする ([#168](https://github.com/bamiyanapp/examination/issues/168)) ([918fd07](https://github.com/bamiyanapp/examination/commit/918fd077e2edc59f7a30e5978baddeb8b366c512))

# [1.7.0](https://github.com/bamiyanapp/examination/compare/v1.6.0...v1.7.0) (2026-08-08)


### Features

* **interview-questions:** 想定問答の追加・編集機能を追加する ([#166](https://github.com/bamiyanapp/examination/issues/166)) ([4363f5e](https://github.com/bamiyanapp/examination/commit/4363f5edec1f9763524a5054c2fa15ad6ba11738))

# [1.6.0](https://github.com/bamiyanapp/examination/compare/v1.5.2...v1.6.0) (2026-08-08)


### Features

* **line-link:** ワンタイムコードをコピー可能なスニペット表示にする ([#164](https://github.com/bamiyanapp/examination/issues/164)) ([4ffe7c4](https://github.com/bamiyanapp/examination/commit/4ffe7c4108266fe9c38ff83075082106b6e1f853))

## [1.5.2](https://github.com/bamiyanapp/examination/compare/v1.5.1...v1.5.2) (2026-08-08)


### Bug Fixes

* **voice-practice:** 画面見出しもシチュエーション名にする ([#163](https://github.com/bamiyanapp/examination/issues/163)) ([8ab54ea](https://github.com/bamiyanapp/examination/commit/8ab54ea54ce454f2d615f2710736e9ce397d7556))

## [1.5.1](https://github.com/bamiyanapp/examination/compare/v1.5.0...v1.5.1) (2026-08-08)


### Bug Fixes

* **voice-practice:** シチュエーション未設定時もタブタイトルを更新する ([#162](https://github.com/bamiyanapp/examination/issues/162)) ([c020825](https://github.com/bamiyanapp/examination/commit/c020825f38ad738b5f4cea65216d0f0b0e20e415))

# [1.5.0](https://github.com/bamiyanapp/examination/compare/v1.4.0...v1.5.0) (2026-08-08)


### Features

* **voice-practice:** タブタイトルをシチュエーション名にし読み上げ音声を改善する ([#161](https://github.com/bamiyanapp/examination/issues/161)) ([2d1b03c](https://github.com/bamiyanapp/examination/commit/2d1b03cf9d09d5d477d51284a92e57ab3f2c3ebe))

# [1.4.0](https://github.com/bamiyanapp/examination/compare/v1.3.0...v1.4.0) (2026-08-08)


### Features

* **app:** PWA起動直後の白画面に静的ローディング表示を追加する ([#160](https://github.com/bamiyanapp/examination/issues/160)) ([9d9ee41](https://github.com/bamiyanapp/examination/commit/9d9ee41e3581002c93971025c5ce77ee334497c3))

# [1.3.0](https://github.com/bamiyanapp/examination/compare/v1.2.3...v1.3.0) (2026-08-08)


### Features

* **app:** UserMenuにページURLのQRコード共有機能を追加する ([#159](https://github.com/bamiyanapp/examination/issues/159)) ([261c2c9](https://github.com/bamiyanapp/examination/commit/261c2c9c29b61d99b494e7a1408057443c113134))

## [1.2.3](https://github.com/bamiyanapp/examination/compare/v1.2.2...v1.2.3) (2026-08-08)


### Bug Fixes

* **auth:** CSRF対策のnonce検証をCookieからDynamoDBへ変更する ([#154](https://github.com/bamiyanapp/examination/issues/154)) ([d351a5e](https://github.com/bamiyanapp/examination/commit/d351a5e6a31f138c10cbd1574d439ed7fd8b25aa)), closes [#143](https://github.com/bamiyanapp/examination/issues/143)

## [1.2.2](https://github.com/bamiyanapp/examination/compare/v1.2.1...v1.2.2) (2026-08-08)


### Bug Fixes

* **auth:** Speculation Rules APIの先読みによるinvalid state再発を修正 ([#153](https://github.com/bamiyanapp/examination/issues/153)) ([fe34292](https://github.com/bamiyanapp/examination/commit/fe342927b69c7201173ec1400dbad6d8966f0750)), closes [#143](https://github.com/bamiyanapp/examination/issues/143)

## [1.2.1](https://github.com/bamiyanapp/examination/compare/v1.2.0...v1.2.1) (2026-08-08)


### Bug Fixes

* **auth:** UserPoolClientのReadAttributesにname・pictureを明示する ([#152](https://github.com/bamiyanapp/examination/issues/152)) ([a3d22e7](https://github.com/bamiyanapp/examination/commit/a3d22e79abd4ec9286fd27ea5ebda036b7344b0d)), closes [#150](https://github.com/bamiyanapp/examination/issues/150)

# [1.2.0](https://github.com/bamiyanapp/examination/compare/v1.1.1...v1.2.0) (2026-08-08)


### Features

* **auth:** ログインユーザー表示・ログアウト導線とセッション自動延長を追加 ([#151](https://github.com/bamiyanapp/examination/issues/151)) ([d9c111b](https://github.com/bamiyanapp/examination/commit/d9c111ba78bb2e05c16182dab671e3ff4963e054)), closes [#150](https://github.com/bamiyanapp/examination/issues/150)

## [1.1.1](https://github.com/bamiyanapp/examination/compare/v1.1.0...v1.1.1) (2026-08-07)


### Bug Fixes

* **pwa:** Safari/iOSでのinvalid state再発とPWA更新未検知を修正 ([#149](https://github.com/bamiyanapp/examination/issues/149)) ([7445a40](https://github.com/bamiyanapp/examination/commit/7445a40a25609cff7fadf4f8640b9c902fbc3f2f)), closes [#143](https://github.com/bamiyanapp/examination/issues/143) [#122](https://github.com/bamiyanapp/examination/issues/122)

# [1.1.0](https://github.com/bamiyanapp/examination/compare/v1.0.3...v1.1.0) (2026-08-07)


### Features

* **interview:** 練習の回答から模範解答・面接官への印象を生成し想定問答へ反映する ([#148](https://github.com/bamiyanapp/examination/issues/148)) ([c63e91d](https://github.com/bamiyanapp/examination/commit/c63e91d0b418c763b4f66ef6e86ada41cb775b74)), closes [#147](https://github.com/bamiyanapp/examination/issues/147)

## [1.0.3](https://github.com/bamiyanapp/examination/compare/v1.0.2...v1.0.3) (2026-08-07)


### Bug Fixes

* **auth:** 未認証のバックグラウンドfetchがcsrf_stateを上書きしないようにする ([#146](https://github.com/bamiyanapp/examination/issues/146)) ([c71ea18](https://github.com/bamiyanapp/examination/commit/c71ea188c1e7c5f5ad4e6072488bf58b7147c2eb)), closes [#143](https://github.com/bamiyanapp/examination/issues/143)

## [1.0.2](https://github.com/bamiyanapp/examination/compare/v1.0.1...v1.0.2) (2026-08-07)


### Bug Fixes

* **ui:** 残っていたテキストのみのローディング表現をスピナーに統一する ([#145](https://github.com/bamiyanapp/examination/issues/145)) ([3c1b66f](https://github.com/bamiyanapp/examination/commit/3c1b66f9a2f48c3a4af5883dabe2fa595440179d)), closes [#107](https://github.com/bamiyanapp/examination/issues/107)

## [1.0.1](https://github.com/bamiyanapp/examination/compare/v1.0.0...v1.0.1) (2026-08-07)


### Bug Fixes

* **auth:** 動的エンドポイントをCloudFrontのキャッシュ対象から除外する ([#144](https://github.com/bamiyanapp/examination/issues/144)) ([e586529](https://github.com/bamiyanapp/examination/commit/e586529628105a2f0b72a5278a913401d1a23418)), closes [#143](https://github.com/bamiyanapp/examination/issues/143)

# 1.0.0 (2026-08-07)


### Bug Fixes

* **bot-stack:** LINE WebhookをLambda Function URLからAPI Gateway経由へ変更 ([#59](https://github.com/bamiyanapp/examination/issues/59)) ([8bdf564](https://github.com/bamiyanapp/examination/commit/8bdf56469b667aca1f17ec0451b72677798a339f))
* **cd:** permissions不足によるstartup_failureを修正 ([#141](https://github.com/bamiyanapp/examination/issues/141)) ([73cb8c0](https://github.com/bamiyanapp/examination/commit/73cb8c0a0001e401e34f9b8c95ee7b94b36fa10c)), closes [#140](https://github.com/bamiyanapp/examination/issues/140)
* **ci:** reusable-ci.ymlの参照タグをv1.14.1へ更新 ([1f04a4b](https://github.com/bamiyanapp/examination/commit/1f04a4b5deab8fb5ea2c60b9b45b24db59c7dce5))
* **ci:** reusable-ci.ymlの参照タグをv1.14.2へ更新 ([#22](https://github.com/bamiyanapp/examination/issues/22)) ([248c649](https://github.com/bamiyanapp/examination/commit/248c64925f0820db2f2bb6cdab59f51b5a773d79))
* **deploy:** S3同期時にCache-Controlを明示指定しPWAでの更新反映漏れを解消する ([#98](https://github.com/bamiyanapp/examination/issues/98)) ([ffada5b](https://github.com/bamiyanapp/examination/commit/ffada5bc1c45408c810b57107d9d5ad243ebb479)), closes [#72](https://github.com/bamiyanapp/examination/issues/72)
* **deploy:** serverless deployに--forceを付与し設定反映漏れを防ぐ ([#53](https://github.com/bamiyanapp/examination/issues/53)) ([7f4aaca](https://github.com/bamiyanapp/examination/commit/7f4aaca2f7b72390175cf4f5ae0dac65143e8538))
* **deploy:** ステップ名のコロンによるYAML構文エラーを修正する ([#99](https://github.com/bamiyanapp/examination/issues/99)) ([f93353e](https://github.com/bamiyanapp/examination/commit/f93353e7be9ff90bc88c9fc1b6ad753537663c34)), closes [#92](https://github.com/bamiyanapp/examination/issues/92)
* Gemini APIの廃止済みモデルgemini-2.0-flashをgemini-2.5-flashへ変更 ([#75](https://github.com/bamiyanapp/examination/issues/75)) ([c12fa4b](https://github.com/bamiyanapp/examination/commit/c12fa4b016e1cb1457a64e88b37f85e0739651a5))
* **infra:** CloudFront AllowedMethodsの指定を有効な組み合わせに修正 ([#42](https://github.com/bamiyanapp/examination/issues/42)) ([3c682bc](https://github.com/bamiyanapp/examination/commit/3c682bc66c96f5b907288f2a8d4a136b9e6081ee))
* **infra:** jose v6化による本番503を修正しv5系に固定する ([#34](https://github.com/bamiyanapp/examination/issues/34)) ([a6ed4f7](https://github.com/bamiyanapp/examination/commit/a6ed4f78f5f03193d1ee86767a507e0028031698))
* **infra:** serverlessをv3 OSS版に戻しRenovateの再提案を防止 ([#27](https://github.com/bamiyanapp/examination/issues/27)) ([874be19](https://github.com/bamiyanapp/examination/commit/874be1946fefb19980a7ad9c4b3fd35a20f8b5fb))
* **infra:** ディレクトリ形式URLへのアクセスが404になる不具合を修正 ([#38](https://github.com/bamiyanapp/examination/issues/38)) ([fc2aa69](https://github.com/bamiyanapp/examination/commit/fc2aa69cec2d218ab1942a117f7cb05c342f7601))
* **pwa:** ページ本体のキャッシュ戦略をNetwork Firstへ変更する ([#134](https://github.com/bamiyanapp/examination/issues/134)) ([9d69fde](https://github.com/bamiyanapp/examination/commit/9d69fde66f0ef535fbf67ac0638e322e1828cda5)), closes [#133](https://github.com/bamiyanapp/examination/issues/133)
* **pwa:** 新しいバージョン検知時に更新を促すバナーを表示する ([#123](https://github.com/bamiyanapp/examination/issues/123)) ([b4008e7](https://github.com/bamiyanapp/examination/commit/b4008e7bceaddd5221d7f66f72b04e604bed758a)), closes [#122](https://github.com/bamiyanapp/examination/issues/122)
* **voice-chat:** 会話開始時にGemini APIが400を返す不具合を修正 ([#71](https://github.com/bamiyanapp/examination/issues/71)) ([05ddf65](https://github.com/bamiyanapp/examination/commit/05ddf6537562775ba9ec9dacdb53b3de5bb01921))


### Features

* **app/top:** トップページを/へ採用し不要セクションを削除 ([#86](https://github.com/bamiyanapp/examination/issues/86)) ([9ec7e2f](https://github.com/bamiyanapp/examination/commit/9ec7e2f04fc6a61c7185cd9b195b078b4588dcc2)), closes [#82](https://github.com/bamiyanapp/examination/issues/82)
* **bot-stack:** LINEアカウントとGoogleアカウントの紐付けを追加 ([#50](https://github.com/bamiyanapp/examination/issues/50)) ([6a4bdf4](https://github.com/bamiyanapp/examination/commit/6a4bdf4a39e06bad7957696937bcc81a745a2d66))
* **bot-stack:** 模擬面接記録をDynamoDBへ永続化し練習終了時に自動サマリー化する ([#94](https://github.com/bamiyanapp/examination/issues/94)) ([6f637fb](https://github.com/bamiyanapp/examination/commit/6f637fb9440a4b7065f8887214e4119f3cf18446)), closes [#93](https://github.com/bamiyanapp/examination/issues/93)
* **bot-stack:** 面接練習フィードバックをテキスト用・音声用の2形式にする ([#91](https://github.com/bamiyanapp/examination/issues/91)) ([48d5b8e](https://github.com/bamiyanapp/examination/commit/48d5b8eb96d22cbd8066ad000886a1df9334e984)), closes [#89](https://github.com/bamiyanapp/examination/issues/89)
* **bot-stack:** 面接練習開始時に本人/父/母のロールを確認する ([#61](https://github.com/bamiyanapp/examination/issues/61)) ([50feac2](https://github.com/bamiyanapp/examination/commit/50feac20795d4855e6d451919b7dfd4842e4659f))
* **bot:** API発行上限を1000回、AI API呼び出し上限を100回に設定する ([#128](https://github.com/bamiyanapp/examination/issues/128)) ([af616ea](https://github.com/bamiyanapp/examination/commit/af616ea5a9e842b76473daffe9d8ac52d365af25)), closes [examination#69](https://github.com/examination/issues/69) [#124](https://github.com/bamiyanapp/examination/issues/124)
* **bot:** 面接官AIが同じ話題を深掘りする追加質問をできるようにする ([#130](https://github.com/bamiyanapp/examination/issues/130)) ([187f659](https://github.com/bamiyanapp/examination/commit/187f6598bbd22bfdc320f897ace27ad70f7aea65)), closes [#126](https://github.com/bamiyanapp/examination/issues/126)
* **cd:** semantic-releaseを導入しトップページにセマンティックバージョンを表示する ([#138](https://github.com/bamiyanapp/examination/issues/138)) ([4ddaca4](https://github.com/bamiyanapp/examination/commit/4ddaca403935aa0c7ca65e0e018143b6df19805b)), closes [#137](https://github.com/bamiyanapp/examination/issues/137)
* **ci:** bot-stack LambdaのCloudWatchログを確認する診断ワークフローを追加 ([#54](https://github.com/bamiyanapp/examination/issues/54)) ([8136a9b](https://github.com/bamiyanapp/examination/commit/8136a9b6d5bd02ae4f74c48668b8409b6902b48c))
* **ci:** 診断ワークフローにAWS Organizations所属確認を追加 ([#56](https://github.com/bamiyanapp/examination/issues/56)) ([32ad43c](https://github.com/bamiyanapp/examination/commit/32ad43c3dc5ccbaeef06868ef70e7cf1ff3302f7))
* **ci:** 診断ワークフローにFunction URL直接疎通確認を追加 ([#55](https://github.com/bamiyanapp/examination/issues/55)) ([b0c5e09](https://github.com/bamiyanapp/examination/commit/b0c5e09de2db6f3a745ffc0254eb4c4b02ab210b))
* **ci:** 診断ワークフローにLambdaアカウント設定とCloudTrail確認を追加 ([#57](https://github.com/bamiyanapp/examination/issues/57)) ([bc95aaa](https://github.com/bamiyanapp/examination/commit/bc95aaad4b36f9bacca887715af9127009d78060))
* **ci:** 診断ワークフローにvoiceChat Lambdaのログ表示を追加 ([#66](https://github.com/bamiyanapp/examination/issues/66)) ([80df640](https://github.com/bamiyanapp/examination/commit/80df640a736c7c459b141e17cbcd22034799a469))
* **education-overview:** 教育の概要ページをReact化し鈴木家固有情報を排除する ([#96](https://github.com/bamiyanapp/examination/issues/96)) ([75bd947](https://github.com/bamiyanapp/examination/commit/75bd9472dde35e716139f28a17b3eb5dd5cb9b48)), closes [#92](https://github.com/bamiyanapp/examination/issues/92)
* **education:** 想定問答をReactの1画面に統合し対象者データを追加する ([#87](https://github.com/bamiyanapp/examination/issues/87)) ([e5d82d9](https://github.com/bamiyanapp/examination/commit/e5d82d9f499a96c1b7c63390f2fe1911d6008d63)), closes [#77](https://github.com/bamiyanapp/examination/issues/77)
* **infra:** AWS配信基盤（S3 + CloudFront + Cognito Google認証）を構築 ([fd642bf](https://github.com/bamiyanapp/examination/commit/fd642bf57446f795e293c1207dd4c1789ccf983d))
* **infra:** LINE botによる面接練習・想定問答登録機能を追加する ([#48](https://github.com/bamiyanapp/examination/issues/48)) ([1121a4d](https://github.com/bamiyanapp/examination/commit/1121a4d458d40d599f244e2a36e90e5075efd5d5))
* **infra:** サイト閲覧を許可メールアドレスのみに制限する ([#36](https://github.com/bamiyanapp/examination/issues/36)) ([39d8d0d](https://github.com/bamiyanapp/examination/commit/39d8d0ddba8c9a6bada90d176a3e6ced369af15c))
* **infra:** 閲覧許可メールアドレスをDynamoDBで管理し既存ユーザーが登録・削除できるようにする ([#40](https://github.com/bamiyanapp/examination/issues/40)) ([0ca9471](https://github.com/bamiyanapp/examination/commit/0ca94718a83e1e02767db3d6e1ee62937dd7dcb9))
* **knowledge:** MkDocs Materialサイトの構築とコンテンツ移行 ([a72b246](https://github.com/bamiyanapp/examination/commit/a72b2462fbcf50f11f364ce399bae33de749f930))
* LINE連携ページをReact(Vite)アプリへ移行する第一歩を実装 ([#79](https://github.com/bamiyanapp/examination/issues/79)) ([0955db4](https://github.com/bamiyanapp/examination/commit/0955db4a0d57d35a8b860f6588637ccd6d8d7177))
* **mock-interviews:** 模擬面接記録の閲覧画面をReact化しDynamoDBのデータを表示する ([#104](https://github.com/bamiyanapp/examination/issues/104)) ([273e4d3](https://github.com/bamiyanapp/examination/commit/273e4d322f4f6eb47ed05a102261d8c2911f4ac2)), closes [#103](https://github.com/bamiyanapp/examination/issues/103)
* **nav:** Speculation Rules APIで他ページを先読みし遷移を高速化する ([#106](https://github.com/bamiyanapp/examination/issues/106)) ([5b90e27](https://github.com/bamiyanapp/examination/commit/5b90e27acc37061eb7ef6e8e50c0369674f0bac9)), closes [#105](https://github.com/bamiyanapp/examination/issues/105)
* **nav:** ページ遷移中のローディング表示と全ページ共通の戻る導線を追加する ([#101](https://github.com/bamiyanapp/examination/issues/101)) ([d12b6e1](https://github.com/bamiyanapp/examination/commit/d12b6e184525627136ef49337ca237ced51c8391)), closes [#100](https://github.com/bamiyanapp/examination/issues/100)
* **practice:** 面接練習に「その他前提情報」の自由記述欄を追加する ([#110](https://github.com/bamiyanapp/examination/issues/110)) ([f4e5a07](https://github.com/bamiyanapp/examination/commit/f4e5a0785b88e2f1bef13be25e05b49f63541786)), closes [#76](https://github.com/bamiyanapp/examination/issues/76)
* **profile:** シチュエーションの編集もプロフィール編集画面へ移設する ([#136](https://github.com/bamiyanapp/examination/issues/136)) ([fcce7b0](https://github.com/bamiyanapp/examination/commit/fcce7b088e620d8ae2ce2c1d3dbfc476498c6e08)), closes [#135](https://github.com/bamiyanapp/examination/issues/135)
* **profile:** 志望先の特色・その他前提情報の編集をプロフィール編集画面へ移設する ([#129](https://github.com/bamiyanapp/examination/issues/129)) ([7832a1f](https://github.com/bamiyanapp/examination/commit/7832a1f89ffc396c0d434381ca89f3bfd8264cef)), closes [#125](https://github.com/bamiyanapp/examination/issues/125)
* **pwa:** Service Workerで静的ページ・バックエンドAPIをキャッシュする ([#120](https://github.com/bamiyanapp/examination/issues/120)) ([7f0910b](https://github.com/bamiyanapp/examination/commit/7f0910b1cb3ebfac910488835e1dbce2c07ebda6)), closes [#118](https://github.com/bamiyanapp/examination/issues/118)
* **pwa:** バックエンドAPIの一覧取得をバックグラウンドで先読みしキャッシュを温める ([#121](https://github.com/bamiyanapp/examination/issues/121)) ([2632f62](https://github.com/bamiyanapp/examination/commit/2632f62d21f4bac1fb83eb6cb627598c32962b15)), closes [#118](https://github.com/bamiyanapp/examination/issues/118)
* **site-stack:** 音声対話トークン発行に1日あたりの上限を設ける ([#109](https://github.com/bamiyanapp/examination/issues/109)) ([9fb36ec](https://github.com/bamiyanapp/examination/commit/9fb36ecdcf95329369b4d8da14db2b564c4d98cd)), closes [#count](https://github.com/bamiyanapp/examination/issues/count) [#count](https://github.com/bamiyanapp/examination/issues/count) [#69](https://github.com/bamiyanapp/examination/issues/69)
* **site:** ファビコンを🏫に、タイトルを「小学校受験対策」に変更する ([#68](https://github.com/bamiyanapp/examination/issues/68)) ([db8cf46](https://github.com/bamiyanapp/examination/commit/db8cf46265d8ef081a54eb80c42c4790aafd243e))
* **top:** トップページにビルドバージョン・更新日時を表示する ([#132](https://github.com/bamiyanapp/examination/issues/132)) ([62578ee](https://github.com/bamiyanapp/examination/commit/62578ee9f19637f5f9ffea46a8d9ac2b5079807f)), closes [#131](https://github.com/bamiyanapp/examination/issues/131)
* **ui:** 全ページにTailwind CSS + daisyUIを導入し見た目を整える ([#115](https://github.com/bamiyanapp/examination/issues/115)) ([5334fcc](https://github.com/bamiyanapp/examination/commit/5334fcc0e85ce5a23afd9e186f28bb9d012851ea)), closes [#114](https://github.com/bamiyanapp/examination/issues/114)
* **voice-chat:** ブラウザ音声認識・合成による面接練習機能を追加 ([#65](https://github.com/bamiyanapp/examination/issues/65)) ([8b73337](https://github.com/bamiyanapp/examination/commit/8b73337ee7f50cfd998563dd3501bd3a51a6c4fa))
* **voice-practice:** 音声認識・音声合成をONNX Runtime Web+Piperへ変更する ([#90](https://github.com/bamiyanapp/examination/issues/90)) ([dc259a0](https://github.com/bamiyanapp/examination/commit/dc259a017716f327ec2fadf9e36e986da2ed200b)), closes [#73](https://github.com/bamiyanapp/examination/issues/73)
* 想定問答データをMarkdownからDynamoDBへ移行する ([#84](https://github.com/bamiyanapp/examination/issues/84)) ([f336c2c](https://github.com/bamiyanapp/examination/commit/f336c2ce2576e9c52cabbd536d6c3849424ee2e3))
* 新トップページをReactで実装し/top/へプレビュー配置する ([#85](https://github.com/bamiyanapp/examination/issues/85)) ([c47d8ce](https://github.com/bamiyanapp/examination/commit/c47d8ce0d2a592384f3c13883612794445a510a6))
* 閲覧許可メールアドレス管理ページをReact(Vite)アプリへ移行する ([#80](https://github.com/bamiyanapp/examination/issues/80)) ([a6de540](https://github.com/bamiyanapp/examination/commit/a6de540ebbbacc063bbc029c6b8005a46a4dfb37))
* 音声で面接練習ページをReact化しシチュエーション自由入力とチャットUIを追加 ([#81](https://github.com/bamiyanapp/examination/issues/81)) ([1f3ba3d](https://github.com/bamiyanapp/examination/commit/1f3ba3db86c710efc53f020bf336b67fa21860fd)), closes [examination#78](https://github.com/examination/issues/78)


### Reverts

* **voice-practice:** 音声認識・音声合成をブラウザ標準APIへ戻す ([#113](https://github.com/bamiyanapp/examination/issues/113)) ([32acaad](https://github.com/bamiyanapp/examination/commit/32acaad11f6239497aac1e1d2e8c93a6b0b52104)), closes [#112](https://github.com/bamiyanapp/examination/issues/112)
