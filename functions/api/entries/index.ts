import type { Env } from '../../_lib/env';
import { D1EntryRepository } from '../../_lib/repository';
import { errorJson, json, readJsonBody } from '../../_lib/http';
import { ValidationError, parseEntryInput } from '../../_lib/validate';

// GET /api/entries?q=&tag=&favorite=&limit=&offset=
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const repository = new D1EntryRepository(env.DB);
  const limitParam = Number(url.searchParams.get('limit'));
  const offsetParam = Number(url.searchParams.get('offset'));
  const favoriteParam = url.searchParams.get('favorite');
  const result = await repository.list({
    q: url.searchParams.get('q') ?? undefined,
    tags: url.searchParams.getAll('tag'),
    favorite: favoriteParam === '1' || favoriteParam === 'true',
    limit: Number.isFinite(limitParam) && limitParam > 0 ? limitParam : undefined,
    offset: Number.isFinite(offsetParam) && offsetParam > 0 ? offsetParam : undefined,
  });
  return json(result);
};

// POST /api/entries
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await readJsonBody(request);
  try {
    const input = parseEntryInput(body);
    const repository = new D1EntryRepository(env.DB);
    const entry = await repository.save(input);
    return json(entry, 201);
  } catch (error) {
    if (error instanceof ValidationError) return errorJson(400, error.message);
    throw error;
  }
};
