import type { Env } from '../_lib/env';
import { SESSION_COOKIE, getCookieValue, verifySessionToken } from '../_lib/auth';
import { errorJson } from '../_lib/http';
import { isIpAllowed } from '../_lib/ip';

// /api/* 全体のIP制限・認証チェックとレスポンス共通ヘッダの付与。
export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const isPublicPath = url.pathname === '/api/login';

  // ALLOWED_IPS が設定されている場合は /api/login を含む全APIをIP制限する。
  const allowedIps = context.env.ALLOWED_IPS?.trim();
  if (allowedIps !== undefined && allowedIps !== '') {
    const clientIp = context.request.headers.get('CF-Connecting-IP');
    if (clientIp === null || !isIpAllowed(clientIp, allowedIps)) {
      const response = errorJson(403, 'アクセスが許可されていません');
      response.headers.set('X-Robots-Tag', 'noindex');
      return response;
    }
  }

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
