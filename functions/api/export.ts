import type { Env } from '../_lib/env';
import type { ExportData } from '../../shared/types';
import { D1EntryRepository, D1SnippetRepository } from '../_lib/repository';
import { json } from '../_lib/http';

// GET /api/export 全データ（エントリ + パーツ）をJSONで出力
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const entryRepository = new D1EntryRepository(env.DB);
  const snippetRepository = new D1SnippetRepository(env.DB);
  const [entries, snippets] = await Promise.all([
    entryRepository.exportEntries(),
    snippetRepository.exportSnippets(),
  ]);
  const data: ExportData = {
    version: 2,
    exported_at: new Date().toISOString(),
    entries,
    snippets,
  };
  return json(data, 200, {
    'Content-Disposition': 'attachment; filename="snippet-keeper-export.json"',
  });
};
