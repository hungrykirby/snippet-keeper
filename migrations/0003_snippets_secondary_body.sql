-- パーツ（snippets）に副本文 secondary_body を追加する。entries と同じく任意入力。
-- FTS5 仮想テーブルは列を後から追加できないため、トリガごと作り直して再構築する。

ALTER TABLE snippets ADD COLUMN secondary_body TEXT;

DROP TRIGGER snippets_ai;
DROP TRIGGER snippets_ad;
DROP TRIGGER snippets_au;
DROP TABLE snippets_fts;

CREATE VIRTUAL TABLE snippets_fts USING fts5(
  name,
  body,
  secondary_body,
  memo,
  content = 'snippets',
  content_rowid = 'id',
  tokenize = 'trigram'
);

CREATE TRIGGER snippets_ai AFTER INSERT ON snippets BEGIN
  INSERT INTO snippets_fts (rowid, name, body, secondary_body, memo)
  VALUES (new.id, new.name, new.body, new.secondary_body, new.memo);
END;

CREATE TRIGGER snippets_ad AFTER DELETE ON snippets BEGIN
  INSERT INTO snippets_fts (snippets_fts, rowid, name, body, secondary_body, memo)
  VALUES ('delete', old.id, old.name, old.body, old.secondary_body, old.memo);
END;

CREATE TRIGGER snippets_au AFTER UPDATE ON snippets BEGIN
  INSERT INTO snippets_fts (snippets_fts, rowid, name, body, secondary_body, memo)
  VALUES ('delete', old.id, old.name, old.body, old.secondary_body, old.memo);
  INSERT INTO snippets_fts (rowid, name, body, secondary_body, memo)
  VALUES (new.id, new.name, new.body, new.secondary_body, new.memo);
END;

-- 既存のパーツを新しいインデックスへ登録し直す。
INSERT INTO snippets_fts (snippets_fts) VALUES ('rebuild');
