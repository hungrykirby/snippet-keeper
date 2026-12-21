# snippet-keeper

長文テキスト（本文）と自由記述メモをセットで保存・検索し、ワンタップでクリップボードにコピーするための個人用Webアプリケーション。

Cloudflare Pages + Pages Functions + D1 で動作します。モバイルファーストのPWAで、ホーム画面に追加して利用できます。

## 主な機能

- エントリ（タイトル・主本文・副本文・メモ・種別）のCRUD
- 共通パーツ（名前・本文・副本文・メモ・分類）のCRUD。「sweat, sweaty」のようにセットで貼り付ける再利用断片を、一覧のタブから切り替えて管理
- FTS5（trigramトークナイザ）による日本語対応の全文検索
- タグ付けとAND絞り込み、パーツの分類絞り込み、お気に入り
- 一覧・詳細からのワンタップコピー（Clipboard API + フォールバック実装）
- JSONエクスポート／インポート（マージ・全置換。エントリとパーツの両方を含む）
- 共有パスワード1つによる認証（PBKDF2ハッシュ + セッションCookie）
- 任意で有効化できるAPIのIP制限（`ALLOWED_IPS`）
- 検索エンジンにインデックスさせない設定（robots.txt / meta / X-Robots-Tag）

## 技術構成

| レイヤ | 技術 |
| --- | --- |
| フロントエンド | TypeScript + Vite（フレームワークなし） |
| API | Cloudflare Pages Functions（`functions/`） |
| データベース | Cloudflare D1（SQLite） |
| 全文検索 | D1上のFTS5仮想テーブル（`tokenize = 'trigram'`） |
| PWA | manifest + Service Worker |

データアクセスは `shared/types.ts` の `EntryRepository` インターフェースに統一しています。サーバ側はD1アダプタ（`functions/_lib/repository.ts`）、クライアント側はHTTP APIアダプタ（`src/api.ts`）が実装しており、将来IndexedDBアダプタ等へ差し替え可能です。

## セットアップ

### 前提

- Node.js 20以上
- Cloudflareアカウント

### 1. 依存関係のインストール

```sh
npm install
```

### 2. D1データベースの作成

```sh
npx wrangler login
npx wrangler d1 create snippet-keeper
```

出力された `database_id` を `wrangler.toml` の `REPLACE_WITH_YOUR_DATABASE_ID` に設定します。

**実際の `database_id` はコミットしないでください**（このリポジトリはパブリック公開前提のため、アカウント内の識別子を露出させない方針です）。ローカルの作業ツリー上でのみ書き換えて使います。誤コミットを防ぎたい場合は次のコマンドで変更をGitの追跡対象から外せます。

```sh
git update-index --skip-worktree wrangler.toml

# 解除する場合
git update-index --no-skip-worktree wrangler.toml
```

### 3. マイグレーションの適用

```sh
# ローカル開発用
npm run db:migrate:local

# 本番（リモートD1）
npm run db:migrate:remote
```

### 4. 環境変数（Secret）の設定

必要な変数は `.dev.vars.example` を参照してください。

| 変数 | 内容 |
| --- | --- |
| `APP_PASSWORD_HASH` | 共有パスワードの PBKDF2 ハッシュ（`npm run hash-password` の出力をそのまま設定） |
| `SESSION_SECRET` | セッションCookie署名用のランダム文字列 |
| `ALLOWED_IPS` | 任意。設定すると `/api/*` を指定IPからのみに制限（後述の「セキュリティ」参照） |

初回パスワード設定の手順:

```sh
# 1. パスワードのハッシュを生成する
#    pbkdf2$100000$...$... 形式の1行が出力されるので、それを丸ごと控える
npm run hash-password -- "your-password"

# 2. セッションシークレットを生成する
openssl rand -hex 32
```

ローカル開発では `.dev.vars.example` を `.dev.vars` にコピーして値を設定します（`.dev.vars` はコミットしないこと）。

本番はプロジェクト作成後にSecretとして設定します:

```sh
npx wrangler pages secret put APP_PASSWORD_HASH
npx wrangler pages secret put SESSION_SECRET
```

（Cloudflareダッシュボードの Pages > Settings > Environment variables からも設定できます）

### 5. ローカルで動作確認

```sh
npm run preview
```

ビルド後に `wrangler pages dev` が起動し、Functions と D1（ローカル）込みで確認できます。

`npm run dev`（Vite単体）はフロントエンドのみの起動で、APIは動きません。通常は `npm run preview` を使ってください。

## デプロイ（Cloudflare Pages）

### CLIからデプロイする場合

```sh
npm run deploy
```

初回はプロジェクト名の作成を求められます。デプロイ後、上記のSecret設定とD1バインディングの確認を行ってください（`wrangler.toml` の設定が反映されます）。

### Git連携でデプロイする場合

1. リポジトリをGitHub等にpushし、CloudflareダッシュボードでPagesプロジェクトを作成
2. ビルド設定: ビルドコマンド `npm run build`、出力ディレクトリ `dist`
3. D1バインディング `DB` の設定。リポジトリの `wrangler.toml` が優先されるため、Git連携では実際の `database_id` をコミットする必要があります
4. Secret（`APP_PASSWORD_HASH` / `SESSION_SECRET`）を設定
5. リモートD1へマイグレーションを適用（`npm run db:migrate:remote`）

パブリックリポジトリで `database_id` を公開したくない場合は、Git連携ではなくCLIデプロイ（`npm run deploy`。`wrangler.toml` の実IDはローカルのみで保持）を推奨します。

## スクリプト一覧

| コマンド | 内容 |
| --- | --- |
| `npm run build` | 型チェック + 本番ビルド |
| `npm run typecheck` | フロントエンド・Functions両方の型チェック |
| `npm run preview` | ビルドしてローカルでフルスタック起動 |
| `npm run deploy` | ビルドしてCloudflare Pagesへデプロイ |
| `npm run db:migrate:local` / `db:migrate:remote` | D1マイグレーション適用 |
| `npm run hash-password -- "パスワード"` | パスワードハッシュ生成 |
| `npm run icons` | PWAアイコン（PNG）の再生成 |

## API概要

`/api/*` は `/api/login` を除き認証必須（未認証は401）。

| メソッド | パス | 内容 |
| --- | --- | --- |
| GET | `/api/entries` | 一覧。`q`（全文検索）/ `tag`（複数指定でAND）/ `favorite` / `limit` / `offset` |
| GET | `/api/entries/:id` | 詳細 |
| POST | `/api/entries` | 新規作成 |
| PUT | `/api/entries/:id` | 更新 |
| DELETE | `/api/entries/:id` | 削除 |
| GET | `/api/tags` | タグ一覧（使用件数付き） |
| GET | `/api/snippets` | パーツ一覧。`q`（全文検索）/ `kind` / `favorite` / `limit` / `offset` |
| GET | `/api/snippets/:id` | パーツ詳細 |
| POST | `/api/snippets` | パーツ新規作成 |
| PUT | `/api/snippets/:id` | パーツ更新 |
| DELETE | `/api/snippets/:id` | パーツ削除 |
| GET | `/api/snippet-kinds` | パーツの分類一覧（使用件数付き） |
| GET | `/api/export` | 全データ（エントリ + パーツ）をJSONで出力 |
| POST | `/api/import` | JSON取り込み（`mode`: `merge` / `replace`）。ファイルに存在するセクションだけを対象にする |
| POST | `/api/login` | パスワード検証、セッションCookie発行 |
| POST | `/api/logout` | セッションCookie破棄 |

## 設定のカスタマイズ

- 副本文・種別のUI上の表示名は、既定値を `src/app-config.ts` で定義しており、アプリの設定画面から端末ごとに上書きできます。
- 検索のdebounce時間や1ページの件数も `src/app-config.ts` にあります。

## セキュリティ

- パスワードは PBKDF2-SHA256（既定10万回反復・ランダムsalt）でハッシュ化して比較します。ハッシュの生成は `npm run hash-password` を使ってください。
- `/api/login` へのレート制限はアプリ側では実装していません。必要な場合は Cloudflare 側の Rate Limiting Rules で対応してください。
- `ALLOWED_IPS` を設定すると、`/api/*` 全体（ログイン含む）が許可リスト内のIPからのみアクセス可能になります。カンマ区切りでIPまたはCIDRを指定でき、IPv4/IPv6両対応です（例: `203.0.113.5,2001:db8::/32`）。未設定なら制限なし。
  - 対象はAPIのみで、静的アセット（アプリのHTML/JS）は制限されません。データはすべてAPI側にあるため実用上はこれで足ります。サイト全体を制限したい場合は Cloudflare Access（Zero Trust）の利用を検討してください。
  - 自宅回線のIPは変わることがあります。締め出された場合はSecretから `ALLOWED_IPS` を削除（または更新）してください。

## 将来の拡張について

- フェーズ3の画像アップロードは、`entry_id` 外部キーを持つ `attachments` テーブルの追加とAPIレスポンスへのフィールド追加（非破壊）で対応できる構造です。
- オフライン対応は `EntryRepository` のIndexedDB実装を追加して差し替える想定です。

## 注意事項

- 共有パスワードやハッシュ値をリポジトリにコミットしないこと。
- Service Workerが静的アセットをキャッシュするため、デプロイ直後は再読み込みで最新化されます（APIレスポンスはキャッシュしません）。
