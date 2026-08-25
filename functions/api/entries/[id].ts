import type { Env } from '../../_lib/env';
import { D1EntryRepository, NotFoundError } from '../../_lib/repository';
import { errorJson, json, readJsonBody } from '../../_lib/http';
import { ValidationError, parseEntryInput } from '../../_lib/validate';

function parseId(param: string | string[] | undefined): number | null {
  const raw = Array.isArray(param) ? param[0] : param;
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/entries/:id
export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  const id = parseId(params.id);
  if (id === null) return errorJson(400, 'id が不正です');
  const repository = new D1EntryRepository(env.DB);
  const entry = await repository.get(id);
  if (!entry) return errorJson(404, 'エントリが見つかりません');
  return json(entry);
};

// PUT /api/entries/:id
export const onRequestPut: PagesFunction<Env> = async ({ params, request, env }) => {
  const id = parseId(params.id);
  if (id === null) return errorJson(400, 'id が不正です');
  const body = await readJsonBody(request);
  try {
    const input = parseEntryInput(body);
    const repository = new D1EntryRepository(env.DB);
    const entry = await repository.save(input, id);
    return json(entry);
  } catch (error) {
    if (error instanceof ValidationError) return errorJson(400, error.message);
    if (error instanceof NotFoundError) return errorJson(404, 'エントリが見つかりません');
    throw error;
  }
};

// DELETE /api/entries/:id
export const onRequestDelete: PagesFunction<Env> = async ({ params, env }) => {
  const id = parseId(params.id);
  if (id === null) return errorJson(400, 'id が不正です');
  const repository = new D1EntryRepository(env.DB);
  try {
    await repository.delete(id);
  } catch (error) {
    if (error instanceof NotFoundError) return errorJson(404, 'エントリが見つかりません');
    throw error;
  }
  return json({ ok: true });
};
