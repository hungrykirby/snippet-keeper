// 共有パスワードの SHA-256 ハッシュを生成する。
// 使い方: npm run hash-password -- "your-password"
import { createHash } from 'node:crypto';

const password = process.argv[2];
if (password === undefined || password === '') {
  console.error('使い方: npm run hash-password -- "your-password"');
  process.exit(1);
}
console.log(createHash('sha256').update(password, 'utf8').digest('hex'));
