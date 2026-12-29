import * as dns from 'dns';
import * as net from 'net';
import { isPrivateOrReservedIp } from '../../ai/utils/ai-url-guard.util';

export interface OutboundHostValidationOptions {
  allowedPrivateHosts?: string[];
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

export type OutboundHostValidationResult =
  | { ok: true; normalizedHost: string }
  | { ok: false; reason: string };

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

function parseAllowedPrivateHosts(explicit?: string[]): Set<string> {
  const source =
    explicit !== undefined
      ? explicit
      : String(process.env.OUTBOUND_ALLOWED_PRIVATE_HOSTS || '')
          .split(',')
          .map((h) => h.trim())
          .filter(Boolean);
  return new Set(source.map((h) => h.toLowerCase()));
}

export async function validateOutboundSmtpHost(
  rawHost: string,
  port: number,
  options?: OutboundHostValidationOptions,
): Promise<OutboundHostValidationResult> {
  const cleaned = String(rawHost || '')
    .trim()
    .replace(/^\[|\]$/g, '')
    .toLowerCase();

  if (!cleaned) {
    return { ok: false, reason: 'Alamat host server SMTP wajib diisi.' };
  }

  if (/\s|\/|@|:/.test(cleaned) && net.isIP(cleaned) === 0) {
    return {
      ok: false,
      reason: 'Format host server SMTP tidak valid. Isi hanya nama domain (contoh: smtp.gmail.com).',
    };
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, reason: 'Port server SMTP harus berupa angka antara 1 sampai 65535.' };
  }

  if (port === 25) {
    return {
      ok: false,
      reason: 'Port SMTP 25 tidak disarankan dan umumnya diblokir. Gunakan port aman 587 (STARTTLS) atau 465 (SSL/TLS).',
    };
  }

  const allowedPrivate = parseAllowedPrivateHosts(options?.allowedPrivateHosts);
  const isAllowedPrivate = allowedPrivate.has(cleaned);

  if (!isAllowedPrivate) {
    if (BLOCKED_HOSTNAMES.has(cleaned) || BLOCKED_SUFFIXES.some((s) => cleaned.endsWith(s))) {
      return {
        ok: false,
        reason:
          'Host lokal/internal diblokir demi keamanan server. Daftarkan host secara eksplisit di OUTBOUND_ALLOWED_PRIVATE_HOSTS jika memakai server email internal kantor.',
      };
    }

    if (net.isIP(cleaned) !== 0) {
      if (isPrivateOrReservedIp(cleaned)) {
        return {
          ok: false,
          reason: 'Alamat IP privat/lokal tidak diizinkan sebagai server SMTP.',
        };
      }
      return { ok: true, normalizedHost: cleaned };
    }

    const lookupFn =
      options?.dnsLookup ||
      ((h: string) => dns.promises.lookup(h, { all: true }) as Promise<Array<{ address: string; family: number }>>);

    let resolved: Array<{ address: string; family: number }>;
    try {
      resolved = await lookupFn(cleaned);
    } catch {
      return {
        ok: false,
        reason: `Nama host SMTP "${cleaned}" tidak dapat ditemukan melalui DNS.`,
      };
    }

    if (!resolved || resolved.length === 0) {
      return {
        ok: false,
        reason: `Nama host SMTP "${cleaned}" tidak mengembalikan alamat IP yang sah.`,
      };
    }

    for (const entry of resolved) {
      if (isPrivateOrReservedIp(entry.address)) {
        return {
          ok: false,
          reason: `Host SMTP "${cleaned}" mengarah ke alamat IP lokal/privat yang diblokir demi keamanan.`,
        };
      }
    }
  }

  return { ok: true, normalizedHost: cleaned };
}
