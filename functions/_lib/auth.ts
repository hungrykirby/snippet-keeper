// 共有パスワード認証とセッション Cookie の管理。
// セッショントークンは「有効期限(秒).HMAC-SHA256署名」の形式で、
// サーバ側に状態を持たない。

export const SESSION_COOKIE = 'sk_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

const encoder = new TextEncoder();

// パスワードは PBKDF2-SHA256 でハッシュ化して比較する。
// APP_PASSWORD_HASH の形式: pbkdf2$<反復回数>$<salt16進>$<ハッシュ16進>
// （scripts/hash-password.mjs で生成する）
interface PasswordHashParts {
  iterations: number;
  saltHex: string;
  hashHex: string;
}

export function parsePasswordHash(stored: string): PasswordHashParts | null {
  const parts = stored.trim().toLowerCase().split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return null;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1_000 || iterations > 10_000_000) return null;
  if (!/^(?:[0-9a-f]{2}){8,}$/.test(parts[2])) return null;
  if (!/^[0-9a-f]{64}$/.test(parts[3])) return null;
  return { iterations, saltHex: parts[2], hashHex: parts[3] };
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parsePasswordHash(stored);
  if (parsed === null) return false;
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(parsed.saltHex), iterations: parsed.iterations },
    key,
    256,
  );
  return timingSafeEqualHex(toHex(bits), parsed.hashHex);
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return toHex(signature);
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// タイミング攻撃対策として長さに依存しない比較を行う。
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createSessionToken(secret: string, ttlSeconds = SESSION_TTL_SECONDS): Promise<string> {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const signature = await hmacHex(secret, String(expiresAt));
  return `${expiresAt}.${signature}`;
}

export async function verifySessionToken(token: string, secret: string): Promise<boolean> {
  const dotIndex = token.indexOf('.');
  if (dotIndex <= 0) return false;
  const expiresPart = token.slice(0, dotIndex);
  const signaturePart = token.slice(dotIndex + 1);
  const expiresAt = Number(expiresPart);
  if (!Number.isInteger(expiresAt)) return false;
  if (expiresAt <= Math.floor(Date.now() / 1000)) return false;
  const expected = await hmacHex(secret, expiresPart);
  return timingSafeEqualHex(signaturePart, expected);
}

export function buildSessionCookie(token: string, maxAgeSeconds = SESSION_TTL_SECONDS): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
  ].join('; ');
}

export function buildClearSessionCookie(): string {
  return [`${SESSION_COOKIE}=`, 'Path=/', 'Max-Age=0', 'HttpOnly', 'Secure', 'SameSite=Lax'].join('; ');
}

export function getCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return trimmed.slice(name.length + 1);
    }
  }
  return null;
}
