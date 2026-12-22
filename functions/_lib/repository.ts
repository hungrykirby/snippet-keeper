import type {
  Entry,
  EntryInput,
  EntryListResult,
  EntryRepository,
  ExportedEntry,
  ExportedSnippet,
  ImportMode,
  KindWithCount,
  ListParams,
  Snippet,
  SnippetInput,
  SnippetListParams,
  SnippetListResult,
  SnippetRepository,
  TagWithCount,
} from '../../shared/types';

export class NotFoundError extends Error {}

interface EntryRow {
  id: number;
  title: string;
  body: string;
  secondary_body: string | null;
  memo: string | null;
  variant: string | null;
  favorite: number;
  created_at: string;
  updated_at: string;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function rowToEntry(row: EntryRow, tags: string[]): Entry {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    secondary_body: row.secondary_body,
    memo: row.memo,
    variant: row.variant,
    favorite: row.favorite === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
    tags,
  };
}

// EntryRepository の D1 実装。データアクセスは必ずこのクラス経由で行う。
export class D1EntryRepository implements EntryRepository {
  constructor(private readonly db: D1Database) {}

  async list(params: ListParams): Promise<EntryListResult> {
    const limit = Math.min(Math.max(params.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const offset = Math.max(params.offset ?? 0, 0);
    const { where, bindings } = buildFilters(params);

    const countRow = await this.db
      .prepare(`SELECT COUNT(*) AS c FROM entries e ${where}`)
      .bind(...bindings)
      .first<{ c: number }>();
    const rows = await this.db
      .prepare(`SELECT e.* FROM entries e ${where} ORDER BY e.updated_at DESC, e.id DESC LIMIT ? OFFSET ?`)
      .bind(...bindings, limit, offset)
      .all<EntryRow>();

    const items = await this.attachTags(rows.results);
    return { items, total: countRow?.c ?? 0, limit, offset };
  }

  async search(query: string, params: ListParams = {}): Promise<EntryListResult> {
    return this.list({ ...params, q: query });
  }

  async get(id: number): Promise<Entry | null> {
    const row = await this.db.prepare('SELECT * FROM entries WHERE id = ?').bind(id).first<EntryRow>();
    if (!row) return null;
    const [entry] = await this.attachTags([row]);
    return entry ?? null;
  }

  async save(input: EntryInput, id?: number): Promise<Entry> {
    const now = new Date().toISOString();
    let entryId: number;
    if (id === undefined) {
      const result = await this.db
        .prepare(
          `INSERT INTO entries (title, body, secondary_body, memo, variant, favorite, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          input.title,
          input.body,
          input.secondary_body ?? null,
          input.memo ?? null,
          input.variant ?? null,
          input.favorite ? 1 : 0,
          now,
          now,
        )
        .run();
      entryId = Number(result.meta.last_row_id);
    } else {
      const result = await this.db
        .prepare(
          `UPDATE entries SET title = ?, body = ?, secondary_body = ?, memo = ?, variant = ?, favorite = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(
          input.title,
          input.body,
          input.secondary_body ?? null,
          input.memo ?? null,
          input.variant ?? null,
          input.favorite ? 1 : 0,
          now,
          id,
        )
        .run();
      if ((result.meta.changes ?? 0) === 0) throw new NotFoundError();
      entryId = id;
    }

    await this.replaceTags(entryId, input.tags ?? []);
    const saved = await this.get(entryId);
    if (!saved) throw new Error('保存したエントリの取得に失敗しました');
    return saved;
  }

  async delete(id: number): Promise<void> {
    const results = await this.db.batch([
      this.db.prepare('DELETE FROM entry_tags WHERE entry_id = ?').bind(id),
      this.db.prepare('DELETE FROM entries WHERE id = ?').bind(id),
      this.db.prepare('DELETE FROM tags WHERE id NOT IN (SELECT DISTINCT tag_id FROM entry_tags)'),
    ]);
    if ((results[1]?.meta.changes ?? 0) === 0) throw new NotFoundError();
  }

  async listTags(): Promise<TagWithCount[]> {
    const rows = await this.db
      .prepare(
        `SELECT t.id, t.name, COUNT(et.entry_id) AS count
         FROM tags t
         LEFT JOIN entry_tags et ON et.tag_id = t.id
         GROUP BY t.id, t.name
         ORDER BY count DESC, t.name ASC`,
      )
      .all<TagWithCount>();
    return rows.results;
  }

  async exportEntries(): Promise<Entry[]> {
    const rows = await this.db.prepare('SELECT * FROM entries ORDER BY id ASC').all<EntryRow>();
    return this.attachTags(rows.results);
  }

  async importEntries(mode: ImportMode, entries: ExportedEntry[]): Promise<number> {
    if (mode === 'replace') {
      await this.db.batch([
        this.db.prepare('DELETE FROM entry_tags'),
        this.db.prepare('DELETE FROM entries'),
        this.db.prepare('DELETE FROM tags'),
      ]);
    }
    let imported = 0;
    for (const entry of entries) {
      // replace は元の id を維持し、merge は新規 id で追加する。
      const keepId = mode === 'replace' && entry.id !== undefined;
      let entryId: number;
      if (keepId) {
        await this.db
          .prepare(
            `INSERT INTO entries (id, title, body, secondary_body, memo, variant, favorite, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            entry.id,
            entry.title,
            entry.body,
            entry.secondary_body,
            entry.memo,
            entry.variant,
            entry.favorite ? 1 : 0,
            entry.created_at,
            entry.updated_at,
          )
          .run();
        entryId = entry.id as number;
      } else {
        const result = await this.db
          .prepare(
            `INSERT INTO entries (title, body, secondary_body, memo, variant, favorite, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            entry.title,
            entry.body,
            entry.secondary_body,
            entry.memo,
            entry.variant,
            entry.favorite ? 1 : 0,
            entry.created_at,
            entry.updated_at,
          )
          .run();
        entryId = Number(result.meta.last_row_id);
      }
      if (entry.tags.length > 0) {
        await this.replaceTags(entryId, entry.tags, false);
      }
      imported++;
    }
    return imported;
  }

  private async replaceTags(entryId: number, tags: string[], cleanup = true): Promise<void> {
    const statements: D1PreparedStatement[] = [
      this.db.prepare('DELETE FROM entry_tags WHERE entry_id = ?').bind(entryId),
    ];
    for (const name of tags) {
      statements.push(this.db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').bind(name));
    }
    for (const name of tags) {
      statements.push(
        this.db
          .prepare('INSERT OR IGNORE INTO entry_tags (entry_id, tag_id) SELECT ?, id FROM tags WHERE name = ?')
          .bind(entryId, name),
      );
    }
    if (cleanup) {
      // どのエントリからも参照されなくなったタグを削除する。
      statements.push(this.db.prepare('DELETE FROM tags WHERE id NOT IN (SELECT DISTINCT tag_id FROM entry_tags)'));
    }
    await this.db.batch(statements);
  }

  private async attachTags(rows: EntryRow[]): Promise<Entry[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const placeholders = ids.map(() => '?').join(', ');
    const tagRows = await this.db
      .prepare(
        `SELECT et.entry_id AS entry_id, t.name AS name
         FROM entry_tags et
         JOIN tags t ON t.id = et.tag_id
         WHERE et.entry_id IN (${placeholders})
         ORDER BY t.name ASC`,
      )
      .bind(...ids)
      .all<{ entry_id: number; name: string }>();
    const tagMap = new Map<number, string[]>();
    for (const tagRow of tagRows.results) {
      const list = tagMap.get(tagRow.entry_id) ?? [];
      list.push(tagRow.name);
      tagMap.set(tagRow.entry_id, list);
    }
    return rows.map((row) => rowToEntry(row, tagMap.get(row.id) ?? []));
  }
}

function buildFilters(params: ListParams): { where: string; bindings: unknown[] } {
  const conditions: string[] = [];
  const bindings: unknown[] = [];

  const q = params.q?.trim() ?? '';
  if (q !== '') {
    // trigram トークナイザは3文字以上でないとマッチしないため、
    // 3文字以上のトークンは FTS、2文字以下のトークンは LIKE で検索する。
    const tokens = q.split(/\s+/).filter((token) => token !== '');
    const ftsTokens = tokens.filter((token) => [...token].length >= 3);
    const likeTokens = tokens.filter((token) => [...token].length < 3);
    if (ftsTokens.length > 0) {
      const match = ftsTokens.map((token) => `"${token.replaceAll('"', '""')}"`).join(' AND ');
      conditions.push('e.id IN (SELECT rowid FROM entries_fts WHERE entries_fts MATCH ?)');
      bindings.push(match);
    }
    for (const token of likeTokens) {
      const like = `%${escapeLike(token)}%`;
      conditions.push(
        "(e.title LIKE ? ESCAPE '\\' OR e.body LIKE ? ESCAPE '\\' OR e.secondary_body LIKE ? ESCAPE '\\' OR e.memo LIKE ? ESCAPE '\\')",
      );
      bindings.push(like, like, like, like);
    }
  }

  const tags = (params.tags ?? []).map((tag) => tag.trim()).filter((tag) => tag !== '');
  if (tags.length > 0) {
    const placeholders = tags.map(() => '?').join(', ');
    conditions.push(
      `e.id IN (
        SELECT et.entry_id FROM entry_tags et
        JOIN tags t ON t.id = et.tag_id
        WHERE t.name IN (${placeholders})
        GROUP BY et.entry_id
        HAVING COUNT(DISTINCT t.id) = ?
      )`,
    );
    bindings.push(...tags, tags.length);
  }

  if (params.favorite) {
    conditions.push('e.favorite = 1');
  }

  return {
    where: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    bindings,
  };
}

interface SnippetRow {
  id: number;
  name: string;
  body: string;
  secondary_body: string | null;
  memo: string | null;
  kind: string | null;
  favorite: number;
  created_at: string;
  updated_at: string;
}

function rowToSnippet(row: SnippetRow): Snippet {
  return {
    id: row.id,
    name: row.name,
    body: row.body,
    secondary_body: row.secondary_body,
    memo: row.memo,
    kind: row.kind,
    favorite: row.favorite === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// SnippetRepository の D1 実装。共通パーツのデータアクセスはこのクラス経由で行う。
export class D1SnippetRepository implements SnippetRepository {
  constructor(private readonly db: D1Database) {}

  async list(params: SnippetListParams): Promise<SnippetListResult> {
    const limit = Math.min(Math.max(params.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const offset = Math.max(params.offset ?? 0, 0);
    const { where, bindings } = buildSnippetFilters(params);

    const countRow = await this.db
      .prepare(`SELECT COUNT(*) AS c FROM snippets s ${where}`)
      .bind(...bindings)
      .first<{ c: number }>();
    const rows = await this.db
      .prepare(`SELECT s.* FROM snippets s ${where} ORDER BY s.updated_at DESC, s.id DESC LIMIT ? OFFSET ?`)
      .bind(...bindings, limit, offset)
      .all<SnippetRow>();

    return { items: rows.results.map(rowToSnippet), total: countRow?.c ?? 0, limit, offset };
  }

  async search(query: string, params: SnippetListParams = {}): Promise<SnippetListResult> {
    return this.list({ ...params, q: query });
  }

  async get(id: number): Promise<Snippet | null> {
    const row = await this.db.prepare('SELECT * FROM snippets WHERE id = ?').bind(id).first<SnippetRow>();
    return row ? rowToSnippet(row) : null;
  }

  async save(input: SnippetInput, id?: number): Promise<Snippet> {
    const now = new Date().toISOString();
    let snippetId: number;
    if (id === undefined) {
      const result = await this.db
        .prepare(
          `INSERT INTO snippets (name, body, secondary_body, memo, kind, favorite, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          input.name,
          input.body,
          input.secondary_body ?? null,
          input.memo ?? null,
          input.kind ?? null,
          input.favorite ? 1 : 0,
          now,
          now,
        )
        .run();
      snippetId = Number(result.meta.last_row_id);
    } else {
      const result = await this.db
        .prepare(
          `UPDATE snippets SET name = ?, body = ?, secondary_body = ?, memo = ?, kind = ?, favorite = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(
          input.name,
          input.body,
          input.secondary_body ?? null,
          input.memo ?? null,
          input.kind ?? null,
          input.favorite ? 1 : 0,
          now,
          id,
        )
        .run();
      if ((result.meta.changes ?? 0) === 0) throw new NotFoundError();
      snippetId = id;
    }
    const saved = await this.get(snippetId);
    if (!saved) throw new Error('保存したパーツの取得に失敗しました');
    return saved;
  }

  async delete(id: number): Promise<void> {
    const result = await this.db.prepare('DELETE FROM snippets WHERE id = ?').bind(id).run();
    if ((result.meta.changes ?? 0) === 0) throw new NotFoundError();
  }

  async listKinds(): Promise<KindWithCount[]> {
    const rows = await this.db
      .prepare(
        `SELECT kind, COUNT(*) AS count
         FROM snippets
         WHERE kind IS NOT NULL AND kind != ''
         GROUP BY kind
         ORDER BY count DESC, kind ASC`,
      )
      .all<KindWithCount>();
    return rows.results;
  }

  async exportSnippets(): Promise<Snippet[]> {
    const rows = await this.db.prepare('SELECT * FROM snippets ORDER BY id ASC').all<SnippetRow>();
    return rows.results.map(rowToSnippet);
  }

  async importSnippets(mode: ImportMode, snippets: ExportedSnippet[]): Promise<number> {
    if (mode === 'replace') {
      await this.db.prepare('DELETE FROM snippets').run();
    }
    let imported = 0;
    for (const snippet of snippets) {
      // replace は元の id を維持し、merge は新規 id で追加する（entries と同じ方針）。
      const keepId = mode === 'replace' && snippet.id !== undefined;
      if (keepId) {
        await this.db
          .prepare(
            `INSERT INTO snippets (id, name, body, secondary_body, memo, kind, favorite, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            snippet.id,
            snippet.name,
            snippet.body,
            snippet.secondary_body,
            snippet.memo,
            snippet.kind,
            snippet.favorite ? 1 : 0,
            snippet.created_at,
            snippet.updated_at,
          )
          .run();
      } else {
        await this.db
          .prepare(
            `INSERT INTO snippets (name, body, secondary_body, memo, kind, favorite, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            snippet.name,
            snippet.body,
            snippet.secondary_body,
            snippet.memo,
            snippet.kind,
            snippet.favorite ? 1 : 0,
            snippet.created_at,
            snippet.updated_at,
          )
          .run();
      }
      imported++;
    }
    return imported;
  }
}

function buildSnippetFilters(params: SnippetListParams): { where: string; bindings: unknown[] } {
  const conditions: string[] = [];
  const bindings: unknown[] = [];

  const q = params.q?.trim() ?? '';
  if (q !== '') {
    // entries と同じ方針: 3文字以上のトークンは FTS、2文字以下は LIKE で検索する。
    const tokens = q.split(/\s+/).filter((token) => token !== '');
    const ftsTokens = tokens.filter((token) => [...token].length >= 3);
    const likeTokens = tokens.filter((token) => [...token].length < 3);
    if (ftsTokens.length > 0) {
      const match = ftsTokens.map((token) => `"${token.replaceAll('"', '""')}"`).join(' AND ');
      conditions.push('s.id IN (SELECT rowid FROM snippets_fts WHERE snippets_fts MATCH ?)');
      bindings.push(match);
    }
    for (const token of likeTokens) {
      const like = `%${escapeLike(token)}%`;
      conditions.push(
        "(s.name LIKE ? ESCAPE '\\' OR s.body LIKE ? ESCAPE '\\' OR s.secondary_body LIKE ? ESCAPE '\\' OR s.memo LIKE ? ESCAPE '\\')",
      );
      bindings.push(like, like, like, like);
    }
  }

  const kind = params.kind?.trim() ?? '';
  if (kind !== '') {
    conditions.push('s.kind = ?');
    bindings.push(kind);
  }

  if (params.favorite) {
    conditions.push('s.favorite = 1');
  }

  return {
    where: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    bindings,
  };
}
