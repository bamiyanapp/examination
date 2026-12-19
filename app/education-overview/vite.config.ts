/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // dev-standards submoduleからsymlinkで共有しているコンポーネント
  // （examination#159〜#163等）がimportするnpmパッケージ（qrcode.react等）を、
  // symlinkの実体（dev-standards配下）ではなくこのアプリ自身のnode_modulesから
  // 解決させるために必要（既定ではVite/Node.jsはsymlinkの実体パス基準で
  // node_modulesを探索するため、dev-standards側にはインストールされていない
  // パッケージの解決に失敗する）
  resolve: {
    preserveSymlinks: true,
  },
  // サイトの/education/配下（教育セクションの概要ページ）へビルド成果物を
  // 上書き配置する（cd.yml、examination#92）ため、サイトルートではなく
  // このサブパスを基準にする
  base: '/education/',
  build: {
    // E2Eカバレッジ収集（monocart-reporter）が、バンドル単位ではなく、src/*.tsxファイル単位まで遡れるようにする
    sourcemap: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
    // e2e/配下はPlaywright専用のテスト。vitestの既定のincludeに一致して拾わないよう、除外する
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})
