import type { EntryInput, ExportData, ExportedEntry, ImportMode } from '../../shared/types';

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
  if (typeof data !== 'object' || data === null || !Array.isArray((data as Record<string, unknown>).entries)) {
    throw new ValidationError('data.entries が見つかりません');
  }
  const rawEntries = (data as { entries: unknown[] }).entries;
  const entries: ExportedEntry[] = rawEntries.map((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      throw new ValidationError(`entries[${index}] が不正です`);
    }
    const input = parseEntryInput(raw);
    const rec = raw as Record<string, unknown>;
    const id = typeof rec.id === 'number' && Number.isInteger(rec.id) && rec.id > 0 ? rec.id : undefined;
    const createdAt = typeof rec.created_at === 'string' && rec.created_at !== '' ? rec.created_at : undefined;
    const updatedAt = typeof rec.updated_at === 'string' && rec.updated_at !== '' ? rec.updated_at : undefined;
    const now = new Date().toISOString();
    return {
      id,
      title: input.title,
      body: input.body,
      secondary_body: input.secondary_body ?? null,
      memo: input.memo ?? null,
      variant: input.variant ?? null,
      favorite: input.favorite === true,
      created_at: createdAt ?? now,
      updated_at: updatedAt ?? createdAt ?? now,
      tags: input.tags ?? [],
    };
  });
  return {
    mode,
    data: { version: 1, exported_at: new Date().toISOString(), entries },
  };
}
