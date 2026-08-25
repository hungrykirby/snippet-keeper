export interface Env {
  DB: D1Database;
  // 共有パスワードの SHA-256 ハッシュ（16進小文字）。Cloudflare の Secret に保持する。
  APP_PASSWORD_HASH: string;
  // セッショントークンの HMAC 署名用シークレット。
  SESSION_SECRET: string;
}
