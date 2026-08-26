// 共有パスワードの PBKDF2-SHA256 ハッシュを生成する。
// 出力形式: pbkdf2$<反復回数>$<salt16進>$<ハッシュ16進>
// 使い方: npm run hash-password -- "your-password"
import { pbkdf2Sync, randomBytes } from 'node:crypto';

const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32; // SHA-256 の出力長

const password = process.argv[2];
if (password === undefined || password === '') {
  console.error('使い方: npm run hash-password -- "your-password"');
  process.exit(1);
}

const salt = randomBytes(SALT_BYTES);
const hash = pbkdf2Sync(password, salt, ITERATIONS, KEY_BYTES, 'sha256');
console.log(`pbkdf2$${ITERATIONS}$${salt.toString('hex')}$${hash.toString('hex')}`);
