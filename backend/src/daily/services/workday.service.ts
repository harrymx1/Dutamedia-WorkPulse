import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { LeaveStatus } from '@prisma/client';

@Injectable()
export class WorkdayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  /**
   * Menghitung hari kerja reguler sebelumnya (melompati akhir pekan, libur, cuti, dispensasi).
   */
  private async findRegularPreviousWorkday(userId: string, curDate: Date): Promise<string> {
    let scan = new Date(curDate);
    // Mundur 1 hari dari target
    scan.setDate(scan.getDate() - 1);

    // Ambil daftar libur perusahaan, cuti resmi, & dispensasi dalam 30 hari ke belakang
    const minScanDate = new Date(curDate);
    minScanDate.setDate(minScanDate.getDate() - 30);

    const [holidays, approvedLeaves, boundedExemptions] = await Promise.all([
      this.prisma.companyHoliday.findMany({
        where: {
          holidayDate: { gte: minScanDate, lte: curDate },
        },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          userId,
          status: LeaveStatus.APPROVED,
          startDate: { lte: curDate },
          endDate: { gte: minScanDate },
        },
      }),
      (this.prisma as any).boundedExemption?.findMany
        ? (this.prisma as any).boundedExemption.findMany({
            where: {
              userId,
              startDate: { lte: curDate },
              OR: [{ endDate: null }, { endDate: { gte: minScanDate } }],
            },
          })
        : Promise.resolve([]),
    ]);

    const holidayDates = new Set(
      holidays.map((h) => h.holidayDate.toISOString().split('T')[0]),
    );

    // Loop mundur maksimal 30 hari kalender
    for (let i = 0; i < 30; i++) {
      const dayOfWeek = scan.getDay(); // 0 = Minggu, 6 = Sabtu
      const dateStr = scan.toISOString().split('T')[0];

      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const isHoliday = holidayDates.has(dateStr);
      const isApprovedLeave = (approvedLeaves || []).some((l) => {
        const start = new Date(l.startDate).toISOString().split('T')[0];
        const end = new Date(l.endDate).toISOString().split('T')[0];
        return dateStr >= start && dateStr <= end;
      });
      const isExempted = (boundedExemptions || []).some((ex: any) => {
        const start = new Date(ex.startDate).toISOString().split('T')[0];
        const end = ex.endDate ? new Date(ex.endDate).toISOString().split('T')[0] : null;
        return dateStr >= start && (!end || dateStr <= end);
      });

      if (!isWeekend && !isHoliday && !isApprovedLeave && !isExempted) {
        return dateStr;
      }

      scan.setDate(scan.getDate() - 1);
    }

    // Fallback: 1 hari sebelum jika tidak ada batas ditemukan
    const fallback = new Date(curDate);
    fallback.setDate(fallback.getDate() - 1);
    return fallback.toISOString().split('T')[0];
  }

  /**
   * Menghitung hari kerja sebelumnya (previousWorkday) untuk suatu user (FR-11, DEC-013, & Fase 1.5 K-03B).
   * Melompati akhir pekan, libur nasional, cuti resmi, & dispensasi resmi,
   * NAMUN apabila pengguna memiliki rekaman kerja pada Sabtu/Minggu/Tanggal Merah di antaranya
   * yang memuat tugas berstatus CONTINUE, tanggal tersebut dikembalikan agar draf Carry-Over tidak terlewat.
   */
  async getPreviousWorkday(userId: string, fromDate?: Date): Promise<string> {
    const curDate = fromDate ? new Date(fromDate) : this.clockService.now();
    const curDateStr = curDate.toISOString().split('T')[0];
    const regularPrevDateStr = await this.findRegularPreviousWorkday(userId, curDate);

    // K-03B: Cek apakah ada rekaman kerja pada hari libur/akhir pekan di antara regularPrevDateStr dan curDateStr dengan tugas CONTINUE
    if ((this.prisma as any).dailyAccountabilityRecord?.findFirst) {
      const intermediateContinueRecord = await (
        this.prisma as any
      ).dailyAccountabilityRecord.findFirst({
        where: {
          userId,
          workDate: {
            gt: new Date(regularPrevDateStr),
            lt: new Date(curDateStr),
          },
          OR: [
            {
              commitments: {
                some: {
                  continuation: 'CONTINUE',
                },
              },
            },
            {
              additionalWorks: {
                some: {
                  continuation: 'CONTINUE',
                },
              },
            },
          ],
        },
        orderBy: { workDate: 'desc' },
        select: { workDate: true },
      });

      if (intermediateContinueRecord?.workDate) {
        return new Date(intermediateContinueRecord.workDate).toISOString().split('T')[0];
      }
    }

    return regularPrevDateStr;
  }

  /**
   * Mengembalikan seluruh tanggal sumber Carry-Over yang sah (hari kerja reguler sebelumnya +
   * hari Sabtu/Minggu/Tanggal Merah di antaranya yang memiliki komitmen CONTINUE) — K-03B.
   */
  async getCarryOverSourceDates(userId: string, fromDate?: Date): Promise<string[]> {
    const curDate = fromDate ? new Date(fromDate) : this.clockService.now();
    const curDateStr = curDate.toISOString().split('T')[0];
    const regularPrevDateStr = await this.findRegularPreviousWorkday(userId, curDate);
    const dates = new Set<string>([regularPrevDateStr]);

    if ((this.prisma as any).dailyAccountabilityRecord?.findMany) {
      const intermediateRecords = await (
        this.prisma as any
      ).dailyAccountabilityRecord.findMany({
        where: {
          userId,
          workDate: {
            gt: new Date(regularPrevDateStr),
            lt: new Date(curDateStr),
          },
          OR: [
            {
              commitments: {
                some: {
                  continuation: 'CONTINUE',
                },
              },
            },
            {
              additionalWorks: {
                some: {
                  continuation: 'CONTINUE',
                },
              },
            },
          ],
        },
        orderBy: { workDate: 'desc' },
        select: { workDate: true },
      });

      for (const r of intermediateRecords || []) {
        if (r?.workDate) {
          dates.add(new Date(r.workDate).toISOString().split('T')[0]);
        }
      }
    }

    // Urutkan terbaru ke terlama agar tugas yang sudah dilanjutkan di Sabtu diprioritaskan
    return Array.from(dates).sort((a, b) => b.localeCompare(a));
  }

  /**
   * Memeriksa apakah suatu tanggal merupakan hari kerja resmi (bukan libur/weekend/cuti/dispensasi).
   */
  async isWorkday(date: Date, userId?: string): Promise<boolean> {
    const dayOfWeek = date.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) return false;

    const dateStr = date.toISOString().split('T')[0];
    const holiday = await this.prisma.companyHoliday.findFirst({
      where: { holidayDate: new Date(dateStr) },
    });
    if (holiday) return false;

    if (userId) {
      const targetDate = new Date(dateStr);
      const leave = await this.prisma.leaveRequest.findFirst({
        where: {
          userId,
          status: LeaveStatus.APPROVED,
          startDate: { lte: targetDate },
          endDate: { gte: targetDate },
        },
      });
      if (leave) return false;

      if ((this.prisma as any).boundedExemption?.findFirst) {
        const exemption = await (this.prisma as any).boundedExemption.findFirst({
          where: {
            userId,
            startDate: { lte: targetDate },
            OR: [{ endDate: null }, { endDate: { gte: targetDate } }],
          },
        });
        if (exemption) return false;
      }
    }

    return true;
  }
}

