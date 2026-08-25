import type { Env } from '../_lib/env';
import { D1EntryRepository } from '../_lib/repository';
import { json } from '../_lib/http';

// GET /api/tags 使用件数付きタグ一覧
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const repository = new D1EntryRepository(env.DB);
  const tags = await repository.listTags();
  return json({ items: tags });
};
