// PWA用のPNGアイコンを依存パッケージなしで生成する。
// public/icons/icon.svg と同じデザイン（青地に3本のスニペット行）を描画する。
// 使い方: npm run icons
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const BACKGROUND = [0x35, 0x64, 0xb8, 0xff];
const FOREGROUND = [0xff, 0xff, 0xff, 0xff];

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, pixels) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // ビット深度
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // フィルタなし
    pixels.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(x, y, rectX, rectY, rectWidth, rectHeight, radius) {
  if (x < rectX || x >= rectX + rectWidth || y < rectY || y >= rectY + rectHeight) return false;
  const innerX = Math.min(Math.max(x, rectX + radius), rectX + rectWidth - radius);
  const innerY = Math.min(Math.max(y, rectY + radius), rectY + rectHeight - radius);
  const dx = x - innerX;
  const dy = y - innerY;
  return dx * dx + dy * dy <= radius * radius;
}

function drawIcon(size) {
  const pixels = Buffer.alloc(size * size * 4);
  // icon.svg と同じ相対座標: 背景角丸20%、行は x22% 幅56%/56%/36%、高さ9%。
  const bars = [
    { x: 0.22, y: 0.3, width: 0.56 },
    { x: 0.22, y: 0.46, width: 0.56 },
    { x: 0.22, y: 0.62, width: 0.36 },
  ];
  const barHeight = 0.09 * size;
  const barRadius = barHeight / 2;
  const bgRadius = 0.2 * size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let color = null;
      if (inRoundedRect(x, y, 0, 0, size, size, bgRadius)) {
        color = BACKGROUND;
        for (const bar of bars) {
          if (inRoundedRect(x, y, bar.x * size, bar.y * size, bar.width * size, barHeight, barRadius)) {
            color = FOREGROUND;
            break;
          }
        }
      }
      if (color !== null) {
        const offset = (y * size + x) * 4;
        pixels[offset] = color[0];
        pixels[offset + 1] = color[1];
        pixels[offset + 2] = color[2];
        pixels[offset + 3] = color[3];
      }
    }
  }
  return encodePng(size, pixels);
}

mkdirSync(OUT_DIR, { recursive: true });
const targets = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'apple-touch-icon.png', size: 180 },
];
for (const { file, size } of targets) {
  writeFileSync(join(OUT_DIR, file), drawIcon(size));
  console.log(`generated ${file} (${size}x${size})`);
}
