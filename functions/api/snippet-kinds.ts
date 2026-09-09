import type { Env } from '../_lib/env';
import { D1SnippetRepository } from '../_lib/repository';
import { json } from '../_lib/http';

// GET /api/snippet-kinds 使用件数付きの分類（kind）一覧
// （/api/snippets/:id とのルート衝突を避けるため独立パスにしている）
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const repository = new D1SnippetRepository(env.DB);
  const kinds = await repository.listKinds();
  return json({ items: kinds });
};
