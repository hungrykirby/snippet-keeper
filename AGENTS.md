# AI エージェント共通ガイドライン

このファイルは Claude Code・Codex など各種 AI エージェントが読み込む、リポジトリ共通のガイドラインです。

- **Claude Code** … ルートの [CLAUDE.md](CLAUDE.md) が `@AGENTS.md` で本ファイルを取り込みます
- **Codex** … ルートの本ファイル（AGENTS.md）を直接読み込みます

エージェント固有の設定（権限・スキル等）は各エージェントのディレクトリ・ファイルに置き、本ファイルには特定エージェントに依存しない共通情報のみを書きます。

## 基本方針

- 日本語で対応すること
- 破壊的な操作や仕様の解釈に迷う場合は、質問してから作業を開始する

## 運用ポリシー

- 本ファイルは AI エージェント運用ルールの単一ソース。エージェント共通のルール変更は必ずここに書く
- AI エージェントの誤りや手戻りが発生したら、再発防止のため「よくある間違いと対処法」に即時追記する（1件1行で短く具体的に）
- 詳細仕様は [docs/SPEC.md](docs/SPEC.md) が正（フェーズ2/3 の将来拡張もここに記載）。セットアップ・デプロイ手順は [README.md](README.md) を参照

## 概要

長文テキストとメモをセットで保存・検索し、ワンタップでクリップボードにコピーする個人用 PWA。2種類のデータを扱う:

- **エントリ（entries）** … 主本文 + 副本文 + メモ + タグ。メインのコンテンツ
- **パーツ（snippets）** … 「sweat, sweaty」のようにセットで別のプロンプトへ貼り付ける再利用断片。本文 + 副本文 + メモを持ち、タグの代わりに kind（自由入力の分類）を1つ持つ。一覧はタブで切り替える

## 技術スタック

| カテゴリ | 技術 |
| --- | --- |
| フロントエンド | TypeScript + Vite（フレームワークなし。意図的な選定） |
| API | Cloudflare Pages Functions（`functions/`） |
| データベース | Cloudflare D1（SQLite）。マイグレーションは `migrations/` |
| 全文検索 | D1 上の FTS5 仮想テーブル（trigram トークナイザ） |
| ホスティング | Cloudflare Pages |
| PWA | manifest + Service Worker |

## コマンド

```sh
npm run typecheck          # フロントエンド・Functions 両方の型チェック（tsconfig が2つある）
npm run build              # typecheck + vite build
npm run preview            # build して wrangler pages dev で起動（Functions + ローカルD1 込み）
npm run db:migrate:local   # ローカルD1へマイグレーション適用
npm run db:migrate:remote  # 本番D1へマイグレーション適用
npm run deploy             # build して Cloudflare Pages へデプロイ
npm run hash-password -- "パスワード"  # APP_PASSWORD_HASH 用の PBKDF2 ハッシュ生成
```

- 動作確認は `npm run preview` を使う。`npm run dev`（Vite 単体）では API が動かない。
- テストフレームワークと linter は導入していない。検証は `npm run typecheck` + `npm run build` + preview での手動確認。
- ローカルの Secret は `.dev.vars.example` を `.dev.vars` にコピーして設定（`APP_PASSWORD_HASH` / `SESSION_SECRET`、任意で `ALLOWED_IPS`）。初回はマイグレーション適用も必要。

## アーキテクチャ

3つの TypeScript 領域があり、tsconfig が分かれている:

- `src/` — フロントエンド（DOM 型）。フレームワークなし。
- `functions/` — Cloudflare Pages Functions（workers-types）。`functions/api/` のファイルパスがそのまま API ルートになる。
- `shared/` — 両方から import される共有型。両環境で動くコードのみ置く。

### Repository による抽象化（必須の設計方針）

データアクセスは `shared/types.ts` の `EntryRepository` / `SnippetRepository` インターフェースに統一する。実装は各2つ:

- サーバ側: `D1EntryRepository` / `D1SnippetRepository`（`functions/_lib/repository.ts`）— SQL はすべてここに集約
- クライアント側: `HttpEntryRepository` / `HttpSnippetRepository`（`src/api.ts`）— `/api/*` を呼ぶアダプタ

将来 IndexedDB アダプタへ差し替える想定のため、画面や API ハンドラから直接 SQL / fetch を書かず、必ずこのインターフェース経由にする。

パーツの分類一覧は `/api/snippet-kinds`（`/api/snippets/:id` とのルート衝突を避けた独立パス）。エクスポート JSON は version 2（entries + snippets）で、インポートは version 1（entries のみ）も受け付け、ファイルに存在するセクションだけを置換・追加する。

### 認証

共有パスワード1つ（PBKDF2-SHA256 で検証。`APP_PASSWORD_HASH` は `pbkdf2$反復回数$salt$hash` 形式）。`functions/api/_middleware.ts` が `/api/login` 以外の全 `/api/*` を認証チェックし、あわせて `X-Robots-Tag: noindex` と `Cache-Control: no-store` を付与する。任意の `ALLOWED_IPS`（IP/CIDR のカンマ区切り）を設定すると `/api/login` 含む全 API が IP 制限される（`functions/_lib/ip.ts`）。セッションは「有効期限.HMAC署名」形式のステートレストークン（`functions/_lib/auth.ts`）で、サーバ側に状態を持たない。クライアント側は 401 を受けると `src/api.ts` が `UnauthorizedError` を投げ、`src/main.ts` がログイン画面へフォールバックする。

### 全文検索（FTS5 + trigram）

`entries_fts`（`migrations/0001_init.sql`）と `snippets_fts`（`migrations/0002_snippets.sql` で作成、`migrations/0003_snippets_secondary_body.sql` で副本文を加えて再作成）を external content テーブルとして作成し、INSERT/UPDATE/DELETE トリガで元テーブルと同期している。**検索対象カラムを変更する場合は FTS テーブルとトリガも合わせて更新すること。** trigram トークナイザは3文字未満にマッチしないため、`repository.ts` の `buildFilters` / `buildSnippetFilters` は3文字以上のトークンを FTS、2文字以下を LIKE で検索する。

### フロントエンド

- `src/main.ts` のハッシュルーター（エントリ: `#/`, `#/new`, `#/entry/:id`, `#/edit/:id` ／ パーツ: `#/snippets`, `#/snippets/new`, `#/snippets/:id`, `#/snippets/:id/edit` ／ 共通: `#/settings`, `#/login`）が `src/views/` の各 render 関数を `#app` に描画する。一覧のタブ切り替えは `src/views/tabs.ts`。
- DOM は `src/dom.ts` の `h()` ヘルパーで構築する。ユーザー入力は textContent 経由でのみ描画し、innerHTML は使わない（XSS 対策）。
- `secondary_body` / `variant` の表示ラベル、検索 debounce、ページサイズは `src/app-config.ts` に集約。ラベルは設定画面から localStorage で上書き可能。
- Service Worker（`public/sw.js`）は静的アセットのみキャッシュし、API レスポンスはキャッシュしない。

## プロジェクト固有のルール

- UI の表示文言は日本語。モバイルファースト（タップ領域 44px 以上、ダークモード対応）。
- 依存パッケージは最小限に留める（フレームワークなしは意図的な選定）。
- フェーズ3で `attachments` テーブル追加を予定しているため、API レスポンスの形状は破壊的変更を避ける。

## よくある間違いと対処法

| 日付 | 間違い | 正しい対応 |
| --- | --- | --- |
| （例）2026-08-26 | xxx | xxx |

## 禁止事項

- リポジトリはパブリック公開前提。認証情報・パスワードハッシュ・個人や特定サービスを特定しうる固有名詞をコード・コメント・ドキュメントに含めない。
- `wrangler.toml` の `database_id` は環境ごとのプレースホルダ。実際の ID をコミットしない。
- `git push --force` 禁止。
