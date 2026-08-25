import type { Env } from '../_lib/env';
import { D1EntryRepository } from '../_lib/repository';
import { json } from '../_lib/http';

// GET /api/export 全データをJSONで出力
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const repository = new D1EntryRepository(env.DB);
  const data = await repository.exportAll();
  return json(data, 200, {
    'Content-Disposition': 'attachment; filename="snippet-keeper-export.json"',
  });
};
