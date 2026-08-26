export interface Env {
  DB: D1Database;
  // 共有パスワードの PBKDF2 ハッシュ（scripts/hash-password.mjs で生成）。
  // Cloudflare の Secret に保持する。
  APP_PASSWORD_HASH: string;
  // セッショントークンの HMAC 署名用シークレット。
  SESSION_SECRET: string;
  // 任意。設定すると /api/* をこのIP許可リスト（カンマ区切りのIPまたはCIDR）
  // からのアクセスのみに制限する。未設定なら制限なし。
  ALLOWED_IPS?: string;
}
