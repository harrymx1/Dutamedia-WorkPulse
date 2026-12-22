import { Injectable } from '@nestjs/common';
import {
  LeaveStatus,
  PointTargetTier,
  PolicyCategory,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PolicyService } from '../../policy/services/policy.service';
import {
  CANONICAL_POLICY_FALLBACKS,
  PointSystemPolicyConfig,
} from '../../policy/policy.constants';
import {
  formatPointTargetTierLabel,
  resolveDefaultPointTargetTier,
} from '../../organization/utils/point-target-tier.util';

export interface MonthlyTargetCalculationResult {
  userId: string;
  periodMonth: string;
  totalCalendarWorkdaysInMonth: number;
  holidayCountInMonth: number;
  leaveDaysCount: number;
  exemptionDaysCount: number;
  activeWorkdays: number;
  monthlyTargetPoints: number;
  isExempt: boolean;
  targetTierSummary: string;
  tierDayBreakdown: Record<PointTargetTier, number>;
}

function toIsoDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

function isWeekendDateStr(dateStr: string): boolean {
  const mid = new Date(`${dateStr}T12:00:00+07:00`);
  const day = mid.getUTCDay();
  return day === 0 || day === 6;
}

function getMonthDateBounds(periodMonth: string): {
  year: number;
  month: number;
  firstDateStr: string;
  lastDateStr: string;
  daysInMonth: number;
} {
  const [yStr, mStr] = periodMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  const dd = String(daysInMonth).padStart(2, '0');
  return {
    year,
    month,
    firstDateStr: `${year}-${mm}-01`,
    lastDateStr: `${year}-${mm}-${dd}`,
    daysInMonth,
  };
}

@Injectable()
export class PointTargetCalculatorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: PolicyService,
  ) {}

  async resolvePointPolicy(targetDate?: Date): Promise<PointSystemPolicyConfig> {
    const fallback: PointSystemPolicyConfig = CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM];
    try {
      const policy = await this.policyService.getActivePolicy(
        PolicyCategory.POINT_SYSTEM,
        targetDate,
      );
      return {
        ...fallback,
        ...(policy?.configurationValues && typeof policy.configurationValues === 'object'
          ? policy.configurationValues
          : {}),
      };
    } catch {
      return fallback;
    }
  }

  getStandardTargetForTier(
    tier: PointTargetTier,
    cfg: PointSystemPolicyConfig,
  ): number {
    switch (tier) {
      case PointTargetTier.JUNIOR_INTERN:
        return Number(cfg.targetPointsJuniorIntern ?? 350);
      case PointTargetTier.STAFF_SENIOR:
        return Number(cfg.targetPointsStaffSenior ?? 500);
      case PointTargetTier.LEAD_MANAGEMENT:
        return Number(cfg.targetPointsLeadManagement ?? 500);
      case PointTargetTier.EXEMPT:
      default:
        return 0;
    }
  }

  /**
   * Menghitung target poin bulanan dinamis berdasarkan:
   * Target Aktif = sum(Hari Kerja Aktif tiap kelompok × (Target Standar ÷ 20))
   * Mengakomodasi Hari Libur Kantor (R-10, R-11), Cuti Resmi, Dispensasi Resmi,
   * karyawan baru masuk tengah bulan, serta perpindahan jabatan/tier di tengah bulan.
   */
  async calculateMonthlyTarget(
    userId: string,
    periodMonth: string,
    pointCfgOverride?: PointSystemPolicyConfig,
  ): Promise<MonthlyTargetCalculationResult> {
    const { year, month, firstDateStr, lastDateStr, daysInMonth } =
      getMonthDateBounds(periodMonth);
    const firstDate = new Date(firstDateStr);
    const lastDate = new Date(lastDateStr);

    const cfg = pointCfgOverride || (await this.resolvePointPolicy(lastDate));

    const [holidays, leaves, exemptions, assignments] = await Promise.all([
      (this.prisma as any).companyHoliday?.findMany
        ? (this.prisma as any).companyHoliday.findMany({
            where: { holidayDate: { gte: firstDate, lte: lastDate } },
            select: { holidayDate: true },
          })
        : Promise.resolve([]),
      (this.prisma as any).leaveRequest?.findMany
        ? (this.prisma as any).leaveRequest.findMany({
            where: {
              userId,
              status: LeaveStatus.APPROVED,
              startDate: { lte: lastDate },
              endDate: { gte: firstDate },
            },
            select: { startDate: true, endDate: true },
          })
        : Promise.resolve([]),
      (this.prisma as any).boundedExemption?.findMany
        ? (this.prisma as any).boundedExemption.findMany({
            where: {
              userId,
              startDate: { lte: lastDate },
              OR: [{ endDate: null }, { endDate: { gte: firstDate } }],
            },
            select: { startDate: true, endDate: true },
          })
        : Promise.resolve([]),
      (this.prisma as any).organizationalAssignment?.findMany
        ? (this.prisma as any).organizationalAssignment.findMany({
            where: {
              userId,
              effectiveDate: { lte: lastDate },
              OR: [{ endDate: null }, { endDate: { gte: firstDate } }],
            },
            orderBy: { effectiveDate: 'desc' },
            select: {
              role: true,
              employmentStatus: true,
              jobTitle: true,
              effectiveDate: true,
              endDate: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const holidaySet = new Set<string>(
      (holidays || []).map((h: any) => toIsoDate(new Date(h.holidayDate))),
    );

    const tierDayBreakdown: Record<PointTargetTier, number> = {
      [PointTargetTier.JUNIOR_INTERN]: 0,
      [PointTargetTier.STAFF_SENIOR]: 0,
      [PointTargetTier.LEAD_MANAGEMENT]: 0,
      [PointTargetTier.EXEMPT]: 0,
    };

    let totalCalendarWorkdaysInMonth = 0;
    let holidayCountInMonth = 0;
    let leaveDaysCount = 0;
    let exemptionDaysCount = 0;
    let activeWorkdays = 0;
    let exactTargetSum = 0;

    const mm = String(month).padStart(2, '0');

    for (let day = 1; day <= daysInMonth; day++) {
      const dd = String(day).padStart(2, '0');
      const dateStr = `${year}-${mm}-${dd}`;

      // 1. Sabtu & Minggu tidak pernah menambah target bulanan (R-04, R-11)
      if (isWeekendDateStr(dateStr)) {
        continue;
      }

      totalCalendarWorkdaysInMonth += 1;

      // 2. Tanggal Merah / Hari Libur Kantor mengurangi target setara untuk semua karyawan (R-10, R-11)
      if (holidaySet.has(dateStr)) {
        holidayCountInMonth += 1;
        continue;
      }

      // 3. Cek penugasan organisasi aktif pada tanggal tersebut
      const activeOrg = (assignments || []).find((a: any) => {
        const eff = toIsoDate(new Date(a.effectiveDate));
        const end = a.endDate ? toIsoDate(new Date(a.endDate)) : null;
        return dateStr >= eff && (!end || dateStr <= end);
      });

      if (!activeOrg) {
        // Belum masuk kerja (karyawan baru) atau sudah tidak aktif pada tanggal ini
        continue;
      }

      const resolvedTier: PointTargetTier = resolveDefaultPointTargetTier(
        activeOrg.role,
        activeOrg.employmentStatus,
        activeOrg.jobTitle,
      );

      if (resolvedTier === PointTargetTier.EXEMPT) {
        tierDayBreakdown[PointTargetTier.EXEMPT] += 1;
        continue;
      }

      // 4. Cek Cuti Resmi yang disetujui
      const onLeave = (leaves || []).some((l: any) => {
        const s = toIsoDate(new Date(l.startDate));
        const e = toIsoDate(new Date(l.endDate));
        return dateStr >= s && dateStr <= e;
      });
      if (onLeave) {
        leaveDaysCount += 1;
        continue;
      }

      // 5. Cek Dispensasi Resmi (pelatihan/dinas luar/pengecualian permanen)
      const onExemption = (exemptions || []).some((ex: any) => {
        const s = toIsoDate(new Date(ex.startDate));
        const e = ex.endDate ? toIsoDate(new Date(ex.endDate)) : null;
        return dateStr >= s && (!e || dateStr <= e);
      });
      if (onExemption) {
        exemptionDaysCount += 1;
        continue;
      }

      activeWorkdays += 1;
      tierDayBreakdown[resolvedTier] += 1;
      exactTargetSum += this.getStandardTargetForTier(resolvedTier, cfg) / 20;
    }

    const monthlyTargetPoints = Math.round(exactTargetSum);
    const isExempt = activeWorkdays === 0 || monthlyTargetPoints <= 0;

    const usedTiers = (
      [
        PointTargetTier.JUNIOR_INTERN,
        PointTargetTier.STAFF_SENIOR,
        PointTargetTier.LEAD_MANAGEMENT,
      ] as PointTargetTier[]
    ).filter((t) => tierDayBreakdown[t] > 0);

    let targetTierSummary: string;
    if (isExempt) {
      targetTierSummary = 'Dikecualikan';
    } else if (usedTiers.length === 1) {
      targetTierSummary = formatPointTargetTierLabel(usedTiers[0]);
    } else {
      targetTierSummary = usedTiers
        .map((t) => `${formatPointTargetTierLabel(t)} (${tierDayBreakdown[t]} hari)`)
        .join(' + ');
    }

    return {
      userId,
      periodMonth,
      totalCalendarWorkdaysInMonth,
      holidayCountInMonth,
      leaveDaysCount,
      exemptionDaysCount,
      activeWorkdays,
      monthlyTargetPoints,
      isExempt,
      targetTierSummary,
      tierDayBreakdown,
    };
  }

  /**
   * Menghitung jumlah hari kerja perusahaan (Senin–Jumat non-libur) strictly setelah fromDateStr hingga <= toDateStr.
   */
  countWorkdaysAfter(
    fromDateStr: string,
    toDateStr: string,
    holidaySet: Set<string>,
  ): number {
    if (toDateStr <= fromDateStr) return 0;
    const cursor = new Date(`${fromDateStr}T12:00:00+07:00`);
    const end = new Date(`${toDateStr}T12:00:00+07:00`);
    let count = 0;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    while (cursor <= end) {
      const ds = toIsoDate(cursor);
      if (!isWeekendDateStr(ds) && !holidaySet.has(ds)) {
        count += 1;
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return count;
  }

  /**
   * Mengembalikan tanggal (YYYY-MM-DD) dari hari kerja ke-N pada suatu bulan (mis. Hari Kerja ke-3 untuk Tutup Buku).
   */
  getNthWorkdayOfMonth(
    periodMonth: string,
    nthWorkday: number,
    holidaySet: Set<string>,
  ): string {
    const { year, month, daysInMonth } = getMonthDateBounds(periodMonth);
    const mm = String(month).padStart(2, '0');
    let count = 0;
    const targetN = Math.max(1, nthWorkday);
    let lastValid = `${year}-${mm}-01`;
    for (let day = 1; day <= daysInMonth; day++) {
      const ds = `${year}-${mm}-${String(day).padStart(2, '0')}`;
      if (!isWeekendDateStr(ds) && !holidaySet.has(ds)) {
        count += 1;
        lastValid = ds;
        if (count === targetN) return ds;
      }
    }
    return lastValid;
  }

  calculateAchievementPercent(
    netPoints: number,
    monthlyTargetPoints: number,
    isExempt: boolean,
  ): number {
    if (isExempt || monthlyTargetPoints <= 0) return 0;
    const raw = (netPoints / monthlyTargetPoints) * 100;
    return Math.max(0, Math.round(raw * 10) / 10);
  }

  classifyPerformanceCategory(
    achievementPercent: number,
    isExempt: boolean,
  ): string {
    if (isExempt) return 'Dikecualikan';
    if (achievementPercent >= 110) return 'Sangat Baik';
    if (achievementPercent >= 95) return 'Baik';
    if (achievementPercent >= 75) return 'Perlu Pembinaan';
    return 'Di Bawah Standar';
  }

  /**
   * Menghitung jumlah tugas unik (chainRootId) dan hari kerja terdampak milik karyawan pada bulan tertentu
   * yang benar-benar tertahan Blocker penghambat (belum selesai penuh).
   * Tugas yang justru mengerjakan perbaikan Blocker (resolvingBlockerId / linkedBlockerId pada AW & Lembur)
   * TIDAK PERNAH dihitung sebagai tugas tertahan.
   */
  async countBlockedImpactForUsersInMonth(
    userIds: string[],
    periodMonth: string,
  ): Promise<Map<string, { blockedTasksCount: number; blockedWorkdaysCount: number }>> {
    const result = new Map<string, { blockedTasksCount: number; blockedWorkdaysCount: number }>();
    if (!userIds || userIds.length === 0) return result;
    const { firstDateStr, lastDateStr } = getMonthDateBounds(periodMonth);
    const firstDate = new Date(firstDateStr);
    const lastDate = new Date(lastDateStr);

    if (!(this.prisma as any).dailyAccountabilityRecord?.findMany) {
      return result;
    }

    const records: any[] = await (this.prisma as any).dailyAccountabilityRecord.findMany({
      where: {
        userId: { in: userIds },
        workDate: { gte: firstDate, lte: lastDate },
      },
      select: {
        userId: true,
        workDate: true,
        orgContextSnapshot: true,
        commitments: {
          select: {
            id: true,
            sequenceNo: true,
            chainRootId: true,
            outcome: true,
            blockers: { select: { id: true } },
          },
        },
        additionalWorks: {
          select: {
            id: true,
            chainRootId: true,
            outcome: true,
          },
        },
      },
    });

    const seenTasksByUser = new Map<string, Set<string>>();
    const seenDaysByUser = new Map<string, Set<string>>();

    for (const r of records || []) {
      const uid = r.userId;
      if (!seenTasksByUser.has(uid)) seenTasksByUser.set(uid, new Set<string>());
      if (!seenDaysByUser.has(uid)) seenDaysByUser.set(uid, new Set<string>());
      const taskSet = seenTasksByUser.get(uid)!;
      const daySet = seenDaysByUser.get(uid)!;

      const snap = (r.orgContextSnapshot as any) || {};
      const cmtMeta = snap.commitmentMeta || {};
      const awMeta = snap.additionalWorkMeta || {};
      const workDateIso = r.workDate
        ? (r.workDate instanceof Date ? r.workDate : new Date(r.workDate))
            .toISOString()
            .split('T')[0]
        : '';

      for (const c of r.commitments || []) {
        const meta = cmtMeta[String(c.sequenceNo)] || {};
        const effectiveHinderedId = meta.eodHindranceUpdated
          ? meta.eodHinderedByBlockerId || null
          : meta.linkedBlockerId || c.blockers?.[0]?.id || null;
        if (effectiveHinderedId && c.outcome !== 'COMPLETED') {
          taskSet.add(`cmt:${c.chainRootId || c.id}`);
          if (workDateIso) daySet.add(workDateIso);
        }
      }

      for (const aw of r.additionalWorks || []) {
        const meta = awMeta[String(aw.id)] || {};
        const effectiveHinderedId = meta.eodHinderedByBlockerId || null;
        if (effectiveHinderedId && aw.outcome !== 'COMPLETED') {
          taskSet.add(`aw:${aw.chainRootId || aw.id}`);
          if (workDateIso) daySet.add(workDateIso);
        }
      }
    }

    for (const [uid, taskSet] of seenTasksByUser.entries()) {
      const daySet = seenDaysByUser.get(uid);
      result.set(uid, {
        blockedTasksCount: taskSet.size,
        blockedWorkdaysCount: daySet ? daySet.size : 0,
      });
    }
    return result;
  }

  /**
   * Wrapper kompatibel mundur: mengembalikan jumlah tugas unik tertahan Blocker per karyawan.
   */
  async countBlockedTasksForUsersInMonth(
    userIds: string[],
    periodMonth: string,
  ): Promise<Map<string, number>> {
    const impact = await this.countBlockedImpactForUsersInMonth(userIds, periodMonth);
    const result = new Map<string, number>();
    for (const [uid, val] of impact.entries()) {
      result.set(uid, val.blockedTasksCount);
    }
    return result;
  }
}
