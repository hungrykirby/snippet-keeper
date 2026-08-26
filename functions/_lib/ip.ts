// IP許可リストの判定。ALLOWED_IPS（カンマ区切りのIPまたはCIDR、IPv4/IPv6両対応）
// に一致するかを調べる。

interface ParsedIp {
  value: bigint;
  bits: number;
}

export function isIpAllowed(ip: string, allowList: string): boolean {
  const parsedIp = parseIp(ip);
  if (parsedIp === null) return false;
  for (const rawEntry of allowList.split(',')) {
    const entry = rawEntry.trim();
    if (entry === '') continue;
    const slashIndex = entry.indexOf('/');
    const network = parseIp(slashIndex >= 0 ? entry.slice(0, slashIndex) : entry);
    if (network === null || network.bits !== parsedIp.bits) continue;
    let prefix = network.bits;
    if (slashIndex >= 0) {
      const prefixText = entry.slice(slashIndex + 1);
      if (!/^\d{1,3}$/.test(prefixText)) continue;
      prefix = Number(prefixText);
      if (prefix < 0 || prefix > network.bits) continue;
    }
    const shift = BigInt(network.bits - prefix);
    if (parsedIp.value >> shift === network.value >> shift) return true;
  }
  return false;
}

function parseIp(text: string): ParsedIp | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  return trimmed.includes(':') ? parseIpv6(trimmed) : parseIpv4(trimmed);
}

function parseIpv4(text: string): ParsedIp | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const num = Number(part);
    if (num > 255) return null;
    value = (value << 8n) | BigInt(num);
  }
  return { value, bits: 32 };
}

function parseIpv6(text: string): ParsedIp | null {
  let body = text;
  // 末尾がIPv4表記（例: ::ffff:203.0.113.5）の場合は16bitグループ2つへ変換する。
  const lastColon = body.lastIndexOf(':');
  const tail = body.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4 = parseIpv4(tail);
    if (v4 === null) return null;
    const high = (v4.value >> 16n).toString(16);
    const low = (v4.value & 0xffffn).toString(16);
    body = `${body.slice(0, lastColon + 1)}${high}:${low}`;
  }
  // '::' は1回だけ許可し、省略された0グループを展開する。
  const doubleColonIndex = body.indexOf('::');
  if (doubleColonIndex !== body.lastIndexOf('::')) return null;
  let groups: string[];
  if (doubleColonIndex >= 0) {
    const head = body.slice(0, doubleColonIndex).split(':').filter((group) => group !== '');
    const rest = body.slice(doubleColonIndex + 2).split(':').filter((group) => group !== '');
    const fill = 8 - head.length - rest.length;
    if (fill < 1) return null;
    groups = [...head, ...Array<string>(fill).fill('0'), ...rest];
  } else {
    groups = body.split(':');
  }
  if (groups.length !== 8) return null;
  let value = 0n;
  for (const group of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    value = (value << 16n) | BigInt(parseInt(group, 16));
  }
  // IPv4射影アドレス（::ffff:x.x.x.x）はIPv4として比較する。
  if (value >> 32n === 0xffffn) return { value: value & 0xffffffffn, bits: 32 };
  return { value, bits: 128 };
}
