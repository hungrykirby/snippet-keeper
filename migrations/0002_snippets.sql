-- 共通パーツ（snippets）: 「sweat, sweaty」のようにセットで別のプロンプトへ
-- 貼り付ける再利用テキスト断片。entries と似た構造だが副本文は持たない。
-- kind は自由入力の分類で、タグの代わりに絞り込みに使う。

CREATE TABLE snippets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  body       TEXT    NOT NULL,
  memo       TEXT,
  kind       TEXT,
  favorite   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL,
  updated_at TEXT    NOT NULL
);

CREATE INDEX idx_snippets_updated_at ON snippets (updated_at DESC);
CREATE INDEX idx_snippets_kind       ON snippets (kind);
CREATE INDEX idx_snippets_favorite   ON snippets (favorite);

-- 全文検索。entries_fts と同じく trigram + external content で同期する。
CREATE VIRTUAL TABLE snippets_fts USING fts5(
  name,
  body,
  memo,
  content = 'snippets',
  content_rowid = 'id',
  tokenize = 'trigram'
);

CREATE TRIGGER snippets_ai AFTER INSERT ON snippets BEGIN
  INSERT INTO snippets_fts (rowid, name, body, memo)
  VALUES (new.id, new.name, new.body, new.memo);
END;

CREATE TRIGGER snippets_ad AFTER DELETE ON snippets BEGIN
  INSERT INTO snippets_fts (snippets_fts, rowid, name, body, memo)
  VALUES ('delete', old.id, old.name, old.body, old.memo);
END;

CREATE TRIGGER snippets_au AFTER UPDATE ON snippets BEGIN
  INSERT INTO snippets_fts (snippets_fts, rowid, name, body, memo)
  VALUES ('delete', old.id, old.name, old.body, old.memo);
  INSERT INTO snippets_fts (rowid, name, body, memo)
  VALUES (new.id, new.name, new.body, new.memo);
END;
