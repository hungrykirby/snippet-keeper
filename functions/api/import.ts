import type { Env } from '../_lib/env';
import { D1EntryRepository } from '../_lib/repository';
import { errorJson, json, readJsonBody } from '../_lib/http';
import { ValidationError, parseImportRequest } from '../_lib/validate';

// POST /api/import { mode: 'merge' | 'replace', data: ExportData }
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await readJsonBody(request);
  try {
    const { mode, data } = parseImportRequest(body);
    const repository = new D1EntryRepository(env.DB);
    const imported = await repository.importAll(mode, data);
    return json({ ok: true, imported });
  } catch (error) {
    if (error instanceof ValidationError) return errorJson(400, error.message);
    throw error;
  }
};
