import * as dns from 'dns';
import * as net from 'net';

export interface AiUrlValidationOptions {
  nodeEnv?: string;
  allowedPrivateHosts?: string[];
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

export type AiUrlValidationResult =
  | { ok: true; normalizedUrl: string; hostname: string }
  | { ok: false; reason: string };

const BLOCKED_EXACT_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

function parseAllowedPrivateHosts(explicit?: string[]): Set<string> {
  const source =
    explicit !== undefined
      ? explicit
      : String(process.env.AI_ALLOWED_PRIVATE_HOSTS || '')
          .split(',')
          .map((h) => h.trim())
          .filter(Boolean);
  return new Set(source.map((h) => h.toLowerCase()));
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  // 0.0.0.0/8 (this network), 10.0.0.0/8 (private), 127.0.0.0/8 (loopback)
  if (a === 0 || a === 10 || a === 127) return true;
  // 100.64.0.0/10 (Carrier-Grade NAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 169.254.0.0/16 (link-local & cloud metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16 (private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking), 224.0.0.0+ (multicast & reserved)
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const cleaned = String(rawIp || '')
    .trim()
    .replace(/^\[|\]$/g, '')
    .toLowerCase();
  if (!cleaned) return true;

  const ipVersion = net.isIP(cleaned);
  if (ipVersion === 4) {
    return isPrivateIpv4(cleaned);
  }
  if (ipVersion === 6) {
    if (cleaned === '::1' || cleaned === '::') return true;
    // IPv4-mapped IPv6 address (::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (cleaned.startsWith('::ffff:')) {
      const mapped = cleaned.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isPrivateIpv4(mapped);
      }
      // Hex form ::ffff:7f00:0001
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isPrivateIpv4(ipv4);
        }
      }
      return true;
    }
    // Unique local (fc00::/7 => fc.. or fd..), Link-local (fe80::/10 => fe8..feb), Multicast (ff..)
    if (
      cleaned.startsWith('fc') ||
      cleaned.startsWith('fd') ||
      /^fe[89ab]/i.test(cleaned) ||
      cleaned.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export async function validateAiEndpointUrl(
  rawUrl: string,
  options?: AiUrlValidationOptions,
): Promise<AiUrlValidationResult> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, reason: 'Alamat URL layanan AI wajib diisi.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Format alamat URL layanan AI tidak valid.' };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      reason: 'Alamat URL layanan AI tidak boleh mencantumkan nama pengguna atau kata sandi.',
    };
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname) {
    return { ok: false, reason: 'Nama host pada alamat URL layanan AI tidak valid.' };
  }

  const allowedPrivate = parseAllowedPrivateHosts(options?.allowedPrivateHosts);
  const isExplicitlyAllowedPrivate = allowedPrivate.has(hostname);
  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV ?? 'development';

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      reason: 'Alamat URL layanan AI hanya mendukung protokol https://.',
    };
  }

  if (nodeEnv === 'production' && parsed.protocol !== 'https:' && !isExplicitlyAllowedPrivate) {
    return {
      ok: false,
      reason: 'Di server produksi, alamat URL layanan AI wajib menggunakan protokol aman https://.',
    };
  }

  if (!isExplicitlyAllowedPrivate) {
    if (
      BLOCKED_EXACT_HOSTNAMES.has(hostname) ||
      BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
    ) {
      return {
        ok: false,
        reason:
          'Alamat host lokal/internal diblokir demi keamanan server. Daftarkan host secara eksplisit di AI_ALLOWED_PRIVATE_HOSTS jika memakai server AI internal.',
      };
    }

    if (net.isIP(hostname) !== 0) {
      if (isPrivateOrReservedIp(hostname)) {
        return {
          ok: false,
          reason:
            'Alamat IP lokal/privat diblokir demi keamanan server. Gunakan alamat HTTPS publik resmi penyedia AI.',
        };
      }
    } else {
      const lookupFn =
        options?.dnsLookup ||
        ((host: string) => dns.promises.lookup(host, { all: true, verbatim: true }));
      let resolved: Array<{ address: string; family: number }>;
      try {
        resolved = await lookupFn(hostname);
      } catch {
        return {
          ok: false,
          reason: `Nama host "${hostname}" tidak dapat ditemukan di DNS. Periksa kembali alamat URL layanan AI.`,
        };
      }

      if (!Array.isArray(resolved) || resolved.length === 0) {
        return {
          ok: false,
          reason: `Nama host "${hostname}" tidak menghasilkan alamat IP yang sah.`,
        };
      }

      for (const entry of resolved) {
        if (isPrivateOrReservedIp(entry.address)) {
          return {
            ok: false,
            reason:
              'Alamat tujuan mengarah ke jaringan privat/internal dan diblokir demi keamanan server.',
          };
        }
      }
    }
  }

  const normalizedUrl = parsed.toString().replace(/\/+$/, '');
  return { ok: true, normalizedUrl, hostname };
}
