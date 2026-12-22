export interface BlockerOptionLike {
  id: string;
  code: string;
  description: string;
  severity: string;
  status?: string;
  projectCodeReference?: string | null;
  raisedByUserId?: string | null;
  assignedOwnerId?: string | null;
  isReporter?: boolean;
  isAssignedOwner?: boolean;
}

export function formatBlockerShortTitle(description?: string | null, maxLen = 75): string {
  const clean = (description || '').trim();
  if (!clean) return 'Tanpa judul';
  const bracketMatch = clean.match(/^\[([^\]]+)\]/);
  const title = bracketMatch ? bracketMatch[1].trim() : clean;
  return title.length > maxLen ? `${title.slice(0, maxLen - 3)}...` : title;
}

export function isSelfReportedBlocker(
  blk: BlockerOptionLike,
  currentUserId?: string | null,
): boolean {
  if (blk.isReporter === true) return true;
  if (!currentUserId) return false;
  if (blk.raisedByUserId && blk.raisedByUserId === currentUserId) {
    return blk.assignedOwnerId !== currentUserId;
  }
  return false;
}

export function isAssignedToCurrentUser(
  blk: BlockerOptionLike,
  currentUserId?: string | null,
): boolean {
  if (blk.isAssignedOwner === true) return true;
  if (!currentUserId) return false;
  return Boolean(blk.assignedOwnerId && blk.assignedOwnerId === currentUserId);
}

/**
 * Menyaring & mengurutkan pilihan untuk kolom ATAS "Blocker yang Dikerjakan":
 * - Menyembunyikan tiket yang dilaporkan sendiri oleh pengguna (kecuali ia juga PIC).
 * - Menempatkan tiket dengan peran "PIC Anda" paling atas.
 */
export function filterAndSortResolvingBlockers<T extends BlockerOptionLike>(
  blockers: T[],
  currentUserId?: string | null,
): T[] {
  const filtered = (blockers || []).filter(
    (b) => !isSelfReportedBlocker(b, currentUserId),
  );
  return [...filtered].sort((a, b) => {
    const aPic = isAssignedToCurrentUser(a, currentUserId) ? 0 : 1;
    const bPic = isAssignedToCurrentUser(b, currentUserId) ? 0 : 1;
    return aPic - bPic;
  });
}

export function formatResolvingBlockerOptionLabel(
  blk: BlockerOptionLike,
  currentUserId?: string | null,
): string {
  const shortTitle = formatBlockerShortTitle(blk.description);
  const hasOwnershipInfo =
    blk.isAssignedOwner !== undefined ||
    blk.assignedOwnerId !== undefined ||
    blk.isReporter !== undefined ||
    blk.raisedByUserId !== undefined;

  if (hasOwnershipInfo) {
    const roleTag = isAssignedToCurrentUser(blk, currentUserId)
      ? 'PIC Anda'
      : 'Bantu Penanganan';
    return `[${roleTag} · ${blk.code} · ${blk.severity}] ${shortTitle}`;
  }
  return `[${blk.code} · ${blk.severity}] ${shortTitle}`;
}

/**
 * Mengurutkan pilihan untuk kolom BAWAH "Tiket Blocker Penyebab Hambatan":
 * - Seluruh tiket aktif ditampilkan.
 * - Tiket yang dilaporkan sendiri ditaruh paling atas dengan awalan "Tiket Saya".
 */
export function sortHinderingBlockers<T extends BlockerOptionLike>(
  blockers: T[],
  currentUserId?: string | null,
): T[] {
  return [...(blockers || [])].sort((a, b) => {
    const aSelf = isSelfReportedBlocker(a, currentUserId) ? 0 : 1;
    const bSelf = isSelfReportedBlocker(b, currentUserId) ? 0 : 1;
    return aSelf - bSelf;
  });
}

export function formatHinderingBlockerOptionLabel(
  blk: BlockerOptionLike,
  currentUserId?: string | null,
): string {
  const shortTitle = formatBlockerShortTitle(blk.description);
  if (isSelfReportedBlocker(blk, currentUserId)) {
    return `[Tiket Saya · ${blk.code} · ${blk.severity}] ${shortTitle}`;
  }
  return `[${blk.code} · ${blk.severity}] ${shortTitle}`;
}
