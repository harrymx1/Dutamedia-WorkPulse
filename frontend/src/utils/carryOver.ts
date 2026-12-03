export function isRecurringCarryOver(daysCount?: number | null): boolean {
  return Number(daysCount ?? 0) >= 2;
}

export function formatCarryOverBadgeLabel(daysCount?: number | null): string {
  const days = Number(daysCount ?? 0);
  if (days >= 2) {
    return `Carry-Over Berulang · Hari ke-${days}`;
  }
  if (days === 1) {
    return 'Carry-Over · Hari ke-1';
  }
  return '';
}

export function formatCarryOverReminder(daysCount?: number | null): string {
  const days = Number(daysCount ?? 0);
  if (days < 2) return '';
  return `Tugas ini sudah tertunda ${days} hari berturut-turut — jika ada hambatan, segera lapor Blocker agar cepat dibantu.`;
}
