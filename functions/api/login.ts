import type { Env } from '../_lib/env';
import { buildSessionCookie, createSessionToken, verifyPassword } from '../_lib/auth';
import { errorJson, json, readJsonBody } from '../_lib/http';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = await readJsonBody(request);
  const password =
    typeof body === 'object' && body !== null ? (body as Record<string, unknown>).password : undefined;
  if (typeof password !== 'string' || password === '') {
    return errorJson(400, 'password を指定してください');
  }

  const verified = await verifyPassword(password, env.APP_PASSWORD_HASH);
  if (!verified) {
    // 総当たり対策としてわずかに待つ。
    await new Promise((resolve) => setTimeout(resolve, 300));
    return errorJson(401, 'パスワードが正しくありません');
  }

  const token = await createSessionToken(env.SESSION_SECRET);
  return json({ ok: true }, 200, { 'Set-Cookie': buildSessionCookie(token) });
};
