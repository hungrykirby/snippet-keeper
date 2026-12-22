import type {
  EntryInput,
  ExportData,
  ExportedEntry,
  ExportedSnippet,
  ImportMode,
  SnippetInput,
} from '../../shared/types';

const MAX_TEXT_LENGTH = 200_000;
const MAX_TITLE_LENGTH = 500;
const MAX_TAG_LENGTH = 100;
const MAX_TAGS_PER_ENTRY = 50;

export class ValidationError extends Error {}

function optionalText(value: unknown, field: string, maxLength = MAX_TEXT_LENGTH): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new ValidationError(`${field} は文字列で指定してください`);
  if (value.length > maxLength) throw new ValidationError(`${field} が長すぎます`);
  return value === '' ? null : value;
}

function normalizeTags(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError('tags は配列で指定してください');
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') throw new ValidationError('tags の要素は文字列で指定してください');
    const name = raw.trim();
    if (name === '') continue;
    if (name.length > MAX_TAG_LENGTH) throw new ValidationError('タグ名が長すぎます');
    if (seen.has(name)) continue;
    seen.add(name);
    tags.push(name);
  }
  if (tags.length > MAX_TAGS_PER_ENTRY) throw new ValidationError('タグの数が多すぎます');
  return tags;
}

export function parseEntryInput(body: unknown): EntryInput {
  if (typeof body !== 'object' || body === null) {
    throw new ValidationError('リクエストボディが不正です');
  }
  const record = body as Record<string, unknown>;

  if (typeof record.title !== 'string' || record.title.trim() === '') {
    throw new ValidationError('title は必須です');
  }
  if (record.title.length > MAX_TITLE_LENGTH) throw new ValidationError('title が長すぎます');
  if (typeof record.body !== 'string' || record.body === '') {
    throw new ValidationError('body は必須です');
  }
  if (record.body.length > MAX_TEXT_LENGTH) throw new ValidationError('body が長すぎます');

  return {
    title: record.title.trim(),
    body: record.body,
    secondary_body: optionalText(record.secondary_body, 'secondary_body'),
    memo: optionalText(record.memo, 'memo'),
    variant: optionalText(record.variant, 'variant', MAX_TITLE_LENGTH),
    favorite: record.favorite === true || record.favorite === 1,
    tags: normalizeTags(record.tags),
  };
}

export function parseSnippetInput(body: unknown): SnippetInput {
  if (typeof body !== 'object' || body === null) {
    throw new ValidationError('リクエストボディが不正です');
  }
  const record = body as Record<string, unknown>;

  if (typeof record.name !== 'string' || record.name.trim() === '') {
    throw new ValidationError('name は必須です');
  }
  if (record.name.length > MAX_TITLE_LENGTH) throw new ValidationError('name が長すぎます');
  if (typeof record.body !== 'string' || record.body === '') {
    throw new ValidationError('body は必須です');
  }
  if (record.body.length > MAX_TEXT_LENGTH) throw new ValidationError('body が長すぎます');

  return {
    name: record.name.trim(),
    body: record.body,
    secondary_body: optionalText(record.secondary_body, 'secondary_body'),
    memo: optionalText(record.memo, 'memo'),
    kind: optionalText(record.kind, 'kind', MAX_TAG_LENGTH),
    favorite: record.favorite === true || record.favorite === 1,
  };
}

function parseImportedId(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;
}

function parseImportedDate(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

// エクスポートJSONの取り込み。version 1（entries のみ）と version 2
// （entries + snippets）の両方を受け付ける。
export function parseImportRequest(body: unknown): { mode: ImportMode; data: ExportData } {
  if (typeof body !== 'object' || body === null) {
    throw new ValidationError('リクエストボディが不正です');
  }
  const record = body as Record<string, unknown>;
  const mode = record.mode;
  if (mode !== 'merge' && mode !== 'replace') {
    throw new ValidationError('mode は merge または replace を指定してください');
  }
  const data = record.data;
  if (typeof data !== 'object' || data === null) {
    throw new ValidationError('data が不正です');
  }
  const dataRecord = data as Record<string, unknown>;
  const hasEntries = dataRecord.entries !== undefined;
  const hasSnippets = dataRecord.snippets !== undefined;
  if (!hasEntries && !hasSnippets) {
    throw new ValidationError('data.entries も data.snippets も見つかりません');
  }
  if (hasEntries && !Array.isArray(dataRecord.entries)) {
    throw new ValidationError('data.entries は配列で指定してください');
  }
  if (hasSnippets && !Array.isArray(dataRecord.snippets)) {
    throw new ValidationError('data.snippets は配列で指定してください');
  }
  const now = new Date().toISOString();

  const entries: ExportedEntry[] = (hasEntries ? (dataRecord.entries as unknown[]) : []).map((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      throw new ValidationError(`entries[${index}] が不正です`);
    }
    const input = parseEntryInput(raw);
    const rec = raw as Record<string, unknown>;
    const createdAt = parseImportedDate(rec.created_at);
    return {
      id: parseImportedId(rec.id),
      title: input.title,
      body: input.body,
      secondary_body: input.secondary_body ?? null,
      memo: input.memo ?? null,
      variant: input.variant ?? null,
      favorite: input.favorite === true,
      created_at: createdAt ?? now,
      updated_at: parseImportedDate(rec.updated_at) ?? createdAt ?? now,
      tags: input.tags ?? [],
    };
  });

  const snippets: ExportedSnippet[] = (hasSnippets ? (dataRecord.snippets as unknown[]) : []).map((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      throw new ValidationError(`snippets[${index}] が不正です`);
    }
    const input = parseSnippetInput(raw);
    const rec = raw as Record<string, unknown>;
    const createdAt = parseImportedDate(rec.created_at);
    return {
      id: parseImportedId(rec.id),
      name: input.name,
      body: input.body,
      secondary_body: input.secondary_body ?? null,
      memo: input.memo ?? null,
      kind: input.kind ?? null,
      favorite: input.favorite === true,
      created_at: createdAt ?? now,
      updated_at: parseImportedDate(rec.updated_at) ?? createdAt ?? now,
    };
  });

  return {
    mode,
    data: {
      version: 2,
      exported_at: now,
      entries: hasEntries ? entries : undefined,
      snippets: hasSnippets ? snippets : undefined,
    },
  };
}
