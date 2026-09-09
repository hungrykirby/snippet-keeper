import type { Env } from '../_lib/env';
import { D1EntryRepository, D1SnippetRepository } from '../_lib/repository';
import { errorJson, json, readJsonBody } from '../_lib/http';
import { ValidationError, parseImportRequest } from '../_lib/validate';

// POST /api/import { mode: 'merge' | 'replace', data: ExportData }
// version 1（entries のみ）/ version 2（entries + snippets）の両形式を受け付ける。
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await readJsonBody(request);
  try {
    const { mode, data } = parseImportRequest(body);
    const entryRepository = new D1EntryRepository(env.DB);
    const snippetRepository = new D1SnippetRepository(env.DB);
    const entries = data.entries === undefined ? 0 : await entryRepository.importEntries(mode, data.entries);
    const snippets = data.snippets === undefined ? 0 : await snippetRepository.importSnippets(mode, data.snippets);
    return json({ ok: true, imported: { entries, snippets } });
  } catch (error) {
    if (error instanceof ValidationError) return errorJson(400, error.message);
    throw error;
  }
};
