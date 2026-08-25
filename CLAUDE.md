# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 概要

長文テキストとメモをセットで保存・検索し、ワンタップでクリップボードにコピーする個人用 PWA。Cloudflare Pages + Pages Functions + D1（SQLite）で動作する。詳細仕様は `docs/SPEC.md` が正（フェーズ2/3 の将来拡張もここに記載）。

## コマンド

```sh
npm run typecheck          # フロントエンド・Functions 両方の型チェック（tsconfig が2つある）
npm run build              # typecheck + vite build
npm run preview            # build して wrangler pages dev で起動（Functions + ローカルD1 込み）
npm run db:migrate:local   # ローカルD1へマイグレーション適用
npm run db:migrate:remote  # 本番D1へマイグレーション適用
npm run deploy             # build して Cloudflare Pages へデプロイ
npm run hash-password -- "パスワード"  # APP_PASSWORD_HASH 用の SHA-256 ハッシュ生成
```

- 動作確認は `npm run preview` を使う。`npm run dev`（Vite 単体）では API が動かない。
- テストフレームワークと linter は導入していない。検証は `npm run typecheck` + `npm run build` + preview での手動確認。
- ローカルの Secret は `.dev.vars.example` を `.dev.vars` にコピーして設定（`APP_PASSWORD_HASH` / `SESSION_SECRET`）。初回はマイグレーション適用も必要。

## アーキテクチャ

3つの TypeScript 領域があり、tsconfig が分かれている:

- `src/` — フロントエンド（DOM 型）。フレームワークなし。
- `functions/` — Cloudflare Pages Functions（workers-types）。`functions/api/` のファイルパスがそのまま API ルートになる。
- `shared/` — 両方から import される共有型。両環境で動くコードのみ置く。

### EntryRepository による抽象化（必須の設計方針）

データアクセスは `shared/types.ts` の `EntryRepository` インターフェースに統一する。実装は2つ:

- サーバ側: `D1EntryRepository`（`functions/_lib/repository.ts`）— SQL はすべてここに集約
- クライアント側: `HttpEntryRepository`（`src/api.ts`）— `/api/*` を呼ぶアダプタ

将来 IndexedDB アダプタへ差し替える想定のため、画面や API ハンドラから直接 SQL / fetch を書かず、必ずこのインターフェース経由にする。

### 認証

共有パスワード1つ。`functions/api/_middleware.ts` が `/api/login` 以外の全 `/api/*` を認証チェックし、あわせて `X-Robots-Tag: noindex` と `Cache-Control: no-store` を付与する。セッションは「有効期限.HMAC署名」形式のステートレストークン（`functions/_lib/auth.ts`）で、サーバ側に状態を持たない。クライアント側は 401 を受けると `src/api.ts` が `UnauthorizedError` を投げ、`src/main.ts` がログイン画面へフォールバックする。

### 全文検索（FTS5 + trigram）

`migrations/0001_init.sql` で `entries_fts` を external content テーブルとして作成し、INSERT/UPDATE/DELETE トリガで `entries` と同期している。**`entries` の検索対象カラムを変更する場合は FTS テーブルとトリガも合わせて更新すること。** trigram トークナイザは3文字未満にマッチしないため、`repository.ts` の `buildFilters` は3文字以上のトークンを FTS、2文字以下を LIKE で検索する。

### フロントエンド

- `src/main.ts` のハッシュルーター（`#/`, `#/new`, `#/entry/:id`, `#/edit/:id`, `#/settings`, `#/login`）が `src/views/` の各 render 関数を `#app` に描画する。
- DOM は `src/dom.ts` の `h()` ヘルパーで構築する。ユーザー入力は textContent 経由でのみ描画し、innerHTML は使わない（XSS 対策）。
- `secondary_body` / `variant` の表示ラベル、検索 debounce、ページサイズは `src/app-config.ts` に集約。ラベルは設定画面から localStorage で上書き可能。
- Service Worker（`public/sw.js`）は静的アセットのみキャッシュし、API レスポンスはキャッシュしない。

## プロジェクト固有のルール

- リポジトリはパブリック公開前提。認証情報・パスワードハッシュ・個人や特定サービスを特定しうる固有名詞をコード・コメント・ドキュメントに含めない。
- UI の表示文言は日本語。モバイルファースト（タップ領域 44px 以上、ダークモード対応）。
- 依存パッケージは最小限に留める（フレームワークなしは意図的な選定）。
- フェーズ3で `attachments` テーブル追加を予定しているため、API レスポンスの形状は破壊的変更を避ける。
- `wrangler.toml` の `database_id` は環境ごとのプレースホルダ。実際の ID をコミットしない。
