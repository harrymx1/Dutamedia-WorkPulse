/**
 * Mengambil daftar kategori kendala yang secara resmi dipegang oleh pengguna
 * pada tanggal aktif tertentu (DEC-017).
 */
export async function resolveOwnedBlockerCategories(
  prisma: any,
  ownerUserId: string,
  today: Date,
): Promise<string[]> {
  if (!prisma?.blockerCategoryOwner?.findMany) {
    return [];
  }
  const records = await prisma.blockerCategoryOwner.findMany({
    where: {
      ownerUserId,
      effectiveDate: { lte: today },
      OR: [{ endDate: null }, { endDate: { gte: today } }],
    },
    select: { blockerType: true },
  });
  return Array.from(new Set((records || []).map((r: any) => String(r.blockerType))));
}

/**
 * Memeriksa apakah pengguna saat ini sedang ditunjuk sebagai PIC tiket kendala aktif
 * atau menjadi target usulan pengalihan PIC yang menunggu persetujuan.
 * Dipakai agar staf biasa tetap dapat membuka Antrean Blocker untuk menindaklanjuti tiket tersebut.
 */
export async function hasActiveBlockerAssignment(
  prisma: any,
  userId: string,
): Promise<boolean> {
  if (!userId) return false;
  try {
    if (prisma?.blockerTicket?.count) {
      const assignedCount = await prisma.blockerTicket.count({
        where: {
          assignedOwnerId: userId,
          status: { not: 'CLOSED' },
        },
      });
      if (assignedCount > 0) return true;
    }
    if (prisma?.supportContribution?.count) {
      const transferCount = await prisma.supportContribution.count({
        where: {
          actionTaken: { startsWith: `[PIC_TRANSFER_REQUEST:${userId}:` },
          blocker: {
            status: { in: ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'PAUSED'] },
          },
        },
      });
      if (transferCount > 0) return true;
    }
  } catch {
    return false;
  }
  return false;
}
