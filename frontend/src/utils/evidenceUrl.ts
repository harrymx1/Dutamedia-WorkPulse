export interface WorkEvidenceItem {
  id: string;
  stage: 'BEFORE' | 'AFTER';
  evidenceType: 'FILE' | 'LINK';
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  externalUrl: string | null;
  caption?: string | null;
  createdAt?: string;
  isImage: boolean;
  isPdf: boolean;
  downloadUrl: string | null;
}

const blobUrlCache = new Map<string, string>();

export function resolveEvidenceEndpoint(downloadUrl?: string | null): string {
  if (!downloadUrl) return '';
  if (/^https?:\/\//i.test(downloadUrl)) return downloadUrl;

  const baseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
  if (/^https?:\/\//i.test(baseUrl)) {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    if (downloadUrl.startsWith('/api/') && cleanBase.endsWith('/api')) {
      return `${cleanBase}${downloadUrl.slice(4)}`;
    }
    try {
      const origin = new URL(cleanBase).origin;
      return `${origin}${downloadUrl.startsWith('/') ? '' : '/'}${downloadUrl}`;
    } catch {
      return downloadUrl;
    }
  }

  return downloadUrl;
}

export async function fetchProtectedEvidenceBlobUrl(
  downloadUrl?: string | null,
): Promise<string | null> {
  const endpoint = resolveEvidenceEndpoint(downloadUrl);
  if (!endpoint) return null;
  if (blobUrlCache.has(endpoint)) {
    return blobUrlCache.get(endpoint)!;
  }

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    blobUrlCache.set(endpoint, objectUrl);
    return objectUrl;
  } catch {
    return null;
  }
}

export async function openProtectedEvidenceFile(item: WorkEvidenceItem): Promise<void> {
  if (item.evidenceType === 'LINK' && item.externalUrl) {
    window.open(item.externalUrl, '_blank', 'noopener,noreferrer');
    return;
  }
  const objectUrl = await fetchProtectedEvidenceBlobUrl(item.downloadUrl);
  if (!objectUrl) return;
  if (item.isImage || item.isPdf) {
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = item.fileName || 'bukti-pekerjaan';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function formatEvidenceFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
