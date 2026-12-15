import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { PolicyService } from '../../policy/services/policy.service';
import {
  CalendarDayContext,
  resolveCalendarDayContext,
  resolveDivisionCommitmentLimit,
} from '../../policy/policy.constants';
import { WorkdayService } from './workday.service';
import {
  WORK_EVIDENCE_METADATA_SELECT,
  WorkEvidenceService,
  assertSmartMandatoryAfterEvidence,
  assertSmartMandatoryBeforeEvidence,
  enrichWorkItemWithEvidences,
  normalizeEvidenceLinks,
} from './work-evidence.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import { assertUserIsNotIntern } from '../../organization/utils/employment-status.util';
import {
  AdditionalWorkReason,
  CanonicalRole,
  CommitmentOutcome,
  CommitmentRisk,
  ComplianceEventStage,
  ContinuationStatus,
  DailyRiskStatus,
  EvidenceStage,
  LeaveStatus,
  NotificationChannel,
  NotificationStatus,
  PolicyCategory,
  TimingStatus,
  UserStatus,
  ZeroCommitmentReviewStatus,
} from '@prisma/client';
import { SubmitMorningCheckinDto } from '../dto/submit-morning-checkin.dto';
import { SubmitAdditionalWorkDto } from '../dto/submit-additional-work.dto';
import { SubmitEodOutcomeDto } from '../dto/submit-eod-outcome.dto';
import { ReviewZeroCommitmentDto } from '../dto/review-zero-commitment.dto';
import { ScopeResolverService } from '../../organization/services/scope-resolver.service';

@Injectable()
export class DailyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
    private readonly policyService: PolicyService,
    private readonly workdayService: WorkdayService,
    @Optional() private readonly workEvidenceService?: WorkEvidenceService,
    @Optional() private readonly scopeResolver?: ScopeResolverService,
  ) {}

  /**
   * Resolusi batas minimal dan maksimal Komitmen Pagi sesuai divisi aktif pengguna
   * berdasarkan kebijakan COMMITMENT_QUOTA (fallback kompatibilitas ke COMPLIANCE_THRESHOLD) (R-01, K-10).
   */
  private async resolveUserCommitmentLimits(
    userId: string,
    workDate: Date,
    activeOrgOverride?: { function?: string | null } | null,
  ): Promise<{ min: number; max: number; division: string | null; divisionLabel: string }> {
    let quotaConfig: Record<string, any> = {};
    try {
      const quotaPolicy = await this.policyService.getActivePolicy(
        PolicyCategory.COMMITMENT_QUOTA,
        workDate,
      );
      if (quotaPolicy && !(quotaPolicy as any).isFallback && quotaPolicy.configurationValues?.divisionCommitmentLimits) {
        quotaConfig = quotaPolicy.configurationValues;
      } else {
        const legacyComp = await this.policyService.getActivePolicy(
          PolicyCategory.COMPLIANCE_THRESHOLD,
          workDate,
        );
        quotaConfig = legacyComp?.configurationValues?.divisionCommitmentLimits
          ? legacyComp.configurationValues
          : quotaPolicy?.configurationValues || {};
      }
    } catch {
      quotaConfig = {};
    }

    let divisionKey: string | null = activeOrgOverride?.function || null;
    if (activeOrgOverride === undefined && this.prisma.organizationalAssignment?.findFirst) {
      const activeOrg = await this.prisma.organizationalAssignment.findFirst({
        where: {
          userId,
          effectiveDate: { lte: workDate },
          OR: [{ endDate: null }, { endDate: { gte: workDate } }],
        },
        orderBy: { effectiveDate: 'desc' },
        select: { function: true },
      });
      divisionKey = activeOrg?.function || null;
    }

    return resolveDivisionCommitmentLimit(quotaConfig, divisionKey);
  }

  /**
   * Resolusi konteks kalender hari (REGULAR_WORKDAY / WEEKEND / HOLIDAY_EXPECTED_WORK / HOLIDAY_OPTIONAL_WORK)
   * beserta batas jam pagi yang berlaku untuk pengguna dari HOLIDAY_WORK_POLICY & CHECKIN_TIMING (Fase 1.5 / R-04).
   */
  private async resolveDayContextForUser(
    userId: string,
    dateStr: string,
    timingConfig: Record<string, any>,
    activeOrgOverride?: { role?: string | null; function?: string | null } | null,
  ): Promise<CalendarDayContext> {
    const targetDate = new Date(dateStr);
    let holiday: { holidayName?: string | null; expectedWorkOverride?: any } | null = null;
    if ((this.prisma as any).companyHoliday?.findFirst) {
      try {
        holiday = await (this.prisma as any).companyHoliday.findFirst({
          where: { holidayDate: targetDate },
          select: { holidayName: true, expectedWorkOverride: true },
        });
      } catch {
        holiday = null;
      }
    }

    let holidayConfig: Record<string, any> = {};
    try {
      const holidayPolicy = await this.policyService.getActivePolicy(
        PolicyCategory.HOLIDAY_WORK_POLICY,
        targetDate,
      );
      if (holidayPolicy && !(holidayPolicy as any).isFallback && holidayPolicy.configurationValues) {
        holidayConfig = holidayPolicy.configurationValues;
      }
    } catch {
      holidayConfig = {};
    }

    let userRole: string | null = activeOrgOverride?.role || null;
    let userFunction: string | null = activeOrgOverride?.function || null;
    if (activeOrgOverride === undefined && this.prisma.organizationalAssignment?.findFirst) {
      const activeOrg = await this.prisma.organizationalAssignment.findFirst({
        where: {
          userId,
          effectiveDate: { lte: targetDate },
          OR: [{ endDate: null }, { endDate: { gte: targetDate } }],
        },
        orderBy: { effectiveDate: 'desc' },
        select: { role: true, function: true },
      });
      userRole = activeOrg?.role || null;
      userFunction = activeOrg?.function || null;
    }

    return resolveCalendarDayContext({
      dateStr,
      holiday,
      timingConfig,
      holidayConfig,
      user: { id: userId, role: userRole, function: userFunction },
    });
  }

  /**
   * Mengambil status komitmen harian user (hari ini), status cutoff jam kerja,
   * dan daftar tugas carry-over yang tersedia dari hari kerja sebelumnya.
   */
  async getTodayState(userId: string, targetDate?: Date) {
    const todayStr = targetDate
      ? targetDate.toISOString().split('T')[0]
      : this.clockService.todayString('Asia/Jakarta');

    const todayDate = new Date(todayStr);

    // Ambil kebijakan waktu checkin aktif
    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      todayDate,
    );
    const timingConfig = timingPolicy.configurationValues;

    // Evaluasi jam saat ini
    const currentTimeStr = this.clockService
      .now()
      .toLocaleTimeString('en-GB', {
        timeZone: timingConfig.timezone || 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

    // Ambil konteks organisasi aktif sekali untuk resolusi kategori hari & batas divisi
    const activeOrgForToday = this.prisma.organizationalAssignment?.findFirst
      ? await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId,
            effectiveDate: { lte: todayDate },
            OR: [{ endDate: null }, { endDate: { gte: todayDate } }],
          },
          orderBy: { effectiveDate: 'desc' },
          select: { role: true, function: true },
        })
      : null;

    const dayContext = await this.resolveDayContextForUser(
      userId,
      todayStr,
      timingConfig,
      activeOrgForToday || null,
    );

    const morningOnTimeCutoff = dayContext.effectiveMorningOnTimeCutoff;
    const morningLockCutoff = dayContext.effectiveMorningLockCutoff;
    const eodLockCutoff = timingConfig.eodLockCutoff || '21:00';
    const eodOnTimeCutoff = timingConfig.eodOnTimeCutoff || '17:00';

    const isMorningLocked = currentTimeStr > morningLockCutoff;
    const isEodLocked = currentTimeStr > eodLockCutoff;

    // Ambil permohonan cuti resmi & dispensasi aktif hari ini (DEC-007, DEC-008, DEC-018)
    const { activeLeave, activeExemption } = await this.getActiveLeaveAndExemption(
      userId,
      todayDate,
    );

    // Ambil record hari ini jika sudah pernah dibuat
    const record = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: {
        userId_workDate: {
          userId,
          workDate: todayDate,
        },
      },
      include: {
        zeroCommitmentReviewedBy: {
          select: { id: true, fullName: true },
        },
        commitments: {
          orderBy: { sequenceNo: 'asc' },
          include: {
            originCommitment: true,
            blockers: true,
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        additionalWorks: {
          orderBy: { createdAt: 'asc' },
          include: {
            assignedByUser: { select: { id: true, fullName: true } },
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    // Ambil prioritas esok hari (H-1) & komitmen carry-over dari hari kerja sebelumnya + hari libur/akhir pekan yang ada CONTINUE (FR-11, DEC-013, K-03B)
    let availableCarryOvers: any[] = [];
    let tomorrowPriority: string | null = null;
    const carryOverSourceDates =
      typeof (this.workdayService as any).getCarryOverSourceDates === 'function'
        ? await (this.workdayService as any).getCarryOverSourceDates(userId, todayDate)
        : [await this.workdayService.getPreviousWorkday(userId, todayDate)];

    const continuedOriginIds = new Set<string>();
    const seenCarryOverIds = new Set<string>();

    for (const srcDateStr of carryOverSourceDates) {
      const prevRecord = await this.prisma.dailyAccountabilityRecord.findUnique({
        where: {
          userId_workDate: {
            userId,
            workDate: new Date(srcDateStr),
          },
        },
        include: {
          commitments: true,
        },
      });

      if (!prevRecord) continue;
      if (!tomorrowPriority) {
        tomorrowPriority = (prevRecord.orgContextSnapshot as any)?.tomorrowPriority || null;
      }

      // Catat originCommitmentId yang sudah diambil/dilanjutkan pada hari yang lebih baru (mis. Sabtu melanjutkan tugas Jumat)
      for (const c of prevRecord.commitments || []) {
        if (c.originCommitmentId) {
          continuedOriginIds.add(c.originCommitmentId);
        }
      }

      if (!record || record.commitments.length === 0) {
        const prevMeta = (prevRecord.orgContextSnapshot as any)?.commitmentMeta || {};
        const items = (prevRecord.commitments || [])
          .filter(
            (c) =>
              c.continuation === ContinuationStatus.CONTINUE &&
              !continuedOriginIds.has(c.id) &&
              !seenCarryOverIds.has(c.id),
          )
          .map((c) => {
            seenCarryOverIds.add(c.id);
            const nextCount = c.carryOverDaysCount + 1;
            const cMeta = prevMeta[String(c.sequenceNo)] || {};
            return {
              originCommitmentId: c.id,
              taskText: c.taskText,
              referenceLink: c.referenceLink,
              projectCode: cMeta.projectCode || null,
              linkedBlockerId: cMeta.linkedBlockerId || null,
              carryOverDaysCount: nextCount,
              suggestedRisk: nextCount >= 2 ? CommitmentRisk.AMBER : c.initialRisk,
              isAmberWarningAdvised: nextCount >= 2, // DEC-003: Saran AMBER jika carry-over berlanjut
              continuationReason: c.continuationReason || null,
            };
          });
        availableCarryOvers.push(...items);
      }
    }

    // Ambil daftar proyek aktif murni dari ProjectAuthorityMapping di basis data
    let dbProjects: Array<{ projectCode: string; projectName: string }> = [];
    if ((this.prisma as any).projectAuthorityMapping?.findMany) {
      const mappings = await (this.prisma as any).projectAuthorityMapping.findMany({
        where: {
          effectiveDate: { lte: todayDate },
          OR: [{ endDate: null }, { endDate: { gt: todayDate } }],
        },
        select: { projectCode: true, projectName: true },
      });
      dbProjects = mappings || [];
    }
    const projectMap = new Map<string, string>();
    for (const p of dbProjects) {
      if (p.projectCode && !projectMap.has(p.projectCode)) {
        projectMap.set(p.projectCode, p.projectName || p.projectCode);
      }
    }
    const availableProjects = Array.from(projectMap.entries()).map(([projectCode, projectName]) => ({
      projectCode,
      projectName,
    }));

    // Ambil daftar blocker aktif (OPEN / ACKNOWLEDGED / IN_PROGRESS)
    let activeBlockers: Array<{
      id: string;
      code: string;
      description: string;
      severity: string;
      projectCodeReference: string | null;
      status: string;
    }> = [];
    let myActiveBlockers: Array<{
      id: string;
      code: string;
      description: string;
      severity: string;
      type: string;
      status: string;
    }> = [];
    if ((this.prisma as any).blockerTicket?.findMany) {
      const [openBlockers, userBlockers] = await Promise.all([
        (this.prisma as any).blockerTicket.findMany({
          where: {
            status: { in: ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS'] },
          },
          orderBy: { raisedAt: 'desc' },
          take: 30,
        }),
        (this.prisma as any).blockerTicket.findMany({
          where: {
            raisedByUserId: userId,
            status: { in: ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS'] },
          },
          orderBy: { raisedAt: 'desc' },
          select: {
            id: true,
            description: true,
            severity: true,
            type: true,
            status: true,
          },
        }),
      ]);
      activeBlockers = (openBlockers || []).map((b: any) => ({
        id: b.id,
        code: `#BLK-${String(b.id).slice(0, 6).toUpperCase()}`,
        description: b.description,
        severity: b.severity,
        projectCodeReference: b.projectCodeReference || null,
        status: b.status,
      }));
      myActiveBlockers = (userBlockers || []).map((b: any) => ({
        id: b.id,
        code: `#BLK-${String(b.id).slice(0, 6).toUpperCase()}`,
        description: b.description,
        severity: b.severity,
        type: b.type,
        status: b.status,
      }));
    }

    // Perkaya record dengan metadata projectCode & linkedBlockerId dari orgContextSnapshot
    let enrichedRecord: any = record;
    if (record) {
      const snap = (record.orgContextSnapshot as any) || {};
      const commitmentMeta = snap.commitmentMeta || {};
      const additionalWorkMeta = snap.additionalWorkMeta || {};

      enrichedRecord = {
        ...record,
        commitments: (record.commitments || []).map((c: any) => {
          const meta = commitmentMeta[String(c.sequenceNo)] || {};
          return enrichWorkItemWithEvidences(
            {
              ...c,
              projectCode: meta.projectCode || null,
              linkedBlockerId: meta.linkedBlockerId || c.blockers?.[0]?.id || null,
            },
            c.referenceLink,
          );
        }),
        additionalWorks: (record.additionalWorks || []).map((aw: any) => {
          const meta = additionalWorkMeta[String(aw.id)] || {};
          const legacyRef = meta.referenceLink || null;
          return enrichWorkItemWithEvidences(
            {
              ...aw,
              projectCode: meta.projectCode || null,
              linkedBlockerId: meta.linkedBlockerId || null,
              referenceLink: legacyRef,
            },
            legacyRef,
          );
        }),
      };
    }

    // Resolusi batas minimal & maksimal komitmen per divisi (R-01, K-10)
    const liveCommitmentLimits = await this.resolveUserCommitmentLimits(
      userId,
      todayDate,
      activeOrgForToday || null,
    );
    const snapLimits =
      record?.morningSubmittedAt != null &&
      (record.policySnapshot as any)?.commitmentLimits &&
      Number.isInteger(Number((record.policySnapshot as any).commitmentLimits.min)) &&
      Number.isInteger(Number((record.policySnapshot as any).commitmentLimits.max))
        ? (record.policySnapshot as any).commitmentLimits
        : null;
    const commitmentLimits = snapLimits || liveCommitmentLimits;

    const now = this.clockService.now();
    const isMorningReopenedActive = Boolean(
      record &&
        record.zeroCommitmentReviewStatus === ZeroCommitmentReviewStatus.REJECTED_REOPENED &&
        record.morningReopenedUntil != null &&
        new Date(record.morningReopenedUntil) > now &&
        record.eodSubmittedAt == null &&
        currentTimeStr <= eodLockCutoff,
    );
    const effectiveMorningLocked = isMorningReopenedActive ? false : isMorningLocked;

    return {
      workDate: todayStr,
      currentTime: currentTimeStr,
      dayContext,
      cutoffTimings: {
        morningOnTimeCutoff,
        morningLockCutoff,
        eodOnTimeCutoff,
        eodLockCutoff,
        isMorningLocked: effectiveMorningLocked,
        isEodLocked,
        isMorningReopenedActive,
        morningReopenedUntil: record?.morningReopenedUntil
          ? new Date(record.morningReopenedUntil).toISOString()
          : null,
      },
      commitmentLimits,
      activeLeave: activeLeave
        ? {
            id: activeLeave.id,
            leaveType: activeLeave.leaveType,
            startDate: activeLeave.startDate.toISOString().split('T')[0],
            endDate: activeLeave.endDate.toISOString().split('T')[0],
            reason: activeLeave.reason,
          }
        : null,
      activeExemption: activeExemption
        ? {
            id: activeExemption.id,
            exemptionCategory: activeExemption.exemptionCategory,
            officialReferenceNumber: activeExemption.officialReferenceNumber || null,
            startDate: activeExemption.startDate.toISOString().split('T')[0],
            endDate: activeExemption.endDate
              ? activeExemption.endDate.toISOString().split('T')[0]
              : null,
            isPermanent: !activeExemption.endDate,
            reason: activeExemption.reason,
          }
        : null,
      record: enrichedRecord,
      availableCarryOvers,
      availableProjects,
      activeBlockers,
      myActiveBlockers,
      tomorrowPriority,
    };
  }

  /**
   * Mengirimkan Morning Commitment (0–3 komitmen) dengan penegakan DEC-002, DEC-004, DEC-008, DEC-013.
   */
  async submitMorningCheckin(userId: string, dto: SubmitMorningCheckinDto) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const inputWorkDate = dto.workDate.split('T')[0];

    // Penegakan DEC-008: Dilarang Backdating
    if (inputWorkDate < todayStr) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_BACKDATING_FORBIDDEN,
        message: `Pengisian komitmen pagi tidak boleh menggunakan tanggal masa lampau (${inputWorkDate} < ${todayStr}).`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const workDate = new Date(inputWorkDate);

    // Penegakan DEC-008 & DEC-018: Pembebasan otomatis pengisian komitmen saat cuti resmi atau dispensasi aktif
    await this.assertNotOnLeaveOrExemption(userId, workDate, 'komitmen harian');

    // Ambil kebijakan waktu checkin
    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      workDate,
    );
    const timingConfig = timingPolicy.configurationValues;

    const currentTimeStr = this.clockService
      .now()
      .toLocaleTimeString('en-GB', {
        timeZone: timingConfig.timezone || 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

    // Periksa apakah ada record yang sudah terbuka ulang melalui keputusan REJECT_AND_REOPEN (K-04)
    const existing = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: {
        userId_workDate: {
          userId,
          workDate,
        },
      },
    });

    const now = this.clockService.now();
    const eodLockCutoff = timingConfig.eodLockCutoff || '21:00';
    const isReopenedWindow = Boolean(
      existing &&
        existing.zeroCommitmentReviewStatus === ZeroCommitmentReviewStatus.REJECTED_REOPENED &&
        existing.morningReopenedUntil != null &&
        new Date(existing.morningReopenedUntil) > now &&
        existing.eodSubmittedAt == null &&
        currentTimeStr <= eodLockCutoff,
    );

    if (existing && existing.morningSubmittedAt != null && !isReopenedWindow) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    // Ambil snapshot konteks organisasi user saat ini terlebih dahulu untuk resolusi hari & batas divisi (R-01, R-04)
    const activeOrg = await this.prisma.organizationalAssignment.findFirst({
      where: {
        userId,
        effectiveDate: { lte: workDate },
        OR: [{ endDate: null }, { endDate: { gte: workDate } }],
      },
      orderBy: { effectiveDate: 'desc' },
    });

    const dayContext = await this.resolveDayContextForUser(
      userId,
      inputWorkDate,
      timingConfig,
      activeOrg || null,
    );

    // Penegakan DEC-002 & R-04: Penguncian cut-off sesuai kategori hari (dikecualikan selama jendela buka ulang 60 menit aktif)
    if (currentTimeStr > dayContext.effectiveMorningLockCutoff && !isReopenedWindow) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message: `Batas waktu pengisian Morning Commitment telah terlewati (${dayContext.effectiveMorningLockCutoff} WIB) dan formulir terkunci. Silakan ajukan permohonan koreksi jika diperlukan.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const commitmentLimits = await this.resolveUserCommitmentLimits(
      userId,
      workDate,
      activeOrg || null,
    );

    // Validasi daftar komitmen sesuai batas divisi aktif (R-01)
    if (!Array.isArray(dto.commitments)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Daftar komitmen harian wajib berupa array yang valid.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Kasus 0 Komitmen (tetap dibuka secara universal dengan syarat wajib alasan, kecuali pada jendela isi ulang pasca-penolakan)
    if (dto.commitments.length === 0) {
      if (isReopenedWindow) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Pengajuan 0 Komitmen Anda telah ditolak atasan. Pada jendela pengisian ulang ini, Anda wajib mengisi komitmen kerja harian sesuai batas divisi Anda.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (!dto.zeroCommitmentReason || dto.zeroCommitmentReason.trim().length < 10) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pengisian 0 komitmen WAJIB menyertakan alasan sah minimal 10 karakter.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    } else if (
      dto.commitments.length < commitmentLimits.min ||
      dto.commitments.length > commitmentLimits.max
    ) {
      const rangeMsg =
        commitmentLimits.min === commitmentLimits.max
          ? `wajib tepat ${commitmentLimits.min} tugas`
          : `harus berada di antara ${commitmentLimits.min} hingga ${commitmentLimits.max} tugas`;
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Jumlah komitmen harian untuk divisi ${commitmentLimits.divisionLabel} ${rangeMsg} (atau pilih 0 Komitmen dengan alasan sah).`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    // Evaluasi status timing (On-Time vs Late; pengisian ulang pasca penolakan 0 Komitmen selalu dicatat LATE sesuai K-04)
    const morningTiming = isReopenedWindow
      ? TimingStatus.LATE
      : currentTimeStr <= dayContext.effectiveMorningOnTimeCutoff
        ? TimingStatus.ON_TIME
        : TimingStatus.LATE;

    // Evaluasi initial daily status
    let initialDailyStatus: DailyRiskStatus = DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT;
    if (dto.commitments.length > 0) {
      const hasRed = dto.commitments.some((c) => c.initialRisk === CommitmentRisk.RED);
      const hasAmber = dto.commitments.some(
        (c) => c.initialRisk === CommitmentRisk.AMBER || !!c.linkedBlockerId,
      );
      if (hasRed) {
        initialDailyStatus = DailyRiskStatus.RED;
      } else if (hasAmber) {
        initialDailyStatus = DailyRiskStatus.AMBER;
      } else {
        initialDailyStatus = DailyRiskStatus.GREEN;
      }
    }

    const orgContextSnapshot = {
      role: activeOrg?.role || 'EMPLOYEE',
      function: activeOrg?.function || 'Engineering',
      jobTitle: activeOrg?.jobTitle || 'Anggota Tim',
      directManagerId: activeOrg?.directManagerId || null,
    };

    const morningPolicySnapshot = {
      ...timingConfig,
      commitmentLimits,
      dayContext,
    };

    // Validasi & resolusi copy-forward komitmen (DEC-013 & K-03B)
    const carryOverSourceDates: string[] =
      typeof (this.workdayService as any).getCarryOverSourceDates === 'function'
        ? await (this.workdayService as any).getCarryOverSourceDates(userId, workDate)
        : [await this.workdayService.getPreviousWorkday(userId, workDate)];
    const carryOverSourceSet = new Set<string>(carryOverSourceDates);
    const prevWorkdayStr = carryOverSourceDates[0] || (await this.workdayService.getPreviousWorkday(userId, workDate));
    const resolvedCommitments: any[] = [];
    const commitmentMeta: Record<string, { projectCode?: string | null; linkedBlockerId?: string | null }> = {};

    for (let i = 0; i < dto.commitments.length; i++) {
      const item = dto.commitments[i];
      let resolvedKnownBlockerNote = item.knownBlockerNote
        ? item.knownBlockerNote.trim()
        : null;
      const linkedBlockerId =
        item.linkedBlockerId && item.linkedBlockerId.trim()
          ? item.linkedBlockerId.trim()
          : null;

      // Penegakan DEC-020: Risiko RED wajib menautkan tiket Blocker aktif yang masih berjalan
      if (item.initialRisk === CommitmentRisk.RED) {
        if (!linkedBlockerId) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Komitmen #${i + 1} dengan tingkat risiko RED wajib mengaitkan tiket Blocker aktif. Buat tiket Blocker terlebih dahulu lalu kaitkan sebagai penyebab.`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }

        if ((this.prisma as any).blockerTicket?.findUnique) {
          const blocker = await (this.prisma as any).blockerTicket.findUnique({
            where: { id: linkedBlockerId },
            select: { id: true, description: true, status: true },
          });
          const activeStatuses = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS'];
          if (!blocker || !activeStatuses.includes(String(blocker.status))) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `Tiket Blocker yang dikaitkan pada Komitmen #${i + 1} tidak ditemukan atau sudah tidak aktif. Pilih tiket Blocker yang masih berjalan.`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          if (!resolvedKnownBlockerNote) {
            const blkCode = `#BLK-${String(blocker.id).slice(0, 6).toUpperCase()}`;
            resolvedKnownBlockerNote = `Terkait kendala aktif ${blkCode}: ${blocker.description}`;
          }
        }
      }

      // Penegakan DEC-021: Risiko AMBER/RED wajib menyertakan uraian potensi kendala
      if (
        (item.initialRisk === CommitmentRisk.AMBER ||
          item.initialRisk === CommitmentRisk.RED) &&
        (!resolvedKnownBlockerNote || resolvedKnownBlockerNote.length === 0)
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `Komitmen #${i + 1} dengan risiko ${item.initialRisk} wajib menyertakan catatan potensi kendala (known blocker note).`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      let isCarryOver = false;
      let carryOverDaysCount = 0;
      let originCommitmentId: string | null = null;

      if (item.originCommitmentId) {
        const parentCommitment = await this.prisma.commitment.findUnique({
          where: { id: item.originCommitmentId },
          include: { dailyRecord: true },
        });

        if (
          !parentCommitment ||
          parentCommitment.dailyRecord.userId !== userId ||
          !carryOverSourceSet.has(parentCommitment.dailyRecord.workDate.toISOString().split('T')[0])
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Komitmen #${i + 1} merujuk ke tugas carry-over yang tidak valid atau bukan berasal dari hari kerja sebelumnya (${prevWorkdayStr}).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }

        isCarryOver = true;
        originCommitmentId = parentCommitment.id;
        carryOverDaysCount = parentCommitment.carryOverDaysCount + 1;
      }

      const seqNo = i + 1;
      const projectCode = item.projectCode && item.projectCode.trim() ? item.projectCode.trim() : null;
      if (projectCode || linkedBlockerId) {
        commitmentMeta[String(seqNo)] = { projectCode, linkedBlockerId };
      }

      // Validasi Wajib Cerdas (Smart Mandatory) Bukti Sebelum (Gelombang 2)
      const normalizedBeforeLinks = normalizeEvidenceLinks(item.beforeEvidenceLinks);
      const beforeEvidenceIds = Array.isArray(item.beforeEvidenceIds)
        ? item.beforeEvidenceIds.filter(Boolean)
        : [];
      assertSmartMandatoryBeforeEvidence({
        itemLabel: `Komitmen #${seqNo}`,
        beforeEvidenceIds,
        beforeEvidenceLinks: normalizedBeforeLinks,
        referenceLink: item.referenceLink,
        noBeforeEvidenceDeclared: item.noBeforeEvidenceDeclared,
      });

      resolvedCommitments.push({
        sequenceNo: seqNo,
        taskText: item.taskText.trim(),
        referenceLink: item.referenceLink ? item.referenceLink.trim() : null,
        noBeforeEvidenceDeclared: Boolean(item.noBeforeEvidenceDeclared),
        beforeEvidenceIds,
        beforeEvidenceLinks: normalizedBeforeLinks,
        initialRisk: item.initialRisk,
        knownBlockerNote: resolvedKnownBlockerNote,
        supportNeeded: item.supportNeeded ? item.supportNeeded.trim() : null,
        isCarryOver,
        carryOverDaysCount,
        originCommitmentId,
        projectCode,
        linkedBlockerId,
      });
    }

    if (Object.keys(commitmentMeta).length > 0) {
      (orgContextSnapshot as any).commitmentMeta = commitmentMeta;
    }

    let savedRecord: any;

    const isZeroSubmission = resolvedCommitments.length === 0;
    const nextZeroReviewStatus = isZeroSubmission
      ? ZeroCommitmentReviewStatus.PENDING
      : isReopenedWindow
        ? ZeroCommitmentReviewStatus.REJECTED_REOPENED
        : null;

    // Jika record sudah ada dengan morningSubmittedAt == null atau sedang dalam jendela buka ulang (K-04)
    if (existing) {
      savedRecord = await this.executeMorningUpdate(
        existing.id,
        userId,
        morningPolicySnapshot,
        orgContextSnapshot,
        morningTiming,
        initialDailyStatus,
        isReopenedWindow ? undefined : dto.zeroCommitmentReason,
        resolvedCommitments,
        {
          isReopenedWindow,
          zeroCommitmentReviewStatus: nextZeroReviewStatus,
        },
      );
    } else {
      // 2. Jika record belum ada: jalankan transaksi pembuatan baru dengan proteksi P2002 bersih di luar tx
      try {
        savedRecord = await this.prisma.$transaction(async (tx) => {
          const created = await tx.dailyAccountabilityRecord.create({
            data: {
              userId,
              workDate,
              orgContextSnapshot,
              policySnapshot: morningPolicySnapshot,
              morningSubmittedAt: this.clockService.now(),
              morningTiming,
              initialDailyStatus,
              zeroCommitmentReason: dto.zeroCommitmentReason ? dto.zeroCommitmentReason.trim() : null,
              zeroCommitmentReviewStatus: nextZeroReviewStatus,
            },
          });

          for (const c of resolvedCommitments) {
            const createdCommitment = await tx.commitment.create({
              data: {
                dailyRecordId: created.id,
                sequenceNo: c.sequenceNo,
                taskText: c.taskText,
                referenceLink: c.referenceLink,
                noBeforeEvidenceDeclared: Boolean(c.noBeforeEvidenceDeclared),
                initialRisk: c.initialRisk,
                knownBlockerNote: c.knownBlockerNote,
                supportNeeded: c.supportNeeded,
                isCarryOver: c.isCarryOver,
                carryOverDaysCount: c.carryOverDaysCount,
                originCommitmentId: c.originCommitmentId,
              },
            });

            if (createdCommitment?.id && this.workEvidenceService) {
              await this.workEvidenceService.attachEvidencesInTx(tx, {
                userId,
                stage: EvidenceStage.BEFORE,
                commitmentId: createdCommitment.id,
                evidenceIds: c.beforeEvidenceIds,
                evidenceLinks: c.beforeEvidenceLinks,
              });
            }
          }

          return tx.dailyAccountabilityRecord.findUniqueOrThrow({
            where: { id: created.id },
            include: {
              commitments: {
                orderBy: { sequenceNo: 'asc' },
                include: {
                  evidences: {
                    select: WORK_EVIDENCE_METADATA_SELECT,
                    orderBy: { createdAt: 'asc' },
                  },
                },
              },
              additionalWorks: true,
            },
          });
        });
      } catch (err: any) {
        if (err.code === 'P2002') {
          // Transaksi gagal telah di-rollback penuh oleh Prisma.
          // Query di bawah dijalankan di luar transaksi pada koneksi bersih:
          const conflicting = await this.prisma.dailyAccountabilityRecord.findUnique({
            where: {
              userId_workDate: {
                userId,
                workDate,
              },
            },
          });

          if (conflicting && conflicting.morningSubmittedAt != null) {
            throw new AppException({
              code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
              message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
              statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            });
          }

          if (conflicting && conflicting.morningSubmittedAt == null) {
            savedRecord = await this.executeMorningUpdate(
              conflicting.id,
              userId,
              morningPolicySnapshot,
              orgContextSnapshot,
              morningTiming,
              initialDailyStatus,
              dto.zeroCommitmentReason,
              resolvedCommitments,
              {
                isReopenedWindow: false,
                zeroCommitmentReviewStatus: nextZeroReviewStatus,
              },
            );
          } else {
            throw new AppException({
              code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
              message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
              statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
            });
          }
        } else {
          throw err;
        }
      }
    }

    if (resolvedCommitments.length === 0 && dto.zeroCommitmentReason?.trim()) {
      await this.notifyZeroCommitmentToManager({
        actorUserId: userId,
        directManagerId: orgContextSnapshot.directManagerId,
        functionName: orgContextSnapshot.function,
        jobTitle: orgContextSnapshot.jobTitle,
        workDate,
        workDateStr: inputWorkDate,
        reason: dto.zeroCommitmentReason.trim(),
        recordId: savedRecord.id,
      });
    } else if (isReopenedWindow && existing?.zeroCommitmentReviewedById) {
      await this.notifyReopenedMorningResubmitted({
        actorUserId: userId,
        reviewerUserId: existing.zeroCommitmentReviewedById,
        workDateStr: inputWorkDate,
        commitmentCount: resolvedCommitments.length,
        recordId: savedRecord.id,
      });
    }

    if (savedRecord?.commitments) {
      return {
        ...savedRecord,
        commitments: savedRecord.commitments.map((c: any) =>
          enrichWorkItemWithEvidences(c, c.referenceLink),
        ),
      };
    }

    return savedRecord;
  }

  /**
   * Helper internal: Memperbarui record harian yang telah ada dengan atomic guard
   */
  private async executeMorningUpdate(
    recordId: string,
    userId: string,
    timingConfig: any,
    orgContextSnapshot: any,
    morningTiming: TimingStatus,
    initialDailyStatus: DailyRiskStatus,
    zeroCommitmentReason: string | undefined,
    resolvedCommitments: Array<{
      sequenceNo: number;
      taskText: string;
      referenceLink: string | null;
      noBeforeEvidenceDeclared?: boolean;
      beforeEvidenceIds?: string[];
      beforeEvidenceLinks?: string[];
      initialRisk: CommitmentRisk;
      knownBlockerNote: string | null;
      supportNeeded: string | null;
      isCarryOver: boolean;
      carryOverDaysCount: number;
      originCommitmentId?: string;
    }>,
    reopenOptions?: {
      isReopenedWindow?: boolean;
      zeroCommitmentReviewStatus?: ZeroCommitmentReviewStatus | null;
    },
  ) {
    const now = this.clockService.now();
    const isReopened = Boolean(reopenOptions?.isReopenedWindow);
    return this.prisma.$transaction(async (tx) => {
      const updateWhere = isReopened
        ? {
            id: recordId,
            zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.REJECTED_REOPENED,
            morningReopenedUntil: { gt: now },
          }
        : {
            id: recordId,
            morningSubmittedAt: null, // ATOMIC GUARD: Hanya update jika belum pernah disubmit
          };

      const updateResult = await tx.dailyAccountabilityRecord.updateMany({
        where: updateWhere,
        data: {
          morningSubmittedAt: now,
          morningTiming,
          initialDailyStatus,
          zeroCommitmentReason: zeroCommitmentReason ? zeroCommitmentReason.trim() : null,
          ...(reopenOptions?.zeroCommitmentReviewStatus !== undefined
            ? { zeroCommitmentReviewStatus: reopenOptions.zeroCommitmentReviewStatus }
            : {}),
          morningReopenedUntil: null,
          policySnapshot: timingConfig,
          orgContextSnapshot,
        },
      });

      if (updateResult.count === 0) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
          message: 'Morning Commitment hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      for (const c of resolvedCommitments) {
        const createdCommitment = await tx.commitment.create({
          data: {
            dailyRecordId: recordId,
            sequenceNo: c.sequenceNo,
            taskText: c.taskText,
            referenceLink: c.referenceLink,
            noBeforeEvidenceDeclared: Boolean(c.noBeforeEvidenceDeclared),
            initialRisk: c.initialRisk,
            knownBlockerNote: c.knownBlockerNote,
            supportNeeded: c.supportNeeded,
            isCarryOver: c.isCarryOver,
            carryOverDaysCount: c.carryOverDaysCount,
            originCommitmentId: c.originCommitmentId,
          },
        });

        if (createdCommitment?.id && this.workEvidenceService) {
          await this.workEvidenceService.attachEvidencesInTx(tx, {
            userId,
            stage: EvidenceStage.BEFORE,
            commitmentId: createdCommitment.id,
            evidenceIds: c.beforeEvidenceIds,
            evidenceLinks: c.beforeEvidenceLinks,
          });
        }
      }

      return tx.dailyAccountabilityRecord.findUniqueOrThrow({
        where: { id: recordId },
        include: {
          commitments: {
            orderBy: { sequenceNo: 'asc' },
            include: {
              evidences: {
                select: WORK_EVIDENCE_METADATA_SELECT,
                orderBy: { createdAt: 'asc' },
              },
            },
          },
          additionalWorks: true,
        },
      });
    });
  }

  private formatWibTime(timingPolicyConfig?: any): {
    currentTimeStr: string;
    morningLockCutoff: string;
    eodLockCutoff: string;
  } {
    const config = timingPolicyConfig || {};
    const currentTimeStr = this.clockService.now().toLocaleTimeString('en-GB', {
      timeZone: config.timezone || 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return {
      currentTimeStr,
      morningLockCutoff: config.morningLockCutoff || '09:30',
      eodLockCutoff: config.eodLockCutoff || '21:00',
    };
  }

  private async getActiveLeaveAndExemption(userId: string, targetDate: Date) {
    let activeLeave: any = null;
    if ((this.prisma as any).leaveRequest?.findFirst) {
      activeLeave = await this.prisma.leaveRequest.findFirst({
        where: {
          userId,
          status: LeaveStatus.APPROVED,
          startDate: { lte: targetDate },
          endDate: { gte: targetDate },
        },
        select: {
          id: true,
          leaveType: true,
          startDate: true,
          endDate: true,
          reason: true,
        },
      });
    }

    let activeExemption: any = null;
    if ((this.prisma as any).boundedExemption?.findFirst) {
      activeExemption = await (this.prisma as any).boundedExemption.findFirst({
        where: {
          userId,
          startDate: { lte: targetDate },
          OR: [{ endDate: null }, { endDate: { gte: targetDate } }],
        },
        select: {
          id: true,
          exemptionCategory: true,
          officialReferenceNumber: true,
          startDate: true,
          endDate: true,
          reason: true,
        },
      });
    }

    return { activeLeave, activeExemption };
  }

  private async assertNotOnLeaveOrExemption(
    userId: string,
    targetDate: Date,
    activityLabel: string,
  ) {
    const { activeLeave, activeExemption } = await this.getActiveLeaveAndExemption(
      userId,
      targetDate,
    );
    if (activeLeave) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: `Anda sedang dalam masa cuti resmi tercatat. Pengisian ${activityLabel} dinonaktifkan otomatis tanpa perlu memilih 0 komitmen.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }
    if (activeExemption) {
      const label = !activeExemption.endDate
        ? `pengecualian permanen (${activeExemption.exemptionCategory})`
        : `masa dispensasi resmi (${activeExemption.exemptionCategory})`;
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: `Anda mendapat ${label}. Pengisian ${activityLabel} dinonaktifkan otomatis tanpa perlu memilih 0 komitmen.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }
  }

  private async buildActiveOrgSnapshot(userId: string, workDate: Date) {
    const activeOrg = this.prisma.organizationalAssignment?.findFirst
      ? await this.prisma.organizationalAssignment.findFirst({
          where: {
            userId,
            effectiveDate: { lte: workDate },
            OR: [{ endDate: null }, { endDate: { gte: workDate } }],
          },
        })
      : null;

    return {
      role: activeOrg?.role || 'EMPLOYEE',
      function: activeOrg?.function || 'ENGINEERING',
      jobTitle: activeOrg?.jobTitle || 'Anggota Tim',
      directManagerId: activeOrg?.directManagerId || null,
    };
  }

  private async ensureTodayRecordPostMorningCutoff(
    userId: string,
    workDate: Date,
    timingConfig: any,
    includeRelations = false,
  ) {
    const orgContextSnapshot = await this.buildActiveOrgSnapshot(userId, workDate);
    const includeObj = includeRelations
      ? { commitments: true, additionalWorks: true }
      : undefined;

    try {
      return await this.prisma.dailyAccountabilityRecord.create({
        data: {
          userId,
          workDate,
          orgContextSnapshot,
          policySnapshot: timingConfig,
          morningSubmittedAt: null,
          morningTiming: TimingStatus.NO_SUBMISSION,
          initialDailyStatus: DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT,
          zeroCommitmentReason:
            'Komitmen Pagi tidak diisi hingga melewati batas waktu cut-off (dicatat melalui Pekerjaan Tambahan / Evaluasi Sore).',
          morningCutoffLockedAt: this.clockService.now(),
        },
        ...(includeObj ? { include: includeObj } : {}),
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        const existing = await this.prisma.dailyAccountabilityRecord.findUnique({
          where: { userId_workDate: { userId, workDate } },
          ...(includeObj ? { include: includeObj } : {}),
        });
        if (existing) return existing;
      }
      throw err;
    }
  }

  private async assertAdditionalWorkWindowOpen(record: {
    workDate?: Date | string | null;
    eodSubmittedAt?: Date | null;
    eodCutoffLockedAt?: Date | null;
  }) {
    if (record.eodSubmittedAt) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message:
          'Evaluasi Sore (EOD) hari ini sudah dikirim dan ditutup sehingga pekerjaan tambahan baru tidak dapat ditambahkan. Jika ada pekerjaan lembur mendadak setelah Evaluasi Sore (EOD) ditutup, silakan catat pada hari kerja berikutnya.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    if (record.eodCutoffLockedAt) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message:
          'Batas waktu EOD hari ini telah berakhir dan formulir terkunci sehingga pekerjaan tambahan tidak dapat ditambah, diubah, atau dihapus.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const recordDateStr = record.workDate
      ? new Date(record.workDate).toISOString().split('T')[0]
      : todayStr;
    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      new Date(recordDateStr),
    );
    const timingConfig = timingPolicy.configurationValues;
    const { currentTimeStr, eodLockCutoff } = this.formatWibTime(timingConfig);

    if (recordDateStr < todayStr || (recordDateStr === todayStr && currentTimeStr > eodLockCutoff)) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message: `Batas waktu EOD hari ini telah berakhir (${eodLockCutoff} WIB) dan formulir terkunci sehingga pekerjaan tambahan tidak dapat ditambah, diubah, atau dihapus.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }
  }

  private async writeAdditionalWorkAuditLog(
    actorUserId: string,
    actionCode: string,
    workId: string,
    valueBefore: any,
    valueAfter: any,
  ) {
    if (!(this.prisma as any).auditLog?.create) return;
    try {
      await (this.prisma as any).auditLog.create({
        data: {
          actorUserId,
          actionCode,
          relatedEntityType: 'additional_works',
          relatedEntityId: workId,
          valueBefore: valueBefore ?? undefined,
          valueAfter: valueAfter ?? undefined,
        },
      });
    } catch {
      // Abaikan jika tabel audit sedang tidak tersedia pada mock uji
    }
  }

  private async notifyAssigningManager(params: {
    recipientUserId?: string | null;
    actorUserId: string;
    triggerType: 'ADDITIONAL_WORK_UPDATED' | 'ADDITIONAL_WORK_DELETED';
    title: string;
    message: string;
    workId: string;
  }) {
    if (!params.recipientUserId || params.recipientUserId === params.actorUserId) return;
    if (!(this.prisma as any).notification?.create) return;
    const safeTitle =
      params.title.length <= 200 ? params.title : `${params.title.slice(0, 197)}...`;
    try {
      await (this.prisma as any).notification.create({
        data: {
          recipientUserId: params.recipientUserId,
          triggerType: params.triggerType,
          channel: NotificationChannel.IN_APP_CENTER,
          title: safeTitle,
          message: params.message,
          actionUrl: '/dashboard',
          relatedEntityType: 'additional_works',
          relatedEntityId: params.workId,
          status: NotificationStatus.SENT,
        },
      });
    } catch {
      // Abaikan jika pembuatan notifikasi gagal agar operasi utama tetap aman
    }
  }

  private async isUserOnApprovedLeave(userId: string, workDate: Date): Promise<boolean> {
    if (!(this.prisma as any).leaveRequest?.findFirst) return false;
    try {
      const leave = await (this.prisma as any).leaveRequest.findFirst({
        where: {
          userId,
          status: LeaveStatus.APPROVED,
          startDate: { lte: workDate },
          endDate: { gte: workDate },
        },
        select: { id: true },
      });
      return Boolean(leave);
    } catch {
      return false;
    }
  }

  private async resolveZeroCommitmentReviewRecipients(params: {
    actorUserId: string;
    directManagerId?: string | null;
    functionName?: string | null;
    workDate: Date;
  }): Promise<string[]> {
    const recipientIds = new Set<string>();

    // 1. Cari Reviewer Sementara aktif untuk divisi karyawan (DEC-014 / K-06)
    if (
      params.functionName &&
      (this.prisma as any).temporaryReviewerAssignment?.findMany
    ) {
      try {
        const delegations = await (this.prisma as any).temporaryReviewerAssignment.findMany({
          where: {
            targetFunction: params.functionName,
            effectiveDate: { lte: params.workDate },
            expiryDate: { gte: params.workDate },
          },
          select: { delegateUserId: true },
        });
        for (const del of delegations || []) {
          if (del?.delegateUserId && del.delegateUserId !== params.actorUserId) {
            const delegateOnLeave = await this.isUserOnApprovedLeave(
              del.delegateUserId,
              params.workDate,
            );
            if (!delegateOnLeave) {
              recipientIds.add(del.delegateUserId);
            }
          }
        }
      } catch {
        // Abaikan jika lookup delegasi gagal
      }
    }

    // 2. Cek atasan langsung; bila sedang cuti resmi, naik vertikal N+1 -> Head -> CEO (DEC-014)
    let cursorManagerId = params.directManagerId || null;
    const visited = new Set<string>([params.actorUserId]);
    let depth = 0;

    while (cursorManagerId && !visited.has(cursorManagerId) && depth < 5) {
      visited.add(cursorManagerId);
      depth += 1;
      const managerOnLeave = await this.isUserOnApprovedLeave(cursorManagerId, params.workDate);
      if (!managerOnLeave) {
        recipientIds.add(cursorManagerId);
        break;
      }

      // Atasan sedang cuti -> cari atasan tingkat di atasnya
      if ((this.prisma as any).organizationalAssignment?.findFirst) {
        try {
          const upperOrg = await (this.prisma as any).organizationalAssignment.findFirst({
            where: {
              userId: cursorManagerId,
              effectiveDate: { lte: params.workDate },
              OR: [{ endDate: null }, { endDate: { gte: params.workDate } }],
            },
            orderBy: { effectiveDate: 'desc' },
            select: { directManagerId: true },
          });
          cursorManagerId = upperOrg?.directManagerId || null;
        } catch {
          cursorManagerId = null;
        }
      } else {
        cursorManagerId = null;
      }
    }

    // 3. Fallback terakhir ke Direktur (CEO_MANAGEMENT) bila belum ada penerima aktif
    if (recipientIds.size === 0 && (this.prisma as any).organizationalAssignment?.findMany) {
      try {
        const ceoAssignments = await (this.prisma as any).organizationalAssignment.findMany({
          where: {
            role: CanonicalRole.CEO_MANAGEMENT,
            effectiveDate: { lte: params.workDate },
            OR: [{ endDate: null }, { endDate: { gte: params.workDate } }],
            user: { status: UserStatus.ACTIVE },
          },
          select: { userId: true },
        });
        for (const c of ceoAssignments || []) {
          if (c?.userId && c.userId !== params.actorUserId) {
            recipientIds.add(c.userId);
          }
        }
      } catch {
        // Abaikan jika lookup CEO gagal
      }
    }

    return Array.from(recipientIds);
  }

  private async notifyZeroCommitmentToManager(params: {
    actorUserId: string;
    directManagerId?: string | null;
    functionName?: string | null;
    jobTitle: string;
    workDate: Date;
    workDateStr: string;
    reason: string;
    recordId: string;
  }) {
    if (!(this.prisma as any).notification?.create) return;

    let actorName = 'Anggota Tim';
    if ((this.prisma as any).user?.findUnique) {
      try {
        const actor = await (this.prisma as any).user.findUnique({
          where: { id: params.actorUserId },
          select: { fullName: true },
        });
        if (actor?.fullName) {
          actorName = actor.fullName;
        }
      } catch {
        // Gunakan nama bawaan jika lookup gagal
      }
    }

    const recipientIds = await this.resolveZeroCommitmentReviewRecipients({
      actorUserId: params.actorUserId,
      directManagerId: params.directManagerId,
      functionName: params.functionName,
      workDate: params.workDate,
    });

    if (recipientIds.length === 0) return;

    const rawTitle = `Perlu Pemeriksaan 0 Komitmen: ${actorName}`;
    const safeTitle = rawTitle.length <= 200 ? rawTitle : `${rawTitle.slice(0, 197)}...`;
    const message = `${actorName} (${params.jobTitle}) mengajukan 0 Komitmen untuk tanggal ${params.workDateStr} dengan alasan: "${params.reason}". Silakan periksa di Pulse Dashboard untuk menyetujui, membuka ulang pengisian komitmen (60 menit), atau mencatat sebagai pelanggaran.`;

    for (const recipientUserId of recipientIds) {
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId,
            triggerType: 'ZERO_COMMITMENT_SUBMITTED',
            channel: NotificationChannel.IN_APP_CENTER,
            title: safeTitle,
            message,
            actionUrl: '/dashboard',
            relatedEntityType: 'daily_accountability_records',
            relatedEntityId: params.recordId,
            status: NotificationStatus.SENT,
            sentAt: this.clockService.now(),
          },
        });
      } catch {
        // Abaikan jika pembuatan notifikasi gagal agar operasi utama tetap aman
      }
    }
  }

  private async notifyReopenedMorningResubmitted(params: {
    actorUserId: string;
    reviewerUserId: string;
    workDateStr: string;
    commitmentCount: number;
    recordId: string;
  }) {
    if (!(this.prisma as any).notification?.create) return;
    if (!params.reviewerUserId || params.reviewerUserId === params.actorUserId) return;

    let actorName = 'Anggota Tim';
    if ((this.prisma as any).user?.findUnique) {
      try {
        const actor = await (this.prisma as any).user.findUnique({
          where: { id: params.actorUserId },
          select: { fullName: true },
        });
        if (actor?.fullName) actorName = actor.fullName;
      } catch {
        // Gunakan nama bawaan
      }
    }

    try {
      await (this.prisma as any).notification.create({
        data: {
          recipientUserId: params.reviewerUserId,
          triggerType: 'ZERO_COMMITMENT_REOPENED_SUBMITTED',
          channel: NotificationChannel.IN_APP_CENTER,
          title: `Komitmen Ulang Terkirim: ${actorName}`,
          message: `${actorName} telah mengisi ${params.commitmentCount} Komitmen Pagi pada tanggal ${params.workDateStr} setelah pembukaan ulang pengisian (tercatat status Terlambat).`,
          actionUrl: '/dashboard',
          relatedEntityType: 'daily_accountability_records',
          relatedEntityId: params.recordId,
          status: NotificationStatus.SENT,
          sentAt: this.clockService.now(),
        },
      });
    } catch {
      // Abaikan jika notifikasi gagal
    }
  }

  /**
   * Pemeriksaan & keputusan atasan atas pengajuan 0 Komitmen (Fase 1.4 / R-01, K-04, K-06):
   * 1. APPROVE: disetujui, bebas kewajiban EOD kosong kecuali ada Pekerjaan Tambahan.
   * 2. REJECT_AND_REOPEN: membuka ulang formulir Komitmen Pagi selama 60 menit di hari yang sama.
   * 3. REJECT_AS_VIOLATION: mencatat pelanggaran NO_SUBMISSION ke ComplianceEvent & notifikasi HRGA.
   */
  async reviewZeroCommitment(
    reviewerUserId: string,
    recordId: string,
    dto: ReviewZeroCommitmentDto,
  ) {
    const record = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: { id: recordId },
      include: {
        user: { select: { id: true, fullName: true } },
        commitments: { select: { id: true } },
        additionalWorks: { select: { id: true } },
      },
    });

    if (!record) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Catatan harian tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (record.userId === reviewerUserId) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_ROLE,
        message: 'Anda tidak dapat memeriksa atau menyetujui pengajuan 0 Komitmen milik Anda sendiri.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (this.scopeResolver) {
      await this.scopeResolver.enforceReviewerScope(
        reviewerUserId,
        record.userId,
        new Date(record.workDate),
      );
    }

    if (
      record.morningSubmittedAt == null ||
      record.initialDailyStatus !== DailyRiskStatus.NOT_APPLICABLE_NO_COMMITMENT ||
      (record.commitments && record.commitments.length > 0)
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Catatan harian ini bukan merupakan pengajuan 0 Komitmen yang dapat diperiksa.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const now = this.clockService.now();
    const currentStatus = record.zeroCommitmentReviewStatus;
    const isReopenExpired =
      currentStatus === ZeroCommitmentReviewStatus.REJECTED_REOPENED &&
      record.morningReopenedUntil != null &&
      new Date(record.morningReopenedUntil) <= now;

    const canDecide =
      currentStatus === null ||
      currentStatus === ZeroCommitmentReviewStatus.PENDING ||
      (isReopenExpired && dto.decision === 'REJECT_AS_VIOLATION');

    if (!canDecide) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'Pengajuan 0 Komitmen ini sudah diputuskan sebelumnya.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const trimmedNote = dto.note?.trim() || '';
    if (
      (dto.decision === 'REJECT_AND_REOPEN' || dto.decision === 'REJECT_AS_VIOLATION') &&
      trimmedNote.length < 5
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Alasan atau catatan penolakan wajib diisi minimal 5 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const recordDateStr = new Date(record.workDate).toISOString().split('T')[0];

    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      new Date(recordDateStr),
    );
    const timingConfig = timingPolicy.configurationValues;
    const { currentTimeStr, eodLockCutoff } = this.formatWibTime(timingConfig);

    let reviewerName = 'Atasan';
    if ((this.prisma as any).user?.findUnique) {
      try {
        const rev = await (this.prisma as any).user.findUnique({
          where: { id: reviewerUserId },
          select: { fullName: true },
        });
        if (rev?.fullName) reviewerName = rev.fullName;
      } catch {
        // Gunakan label bawaan
      }
    }

    const employeeName = (record as any).user?.fullName || 'Karyawan';

    if (dto.decision === 'APPROVE') {
      const updated = await this.prisma.$transaction(async (tx: any) => {
        const saved = await tx.dailyAccountabilityRecord.update({
          where: { id: record.id },
          data: {
            zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.APPROVED,
            zeroCommitmentReviewedById: reviewerUserId,
            zeroCommitmentReviewedAt: now,
            zeroCommitmentReviewNote: trimmedNote || null,
            morningReopenedUntil: null,
          },
        });

        if (tx.auditLog?.create) {
          await tx.auditLog.create({
            data: {
              actorUserId: reviewerUserId,
              actionCode: 'ZERO_COMMITMENT_APPROVED',
              relatedEntityType: 'daily_accountability_records',
              relatedEntityId: record.id,
              valueAfter: {
                targetUserId: record.userId,
                workDate: recordDateStr,
                decision: dto.decision,
                note: trimmedNote || null,
              },
            },
          });
        }
        return saved;
      });

      if ((this.prisma as any).notification?.create) {
        try {
          await (this.prisma as any).notification.create({
            data: {
              recipientUserId: record.userId,
              triggerType: 'ZERO_COMMITMENT_APPROVED',
              channel: NotificationChannel.IN_APP_CENTER,
              title: 'Pengajuan 0 Komitmen Disetujui',
              message: `Pengajuan 0 Komitmen Anda pada ${recordDateStr} telah disetujui oleh ${reviewerName}.${trimmedNote ? ` Catatan: "${trimmedNote}"` : ''} Anda tidak wajib mengirim Evaluasi Sore kosong hari ini kecuali ada Pekerjaan Tambahan.`,
              actionUrl: '/daily/morning',
              relatedEntityType: 'daily_accountability_records',
              relatedEntityId: record.id,
              status: NotificationStatus.SENT,
              sentAt: now,
            },
          });
        } catch {
          // Abaikan error notifikasi
        }
      }

      return {
        recordId: updated.id,
        reviewStatus: ZeroCommitmentReviewStatus.APPROVED,
        reviewedAt: now.toISOString(),
        reviewNote: trimmedNote || null,
        morningReopenedUntil: null,
        message: `Pengajuan 0 Komitmen milik ${employeeName} telah disetujui.`,
      };
    }

    if (dto.decision === 'REJECT_AND_REOPEN') {
      if (recordDateStr !== todayStr || record.eodSubmittedAt != null || currentTimeStr > eodLockCutoff) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
          message:
            'Pembukaan ulang pengisian Komitmen Pagi hanya berlaku di hari yang sama sebelum batas kunci Evaluasi Sore. Gunakan pilihan "Tolak sebagai Pelanggaran" jika hari kerja sudah berakhir.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      const [eodHour, eodMin] = eodLockCutoff.split(':').map((v) => Number(v) || 0);
      const eodCutoffDate = new Date(
        `${recordDateStr}T${String(eodHour).padStart(2, '0')}:${String(eodMin).padStart(2, '0')}:00+07:00`,
      );
      const plus60Min = new Date(now.getTime() + 60 * 60 * 1000);
      const reopenedUntil = plus60Min < eodCutoffDate ? plus60Min : eodCutoffDate;

      const reopenDeadlineWib = reopenedUntil.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const updated = await this.prisma.$transaction(async (tx: any) => {
        const saved = await tx.dailyAccountabilityRecord.update({
          where: { id: record.id },
          data: {
            zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.REJECTED_REOPENED,
            zeroCommitmentReviewedById: reviewerUserId,
            zeroCommitmentReviewedAt: now,
            zeroCommitmentReviewNote: trimmedNote,
            morningReopenedUntil: reopenedUntil,
          },
        });

        if (tx.auditLog?.create) {
          await tx.auditLog.create({
            data: {
              actorUserId: reviewerUserId,
              actionCode: 'ZERO_COMMITMENT_REJECTED_REOPENED',
              relatedEntityType: 'daily_accountability_records',
              relatedEntityId: record.id,
              valueAfter: {
                targetUserId: record.userId,
                workDate: recordDateStr,
                decision: dto.decision,
                note: trimmedNote,
                morningReopenedUntil: reopenedUntil.toISOString(),
              },
            },
          });
        }
        return saved;
      });

      if ((this.prisma as any).notification?.create) {
        try {
          await (this.prisma as any).notification.create({
            data: {
              recipientUserId: record.userId,
              triggerType: 'ZERO_COMMITMENT_REJECTED_REOPENED',
              channel: NotificationChannel.IN_APP_CENTER,
              title: '0 Komitmen Ditolak — Segera Isi Komitmen Pagi',
              message: `${reviewerName} menolak pengajuan 0 Komitmen Anda (${recordDateStr}) dan membuka kembali formulir Komitmen Pagi selama 60 menit hingga pukul ${reopenDeadlineWib} WIB. Catatan atasan: "${trimmedNote}". Pengiriman akan tercatat dengan status Terlambat.`,
              actionUrl: '/daily/morning',
              relatedEntityType: 'daily_accountability_records',
              relatedEntityId: record.id,
              status: NotificationStatus.SENT,
              sentAt: now,
            },
          });
        } catch {
          // Abaikan error notifikasi
        }
      }

      return {
        recordId: updated.id,
        reviewStatus: ZeroCommitmentReviewStatus.REJECTED_REOPENED,
        reviewedAt: now.toISOString(),
        reviewNote: trimmedNote,
        morningReopenedUntil: reopenedUntil.toISOString(),
        message: `Formulir Komitmen Pagi milik ${employeeName} dibuka kembali hingga pukul ${reopenDeadlineWib} WIB.`,
      };
    }

    // Branch 3: REJECT_AS_VIOLATION
    const updated = await this.prisma.$transaction(async (tx: any) => {
      const saved = await tx.dailyAccountabilityRecord.update({
        where: { id: record.id },
        data: {
          zeroCommitmentReviewStatus: ZeroCommitmentReviewStatus.REJECTED_VIOLATION,
          zeroCommitmentReviewedById: reviewerUserId,
          zeroCommitmentReviewedAt: now,
          zeroCommitmentReviewNote: trimmedNote,
          morningReopenedUntil: null,
        },
      });

      // Catat peristiwa pelanggaran NO_SUBMISSION ke ComplianceEvent (idempoten per dailyRecord)
      if (tx.complianceEvent?.create) {
        const existingEvent = tx.complianceEvent.findFirst
          ? await tx.complianceEvent.findFirst({
              where: {
                relatedDailyRecordId: record.id,
                stage: ComplianceEventStage.NO_SUBMISSION,
              },
              select: { id: true },
            })
          : null;

        if (!existingEvent) {
          await tx.complianceEvent.create({
            data: {
              userId: record.userId,
              eventDate: new Date(recordDateStr),
              stage: ComplianceEventStage.NO_SUBMISSION,
              relatedDailyRecordId: record.id,
              policySnapshot: {
                source: 'ZERO_COMMITMENT_REJECTED_VIOLATION',
                reviewedByUserId: reviewerUserId,
                reviewerName,
                reviewNote: trimmedNote,
                pointDeductionEligible: true,
              },
              followUpStatus: 'OPEN',
            },
          });
        }
      }

      if (tx.auditLog?.create) {
        await tx.auditLog.create({
          data: {
            actorUserId: reviewerUserId,
            actionCode: 'ZERO_COMMITMENT_REJECTED_VIOLATION',
            relatedEntityType: 'daily_accountability_records',
            relatedEntityId: record.id,
            valueAfter: {
              targetUserId: record.userId,
              workDate: recordDateStr,
              decision: dto.decision,
              note: trimmedNote,
              complianceStage: ComplianceEventStage.NO_SUBMISSION,
            },
          },
        });
      }

      return saved;
    });

    // Notifikasi ke karyawan dan seluruh tim HRGA aktif
    if ((this.prisma as any).notification?.create) {
      try {
        await (this.prisma as any).notification.create({
          data: {
            recipientUserId: record.userId,
            triggerType: 'ZERO_COMMITMENT_VIOLATION',
            channel: NotificationChannel.IN_APP_CENTER,
            title: '0 Komitmen Ditolak sebagai Pelanggaran',
            message: `${reviewerName} menolak pengajuan 0 Komitmen Anda (${recordDateStr}) dan mencatatnya sebagai pelanggaran kepatuhan (Tidak Lapor). Catatan atasan: "${trimmedNote}".`,
            actionUrl: '/daily/morning',
            relatedEntityType: 'daily_accountability_records',
            relatedEntityId: record.id,
            status: NotificationStatus.SENT,
            sentAt: now,
          },
        });
      } catch {
        // Abaikan error notifikasi
      }

      if ((this.prisma as any).organizationalAssignment?.findMany) {
        try {
          const hrgaRows = await (this.prisma as any).organizationalAssignment.findMany({
            where: {
              role: CanonicalRole.HRGA,
              effectiveDate: { lte: new Date(todayStr) },
              OR: [{ endDate: null }, { endDate: { gte: new Date(todayStr) } }],
              user: { status: UserStatus.ACTIVE },
            },
            select: { userId: true },
          });
          const hrgaIds = new Set<string>(
            (hrgaRows || [])
              .map((h: any) => h?.userId)
              .filter((id: any) => Boolean(id) && id !== record.userId && id !== reviewerUserId),
          );
          for (const hrgaUserId of hrgaIds) {
            await (this.prisma as any).notification.create({
              data: {
                recipientUserId: hrgaUserId,
                triggerType: 'ZERO_COMMITMENT_VIOLATION',
                channel: NotificationChannel.IN_APP_CENTER,
                title: `Pelanggaran 0 Komitmen: ${employeeName}`,
                message: `${reviewerName} menolak pengajuan 0 Komitmen milik ${employeeName} (${recordDateStr}) sebagai pelanggaran (Tidak Lapor). Catatan: "${trimmedNote}". Peristiwa telah masuk ke Antrean Kepatuhan HRGA.`,
                actionUrl: '/hrga/compliance',
                relatedEntityType: 'daily_accountability_records',
                relatedEntityId: record.id,
                status: NotificationStatus.SENT,
                sentAt: now,
              },
            });
          }
        } catch {
          // Abaikan error notifikasi HRGA
        }
      }
    }

    return {
      recordId: updated.id,
      reviewStatus: ZeroCommitmentReviewStatus.REJECTED_VIOLATION,
      reviewedAt: now.toISOString(),
      reviewNote: trimmedNote,
      morningReopenedUntil: null,
      message: `Pengajuan 0 Komitmen milik ${employeeName} ditolak dan dicatat ke Antrean Kepatuhan HRGA.`,
    };
  }

  async submitTodayAdditionalWork(userId: string, dto: SubmitAdditionalWorkDto) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const workDate = new Date(todayStr);

    await this.assertNotOnLeaveOrExemption(userId, workDate, 'pekerjaan tambahan');

    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      workDate,
    );
    const timingConfig = timingPolicy.configurationValues;
    const { currentTimeStr, morningLockCutoff, eodLockCutoff } = this.formatWibTime(timingConfig);

    let record = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: {
        userId_workDate: { userId, workDate },
      },
    });

    if (!record) {
      if (currentTimeStr <= morningLockCutoff) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Silakan kirimkan Morning Commitment terlebih dahulu sebelum menambahkan pekerjaan tambahan.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      if (currentTimeStr > eodLockCutoff) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
          message: `Batas waktu EOD hari ini telah berakhir (${eodLockCutoff} WIB) dan formulir terkunci sehingga pekerjaan tambahan tidak dapat ditambahkan.`,
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      record = await this.ensureTodayRecordPostMorningCutoff(userId, workDate, timingConfig);
    }

    return this.submitAdditionalWork(userId, record.id, dto);
  }

  async submitAdditionalWork(userId: string, recordId: string, dto: SubmitAdditionalWorkDto) {
    const record = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: { id: recordId },
    });

    if (!record || record.userId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Catatan akuntabilitas harian tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    if (record.workDate) {
      await this.assertNotOnLeaveOrExemption(
        userId,
        new Date(record.workDate),
        'pekerjaan tambahan',
      );
    }

    await this.assertAdditionalWorkWindowOpen(record);

    if (
      dto.reason === AdditionalWorkReason.MORNING_CUTOFF_MISSED &&
      record.morningSubmittedAt != null
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Alasan "Komitmen Pagi Terlewat" hanya dapat dipilih apabila pengisian Komitmen Pagi hari ini memang terlewat batas waktu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existingCount = await this.prisma.additionalWork.count({
      where: { dailyRecordId: record.id },
    });

    if (existingCount >= 5) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Maksimum 5 tugas tambahan per hari kerja telah terpenuhi.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    if (dto.reason === AdditionalWorkReason.NEWLY_ASSIGNED && !dto.assignedByUserId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pekerjaan dengan alasan Penugasan Baru (NEWLY_ASSIGNED) wajib menyertakan atasan yang menugaskan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.assignedByUserId) {
      await assertUserIsNotIntern(this.prisma, dto.assignedByUserId, 'atasan penugas');
    }

    // Validasi Wajib Cerdas (Smart Mandatory) Bukti Sebelum (Gelombang 2)
    const normalizedBeforeLinks = normalizeEvidenceLinks(dto.beforeEvidenceLinks);
    const beforeEvidenceIds = Array.isArray(dto.beforeEvidenceIds)
      ? dto.beforeEvidenceIds.filter(Boolean)
      : [];
    assertSmartMandatoryBeforeEvidence({
      itemLabel: 'Pekerjaan tambahan',
      beforeEvidenceIds,
      beforeEvidenceLinks: normalizedBeforeLinks,
      referenceLink: dto.referenceLink,
      noBeforeEvidenceDeclared: dto.noBeforeEvidenceDeclared,
    });

    const createdAw = await this.prisma.additionalWork.create({
      data: {
        dailyRecordId: record.id,
        taskText: dto.taskText.trim(),
        reason: dto.reason,
        noBeforeEvidenceDeclared: Boolean(dto.noBeforeEvidenceDeclared),
        assignedByUserId:
          dto.reason === AdditionalWorkReason.NEWLY_ASSIGNED ? dto.assignedByUserId || null : null,
      },
      include: {
        assignedByUser: { select: { id: true, fullName: true, email: true } },
        evidences: {
          select: WORK_EVIDENCE_METADATA_SELECT,
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (createdAw?.id && this.workEvidenceService) {
      await this.workEvidenceService.attachEvidencesInTx(this.prisma, {
        userId,
        stage: EvidenceStage.BEFORE,
        additionalWorkId: createdAw.id,
        evidenceIds: beforeEvidenceIds,
        evidenceLinks: normalizedBeforeLinks,
      });
    }

    const refreshedEvidences =
      createdAw?.id && (this.prisma as any).workEvidence?.findMany
        ? await (this.prisma as any).workEvidence.findMany({
            where: { additionalWorkId: createdAw.id },
            select: WORK_EVIDENCE_METADATA_SELECT,
            orderBy: { createdAt: 'asc' },
          })
        : createdAw?.evidences || [];

    const projectCode = dto.projectCode && dto.projectCode.trim() ? dto.projectCode.trim() : null;
    const linkedBlockerId = dto.linkedBlockerId && dto.linkedBlockerId.trim() ? dto.linkedBlockerId.trim() : null;
    const referenceLink = dto.referenceLink && dto.referenceLink.trim() ? dto.referenceLink.trim() : null;

    if ((projectCode || linkedBlockerId || referenceLink) && createdAw?.id && this.prisma.dailyAccountabilityRecord.update) {
      const currentSnap = (record.orgContextSnapshot as any) || {};
      const additionalWorkMeta = {
        ...(currentSnap.additionalWorkMeta || {}),
        [String(createdAw.id)]: { projectCode, linkedBlockerId, referenceLink },
      };
      await this.prisma.dailyAccountabilityRecord.update({
        where: { id: record.id },
        data: {
          orgContextSnapshot: {
            ...currentSnap,
            additionalWorkMeta,
          },
        },
      });
    }

    if (createdAw?.id) {
      await this.writeAdditionalWorkAuditLog(
        userId,
        'ADDITIONAL_WORK_CREATED',
        createdAw.id,
        null,
        {
          dailyRecordId: record.id,
          taskText: createdAw.taskText,
          reason: createdAw.reason,
          assignedByUserId: createdAw.assignedByUserId || null,
          projectCode,
          linkedBlockerId,
          referenceLink,
          noBeforeEvidenceDeclared: Boolean(dto.noBeforeEvidenceDeclared),
        },
      );
    }

    if (!createdAw) return createdAw;
    return enrichWorkItemWithEvidences(
      {
        ...createdAw,
        evidences: refreshedEvidences,
        projectCode,
        linkedBlockerId,
        referenceLink,
      },
      referenceLink,
    );
  }

  async updateAdditionalWork(userId: string, workId: string, dto: SubmitAdditionalWorkDto) {
    const existing = await (this.prisma.additionalWork as any).findUnique({
      where: { id: workId },
      include: {
        dailyRecord: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
        assignedByUser: { select: { id: true, fullName: true, email: true } },
        evidences: {
          select: WORK_EVIDENCE_METADATA_SELECT,
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!existing || existing.dailyRecord?.userId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pekerjaan tambahan tidak ditemukan atau bukan milik Anda.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await this.assertAdditionalWorkWindowOpen(existing.dailyRecord);

    if (
      dto.reason === AdditionalWorkReason.MORNING_CUTOFF_MISSED &&
      existing.dailyRecord.morningSubmittedAt != null
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Alasan "Komitmen Pagi Terlewat" hanya dapat dipilih apabila pengisian Komitmen Pagi hari ini memang terlewat batas waktu.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.reason === AdditionalWorkReason.NEWLY_ASSIGNED && !dto.assignedByUserId) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Pekerjaan dengan alasan Penugasan Baru (NEWLY_ASSIGNED) wajib menyertakan atasan yang menugaskan.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.assignedByUserId) {
      await assertUserIsNotIntern(this.prisma, dto.assignedByUserId, 'atasan penugas');
    }

    const normalizedBeforeLinks = normalizeEvidenceLinks(dto.beforeEvidenceLinks);
    const existingBeforeFileIds = (existing.evidences || [])
      .filter((e: any) => e.stage === EvidenceStage.BEFORE && e.evidenceType === 'FILE')
      .map((e: any) => e.id);
    const effectiveBeforeIds =
      dto.beforeEvidenceIds !== undefined
        ? dto.beforeEvidenceIds.filter(Boolean)
        : existingBeforeFileIds;

    assertSmartMandatoryBeforeEvidence({
      itemLabel: 'Pekerjaan tambahan',
      beforeEvidenceIds: effectiveBeforeIds,
      beforeEvidenceLinks: normalizedBeforeLinks,
      referenceLink: dto.referenceLink,
      noBeforeEvidenceDeclared: dto.noBeforeEvidenceDeclared,
    });

    const currentSnap = (existing.dailyRecord.orgContextSnapshot as any) || {};
    const prevMeta = currentSnap.additionalWorkMeta?.[String(workId)] || {};
    const valueBefore = {
      taskText: existing.taskText,
      reason: existing.reason,
      assignedByUserId: existing.assignedByUserId || null,
      projectCode: prevMeta.projectCode || null,
      linkedBlockerId: prevMeta.linkedBlockerId || null,
      referenceLink: prevMeta.referenceLink || null,
    };

    const nextAssignedByUserId =
      dto.reason === AdditionalWorkReason.NEWLY_ASSIGNED ? dto.assignedByUserId || null : null;

    const updatedAw = await this.prisma.additionalWork.update({
      where: { id: workId },
      data: {
        taskText: dto.taskText.trim(),
        reason: dto.reason,
        noBeforeEvidenceDeclared: Boolean(dto.noBeforeEvidenceDeclared),
        assignedByUserId: nextAssignedByUserId,
      },
      include: {
        assignedByUser: { select: { id: true, fullName: true, email: true } },
        evidences: {
          select: WORK_EVIDENCE_METADATA_SELECT,
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (this.workEvidenceService) {
      await this.workEvidenceService.attachEvidencesInTx(this.prisma, {
        userId,
        stage: EvidenceStage.BEFORE,
        additionalWorkId: workId,
        evidenceIds: effectiveBeforeIds,
        evidenceLinks: normalizedBeforeLinks,
        replaceExistingLinks: dto.beforeEvidenceLinks !== undefined,
      });
    }

    const refreshedEvidences = (this.prisma as any).workEvidence?.findMany
      ? await (this.prisma as any).workEvidence.findMany({
          where: { additionalWorkId: workId },
          select: WORK_EVIDENCE_METADATA_SELECT,
          orderBy: { createdAt: 'asc' },
        })
      : updatedAw?.evidences || [];

    const projectCode = dto.projectCode && dto.projectCode.trim() ? dto.projectCode.trim() : null;
    const linkedBlockerId = dto.linkedBlockerId && dto.linkedBlockerId.trim() ? dto.linkedBlockerId.trim() : null;
    const referenceLink = dto.referenceLink && dto.referenceLink.trim() ? dto.referenceLink.trim() : null;

    if (this.prisma.dailyAccountabilityRecord.update) {
      const nextMetaMap = { ...(currentSnap.additionalWorkMeta || {}) };
      if (projectCode || linkedBlockerId || referenceLink) {
        nextMetaMap[String(workId)] = { projectCode, linkedBlockerId, referenceLink };
      } else {
        delete nextMetaMap[String(workId)];
      }
      await this.prisma.dailyAccountabilityRecord.update({
        where: { id: existing.dailyRecordId },
        data: {
          orgContextSnapshot: {
            ...currentSnap,
            additionalWorkMeta: nextMetaMap,
          },
        },
      });
    }

    const valueAfter = {
      taskText: updatedAw.taskText,
      reason: updatedAw.reason,
      assignedByUserId: updatedAw.assignedByUserId || null,
      projectCode,
      linkedBlockerId,
      referenceLink,
    };

    await this.writeAdditionalWorkAuditLog(
      userId,
      'ADDITIONAL_WORK_UPDATED',
      workId,
      valueBefore,
      valueAfter,
    );

    const prevManagerId =
      existing.reason === AdditionalWorkReason.NEWLY_ASSIGNED ? existing.assignedByUserId : null;
    const nextManagerId = nextAssignedByUserId;
    const notifyTargets = Array.from(
      new Set([prevManagerId, nextManagerId].filter((id): id is string => Boolean(id))),
    );
    const actorName = existing.dailyRecord?.user?.fullName || 'Anggota Tim';

    for (const targetManagerId of notifyTargets) {
      const isReassignedAway = prevManagerId === targetManagerId && nextManagerId !== targetManagerId;
      const message = isReassignedAway
        ? `${actorName} mengubah rincian atau kategori penugasan tambahan yang sebelumnya merujuk kepada Anda.\nTugas Sebelumnya: "${existing.taskText}"\nTugas Terbaru: "${updatedAw.taskText}"`
        : `${actorName} memperbarui pekerjaan tambahan dari Anda.\nTugas Sebelumnya: "${existing.taskText}"\nTugas Terbaru: "${updatedAw.taskText}"`;

      await this.notifyAssigningManager({
        recipientUserId: targetManagerId,
        actorUserId: userId,
        triggerType: 'ADDITIONAL_WORK_UPDATED',
        title: 'Pekerjaan Tambahan dari Anda Diubah',
        message,
        workId,
      });
    }

    return enrichWorkItemWithEvidences(
      {
        ...updatedAw,
        evidences: refreshedEvidences,
        projectCode,
        linkedBlockerId,
        referenceLink,
      },
      referenceLink,
    );
  }

  async deleteAdditionalWork(userId: string, workId: string, deleteReason: string) {
    const cleanReason = (deleteReason || '').trim();
    if (cleanReason.length < 5) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Alasan penghapusan pekerjaan tambahan wajib diisi minimal 5 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existing = await (this.prisma.additionalWork as any).findUnique({
      where: { id: workId },
      include: {
        dailyRecord: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
        assignedByUser: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!existing || existing.dailyRecord?.userId !== userId) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Pekerjaan tambahan tidak ditemukan atau bukan milik Anda.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await this.assertAdditionalWorkWindowOpen(existing.dailyRecord);

    const currentSnap = (existing.dailyRecord.orgContextSnapshot as any) || {};
    const prevMeta = currentSnap.additionalWorkMeta?.[String(workId)] || {};
    const valueBefore = {
      dailyRecordId: existing.dailyRecordId,
      taskText: existing.taskText,
      reason: existing.reason,
      assignedByUserId: existing.assignedByUserId || null,
      projectCode: prevMeta.projectCode || null,
      linkedBlockerId: prevMeta.linkedBlockerId || null,
      referenceLink: prevMeta.referenceLink || null,
    };

    await (this.prisma.additionalWork as any).delete({
      where: { id: workId },
    });

    if (
      currentSnap.additionalWorkMeta?.[String(workId)] &&
      this.prisma.dailyAccountabilityRecord.update
    ) {
      const nextMetaMap = { ...(currentSnap.additionalWorkMeta || {}) };
      delete nextMetaMap[String(workId)];
      await this.prisma.dailyAccountabilityRecord.update({
        where: { id: existing.dailyRecordId },
        data: {
          orgContextSnapshot: {
            ...currentSnap,
            additionalWorkMeta: nextMetaMap,
          },
        },
      });
    }

    await this.writeAdditionalWorkAuditLog(
      userId,
      'ADDITIONAL_WORK_DELETED',
      workId,
      valueBefore,
      {
        deleted: true,
        deleteReason: cleanReason,
      },
    );

    if (
      existing.reason === AdditionalWorkReason.NEWLY_ASSIGNED &&
      existing.assignedByUserId
    ) {
      const actorName = existing.dailyRecord?.user?.fullName || 'Anggota Tim';
      await this.notifyAssigningManager({
        recipientUserId: existing.assignedByUserId,
        actorUserId: userId,
        triggerType: 'ADDITIONAL_WORK_DELETED',
        title: 'Pekerjaan Tambahan dari Anda Dihapus',
        message: `${actorName} menghapus pekerjaan tambahan yang Anda tugaskan: "${existing.taskText}".\nAlasan Penghapusan: "${cleanReason}"`,
        workId,
      });
    }

    return {
      deleted: true,
      id: workId,
    };
  }

  private prepareEodOutcomeData(
    item: {
      outcome: CommitmentOutcome;
      outcomeReason?: string;
      continuation?: ContinuationStatus;
      continuationReason?: string;
    },
    itemLabel: string,
  ) {
    if (
      item.outcome === CommitmentOutcome.CANCELLED &&
      (!item.outcomeReason || !item.outcomeReason.trim())
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${itemLabel} yang dibatalkan (CANCELLED) wajib menyertakan alasan pembatalan.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const allowsContinuation =
      item.outcome === CommitmentOutcome.PARTIALLY_COMPLETED ||
      item.outcome === CommitmentOutcome.NOT_COMPLETED;

    if (
      allowsContinuation &&
      item.continuation === ContinuationStatus.DO_NOT_CONTINUE &&
      (!item.continuationReason || !item.continuationReason.trim())
    ) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `${itemLabel} yang tidak dilanjutkan (DO_NOT_CONTINUE) wajib menyertakan alasan tidak dilanjutkan.`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    return {
      outcome: item.outcome,
      outcomeReason: item.outcomeReason?.trim() ? item.outcomeReason.trim() : null,
      continuation: allowsContinuation ? item.continuation || null : null,
      continuationReason:
        allowsContinuation && item.continuationReason?.trim()
          ? item.continuationReason.trim()
          : null,
      isEodLocked: true,
    };
  }

  /**
   * Mengirimkan evaluasi hasil akhir hari (EOD Outcome, Prototipe 04).
   * Menegakkan DEC-002, DEC-003 (Larangan keras lock status GREEN!), FR-08..10.
   */
  async submitEodOutcome(userId: string, dto: SubmitEodOutcomeDto) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const inputWorkDate = dto.workDate.split('T')[0];

    const workDate = new Date(inputWorkDate);

    // Penegakan DEC-008 & DEC-018: Pembebasan pelaporan EOD saat cuti resmi atau dispensasi aktif
    await this.assertNotOnLeaveOrExemption(userId, workDate, 'evaluasi sore (EOD)');

    const existingRecord = await this.prisma.dailyAccountabilityRecord.findUnique({
      where: {
        userId_workDate: {
          userId,
          workDate,
        },
      },
      include: {
        zeroCommitmentReviewedBy: {
          select: { id: true, fullName: true },
        },
        commitments: {
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        additionalWorks: {
          include: {
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    // Ambil kebijakan waktu sebelum evaluasi EOD (mendukung Opsi A bila pagi terlewat pasca Cut-Off)
    const timingPolicy = await this.policyService.getActivePolicy(
      PolicyCategory.CHECKIN_TIMING,
      workDate,
    );
    const timingConfig = timingPolicy.configurationValues;
    const { currentTimeStr, morningLockCutoff, eodLockCutoff } = this.formatWibTime(timingConfig);

    const record =
      existingRecord ||
      (inputWorkDate === todayStr &&
      currentTimeStr > morningLockCutoff &&
      currentTimeStr <= eodLockCutoff
        ? await this.ensureTodayRecordPostMorningCutoff(userId, workDate, timingConfig, true)
        : null);

    if (!record) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Catatan akuntabilitas untuk tanggal tersebut tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    // Penegakan DEF-002: Tolak jika EOD Outcome sudah pernah disubmit
    if (record.eodSubmittedAt != null) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
        message: 'EOD Outcome hari ini telah diserahkan dan terkunci. Perubahan data wajib melalui alur permohonan koreksi resmi.',
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    // Penegakan DEC-002: EOD Cut-off Lock pasca 21:00
    if (currentTimeStr > eodLockCutoff) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_CUTOFF_LOCKED,
        message: `Batas waktu pengisian EOD Outcome telah terlewati (${eodLockCutoff} WIB) dan formulir terkunci.`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    // Penegakan FR-10: Penjelasan risiko harian wajib minimal 10 karakter bila status akhir AMBER atau RED
    const requiresDailyRiskExplanation =
      dto.finalDailyStatus === DailyRiskStatus.AMBER ||
      dto.finalDailyStatus === DailyRiskStatus.RED;
    const normalizedDailyRiskExplanation = dto.dailyRiskExplanation?.trim() || '';
    if (requiresDailyRiskExplanation && normalizedDailyRiskExplanation.length < 10) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message:
          'Penjelasan risiko atau kendala harian wajib diisi minimal 10 karakter ketika status akhir hari YELLOW (Waspada) atau RED (Kritis).',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existingCommitmentsMap = new Map<string, any>(
      ((record as any).commitments || []).map((c: any) => [c.id, c]),
    );
    const existingAwMap = new Map<string, any>(
      ((record as any).additionalWorks || []).map((aw: any) => [aw.id, aw]),
    );

    const preparedCommitments = dto.commitmentOutcomes.map((item, idx) => {
      const data = this.prepareEodOutcomeData(item, 'Komitmen');
      const afterEvidenceLinks = normalizeEvidenceLinks(item.afterEvidenceLinks);
      const afterEvidenceIds = Array.isArray(item.afterEvidenceIds)
        ? item.afterEvidenceIds.filter(Boolean)
        : [];
      const existingAfterCount = (
        existingCommitmentsMap.get(item.commitmentId)?.evidences || []
      ).filter((e: any) => e.stage === EvidenceStage.AFTER).length;

      assertSmartMandatoryAfterEvidence({
        itemLabel: `Komitmen #${idx + 1}`,
        outcome: item.outcome,
        afterEvidenceIds,
        afterEvidenceLinks,
        existingAfterCount,
      });

      return {
        commitmentId: item.commitmentId,
        data,
        afterEvidenceIds,
        afterEvidenceLinks,
      };
    });

    const preparedAdditionalWorks = (dto.additionalWorkOutcomes || []).map((item, idx) => {
      const data = this.prepareEodOutcomeData(item, 'Pekerjaan tambahan');
      const afterEvidenceLinks = normalizeEvidenceLinks(item.afterEvidenceLinks);
      const afterEvidenceIds = Array.isArray(item.afterEvidenceIds)
        ? item.afterEvidenceIds.filter(Boolean)
        : [];
      const existingAfterCount = (
        existingAwMap.get(item.additionalWorkId)?.evidences || []
      ).filter((e: any) => e.stage === EvidenceStage.AFTER).length;

      assertSmartMandatoryAfterEvidence({
        itemLabel: `Pekerjaan tambahan #${idx + 1}`,
        outcome: item.outcome,
        afterEvidenceIds,
        afterEvidenceLinks,
        existingAfterCount,
      });

      return {
        additionalWorkId: item.additionalWorkId,
        data,
        afterEvidenceIds,
        afterEvidenceLinks,
      };
    });

    const eodTiming =
      currentTimeStr <= (timingConfig.eodOnTimeCutoff || '17:00')
        ? TimingStatus.ON_TIME
        : TimingStatus.LATE;

    const savedEodRecord = await this.prisma.$transaction(async (tx) => {
      for (const item of preparedCommitments) {
        await tx.commitment.update({
          where: { id: item.commitmentId },
          data: item.data,
        });
        if (this.workEvidenceService) {
          await this.workEvidenceService.attachEvidencesInTx(tx, {
            userId,
            stage: EvidenceStage.AFTER,
            commitmentId: item.commitmentId,
            evidenceIds: item.afterEvidenceIds,
            evidenceLinks: item.afterEvidenceLinks,
          });
        }
      }

      for (const item of preparedAdditionalWorks) {
        await tx.additionalWork.update({
          where: { id: item.additionalWorkId },
          data: item.data,
        });
        if (this.workEvidenceService) {
          await this.workEvidenceService.attachEvidencesInTx(tx, {
            userId,
            stage: EvidenceStage.AFTER,
            additionalWorkId: item.additionalWorkId,
            evidenceIds: item.afterEvidenceIds,
            evidenceLinks: item.afterEvidenceLinks,
          });
        }
      }

      // Update record EOD secara atomic dengan conditional guard (eodSubmittedAt: null)
      // DEC-003: Hak opsi GREEN tetap sah dan dilarang dikunci
      const updatedOrgContext: Record<string, any> = {
        ...((record.orgContextSnapshot as any) || {}),
      };
      if (requiresDailyRiskExplanation && normalizedDailyRiskExplanation) {
        updatedOrgContext.dailyRiskExplanation = normalizedDailyRiskExplanation;
      } else {
        delete updatedOrgContext.dailyRiskExplanation;
      }
      if (dto.tomorrowPriority && dto.tomorrowPriority.trim()) {
        updatedOrgContext.tomorrowPriority = dto.tomorrowPriority.trim();
      }

      const updateResult = await tx.dailyAccountabilityRecord.updateMany({
        where: {
          id: record.id,
          eodSubmittedAt: null, // KRITERIA ATOMIC GUARD: Hanya update jika belum pernah disubmit
        },
        data: {
          eodSubmittedAt: this.clockService.now(),
          eodTiming,
          finalDailyStatus: dto.finalDailyStatus,
          orgContextSnapshot: updatedOrgContext,
        },
      });

      if (updateResult.count === 0) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_ALREADY_SUBMITTED,
          message: 'Evaluasi EOD Outcome hari ini telah ditutup secara resmi dan terkunci. Perubahan data wajib melalui alur permohonan koreksi EOD.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      // Query data segar terbaru yang benar-benar tersimpan di database
      return tx.dailyAccountabilityRecord.findUniqueOrThrow({
        where: { id: record.id },
        include: {
          commitments: {
            orderBy: { sequenceNo: 'asc' },
            include: {
              evidences: {
                select: WORK_EVIDENCE_METADATA_SELECT,
                orderBy: { createdAt: 'asc' },
              },
            },
          },
          additionalWorks: {
            orderBy: { createdAt: 'asc' },
            include: {
              assignedByUser: { select: { id: true, fullName: true } },
              evidences: {
                select: WORK_EVIDENCE_METADATA_SELECT,
                orderBy: { createdAt: 'asc' },
              },
            },
          },
        },
      });
    });

    const snap = (savedEodRecord?.orgContextSnapshot as any) || {};
    const awMeta = snap.additionalWorkMeta || {};
    return {
      ...savedEodRecord,
      commitments: (savedEodRecord?.commitments || []).map((c: any) =>
        enrichWorkItemWithEvidences(c, c.referenceLink),
      ),
      additionalWorks: (savedEodRecord?.additionalWorks || []).map((aw: any) =>
        enrichWorkItemWithEvidences(aw, awMeta[String(aw.id)]?.referenceLink || null),
      ),
    };
  }

  /**
   * Mengambil riwayat log mingguan karyawan.
   */
  async getWeeklyHistory(userId: string, startDate?: string, endDate?: string) {
    let start: Date;
    let end: Date;

    if (startDate && endDate) {
      start = new Date(startDate);
      end = new Date(endDate);
    } else {
      // Default: 7 hari terakhir berdasarkan tanggal hari ini di Asia/Jakarta (WIB)
      const todayStr = this.clockService.todayString('Asia/Jakarta');
      end = new Date(`${todayStr}T00:00:00.000Z`);
      start = new Date(end);
      start.setUTCDate(start.getUTCDate() - 6);
    }

    const rawRecords = await this.prisma.dailyAccountabilityRecord.findMany({
      where: {
        userId,
        workDate: {
          gte: start,
          lte: end,
        },
      },
      include: {
        zeroCommitmentReviewedBy: {
          select: { id: true, fullName: true },
        },
        commitments: {
          orderBy: { sequenceNo: 'asc' },
          include: {
            blockers: true,
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        additionalWorks: {
          orderBy: { createdAt: 'asc' },
          include: {
            assignedByUser: { select: { id: true, fullName: true } },
            evidences: {
              select: WORK_EVIDENCE_METADATA_SELECT,
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
      orderBy: { workDate: 'desc' },
    });

    const records = (rawRecords || []).map((r: any) => {
      const snap = (r.orgContextSnapshot as any) || {};
      const awMeta = snap.additionalWorkMeta || {};
      return {
        ...r,
        commitments: (r.commitments || []).map((c: any) =>
          enrichWorkItemWithEvidences(c, c.referenceLink),
        ),
        additionalWorks: (r.additionalWorks || []).map((aw: any) => {
          const meta = awMeta[String(aw.id)] || {};
          const legacyRef = meta.referenceLink || null;
          return enrichWorkItemWithEvidences(
            {
              ...aw,
              projectCode: meta.projectCode || null,
              linkedBlockerId: meta.linkedBlockerId || null,
              referenceLink: legacyRef,
            },
            legacyRef,
          );
        }),
      };
    });

    // Ringkasan KPI
    const totalDays = records.length;
    const onTimeSubmissions = records.filter(
      (r) => r.morningTiming === TimingStatus.ON_TIME,
    ).length;
    const greenDays = records.filter(
      (r) => r.finalDailyStatus === DailyRiskStatus.GREEN,
    ).length;
    const amberDays = records.filter(
      (r) => r.finalDailyStatus === DailyRiskStatus.AMBER,
    ).length;
    const redDays = records.filter(
      (r) => r.finalDailyStatus === DailyRiskStatus.RED,
    ).length;

    const [recordedLeaves, recordedExemptions] = await Promise.all([
      (this.prisma as any).leaveRequest?.findMany
        ? this.prisma.leaveRequest.findMany({
            where: {
              userId,
              status: LeaveStatus.APPROVED,
            },
            include: {
              reviewedBy: { select: { id: true, fullName: true } },
            },
            orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
            take: 25,
          })
        : Promise.resolve([]),
      (this.prisma as any).boundedExemption?.findMany
        ? (this.prisma as any).boundedExemption.findMany({
            where: { userId },
            include: {
              createdByUser: { select: { id: true, fullName: true } },
            },
            orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
            take: 25,
          })
        : Promise.resolve([]),
    ]);

    return {
      dateRange: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
      },
      kpi: {
        totalDays,
        onTimeSubmissions,
        onTimeRate: totalDays > 0 ? Math.round((onTimeSubmissions / totalDays) * 100) : 0,
        greenDays,
        amberDays,
        redDays,
      },
      records,
      recordedLeaves: recordedLeaves || [],
      recordedExemptions: recordedExemptions || [],
    };
  }
}

