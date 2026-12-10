# examination app

音声対話・管理画面等のインタラクティブなページを実装するReact（Vite）アプリ（[Issue #78](https://github.com/bamiyanapp/examination/issues/78)）。

ビルド成果物は、`cd.yml`で、サイトの同一URLパスへ配置される。

見た目はBootstrap 5.3（[Issue #114](https://github.com/bamiyanapp/examination/issues/114)、examination#308でdaisyUIから移行済み）で整えている。

## ページ一覧

- LINE連携（`/settings/line-link/`）: `src/pages/LineLink.jsx`

## ローカル確認

```
npm install
npm run dev
```

## 検証

```
npm run lint
npm run test
npm run build
```
