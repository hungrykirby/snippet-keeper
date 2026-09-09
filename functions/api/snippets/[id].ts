import type { Env } from '../../_lib/env';
import { D1SnippetRepository, NotFoundError } from '../../_lib/repository';
import { errorJson, json, readJsonBody } from '../../_lib/http';
import { ValidationError, parseSnippetInput } from '../../_lib/validate';

function parseId(param: string | string[] | undefined): number | null {
  const raw = Array.isArray(param) ? param[0] : param;
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/snippets/:id
export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  const id = parseId(params.id);
  if (id === null) return errorJson(400, 'id が不正です');
  const repository = new D1SnippetRepository(env.DB);
  const snippet = await repository.get(id);
  if (!snippet) return errorJson(404, 'パーツが見つかりません');
  return json(snippet);
};

// PUT /api/snippets/:id
export const onRequestPut: PagesFunction<Env> = async ({ params, request, env }) => {
  const id = parseId(params.id);
  if (id === null) return errorJson(400, 'id が不正です');
  const body = await readJsonBody(request);
  try {
    const input = parseSnippetInput(body);
    const repository = new D1SnippetRepository(env.DB);
    const snippet = await repository.save(input, id);
    return json(snippet);
  } catch (error) {
    if (error instanceof ValidationError) return errorJson(400, error.message);
    if (error instanceof NotFoundError) return errorJson(404, 'パーツが見つかりません');
    throw error;
  }
};

// DELETE /api/snippets/:id
export const onRequestDelete: PagesFunction<Env> = async ({ params, env }) => {
  const id = parseId(params.id);
  if (id === null) return errorJson(400, 'id が不正です');
  const repository = new D1SnippetRepository(env.DB);
  try {
    await repository.delete(id);
  } catch (error) {
    if (error instanceof NotFoundError) return errorJson(404, 'パーツが見つかりません');
    throw error;
  }
  return json({ ok: true });
};
