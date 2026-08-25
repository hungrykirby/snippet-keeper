-- snippet-keeper 初期スキーマ
-- entries / tags / entry_tags と全文検索用の FTS5 仮想テーブル（trigram トークナイザ）。
-- 将来のフェーズ3で entries に 1対多の attachments テーブルを追加する想定
--（entry_id 外部キーを持つテーブルを足すだけで済む構造にしてある）。

CREATE TABLE entries (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  title          TEXT    NOT NULL,
  body           TEXT    NOT NULL,
  secondary_body TEXT,
  memo           TEXT,
  variant        TEXT,
  favorite       INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT    NOT NULL,
  updated_at     TEXT    NOT NULL
);

CREATE INDEX idx_entries_updated_at ON entries (updated_at DESC);
CREATE INDEX idx_entries_favorite   ON entries (favorite);

CREATE TABLE tags (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE entry_tags (
  entry_id INTEGER NOT NULL REFERENCES entries (id) ON DELETE CASCADE,
  tag_id   INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, tag_id)
);

CREATE INDEX idx_entry_tags_tag_id ON entry_tags (tag_id);

-- 全文検索。unicode61 は日本語を分割できないため trigram を使う。
-- external content テーブルとして entries と同期する。
CREATE VIRTUAL TABLE entries_fts USING fts5(
  title,
  body,
  secondary_body,
  memo,
  content = 'entries',
  content_rowid = 'id',
  tokenize = 'trigram'
);

CREATE TRIGGER entries_ai AFTER INSERT ON entries BEGIN
  INSERT INTO entries_fts (rowid, title, body, secondary_body, memo)
  VALUES (new.id, new.title, new.body, new.secondary_body, new.memo);
END;

CREATE TRIGGER entries_ad AFTER DELETE ON entries BEGIN
  INSERT INTO entries_fts (entries_fts, rowid, title, body, secondary_body, memo)
  VALUES ('delete', old.id, old.title, old.body, old.secondary_body, old.memo);
END;

CREATE TRIGGER entries_au AFTER UPDATE ON entries BEGIN
  INSERT INTO entries_fts (entries_fts, rowid, title, body, secondary_body, memo)
  VALUES ('delete', old.id, old.title, old.body, old.secondary_body, old.memo);
  INSERT INTO entries_fts (rowid, title, body, secondary_body, memo)
  VALUES (new.id, new.title, new.body, new.secondary_body, new.memo);
END;
