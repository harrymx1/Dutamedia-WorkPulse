import { describe, it, expect } from 'vitest';
import { OperatingHoursCalculator } from './operating-hours.calculator';

describe('OperatingHoursCalculator (Gelombang 3 — Mode Jam Kerja vs Darurat 24/7)', () => {
  const calculator = new OperatingHoursCalculator();
  const defaultPolicy = calculator.normalizePolicy({
    operatingHoursStart: '09:00',
    operatingHoursEnd: '17:00',
    operatingDays: [1, 2, 3, 4, 5],
  });

  it('menghitung Mode Jam Kerja Jumat 16:30 WIB + 4 jam -> melompati akhir pekan menjadi Senin 12:30 WIB', () => {
    // Jumat 27 Nov 2026 pukul 16:30 WIB = 09:30 UTC
    const fridayAfternoon = new Date('2026-11-27T09:30:00.000Z');
    const target = calculator.calculateTargetTime(
      fridayAfternoon,
      240, // 4 jam
      'BUSINESS_HOURS',
      new Set(),
      defaultPolicy,
    );

    // 30 menit di Jumat + 3 jam 30 menit di Senin (09:00 -> 12:30 WIB = 05:30 UTC)
    expect(target.toISOString()).toBe('2026-11-30T05:30:00.000Z');
  });

  it('melompati hari libur nasional (CompanyHoliday) saat Mode Jam Kerja aktif', () => {
    const fridayAfternoon = new Date('2026-11-27T09:30:00.000Z');
    const holidays = new Set(['2026-11-30']); // Senin tanggal merah
    const target = calculator.calculateTargetTime(
      fridayAfternoon,
      240,
      'BUSINESS_HOURS',
      holidays,
      defaultPolicy,
    );

    // Senin dilompati -> lanjut Selasa 1 Des 2026 12:30 WIB = 05:30 UTC
    expect(target.toISOString()).toBe('2026-12-01T05:30:00.000Z');
  });

  it('menghitung Mode Darurat 24/7 Jumat 16:30 WIB + 2 jam tetap tembus pukul 18:30 WIB non-stop', () => {
    const fridayAfternoon = new Date('2026-11-27T09:30:00.000Z');
    const target = calculator.calculateTargetTime(
      fridayAfternoon,
      120, // 2 jam CRITICAL
      'EMERGENCY_24_7',
      new Set(['2026-11-30']),
      defaultPolicy,
    );

    // Tetap Jumat 18:30 WIB = 11:30 UTC
    expect(target.toISOString()).toBe('2026-11-27T11:30:00.000Z');
  });

  it('memulai hitungan tiket Sabtu pagi pada Senin 09:00 WIB & waktu aktif Minggu = 0 detik', () => {
    // Sabtu 28 Nov 2026 pukul 10:00 WIB = 03:00 UTC
    const saturdayMorning = new Date('2026-11-28T03:00:00.000Z');
    // Minggu 29 Nov 2026 pukul 20:00 WIB = 13:00 UTC
    const sundayNight = new Date('2026-11-29T13:00:00.000Z');

    expect(
      calculator.isWithinOperatingHours(saturdayMorning, new Set(), defaultPolicy),
    ).toBe(false);
    expect(
      calculator.getNextOperatingWindowStart(saturdayMorning, new Set(), defaultPolicy).toISOString(),
    ).toBe('2026-11-30T02:00:00.000Z'); // Senin 09:00 WIB

    const elapsedOnSunday = calculator.calculateActiveElapsedSeconds(
      saturdayMorning,
      sundayNight,
      'BUSINESS_HOURS',
      [],
      new Set(),
      defaultPolicy,
    );
    expect(elapsedOnSunday).toBe(0);
  });

  it('menghitung LOW 24 jam kerja (3 hari kerja) melintasi akhir pekan & 1 hari libur', () => {
    // Kamis 26 Nov 2026 pukul 09:00 WIB = 02:00 UTC
    const thursdayMorning = new Date('2026-11-26T02:00:00.000Z');
    const holidays = new Set(['2026-11-27']); // Jumat libur
    const target = calculator.calculateTargetTime(
      thursdayMorning,
      1440, // 24 jam kerja = 3 hari x 8 jam
      'BUSINESS_HOURS',
      holidays,
      defaultPolicy,
    );

    // Hari 1: Kamis (8j), Jumat libur, Sab/Min tutup, Hari 2: Senin (8j), Hari 3: Selasa selesai 17:00 WIB = 10:00 UTC
    expect(target.toISOString()).toBe('2026-12-01T10:00:00.000Z');
  });

  it('tidak pernah memotong ganda saat jeda manual tumpang tindih dengan malam hari & akhir pekan', () => {
    // Tiket dibuat Jumat 16:30 WIB (09:30 UTC), dijeda Jumat 16:45 WIB (09:45 UTC) sampai Senin 09:15 WIB (02:15 UTC), lalu dicek Senin 09:30 WIB (02:30 UTC)
    const raisedAt = new Date('2026-11-27T09:30:00.000Z');
    const pausedAt = new Date('2026-11-27T09:45:00.000Z');
    const resumedAt = new Date('2026-11-30T02:15:00.000Z');
    const nowMon = new Date('2026-11-30T02:30:00.000Z');

    const activeSecs = calculator.calculateActiveElapsedSeconds(
      raisedAt,
      nowMon,
      'BUSINESS_HOURS',
      [{ pausedAt, resumedAt }],
      new Set(),
      defaultPolicy,
    );

    // 15 menit aktif Jumat + 15 menit aktif Senin = tepat 30 menit (1800 detik)
    expect(activeSecs).toBe(1800);
  });

  it('menghitung waktu aktif penuh untuk Mode Darurat 24/7 termasuk akhir pekan dan hanya memotong durasi jeda nyata', () => {
    const raisedAt = new Date('2026-11-27T09:30:00.000Z'); // Jumat 16:30 WIB
    const nowTwoHoursLater = new Date('2026-11-27T11:30:00.000Z'); // Jumat 18:30 WIB
    const activeSecs = calculator.calculateActiveElapsedSeconds(
      raisedAt,
      nowTwoHoursLater,
      'EMERGENCY_24_7',
      [
        {
          pausedAt: new Date('2026-11-27T10:00:00.000Z'),
          resumedAt: new Date('2026-11-27T10:30:00.000Z'),
        },
      ],
      new Set(),
      defaultPolicy,
    );

    expect(activeSecs).toBe(5400); // 1.5 jam
  });
});
