import type { Env } from '../_lib/env';
import { SESSION_COOKIE, getCookieValue, verifySessionToken } from '../_lib/auth';
import { errorJson } from '../_lib/http';

// /api/* 全体の認証チェックとレスポンス共通ヘッダの付与。
export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const isPublicPath = url.pathname === '/api/login';

  if (!isPublicPath) {
    const token = getCookieValue(context.request.headers.get('Cookie'), SESSION_COOKIE);
    const authenticated = token !== null && (await verifySessionToken(token, context.env.SESSION_SECRET));
    if (!authenticated) {
      const response = errorJson(401, '認証が必要です');
      response.headers.set('X-Robots-Tag', 'noindex');
      return response;
    }
  }

  const response = await context.next();
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex');
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, { status: response.status, headers });
};
