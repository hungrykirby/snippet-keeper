import type { Env } from '../_lib/env';
import { buildClearSessionCookie } from '../_lib/auth';
import { json } from '../_lib/http';

export const onRequestPost: PagesFunction<Env> = async () => {
  return json({ ok: true }, 200, { 'Set-Cookie': buildClearSessionCookie() });
};
