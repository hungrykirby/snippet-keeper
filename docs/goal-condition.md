# /goal 用の完了条件（4000字以内の短縮版）

`/goal` コマンドの条件は4000字までのため、詳細仕様は `docs/SPEC.md` を参照する前提の短縮版。そのまま `/goal` の引数に使える。

---

snippet-keeper（個人用スニペット保存・検索・コピーWebアプリ）のMVPが完成していること。詳細仕様は docs/SPEC.md を正とする。完了条件:

技術構成: TypeScript + Vite（フレームワークなし）、Cloudflare Pages + Pages Functions、D1（SQLite）、FTS5全文検索、PWA。依存パッケージは最小限。UI文言は日本語。

データモデル: entries（id, title, body, secondary_body, memo, variant, favorite, created_at, updated_at。memoは本文と別カラム）、tags、entry_tags（複合PK、ON DELETE CASCADE）、entries_fts（external content、tokenize='trigram'、INSERT/UPDATE/DELETEトリガで同期）。マイグレーションSQLが migrations/ にある。将来 attachments テーブルを追加できる構造。

ストレージ抽象化: EntryRepository インターフェース（list/get/save/delete/search）経由にデータアクセスを統一し、MVPはD1アダプタを実装。IndexedDBアダプタを後から追加できる構造。

API（認証済みのみ、未認証は401）: GET/POST /api/entries（q・tag・favorite・limit・offset）、GET/PUT/DELETE /api/entries/:id、GET /api/tags（件数付き）、GET /api/export、POST /api/import（マージ/全置換）、POST /api/login。

認証: 共有パスワード1つ。パスワードはハッシュ比較し、CloudflareのSecretに保持（リポジトリにコミットしない）。成功時に HttpOnly/Secure/SameSite=Lax のセッションCookieを発行。

画面（モバイルファースト、タップ領域44px以上、ダークモード対応、主要操作は画面下部寄り）:
- 一覧: 検索バー（debounce約300msのインクリメンタル検索）、タグチップでAND絞り込み、お気に入りトグル、各行にタイトル・メモ冒頭・タグ・お気に入り・コピーボタン（詳細を開かず主本文コピー）、ページネーションまたは無限スクロール
- 詳細: タイトル・variant・タグ・お気に入り、主本文（等幅・折り返し）、副本文、メモ、コピー3種（主本文/副本文/両方）、成功トースト、編集・削除導線
- 編集: 各フィールド独立入力、タグはインクリメンタル補完付きで未登録タグは新規作成、削除は確認ダイアログ
- 設定: JSONエクスポート（ダウンロード）、JSONインポート（マージ/全置換）、secondary_body と variant の表示名変更、ログアウト

クリップボード: navigator.clipboard.writeText → 失敗時 document.execCommand('copy') → それも失敗なら選択状態にして手動コピー案内。全経路で成否をユーザーに明示。

noindex: robots.txt で全クローラ Disallow、meta robots noindex/nofollow、X-Robots-Tag ヘッダ。

PWA: manifest.json（アイコン・standalone・テーマカラー）、Service Workerで静的アセットをキャッシュ（APIキャッシュ不要）。

成果物: デプロイ可能なソース一式、D1マイグレーションSQL、README（セットアップ・環境変数・D1作成・デプロイ・初回パスワード設定）、環境変数のexampleファイル。認証情報・固有名詞をコードやドキュメントに含めない。

検証: 型チェックとビルドが通り、ローカル（wrangler pages dev）で認証・CRUD・日本語全文検索・タグ絞り込み・エクスポート/インポート・noindexヘッダの動作確認が済んでいること。
