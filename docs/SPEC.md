# snippet-keeper 仕様書（作業依頼）

> 仮称: `snippet-keeper`。名称は実装開始時に確定してよい。

## 1. 概要

長文テキスト（本文）と、それを説明する自由記述メモをセットで保存・検索・再利用するための個人用Webアプリケーション。

保存した本文をワンタップでクリップボードにコピーし、別のアプリケーションへ貼り付けて使うことを主目的とする。

### 解決したい課題

現状はチャットツールやメモアプリで管理しているが、以下の不満がある。

- 「本文」と「説明メモ」が分離できず、本文をそのままメモ代わりに書いてしまう
- 全文検索・タグによる絞り込みが弱く、過去の本文を再利用できない
- コピー操作の手数が多い。ツール側の仕様変更でコピー挙動が壊れることがある
- スマートフォンでの操作性が考慮されていない

## 2. 前提条件

| 項目 | 内容 |
| --- | --- |
| 利用者 | 1名のみ（マルチテナント不要） |
| 利用端末 | iPad / Android / Windows の3台 |
| 主な閲覧環境 | スマートフォン・タブレット（**モバイルファーストで設計すること**） |
| データ規模 | 数百〜数千レコード程度。テキストのみ |
| 公開範囲 | インターネット上に配置するが、検索エンジンにはインデックスさせない |
| 認証 | 共有パスワード1つで可（機密情報は保存しない前提） |
| リポジトリ | パブリック公開の予定。**認証情報・固有名詞をコードやドキュメントに含めないこと** |

## 3. 技術スタック

| レイヤ | 採用技術 |
| --- | --- |
| フロントエンド | TypeScript + Vite（フレームワークなし／必要に応じてPreact等は可） |
| ホスティング | Cloudflare Pages |
| API | Cloudflare Pages Functions（TypeScript） |
| データベース | Cloudflare D1（SQLite） |
| 全文検索 | D1上のFTS5仮想テーブル |
| PWA | manifest + Service Worker（ホーム画面追加対応） |

### 選定理由（変更する場合は要相談）

- HTTPSで配信されるため Clipboard API がそのまま利用できる
- サーバ常時起動やLAN構成の考慮が不要
- 端末間のデータ同期がサーバ側で完結する

## 4. データモデル

### entries（本文レコード）

| カラム | 型 | 制約 | 説明 |
| --- | --- | --- | --- |
| `id` | INTEGER | PK, AUTOINCREMENT | |
| `title` | TEXT | NOT NULL | 一覧表示用の短い識別名 |
| `body` | TEXT | NOT NULL | 主本文。コピー対象 |
| `secondary_body` | TEXT | NULL可 | 副本文。主本文と対になる別系統のテキスト |
| `memo` | TEXT | NULL可 | 自由記述メモ。**本文とは必ず別カラムで保持すること** |
| `variant` | TEXT | NULL可 | 本文の種別・バージョン識別子（自由入力） |
| `favorite` | INTEGER | NOT NULL DEFAULT 0 | 0/1 |
| `created_at` | TEXT | NOT NULL | ISO8601 |
| `updated_at` | TEXT | NOT NULL | ISO8601 |

`secondary_body` と `variant` のUI上のラベルは設定ファイルで変更可能にすること（用途によって呼び方が変わるため）。

### tags

| カラム | 型 | 制約 |
| --- | --- | --- |
| `id` | INTEGER | PK |
| `name` | TEXT | NOT NULL, UNIQUE |

### entry_tags

| カラム | 型 | 制約 |
| --- | --- | --- |
| `entry_id` | INTEGER | FK → entries.id, ON DELETE CASCADE |
| `tag_id` | INTEGER | FK → tags.id, ON DELETE CASCADE |

複合主キー `(entry_id, tag_id)`。

### entries_fts（全文検索用・FTS5仮想テーブル）

`title`, `body`, `secondary_body`, `memo` を対象とする external content テーブルとして作成し、`entries` へのINSERT/UPDATE/DELETEトリガで同期する。

**重要**: 既定の unicode61 トークナイザは日本語を分割できないため、`tokenize = 'trigram'` を指定すること。

### snippets（フェーズ2）

> **実装済み（2026-09-09）。** 実際のスキーマは entries に寄せて `memo` と `favorite` を追加した（`migrations/0002_snippets.sql`）。副本文は当初持たせていなかったが、2026-12-21 に `secondary_body` として追加した（`migrations/0003_snippets_secondary_body.sql`）。表示ラベルは entries の副本文と共通。UI上の呼称は「パーツ」で、一覧はエントリとタブで切り替える。

| カラム | 型 | 説明 |
| --- | --- | --- |
| `id` | INTEGER | PK |
| `name` | TEXT | 断片の名前 |
| `body` | TEXT | 再利用するテキスト断片 |
| `secondary_body` | TEXT | 副本文。NULL可（2026-12-21 追加） |
| `memo` | TEXT | 自由記述メモ（実装時に追加） |
| `kind` | TEXT | 分類（自由入力） |
| `favorite` | INTEGER | 0/1（実装時に追加） |
| `created_at` / `updated_at` | TEXT | |

### entry_versions（フェーズ3）

`entry_id`, `title`, `body`, `secondary_body`, `memo`, `note`（変更メモ）, `created_at`。

## 5. 実装方針

### ストレージ層の抽象化（必須）

将来的にオフライン対応やバックエンド差し替えを行う可能性があるため、データアクセスは以下のインターフェース経由に統一し、実装を差し替え可能にすること。

```ts
interface EntryRepository {
  list(params: ListParams): Promise<Entry[]>;
  get(id: number): Promise<Entry | null>;
  save(input: EntryInput): Promise<Entry>;
  delete(id: number): Promise<void>;
  search(query: string, params?: SearchParams): Promise<Entry[]>;
}
```

MVPではD1アダプタのみ実装する。IndexedDBアダプタは将来追加できる構造にしておくこと。

### API設計

Pages Functions で以下を実装する。認証済みリクエストのみ受け付ける。

| メソッド | パス | 内容 |
| --- | --- | --- |
| GET | `/api/entries` | 一覧。`q`（全文検索）, `tag`, `favorite`, `limit`, `offset` |
| GET | `/api/entries/:id` | 詳細 |
| POST | `/api/entries` | 新規作成 |
| PUT | `/api/entries/:id` | 更新 |
| DELETE | `/api/entries/:id` | 削除 |
| GET | `/api/tags` | タグ一覧（使用件数付き） |
| GET | `/api/export` | 全データをJSONで出力 |
| POST | `/api/import` | JSONから取り込み |
| POST | `/api/login` | パスワード検証、セッションCookie発行 |

### 認証

- 共有パスワードは Cloudflare の環境変数（Secret）に保持する。**リポジトリにコミットしないこと**
- パスワードはハッシュ化して比較する
- 認証成功時に HttpOnly / Secure / SameSite=Lax のセッションCookieを発行
- 未認証の `/api/*` へのリクエストは 401 を返す

## 6. 画面仕様

### 共通

- モバイルファースト。主要な操作ボタンは親指が届く画面下部寄りに配置
- タップ領域は最低 44×44px を確保
- ダークモード対応（`prefers-color-scheme`）

### 一覧画面

- 上部に検索バー（インクリメンタル検索、debounce 300ms程度）
- 検索バー下にタグチップ列。タップでAND絞り込み
- お気に入りのみ表示するトグル
- 各行に表示するもの: タイトル、メモの冒頭（1〜2行で省略）、タグ、お気に入り状態、**コピーボタン**
- 行のコピーボタンは詳細画面を開かずに主本文をコピーする
- ページネーションまたは無限スクロール

### 詳細画面

- タイトル、`variant`、タグ、お気に入り
- 主本文（等幅フォント・折り返し表示）
- 副本文
- メモ
- コピーボタン3種: 「主本文」「副本文」「両方」
- コピー成功時はトーストで明示（無音で失敗させないこと）
- 編集・削除への導線

### 編集画面

- タイトル、主本文、副本文、メモをそれぞれ独立したテキストエリアで入力
- タグはインクリメンタル補完付きの入力欄。未登録タグは新規作成
- 削除は確認ダイアログを挟む

### 設定画面

- JSONエクスポート（ファイルダウンロード）
- JSONインポート（マージ／全置換を選択可能に）
- ラベル設定（`secondary_body` と `variant` の表示名）
- ログアウト

## 7. 実装上の必須要件

### クリップボード

`navigator.clipboard.writeText()` はセキュアコンテキストでのみ動作する。以下のフォールバックを実装すること。

1. `navigator.clipboard.writeText()` を試行
2. 失敗時は `document.execCommand('copy')` を使用
3. それも失敗した場合はテキストを選択状態にし、手動コピーを促すメッセージを表示

いずれの経路でも成功・失敗をユーザーに明示すること。

### 検索エンジン対策

- `robots.txt` で全クローラを `Disallow: /`
- `<meta name="robots" content="noindex, nofollow">`
- `X-Robots-Tag: noindex` レスポンスヘッダ

### PWA

- `manifest.json`（アイコン、`display: standalone`、テーマカラー）
- Service Worker で静的アセットをキャッシュ
- MVP時点ではAPIレスポンスのキャッシュは不要

## 8. スコープ

### MVP（今回の作業範囲）

- [x] D1スキーマとマイグレーション（FTS5トリガ含む）
- [x] パスワード認証
- [x] エントリのCRUD
- [x] 全文検索（trigramトークナイザ）
- [x] タグ付けと絞り込み
- [x] お気に入り
- [x] ワンタップコピー（フォールバック実装込み）
- [x] JSONエクスポート／インポート
- [x] モバイル最適化UI
- [x] PWA対応
- [x] noindex設定
- [x] Cloudflare Pagesへのデプロイ手順をREADMEに記載

### フェーズ2（今回は対象外）

- スニペット機能（→ 2026-09-09 に「パーツ」として実装済み。本文への組み込みは未実装）
- IndexedDBアダプタによるオフライン対応
- メモ欄のMarkdown対応・複数メモ欄への拡張

### フェーズ3（今回は対象外）

- 変更履歴と差分表示、ロールバック
- 画像アップロード（Cloudflare R2を想定。エントリに複数画像を紐付ける）
- 外部データからの一括インポート

**フェーズ3の画像アップロードを見越し、`entries` に1対多で `attachments` テーブルを追加できる構造にしておくこと。** MVPではテーブルを作成する必要はないが、APIレスポンスの形状が後から破壊的変更にならないよう配慮する。

## 9. 成果物

- Cloudflare Pagesにデプロイ可能なソース一式
- D1マイグレーションSQL
- README（セットアップ、環境変数、D1作成、デプロイ、初回パスワード設定の手順）
- 環境変数のexampleファイル

## 10. 注意事項

- リポジトリはパブリック公開の予定。認証情報、個人を特定しうる情報、特定サービスに依存する固有名詞をコード・コメント・ドキュメントに含めないこと
- UIの表示文言は日本語
- 依存パッケージは最小限に留めること
