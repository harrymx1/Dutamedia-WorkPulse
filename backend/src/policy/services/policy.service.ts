import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ClockService } from '../../common/time/clock.service';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';
import {
  CanonicalRole,
  NotificationChannel,
  PolicyCategory,
  UserStatus,
} from '@prisma/client';
import { CreatePolicyVersionDto } from '../dto/create-policy-version.dto';
import { AssignPolicyOwnerDto } from '../dto/assign-policy-owner.dto';
import { UpdatePolicyOwnerDto } from '../dto/update-policy-owner.dto';
import {
  CANONICAL_POLICY_FALLBACKS,
  CANONICAL_ROLE_KEYS,
  HolidayWorkExpectationsConfig,
  formatCanonicalDivisionLabel,
  normalizeCanonicalDivisionKey,
  normalizeHolidayWorkExpectations,
} from '../policy.constants';
import {
  getActiveDivisionCodes,
  isActiveDivisionCode,
  isKnownDivisionCode,
  normalizeDivisionCode,
} from '../../organization/constants/division.defaults';
import { ensurePolicyOwnersBaselineSynced } from '../policy-owner-sync.util';
import { assertUserIsNotIntern } from '../../organization/utils/employment-status.util';

@Injectable()
export class PolicyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  /**
   * Memformat tanggal ke YYYY-MM-DD sesuai zona waktu Asia/Jakarta (WIB).
   */
  private formatDateYmdWib(date?: Date): string {
    if (!date && typeof this.clockService.todayString === 'function') {
      return this.clockService.todayString('Asia/Jakarta');
    }
    const d = date || this.clockService.now();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  }

  /**
   * Memastikan pemanggil berhak melihat konfigurasi kebijakan, pemilik kebijakan, dan jejak audit:
   * Direktur (CEO_MANAGEMENT), System Admin, atau Pemilik Kebijakan aktif pada kategori mana pun.
   */
  async assertCanViewPolicies(user?: { id?: string; role?: string }): Promise<void> {
    if (!user?.id) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_ROLE,
        message: 'Akses ditolak. Silakan masuk terlebih dahulu.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    if (
      user.role === CanonicalRole.SYSTEM_ADMIN ||
      user.role === CanonicalRole.CEO_MANAGEMENT
    ) {
      return;
    }

    const todayStr = this.formatDateYmdWib();
    const today = new Date(todayStr);
    await ensurePolicyOwnersBaselineSynced(this.prisma, today);

    const activeOwner = await this.prisma.policyOwnerAssignment.findFirst({
      where: {
        userId: user.id,
        effectiveDate: { lte: today },
        OR: [{ endDate: null }, { endDate: { gte: today } }],
      },
      select: { id: true },
    });

    if (!activeOwner) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_ROLE,
        message:
          'Akses ditolak. Halaman Pengaturan Kebijakan hanya dapat diakses oleh Direktur, Admin Sistem, atau Pemilik Kebijakan aktif.',
        statusCode: HttpStatus.FORBIDDEN,
      });
    }
  }

  /**
   * Memvalidasi parameter angka, urutan jam, serta proteksi hak pilih GREEN per kategori kebijakan.
   */
  private validateConfigurationValues(
    category: PolicyCategory,
    cfg: Record<string, any>,
  ): void {
    const assertIntInRange = (
      value: any,
      min: number,
      max: number,
      label: string,
    ): number => {
      const num = Number(value);
      if (!Number.isInteger(num) || num < min || num > max) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `${label} harus berupa bilangan bulat antara ${min} hingga ${max}.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      return num;
    };

    const assertTimeFormat = (value: any, label: string): void => {
      const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (typeof value !== 'string' || !hhmmRegex.test(value)) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: `${label} harus berformat jam HH:mm yang valid.`,
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
    };

    if (category === PolicyCategory.CHECKIN_TIMING) {
      const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
      const timeFields: Array<[string, string]> = [
        ['morningOnTimeCutoff', 'Batas Tepat Waktu Pagi'],
        ['morningLockCutoff', 'Batas Kunci Pengisian Pagi (Cut-Off)'],
        ['eodOnTimeCutoff', 'Batas Tepat Waktu Sore (EOD)'],
        ['eodLockCutoff', 'Batas Kunci Pengisian Sore (Cut-Off)'],
        ['holidayExpectedMorningOnTimeCutoff', 'Batas Tepat Waktu Pagi Kelompok Tanggal Merah'],
        ['holidayExpectedMorningLockCutoff', 'Batas Kunci Pagi Kelompok Tanggal Merah'],
        ['optionalWorkdayMorningLockCutoff', 'Batas Kunci Pagi Akhir Pekan / Sukarela Tanggal Merah'],
      ];

      for (const [key, label] of timeFields) {
        if (cfg[key] !== undefined && cfg[key] !== null) {
          if (typeof cfg[key] !== 'string' || !hhmmRegex.test(cfg[key])) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `${label} harus berformat jam HH:mm yang valid.`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
        }
      }

      if (
        cfg.morningOnTimeCutoff &&
        cfg.morningLockCutoff &&
        cfg.morningLockCutoff <= cfg.morningOnTimeCutoff
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Batas Kunci Pengisian Pagi (Cut-Off) harus lebih lambat daripada Batas Tepat Waktu Pagi.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      if (
        cfg.morningLockCutoff &&
        cfg.eodOnTimeCutoff &&
        cfg.eodOnTimeCutoff <= cfg.morningLockCutoff
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Batas Tepat Waktu Sore (EOD) harus lebih lambat daripada Batas Kunci Pengisian Pagi.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      if (
        cfg.eodOnTimeCutoff &&
        cfg.eodLockCutoff &&
        cfg.eodLockCutoff <= cfg.eodOnTimeCutoff
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Batas Kunci Pengisian Sore (Cut-Off) harus lebih lambat daripada Batas Tepat Waktu Sore (EOD).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      if (
        cfg.holidayExpectedMorningOnTimeCutoff &&
        cfg.holidayExpectedMorningLockCutoff &&
        cfg.holidayExpectedMorningLockCutoff <= cfg.holidayExpectedMorningOnTimeCutoff
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Batas Kunci Pagi Kelompok Tanggal Merah harus lebih lambat daripada Batas Tepat Waktu Pagi Kelompok Tanggal Merah.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const effectiveEodLock = cfg.eodLockCutoff || '21:00';
      if (
        cfg.holidayExpectedMorningLockCutoff &&
        cfg.holidayExpectedMorningLockCutoff > effectiveEodLock
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Batas Kunci Pagi Kelompok Tanggal Merah tidak boleh melampaui Batas Kunci Pengisian Sore (Cut-Off).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      if (
        cfg.optionalWorkdayMorningLockCutoff &&
        cfg.optionalWorkdayMorningLockCutoff > effectiveEodLock
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Batas Kunci Pagi Akhir Pekan / Sukarela Tanggal Merah tidak boleh melampaui Batas Kunci Pengisian Sore (Cut-Off).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      if (cfg.holidayWorkExpectations !== undefined && cfg.holidayWorkExpectations !== null) {
        if (
          typeof cfg.holidayWorkExpectations !== 'object' ||
          Array.isArray(cfg.holidayWorkExpectations)
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Pengaturan Kelompok Diwajarkan Masuk Tanggal Merah harus berupa objek yang valid.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        const normalizedExp = normalizeHolidayWorkExpectations(cfg.holidayWorkExpectations);
        const validActiveDivs: string[] = [];
        for (const div of normalizedExp.divisions) {
          const code = normalizeDivisionCode(div);
          if (!isKnownDivisionCode(code)) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `Kode divisi "${div}" pada Kelompok Diwajarkan Masuk Tanggal Merah tidak dikenali.`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          if (isActiveDivisionCode(code) && !validActiveDivs.includes(code)) {
            validActiveDivs.push(code);
          }
        }
        normalizedExp.divisions = validActiveDivs;
        for (const role of normalizedExp.roles) {
          if (!CANONICAL_ROLE_KEYS.includes(role as any)) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `Kode peran "${role}" pada Kelompok Diwajarkan Masuk Tanggal Merah tidak dikenali.`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
        }
        cfg.holidayWorkExpectations = normalizedExp;
      }
      return;
    }

    if (category === PolicyCategory.HOLIDAY_WORK_POLICY) {
      if (cfg.holidayExpectedMorningOnTimeCutoff !== undefined) {
        assertTimeFormat(
          cfg.holidayExpectedMorningOnTimeCutoff,
          'Batas Tepat Waktu Pagi Kelompok Tanggal Merah',
        );
      }
      if (cfg.holidayExpectedMorningLockCutoff !== undefined) {
        assertTimeFormat(
          cfg.holidayExpectedMorningLockCutoff,
          'Batas Kunci Pagi Kelompok Tanggal Merah',
        );
      }
      if (cfg.optionalWorkdayMorningLockCutoff !== undefined) {
        assertTimeFormat(
          cfg.optionalWorkdayMorningLockCutoff,
          'Batas Kunci Pagi Akhir Pekan / Sukarela Tanggal Merah',
        );
      }
      if (
        cfg.holidayExpectedMorningOnTimeCutoff &&
        cfg.holidayExpectedMorningLockCutoff &&
        cfg.holidayExpectedMorningLockCutoff <= cfg.holidayExpectedMorningOnTimeCutoff
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Batas Kunci Pagi Kelompok Tanggal Merah harus lebih lambat daripada Batas Tepat Waktu Pagi Kelompok Tanggal Merah.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (cfg.holidayWorkExpectations !== undefined && cfg.holidayWorkExpectations !== null) {
        if (
          typeof cfg.holidayWorkExpectations !== 'object' ||
          Array.isArray(cfg.holidayWorkExpectations)
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Pengaturan Kelompok Diwajarkan Masuk Tanggal Merah harus berupa objek yang valid.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        const normalizedExp = normalizeHolidayWorkExpectations(cfg.holidayWorkExpectations);
        const validActiveDivs: string[] = [];
        for (const div of normalizedExp.divisions) {
          const code = normalizeDivisionCode(div);
          if (!isKnownDivisionCode(code)) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `Kode divisi "${div}" pada Kelompok Diwajarkan Masuk Tanggal Merah tidak dikenali.`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          if (isActiveDivisionCode(code) && !validActiveDivs.includes(code)) {
            validActiveDivs.push(code);
          }
        }
        normalizedExp.divisions = validActiveDivs;
        for (const role of normalizedExp.roles) {
          if (!CANONICAL_ROLE_KEYS.includes(role as any)) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `Kode peran "${role}" pada Kelompok Diwajarkan Masuk Tanggal Merah tidak dikenali.`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
        }
        cfg.holidayWorkExpectations = normalizedExp;
      }
      return;
    }

    if (category === PolicyCategory.BLOCKER_SLA) {
      let l1: number | undefined;
      let l2: number | undefined;
      if (cfg.level1Hours !== undefined) {
        l1 = assertIntInRange(cfg.level1Hours, 1, 24, 'Batas Respon Jenjang Pertama');
      }
      if (cfg.level2Hours !== undefined) {
        l2 = assertIntInRange(cfg.level2Hours, 1, 48, 'Batas Penanganan Jenjang Lanjutan');
      }
      if (cfg.autoEscalateAfterHours !== undefined) {
        assertIntInRange(
          cfg.autoEscalateAfterHours,
          1,
          24,
          'Batas Waktu Naik ke Atasan Berikutnya',
        );
      }
      if (l1 !== undefined && l2 !== undefined && l2 < l1) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Batas Penanganan Jenjang Lanjutan tidak boleh lebih pendek daripada Batas Respon Jenjang Pertama.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (cfg.operatingHoursStart !== undefined && cfg.operatingHoursStart !== null) {
        if (typeof cfg.operatingHoursStart !== 'string' || !hhmmRegex.test(cfg.operatingHoursStart)) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Jam Mulai Operasional harus berformat HH:mm yang valid.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }
      if (cfg.operatingHoursEnd !== undefined && cfg.operatingHoursEnd !== null) {
        if (typeof cfg.operatingHoursEnd !== 'string' || !hhmmRegex.test(cfg.operatingHoursEnd)) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Jam Selesai Operasional harus berformat HH:mm yang valid.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }
      if (
        cfg.operatingHoursStart &&
        cfg.operatingHoursEnd &&
        cfg.operatingHoursEnd <= cfg.operatingHoursStart
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Jam Selesai Operasional harus lebih lambat daripada Jam Mulai Operasional.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (cfg.operatingDays !== undefined) {
        if (
          !Array.isArray(cfg.operatingDays) ||
          cfg.operatingDays.length === 0 ||
          cfg.operatingDays.some((d: any) => !Number.isInteger(Number(d)) || Number(d) < 0 || Number(d) > 6)
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Hari kerja operasional harus berisi minimal 1 hari kerja (0-6).',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }
      if (cfg.autoEmergencyImpacts !== undefined) {
        if (
          !Array.isArray(cfg.autoEmergencyImpacts) ||
          cfg.autoEmergencyImpacts.some((v: any) => typeof v !== 'string' || !v.trim())
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Daftar dampak otomatis Darurat 24/7 harus berupa teks kode dampak yang valid.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }
      return;
    }

    if (category === PolicyCategory.COMPLIANCE_THRESHOLD) {
      if (cfg.carryOverAmberDays !== undefined) {
        assertIntInRange(
          cfg.carryOverAmberDays,
          1,
          10,
          'Ambang Saran Kuning (YELLOW) Tugas Berlanjut',
        );
      }
      if (cfg.allowGreenWithCarryOver === false) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Hak memilih status GREEN tidak boleh dikunci melalui pengaturan kebijakan.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (cfg.allowGreenWithCarryOver === undefined) {
        cfg.allowGreenWithCarryOver = true;
      }
      if (cfg.divisionCommitmentLimits !== undefined && cfg.divisionCommitmentLimits !== null) {
        if (
          typeof cfg.divisionCommitmentLimits !== 'object' ||
          Array.isArray(cfg.divisionCommitmentLimits)
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Pengaturan batas komitmen per divisi harus berupa daftar objek divisi yang valid.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }

        const normalizedLimits: Record<
          string,
          { minCommitmentsPerDay: number; maxCommitmentsPerDay: number }
        > = {};

        for (const [divKey, rawLimit] of Object.entries(cfg.divisionCommitmentLimits)) {
          const normalizedKey = normalizeDivisionCode(divKey);
          if (!isKnownDivisionCode(normalizedKey)) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `Kode divisi "${divKey}" tidak dikenali dalam pengaturan batas komitmen.`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          if (!isActiveDivisionCode(normalizedKey)) {
            continue;
          }
          if (!rawLimit || typeof rawLimit !== 'object' || Array.isArray(rawLimit)) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `Pengaturan batas komitmen untuk divisi ${formatCanonicalDivisionLabel(normalizedKey)} tidak valid.`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          const divLabel = formatCanonicalDivisionLabel(normalizedKey);
          const minVal = assertIntInRange(
            (rawLimit as any).minCommitmentsPerDay,
            1,
            10,
            `Batas Minimal Komitmen Divisi ${divLabel}`,
          );
          const maxVal = assertIntInRange(
            (rawLimit as any).maxCommitmentsPerDay,
            1,
            10,
            `Batas Maksimal Komitmen Divisi ${divLabel}`,
          );
          if (minVal > maxVal) {
            throw new AppException({
              code: ErrorCode.VALIDATION_FAILED,
              message: `Batas Minimal Komitmen Divisi ${divLabel} (${minVal}) tidak boleh lebih besar daripada Batas Maksimalnya (${maxVal}).`,
              statusCode: HttpStatus.BAD_REQUEST,
            });
          }
          normalizedLimits[normalizedKey] = {
            minCommitmentsPerDay: minVal,
            maxCommitmentsPerDay: maxVal,
          };
        }

        cfg.divisionCommitmentLimits = normalizedLimits;
      }
      return;
    }

    if (category === PolicyCategory.COMMITMENT_QUOTA) {
      if (cfg.divisionCommitmentLimits === undefined || cfg.divisionCommitmentLimits === null) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pengaturan batas komitmen per divisi wajib diisi.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }
      if (
        typeof cfg.divisionCommitmentLimits !== 'object' ||
        Array.isArray(cfg.divisionCommitmentLimits)
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pengaturan batas komitmen per divisi harus berupa daftar objek divisi yang valid.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const normalizedLimits: Record<
        string,
        { minCommitmentsPerDay: number; maxCommitmentsPerDay: number }
      > = {};

      for (const [divKey, rawLimit] of Object.entries(cfg.divisionCommitmentLimits)) {
        const normalizedKey = normalizeDivisionCode(divKey);
        if (!isKnownDivisionCode(normalizedKey)) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Kode divisi "${divKey}" tidak dikenali dalam pengaturan batas komitmen.`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        if (!isActiveDivisionCode(normalizedKey)) {
          continue;
        }
        if (!rawLimit || typeof rawLimit !== 'object' || Array.isArray(rawLimit)) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Pengaturan batas komitmen untuk divisi ${formatCanonicalDivisionLabel(normalizedKey)} tidak valid.`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        const divLabel = formatCanonicalDivisionLabel(divKey);
        const minVal = assertIntInRange(
          (rawLimit as any).minCommitmentsPerDay,
          1,
          10,
          `Batas Minimal Komitmen Divisi ${divLabel}`,
        );
        const maxVal = assertIntInRange(
          (rawLimit as any).maxCommitmentsPerDay,
          1,
          10,
          `Batas Maksimal Komitmen Divisi ${divLabel}`,
        );
        if (minVal > maxVal) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Batas Minimal Komitmen Divisi ${divLabel} (${minVal}) tidak boleh lebih besar daripada Batas Maksimalnya (${maxVal}).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        normalizedLimits[divKey] = {
          minCommitmentsPerDay: minVal,
          maxCommitmentsPerDay: maxVal,
        };
      }

      cfg.divisionCommitmentLimits = normalizedLimits;
      cfg.zeroCommitmentRequiresReason = true;
      return;
    }

    if (category === PolicyCategory.CORRECTION_WINDOW) {
      if (cfg.maxCorrectionDays !== undefined) {
        assertIntInRange(
          cfg.maxCorrectionDays,
          1,
          30,
          'Batas Jendela Pengajuan Koreksi',
        );
      }
      return;
    }

    if (category === PolicyCategory.NOTIFICATION_REMINDER_THRESHOLD) {
      if (cfg.morningReminderMinutesBefore !== undefined) {
        assertIntInRange(
          cfg.morningReminderMinutesBefore,
          5,
          180,
          'Pengingat Pagi',
        );
      }
      if (cfg.eodReminderMinutesBefore !== undefined) {
        assertIntInRange(
          cfg.eodReminderMinutesBefore,
          5,
          180,
          'Pengingat Sore EOD',
        );
      }
      if (cfg.slaWarningPercent !== undefined) {
        assertIntInRange(
          cfg.slaWarningPercent,
          10,
          99,
          'Ambang Peringatan Batas Waktu Kendala',
        );
      }
      return;
    }

    if (category === PolicyCategory.POINT_SYSTEM) {
      if (
        cfg.validationMode !== undefined &&
        cfg.validationMode !== 'MODE_1_MANUAL' &&
        cfg.validationMode !== 'MODE_1_SHADOW_AI' &&
        cfg.validationMode !== 'MODE_2_AI'
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Mode validasi bobot harus salah satu dari: Mode 1 (Pemeriksaan Atasan), Mode 1 + Uji Akurasi AI di Belakang Layar, atau Mode 2 (Otomatis AI + Pengaman Atasan).',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      if (cfg.aiConfidenceThreshold !== undefined) {
        assertIntInRange(
          cfg.aiConfidenceThreshold,
          50,
          99,
          'Batas Minimal Keyakinan Rekomendasi AI (%)',
        );
      }

      if (cfg.aiDailyUserLimit !== undefined) {
        assertIntInRange(
          cfg.aiDailyUserLimit,
          5,
          50,
          'Batas Permintaan Saran AI per Karyawan per Hari',
        );
      }

      if (cfg.aiCacheTtlHours !== undefined) {
        assertIntInRange(
          cfg.aiCacheTtlHours,
          1,
          72,
          'Lama Simpan Sementara Hasil AI (Jam)',
        );
      }

      if (
        cfg.aiRequireReviewOnVeryHigh !== undefined &&
        typeof cfg.aiRequireReviewOnVeryHigh !== 'boolean'
      ) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Pengaturan Bobot Very High Wajib Diperiksa Atasan harus berupa pilihan aktif/nonaktif.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      if (cfg.pointsEffectiveStartDate !== undefined) {
        if (
          typeof cfg.pointsEffectiveStartDate !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(cfg.pointsEffectiveStartDate.trim())
        ) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: 'Tanggal Mulai Berlaku Sistem Poin harus berformat YYYY-MM-DD.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      if (cfg.monthlyClosingWorkday !== undefined) {
        assertIntInRange(
          cfg.monthlyClosingWorkday,
          1,
          10,
          'Hari Kerja Tutup Buku Akhir Bulan',
        );
      }

      if (cfg.targetPointsJuniorIntern !== undefined) {
        assertIntInRange(cfg.targetPointsJuniorIntern, 50, 2000, 'Target Bulanan Magang / Junior');
      }
      if (cfg.targetPointsStaffSenior !== undefined) {
        assertIntInRange(cfg.targetPointsStaffSenior, 50, 2000, 'Target Bulanan Staf / Senior');
      }
      if (cfg.targetPointsLeadManagement !== undefined) {
        assertIntInRange(cfg.targetPointsLeadManagement, 50, 2000, 'Target Bulanan Lead / Head / PM');
      }

      const fallbackPt = CANONICAL_POLICY_FALLBACKS[PolicyCategory.POINT_SYSTEM];
      const base = {
        ...fallbackPt.basePoints,
        ...(cfg.basePoints && typeof cfg.basePoints === 'object' ? cfg.basePoints : {}),
      };
      const baseLow = assertIntInRange(base.LOW, 1, 200, 'Poin Dasar Low');
      const baseMed = assertIntInRange(base.MEDIUM, 1, 200, 'Poin Dasar Medium');
      const baseHigh = assertIntInRange(base.HIGH, 1, 200, 'Poin Dasar High');
      const baseVeryHigh = assertIntInRange(base.VERY_HIGH, 1, 200, 'Poin Dasar Very High');

      if (!(baseLow < baseMed && baseMed < baseHigh && baseHigh < baseVeryHigh)) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message: 'Urutan nilai poin dasar wajib menanjak: Low < Medium < High < Very High.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const partial = {
        ...fallbackPt.partialInstallments,
        ...(cfg.partialInstallments && typeof cfg.partialInstallments === 'object'
          ? cfg.partialInstallments
          : {}),
      };
      const baseByWeight: Record<'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH', number> = {
        LOW: baseLow,
        MEDIUM: baseMed,
        HIGH: baseHigh,
        VERY_HIGH: baseVeryHigh,
      };
      for (const wKey of ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH'] as const) {
        const pair = partial[wKey];
        if (!Array.isArray(pair) || pair.length !== 2) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Cicilan Sebagian untuk bobot ${wKey} harus berisi tepat 2 angka (Hari 1 dan Hari 2).`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
        const h1 = assertIntInRange(pair[0], 0, 199, `Cicilan Hari 1 (${wKey})`);
        const h2 = assertIntInRange(pair[1], 0, 199, `Cicilan Hari 2 (${wKey})`);
        if (h1 + h2 >= baseByWeight[wKey]) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message: `Total cicilan Hari 1 + Hari 2 untuk bobot ${wKey} (${h1 + h2}) harus lebih kecil dari poin dasarnya (${baseByWeight[wKey]}) agar tetap ada sisa poin saat Selesai.`,
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      const intChecks: Array<[any, number, number, string]> = [
        [cfg.priorityBonusLowMedium, 0, 100, 'Bonus Prioritas Tinggi (Low/Medium)'],
        [cfg.priorityBonusHighVeryHigh, 0, 100, 'Bonus Prioritas Tinggi (High/Very High)'],
        [cfg.maxSelfHighPriorityPerDay, 1, 10, 'Batas Pilihan Prioritas Tinggi Sendiri per Hari'],
        [cfg.disciplineOnTimePoints, 0, 20, 'Poin Disiplin Check-In Tepat Waktu'],
        [cfg.overtimeBonusPoints, 0, 50, 'Tambahan Poin Lembur'],
        [cfg.holidayWorkBonusPoints, 0, 50, 'Tambahan Poin Kerja Tanggal Merah'],
        [cfg.blockerFastBonusLowMedium, 0, 50, 'Bonus Cepat Tanggap Blocker (Low/Medium)'],
        [cfg.blockerFastBonusHighCritical, 0, 50, 'Bonus Cepat Tanggap Blocker (High/Critical)'],
        [cfg.blockerCrossDivisionBonus, 0, 50, 'Bonus Bantuan Lintas Divisi'],
        [cfg.blockerPartialSupportPoints, 0, 50, 'Poin Membantu Sebagian Blocker'],
        [cfg.blockerAutoApproveWorkdays, 1, 10, 'Batas Hari Kerja Cair Otomatis Blocker'],
        [cfg.penaltyNoSubmissionOneSession, 0, 50, 'Pengurangan Tidak Lapor 1 Sesi'],
        [cfg.penaltyNoSubmissionFullDay, 0, 100, 'Pengurangan Tidak Lapor Seharian'],
        [cfg.penaltyCarryOverPerDay, 0, 50, 'Pengurangan Tugas Berlanjut per Hari'],
        [cfg.penaltyBlockerInternalPauseOverdue, 0, 50, 'Pengurangan Jeda Internal Lewat Janji'],
        [cfg.penaltyHiddenRiskTeam, 0, 100, 'Pengurangan Menyembunyikan Risiko (Tim)'],
        [cfg.penaltyHiddenRiskCritical, 0, 150, 'Pengurangan Menyembunyikan Risiko (Kritis)'],
        [cfg.penaltyFakeOrSplitManipulation, 0, 100, 'Pengurangan Bukti Palsu / Manipulasi'],
        [cfg.maxSelfLowTasksBeforeReview, 1, 20, 'Batas Tugas Low Buatan Sendiri Sebelum Diperiksa'],
        [cfg.sameTopicLowTasksThreshold, 2, 10, 'Ambang Tugas Low Topik Sama per Hari'],
        [cfg.abnormalNewHighPerDayThreshold, 1, 10, 'Ambang Tugas High Baru per Hari'],
        [cfg.abnormalWeeklyHeavyRatioPercent, 20, 100, 'Ambang Porsi Tugas Berat Mingguan (%)'],
        [cfg.minWeeklyTasksForHeavyRatio, 2, 20, 'Minimal Tugas Mingguan untuk Hitung Rasio'],
        [cfg.managerManualAdjustmentLimit, 5, 100, 'Batas Penyesuaian Manual Head / Atasan'],
        [cfg.pmProjectAdjustmentLimit, 5, 100, 'Batas Penyesuaian Proyek oleh PM'],
        [cfg.disputeWindowWorkdays, 1, 10, 'Jendela Klarifikasi / Banding Karyawan (Hari Kerja)'],
        [cfg.overtimeReportWindowWorkdays, 1, 5, 'Batas Kirim Laporan Lembur (Hari Kerja)'],
      ];
      for (const [val, min, max, label] of intChecks) {
        if (val !== undefined) {
          assertIntInRange(val, min, max, label);
        }
      }

      if (cfg.blockerBasePoints && typeof cfg.blockerBasePoints === 'object') {
        assertIntInRange(cfg.blockerBasePoints.LOW ?? 8, 0, 100, 'Poin Blocker PIC (Low)');
        assertIntInRange(cfg.blockerBasePoints.MEDIUM ?? 12, 0, 100, 'Poin Blocker PIC (Medium)');
        assertIntInRange(cfg.blockerBasePoints.HIGH ?? 20, 0, 100, 'Poin Blocker PIC (High)');
        assertIntInRange(cfg.blockerBasePoints.CRITICAL ?? 30, 0, 150, 'Poin Blocker PIC (Critical)');
      }
      if (cfg.penaltyBlockerSlaBreach && typeof cfg.penaltyBlockerSlaBreach === 'object') {
        assertIntInRange(cfg.penaltyBlockerSlaBreach.LOW ?? 5, 0, 100, 'Pengurangan Blocker Telat (Low)');
        assertIntInRange(cfg.penaltyBlockerSlaBreach.MEDIUM ?? 10, 0, 100, 'Pengurangan Blocker Telat (Medium)');
        assertIntInRange(cfg.penaltyBlockerSlaBreach.HIGH ?? 15, 0, 100, 'Pengurangan Blocker Telat (High)');
        assertIntInRange(cfg.penaltyBlockerSlaBreach.CRITICAL ?? 25, 0, 150, 'Pengurangan Blocker Telat (Critical)');
      }
    }
  }

  /**
   * Mengambil satu kebijakan aktif untuk kategori dan tanggal tertentu (default: hari ini WIB).
   * Bila belum ada kebijakan di DB, mengembalikan nilai fallback kanonikal (DEC-011).
   */
  async getActivePolicy(category: PolicyCategory, targetDate?: Date) {
    const dateStr = this.formatDateYmdWib(targetDate);

    const policy = await this.prisma.policy.findFirst({
      where: {
        category,
        effectiveDate: { lte: new Date(dateStr) },
        OR: [
          { endDate: null },
          { endDate: { gte: new Date(dateStr) } },
        ],
      },
      orderBy: [
        { effectiveDate: 'desc' },
        { createdAt: 'desc' },
      ],
      include: {
        createdBy: {
          select: { id: true, fullName: true, email: true },
        },
      },
    });

    if (policy) {
      return {
        id: policy.id,
        category: policy.category,
        configurationValues: policy.configurationValues as Record<string, any>,
        isIllustrative: policy.isIllustrative,
        isFallback: false,
        effectiveDate: policy.effectiveDate,
        endDate: policy.endDate,
        createdBy: policy.createdBy,
        createdAt: policy.createdAt,
      };
    }

    // Fallback kanonikal bertanda ilustratif (DEC-011)
    return {
      id: `fallback-${category.toLowerCase()}`,
      category,
      configurationValues: CANONICAL_POLICY_FALLBACKS[category],
      isIllustrative: true,
      isFallback: true,
      effectiveDate: new Date('2026-01-01'),
      endDate: null,
      createdBy: {
        id: 'system',
        fullName: 'System Default (Kanonikal)',
        email: 'system@dutamedia.test',
      },
      createdAt: new Date('2026-01-01T00:00:00Z'),
    };
  }

  /**
   * Mengambil seluruh kebijakan aktif untuk ke-5 kategori kanonikal,
   * daftar penugasan pemilik kebijakan (Policy Owners), dan daftar pengguna aktif.
   */
  async getAllActivePolicies(targetDate?: Date) {
    const categories = Object.values(PolicyCategory);
    const results = await Promise.all(
      categories.map((cat) => this.getActivePolicy(cat, targetDate)),
    );

    // Ambil penugasan pemilik kebijakan aktif saat ini
    const owners = await this.getPolicyOwners();

    // Sertakan daftar pengguna aktif beserta jabatan/peran untuk dropdown CRUD Policy Owners
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const today = new Date(todayStr);
    let availableUsers: Array<{
      id: string;
      fullName: string;
      email: string;
      role: string | null;
      jobTitle: string | null;
      function: string | null;
    }> = [];

    if (this.prisma.user?.findMany) {
      try {
        const rawUsers = await this.prisma.user.findMany({
          where: { status: UserStatus.ACTIVE },
          select: {
            id: true,
            fullName: true,
            email: true,
            orgAssignments: {
              where: {
                OR: [{ endDate: null }, { endDate: { gte: today } }],
              },
              orderBy: { effectiveDate: 'desc' },
              select: {
                role: true,
                jobTitle: true,
                function: true,
                employmentStatus: true,
              },
            },
          },
          orderBy: { fullName: 'asc' },
        });
        if (Array.isArray(rawUsers)) {
          availableUsers = rawUsers
            .filter((u: any) => {
              if (!u || !u.email || !u.fullName) return false;
              const activeOrg = u.orgAssignments?.[0];
              // Karyawan berstatus Intern tidak dapat menjadi Pemilik Kebijakan
              if (activeOrg?.employmentStatus === 'INTERN') return false;
              return true;
            })
            .map((u: any) => {
              const activeOrg = u.orgAssignments?.[0];
              return {
                id: u.id,
                fullName: u.fullName,
                email: u.email,
                role: activeOrg?.role || null,
                jobTitle: activeOrg?.jobTitle || null,
                function: activeOrg?.function || null,
              };
            });
        }
      } catch {
        // Abaikan bila mock pada unit test tidak menyertakan relasi orgAssignments
      }
    }

    return {
      evaluatedAt: (targetDate || this.clockService.now()).toISOString(),
      policies: results,
      owners,
      availableUsers,
    };
  }

  /**
   * Membuat versi kebijakan baru dengan penegakan DEC-008 (Anti-Backdating).
   */
  async createPolicyVersion(
    actorUserId: string,
    dto: CreatePolicyVersionDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const inputEffectiveStr = dto.effectiveDate.split('T')[0];

    // Penegakan DEC-008: Dilarang backdating
    if (inputEffectiveStr < todayStr) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_BACKDATING_FORBIDDEN,
        message: `Tanggal mulai berlaku kebijakan tidak boleh di masa lampau (${inputEffectiveStr} < ${todayStr}).`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const effectiveDate = new Date(inputEffectiveStr);
    const endDate = dto.endDate ? new Date(dto.endDate.split('T')[0]) : null;

    if (endDate && endDate < effectiveDate) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal berakhir kebijakan tidak boleh mendahului tanggal mulai berlaku.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    this.validateConfigurationValues(
      dto.category,
      (dto.configurationValues || {}) as Record<string, any>,
    );

    // Fase 4: Aktivasi Mode 2 atau Uji Belakang Layar AI wajib punya konfigurasi AI aktif & lulus Uji Koneksi
    if (dto.category === PolicyCategory.POINT_SYSTEM) {
      const requestedMode = (dto.configurationValues as any)?.validationMode;
      if (requestedMode === 'MODE_2_AI' || requestedMode === 'MODE_1_SHADOW_AI') {
        const aiCfg = (this.prisma as any).aiProviderConfig?.findUnique
          ? await (this.prisma as any).aiProviderConfig.findUnique({
              where: { singletonKey: 'DEFAULT' },
              select: {
                isEnabled: true,
                encryptedApiKey: true,
                lastTestStatus: true,
              },
            })
          : null;
        if (!aiCfg || !aiCfg.isEnabled || !aiCfg.encryptedApiKey || aiCfg.lastTestStatus !== 'PASSED') {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message:
              'Sambungan layanan AI belum aktif atau belum lulus Uji Koneksi. Buka halaman Pengaturan Layanan AI (/admin/ai-settings), simpan konfigurasi, lalu jalankan Uji Koneksi hingga lulus terlebih dahulu.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }
    }

    // Penegakan BR-15 & FR-34: Sinkronisasi Wewenang Pemilik Kebijakan (Authorized Policy Owner)
    // Hanya pengguna yang terdaftar aktif pada tabel Penugasan Pemilik Kebijakan untuk kategori ini yang berwenang menerbitkan versi baru.
    const isAuthorized = await this.isUserAuthorizedPolicyOwner(actorUserId, dto.category, effectiveDate);
    if (!isAuthorized) {
      throw new AppException({
        code: ErrorCode.AUTH_FORBIDDEN_ROLE,
        message: `Akses ditolak: Anda tidak terdaftar sebagai Pemilik Kebijakan aktif untuk kategori ${dto.category}. Wewenang penerbitan versi kebijakan hanya dimiliki oleh personil yang tercatat pada tabel Penugasan Pemilik Kebijakan.`,
        statusCode: HttpStatus.FORBIDDEN,
      });
    }

    const { created, previousValues } = await this.prisma.$transaction(async (tx) => {
      // 1. Cari kebijakan aktif sebelumnya untuk menutup masa berlakunya
      const currentActive = await tx.policy.findFirst({
        where: {
          category: dto.category,
          effectiveDate: { lte: effectiveDate },
          OR: [
            { endDate: null },
            { endDate: { gte: effectiveDate } },
          ],
        },
        orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
      });

      if (currentActive && !currentActive.isIllustrative) {
        const prevCfg = (currentActive.configurationValues as Record<string, any>) || {};
        const nextCfg = (dto.configurationValues as Record<string, any>) || {};
        const nextKeys = Object.keys(nextCfg);
        const serializeForCompare = (val: any): string => {
          if (val === null || val === undefined) return String(val);
          if (Array.isArray(val)) return `[${val.map(serializeForCompare).join(',')}]`;
          if (typeof val === 'object') {
            const sortedKeys = Object.keys(val).sort();
            return `{${sortedKeys.map((sk) => `${JSON.stringify(sk)}:${serializeForCompare(val[sk])}`).join(',')}}`;
          }
          return String(val);
        };
        const isIdentical =
          nextKeys.length > 0 &&
          nextKeys.every((k) => serializeForCompare(prevCfg[k]) === serializeForCompare(nextCfg[k]));

        if (isIdentical) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message:
              'Tidak ada perubahan nilai parameter dibandingkan kebijakan yang sedang berlaku saat ini.',
            statusCode: HttpStatus.BAD_REQUEST,
          });
        }
      }

      if (currentActive && currentActive.effectiveDate < effectiveDate) {
        // Tutup kebijakan sebelumnya pada hari sebelum tanggal efektif baru
        const previousEndDate = new Date(effectiveDate);
        previousEndDate.setDate(previousEndDate.getDate() - 1);

        await tx.policy.update({
          where: { id: currentActive.id },
          data: { endDate: previousEndDate },
        });
      }

      // 2. Buat versi kebijakan baru
      const createdPolicy = await tx.policy.create({
        data: {
          category: dto.category,
          configurationValues: dto.configurationValues,
          isIllustrative: dto.isIllustrative ?? false,
          effectiveDate,
          endDate,
          createdByUserId: actorUserId,
        },
        include: {
          createdBy: {
            select: { id: true, fullName: true, email: true },
          },
        },
      });

      const prevVals = currentActive
        ? (currentActive.configurationValues as Record<string, any>)
        : undefined;

      // 3. Catat di AuditLog
      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'POLICY_VERSION_CREATED',
          relatedEntityType: 'policies',
          relatedEntityId: createdPolicy.id,
          valueBefore: prevVals as any,
          valueAfter: {
            category: createdPolicy.category,
            configurationValues: createdPolicy.configurationValues,
            isIllustrative: createdPolicy.isIllustrative,
            effectiveDate: createdPolicy.effectiveDate,
            changeJustification: dto.changeJustification,
          },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        },
      });

      return { created: createdPolicy, previousValues: prevVals };
    });

    // 4. Kirim notifikasi siaran ke seluruh pengguna aktif (IMP-063)
    await this.broadcastPolicyChangeNotification({
      created,
      previousValues: previousValues || CANONICAL_POLICY_FALLBACKS[dto.category],
      changeJustification: dto.changeJustification,
      actorUserId,
      todayStr,
      inputEffectiveStr,
    });

    return created;
  }

  /**
   * Memeriksa apakah seorang pengguna termasuk ke dalam kelompok diwajarkan masuk tanggal merah
   * berdasarkan kecocokan ID pengguna, peran aktif, atau divisi aktif.
   */
  private isUserInHolidayExpectedGroup(
    user: {
      id: string;
      orgAssignments?: Array<{ function?: string | null; role?: string | null }>;
    },
    exp: HolidayWorkExpectationsConfig,
  ): boolean {
    if (exp.userIds.includes(user.id)) return true;
    const assignments = Array.isArray(user.orgAssignments) ? user.orgAssignments : [];
    for (const a of assignments) {
      const role = a.role ? String(a.role).trim() : '';
      if (role && exp.roles.includes(role)) return true;
      const fnNorm = normalizeCanonicalDivisionKey(a.function).toLowerCase();
      if (
        fnNorm &&
        exp.divisions.some(
          (d) => normalizeCanonicalDivisionKey(d).toLowerCase() === fnNorm,
        )
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Menyusun dan mengirimkan notifikasi perubahan kebijakan ke pengguna terdampak
   * (dan Pemilik Kebijakan aktif yang bukan pelaku perubahan).
   * - Untuk COMMITMENT_QUOTA: hanya dikirim ke karyawan di divisi yang batasnya berubah
   *   + notifikasi tata kelola ke Pemilik Kebijakan lain di luar divisi tersebut.
   * - Untuk HOLIDAY_WORK_POLICY: jika jam kunci akhir pekan/sukarela berubah dikirim ke semua;
   *   jika hanya kelompok/jam khusus tanggal merah yang berubah, hanya dikirim ke karyawan
   *   yang masuk/keluar/terdampak kelompok tersebut + Pemilik Kebijakan lain.
   * - Untuk kategori umum lainnya: dikirim ke seluruh pengguna aktif non-System Admin (IMP-063).
   */
  private async broadcastPolicyChangeNotification(params: {
    created: {
      id: string;
      category: PolicyCategory;
      configurationValues: any;
      effectiveDate: Date;
      createdBy?: { id: string; fullName: string; email: string } | null;
    };
    previousValues?: Record<string, any>;
    changeJustification: string;
    actorUserId: string;
    todayStr: string;
    inputEffectiveStr: string;
  }): Promise<void> {
    try {
      if (!this.prisma.user?.findMany || !this.prisma.notification?.createMany) {
        return;
      }

      const { created, previousValues, changeJustification, actorUserId, todayStr, inputEffectiveStr } = params;
      const effectiveDate = created.effectiveDate;
      const before = previousValues || {};
      const after = (created.configurationValues as Record<string, any>) || {};
      const issuerName = created.createdBy?.fullName || 'Sistem Administrator';
      const isEffectiveToday = inputEffectiveStr <= todayStr;
      const trimmedJustification = changeJustification.trim();

      // Sertakan juga pemilik kebijakan aktif yang bukan pelaku perubahan
      let ownerRecipients: Array<{ userId: string }> = [];
      if (this.prisma.policyOwnerAssignment?.findMany) {
        ownerRecipients = await this.prisma.policyOwnerAssignment.findMany({
          where: {
            policyCategory: created.category,
            effectiveDate: { lte: effectiveDate },
            OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
            userId: { not: actorUserId },
          },
          select: { userId: true },
        });
      }
      const ownerRecipientIds = Array.from(new Set(ownerRecipients.map((o) => o.userId)));

      // Jalur khusus tepat sasaran untuk COMMITMENT_QUOTA dan HOLIDAY_WORK_POLICY
      if (
        created.category === PolicyCategory.COMMITMENT_QUOTA ||
        created.category === PolicyCategory.HOLIDAY_WORK_POLICY
      ) {
        const activeUsersWithOrg = (await this.prisma.user.findMany({
          where: {
            status: UserStatus.ACTIVE,
            id: { not: actorUserId },
            NOT: {
              orgAssignments: {
                some: {
                  role: CanonicalRole.SYSTEM_ADMIN,
                  OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
                },
              },
            },
          },
          select: {
            id: true,
            orgAssignments: {
              where: {
                effectiveDate: { lte: effectiveDate },
                OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
              },
              orderBy: { effectiveDate: 'desc' },
              take: 1,
              select: {
                function: true,
                role: true,
              },
            },
          },
        })) as Array<{
          id: string;
          orgAssignments?: Array<{ function?: string | null; role?: string | null }>;
        }>;

        const notificationRows =
          created.category === PolicyCategory.COMMITMENT_QUOTA
            ? this.buildTargetedCommitmentQuotaNotifications({
                createdId: created.id,
                users: activeUsersWithOrg,
                ownerRecipientIds,
                before,
                after,
                effectiveDate,
                isEffectiveToday,
                changeJustification: trimmedJustification,
                issuerName,
              })
            : this.buildTargetedHolidayPolicyNotifications({
                createdId: created.id,
                users: activeUsersWithOrg,
                ownerRecipientIds,
                before,
                after,
                effectiveDate,
                isEffectiveToday,
                changeJustification: trimmedJustification,
                issuerName,
              });

        if (notificationRows.length > 0) {
          await this.prisma.notification.createMany({
            data: notificationRows,
          });
        }
        return;
      }

      const recipients = await this.prisma.user.findMany({
        where: {
          status: UserStatus.ACTIVE,
          id: { not: actorUserId },
          NOT: {
            orgAssignments: {
              some: {
                role: CanonicalRole.SYSTEM_ADMIN,
                OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
              },
            },
          },
        },
        select: { id: true },
      });

      const allRecipientIds = Array.from(
        new Set([
          ...recipients.map((r: { id: string }) => r.id),
          ...ownerRecipientIds,
        ]),
      );

      if (allRecipientIds.length === 0) return;

      const payload = this.buildPolicyNotificationPayload({
        category: created.category,
        before,
        after,
        effectiveDate,
        isEffectiveToday,
        changeJustification: trimmedJustification,
        issuerName,
      });

      await this.prisma.notification.createMany({
        data: allRecipientIds.map((userId: string) => ({
          recipientUserId: userId,
          triggerType: 'POLICY_UPDATED',
          channel: NotificationChannel.IN_APP_CENTER,
          title: payload.title,
          message: payload.message,
          actionUrl: payload.actionUrl,
          relatedEntityType: 'policies',
          relatedEntityId: created.id,
        })),
      });
    } catch (err) {
      console.error('Gagal mengirim notifikasi perubahan kebijakan:', err);
    }
  }

  /**
   * Menyusun daftar notifikasi tepat sasaran untuk perubahan COMMITMENT_QUOTA:
   * - Karyawan pada divisi yang batasnya berubah hanya menerima rincian divisinya sendiri.
   * - Karyawan pada divisi yang tidak berubah tidak dikirimi notifikasi.
   * - Pemilik Kebijakan di luar divisi terdampak menerima ringkasan tata kelola menuju /admin/policies.
   */
  private buildTargetedCommitmentQuotaNotifications(params: {
    createdId: string;
    users: Array<{
      id: string;
      orgAssignments?: Array<{ function?: string | null; role?: string | null }>;
    }>;
    ownerRecipientIds: string[];
    before: Record<string, any>;
    after: Record<string, any>;
    effectiveDate: Date;
    isEffectiveToday: boolean;
    changeJustification: string;
    issuerName: string;
  }) {
    const {
      createdId,
      users,
      ownerRecipientIds,
      before,
      after,
      effectiveDate,
      isEffectiveToday,
      changeJustification,
      issuerName,
    } = params;

    const effDateLabel = effectiveDate.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const effectiveDisplay = isEffectiveToday
      ? `${effDateLabel} (Berlaku Mulai Sekarang)`
      : `Mulai ${effDateLabel}`;

    const beforeLimits = before.divisionCommitmentLimits || {};
    const afterLimits = after.divisionCommitmentLimits || {};
    const changedDivisions: Array<{
      divKey: string;
      label: string;
      line: string;
    }> = [];

    for (const divKey of getActiveDivisionCodes()) {
      const bLim = beforeLimits[divKey] || { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 };
      const aLim = afterLimits[divKey];
      if (!aLim) continue;
      const bStr = `${bLim.minCommitmentsPerDay ?? 1}–${bLim.maxCommitmentsPerDay ?? 3}`;
      const aStr = `${aLim.minCommitmentsPerDay ?? 1}–${aLim.maxCommitmentsPerDay ?? 3}`;
      if (bStr !== aStr) {
        const label = formatCanonicalDivisionLabel(divKey);
        changedDivisions.push({
          divKey,
          label,
          line: `• Batas Komitmen ${label}: ${bStr} → ${aStr} komitmen/hari`,
        });
      }
    }

    const changedMap = new Map(changedDivisions.map((d) => [d.divKey.toLowerCase(), d]));
    const rows: Array<{
      recipientUserId: string;
      triggerType: string;
      channel: NotificationChannel;
      title: string;
      message: string;
      actionUrl: string | null;
      relatedEntityType: string;
      relatedEntityId: string;
    }> = [];
    const notifiedIds = new Set<string>();

    if (changedDivisions.length > 0) {
      for (const user of users) {
        const assignments = Array.isArray(user.orgAssignments) ? user.orgAssignments : [];
        const matchedDivsMap = new Map<string, { divKey: string; label: string; line: string }>();
        for (const a of assignments) {
          const fnNorm = normalizeCanonicalDivisionKey(a.function).toLowerCase();
          const matched = fnNorm ? changedMap.get(fnNorm) : undefined;
          if (matched) {
            matchedDivsMap.set(matched.divKey, matched);
          }
        }
        const matchedDivs = Array.from(matchedDivsMap.values());
        if (matchedDivs.length === 0) continue;

        const divNames = matchedDivs.map((d) => d.label).join(', ');
        const intro = isEffectiveToday
          ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), Batas Komitmen Harian untuk divisi ${divNames} telah diperbarui.`
          : `Mulai ${effDateLabel}, Batas Komitmen Harian untuk divisi ${divNames} akan disesuaikan.`;

        const message = [
          intro,
          'Kategori Kebijakan: Batas Komitmen Harian per Divisi',
          `Mulai Berlaku: ${effectiveDisplay}`,
          ...matchedDivs.map((d) => d.line),
          'Artinya bagi Anda: Jumlah minimal dan maksimal Komitmen Pagi di formulir harian Anda otomatis menyesuaikan aturan terbaru divisi Anda.',
          `Alasan Perubahan: "${changeJustification}"`,
          `Diubah Oleh: ${issuerName}`,
        ].join('\n');

        rows.push({
          recipientUserId: user.id,
          triggerType: 'POLICY_UPDATED',
          channel: NotificationChannel.IN_APP_CENTER,
          title: `Perubahan Kebijakan Batas Komitmen Harian (${divNames})`,
          message,
          actionUrl: '/daily/morning',
          relatedEntityType: 'policies',
          relatedEntityId: createdId,
        });
        notifiedIds.add(user.id);
      }
    }

    // Ringkasan tata kelola bagi Pemilik Kebijakan lain di luar divisi yang terdampak
    for (const ownerId of ownerRecipientIds) {
      if (notifiedIds.has(ownerId)) continue;
      const intro = isEffectiveToday
        ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), Batas Komitmen Harian per Divisi telah diperbarui.`
        : `Mulai ${effDateLabel}, Batas Komitmen Harian per Divisi akan disesuaikan.`;
      const message = [
        intro,
        'Kategori Kebijakan: Batas Komitmen Harian per Divisi',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...(changedDivisions.length > 0
          ? changedDivisions.map((d) => d.line)
          : ['• Pengaturan batas komitmen harian per divisi diperbarui.']),
        'Pemberitahuan Tata Kelola: Anda menerima ringkasan ini sebagai Pemilik Kebijakan. Batas komitmen formulir harian divisi Anda tidak mengalami perubahan.',
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      rows.push({
        recipientUserId: ownerId,
        triggerType: 'POLICY_UPDATED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: 'Perubahan Kebijakan Batas Komitmen Harian per Divisi',
        message,
        actionUrl: '/admin/policies',
        relatedEntityType: 'policies',
        relatedEntityId: createdId,
      });
      notifiedIds.add(ownerId);
    }

    return rows;
  }

  /**
   * Menyusun daftar notifikasi tepat sasaran untuk perubahan HOLIDAY_WORK_POLICY:
   * - Jika jam kunci akhir pekan & sukarela berubah: dikirim ke semua karyawan aktif dengan pesan sesuai status kelompoknya.
   * - Jika hanya kelompok diwajarkan masuk atau jam khusus kelompok yang berubah: hanya dikirim ke karyawan
   *   yang baru masuk, baru keluar, atau sedang berada di kelompok tersebut (saat jam khususnya berubah),
   *   serta ringkasan tata kelola bagi Pemilik Kebijakan lain menuju /admin/policies.
   */
  private buildTargetedHolidayPolicyNotifications(params: {
    createdId: string;
    users: Array<{
      id: string;
      orgAssignments?: Array<{ function?: string | null; role?: string | null }>;
    }>;
    ownerRecipientIds: string[];
    before: Record<string, any>;
    after: Record<string, any>;
    effectiveDate: Date;
    isEffectiveToday: boolean;
    changeJustification: string;
    issuerName: string;
  }) {
    const {
      createdId,
      users,
      ownerRecipientIds,
      before,
      after,
      effectiveDate,
      isEffectiveToday,
      changeJustification,
      issuerName,
    } = params;

    const effDateLabel = effectiveDate.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const effectiveDisplay = isEffectiveToday
      ? `${effDateLabel} (Berlaku Mulai Sekarang)`
      : `Mulai ${effDateLabel}`;

    const beforeExpOnTime = before.holidayExpectedMorningOnTimeCutoff || '12:00';
    const afterExpOnTime = after.holidayExpectedMorningOnTimeCutoff || '12:00';
    const beforeExpLock = before.holidayExpectedMorningLockCutoff || '12:30';
    const afterExpLock = after.holidayExpectedMorningLockCutoff || '12:30';
    const beforeOptLock = before.optionalWorkdayMorningLockCutoff || '21:00';
    const afterOptLock = after.optionalWorkdayMorningLockCutoff || '21:00';

    const optionalLockChanged = beforeOptLock !== afterOptLock;
    const expectedOnTimeChanged = beforeExpOnTime !== afterExpOnTime;
    const expectedLockChanged = beforeExpLock !== afterExpLock;
    const expectedTimingChanged = expectedOnTimeChanged || expectedLockChanged;

    const beforeExp = normalizeHolidayWorkExpectations(before.holidayWorkExpectations);
    const afterExp = normalizeHolidayWorkExpectations(after.holidayWorkExpectations);

    const rows: Array<{
      recipientUserId: string;
      triggerType: string;
      channel: NotificationChannel;
      title: string;
      message: string;
      actionUrl: string | null;
      relatedEntityType: string;
      relatedEntityId: string;
    }> = [];
    const notifiedIds = new Set<string>();

    const intro = isEffectiveToday
      ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), pengaturan Jadwal Tanggal Merah & Akhir Pekan telah diperbarui.`
      : `Mulai ${effDateLabel}, pengaturan Jadwal Tanggal Merah & Akhir Pekan akan disesuaikan.`;

    for (const user of users) {
      const wasInGroup = this.isUserInHolidayExpectedGroup(user, beforeExp);
      const isNowInGroup = this.isUserInHolidayExpectedGroup(user, afterExp);
      const newlyAdded = !wasInGroup && isNowInGroup;
      const newlyRemoved = wasInGroup && !isNowInGroup;
      const stayedAndTimingChanged = wasInGroup && isNowInGroup && expectedTimingChanged;

      const isAffected =
        optionalLockChanged || newlyAdded || newlyRemoved || stayedAndTimingChanged;
      if (!isAffected) continue;

      const detailLines: string[] = [];
      let impactLine = '';

      if (newlyAdded) {
        detailLines.push('Status Anda di Tanggal Merah: Masuk kelompok yang diwajarkan masuk');
        detailLines.push(
          `Batas Tepat Waktu Pagi (Tanggal Merah): ${expectedOnTimeChanged ? `${beforeExpOnTime} → ${afterExpOnTime} WIB` : `${afterExpOnTime} WIB`}`,
        );
        detailLines.push(
          `Batas Kunci Pagi (Tanggal Merah): ${expectedLockChanged ? `${beforeExpLock} → ${afterExpLock} WIB` : `${afterExpLock} WIB`}`,
        );
        if (optionalLockChanged) {
          detailLines.push(
            `Batas Kunci Pagi (Akhir Pekan): ${beforeOptLock} → ${afterOptLock} WIB`,
          );
        }
        impactLine = `Artinya bagi Anda: Jika Anda bertugas pada tanggal merah resmi, isi Komitmen Pagi sebelum pukul ${afterExpOnTime} WIB (formulir terkunci pukul ${afterExpLock} WIB).`;
      } else if (newlyRemoved) {
        detailLines.push(
          'Status Anda di Tanggal Merah: Tidak lagi termasuk kelompok diwajarkan masuk',
        );
        if (optionalLockChanged) {
          detailLines.push(
            `Batas Kunci Pagi (Akhir Pekan & Sukarela Libur): ${beforeOptLock} → ${afterOptLock} WIB`,
          );
        } else {
          detailLines.push(
            `Batas Kunci Pagi (Akhir Pekan & Sukarela Libur): ${afterOptLock} WIB`,
          );
        }
        impactLine = `Artinya bagi Anda: Pada tanggal merah resmi dan akhir pekan, pengisian laporan harian kini bersifat sukarela (terbuka hingga pukul ${afterOptLock} WIB jika Anda tetap bekerja).`;
      } else if (isNowInGroup) {
        if (expectedOnTimeChanged) {
          detailLines.push(
            `Batas Tepat Waktu Pagi (Kelompok Tanggal Merah): ${beforeExpOnTime} → ${afterExpOnTime} WIB`,
          );
        }
        if (expectedLockChanged) {
          detailLines.push(
            `Batas Kunci Pagi (Kelompok Tanggal Merah): ${beforeExpLock} → ${afterExpLock} WIB`,
          );
        }
        if (optionalLockChanged) {
          detailLines.push(
            `Batas Kunci Pagi (Akhir Pekan): ${beforeOptLock} → ${afterOptLock} WIB`,
          );
        }
        impactLine = `Artinya bagi Anda: Sebagai bagian dari kelompok diwajarkan masuk tanggal merah, batas pengisian pagi Anda pada tanggal merah adalah pukul ${afterExpOnTime} WIB (terkunci pukul ${afterExpLock} WIB), dan akhir pekan terbuka hingga pukul ${afterOptLock} WIB.`;
      } else {
        // Karyawan biasa di luar kelompok khusus (hanya terpanggil saat optionalLockChanged = true)
        detailLines.push(
          `Batas Kunci Pagi (Akhir Pekan & Sukarela Libur): ${beforeOptLock} → ${afterOptLock} WIB`,
        );
        impactLine = `Artinya bagi Anda: Pengisian laporan harian secara sukarela pada Sabtu/Minggu dan tanggal merah kini terbuka hingga pukul ${afterOptLock} WIB.`;
      }

      const message = [
        intro,
        'Kategori Kebijakan: Jadwal Tanggal Merah & Akhir Pekan',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...detailLines,
        impactLine,
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      rows.push({
        recipientUserId: user.id,
        triggerType: 'POLICY_UPDATED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: 'Perubahan Kebijakan Jadwal Tanggal Merah & Akhir Pekan',
        message,
        actionUrl: '/daily/morning',
        relatedEntityType: 'policies',
        relatedEntityId: createdId,
      });
      notifiedIds.add(user.id);
    }

    // Ringkasan tata kelola bagi Pemilik Kebijakan yang belum menerima notifikasi individu
    const govPayload = this.buildPolicyNotificationPayload({
      category: PolicyCategory.HOLIDAY_WORK_POLICY,
      before,
      after,
      effectiveDate,
      isEffectiveToday,
      changeJustification,
      issuerName,
    });
    for (const ownerId of ownerRecipientIds) {
      if (notifiedIds.has(ownerId)) continue;
      const lines = govPayload.message.split('\n');
      const reasonIdx = lines.findIndex((l) => l.startsWith('Alasan Perubahan:'));
      const govNotice =
        'Pemberitahuan Tata Kelola: Anda menerima ringkasan ini sebagai Pemilik Kebijakan.';
      if (reasonIdx >= 0) {
        lines.splice(reasonIdx, 0, govNotice);
      } else {
        lines.push(govNotice);
      }
      rows.push({
        recipientUserId: ownerId,
        triggerType: 'POLICY_UPDATED',
        channel: NotificationChannel.IN_APP_CENTER,
        title: govPayload.title,
        message: lines.join('\n'),
        actionUrl: '/admin/policies',
        relatedEntityType: 'policies',
        relatedEntityId: createdId,
      });
      notifiedIds.add(ownerId);
    }

    return rows;
  }

  private buildPolicyNotificationPayload(params: {
    category: PolicyCategory;
    before: Record<string, any>;
    after: Record<string, any>;
    effectiveDate: Date;
    isEffectiveToday: boolean;
    changeJustification: string;
    issuerName: string;
  }): { title: string; message: string; actionUrl: string | null } {
    const { category, before, after, effectiveDate, isEffectiveToday, changeJustification, issuerName } = params;

    const effDateLabel = effectiveDate.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const effectiveDisplay = isEffectiveToday
      ? `${effDateLabel} (Berlaku Mulai Sekarang)`
      : `Mulai ${effDateLabel}`;

    const buildChangedLines = (
      fields: Array<{ label: string; oldVal: any; newVal: any; unit?: string }>,
    ): string[] => {
      const changed = fields
        .filter((f) => f.oldVal !== undefined && f.oldVal !== null && String(f.oldVal) !== String(f.newVal))
        .map((f) => {
          const sfx = f.unit ? ` ${f.unit}` : '';
          return `${f.label}: ${f.oldVal} → ${f.newVal}${sfx}`;
        });

      if (changed.length > 0) {
        return changed;
      }

      // Fallback bila konfirmasi perdana dari nilai awal: tampilkan nilai aktif tanpa kata "Tetap"
      return fields.map((f) => {
        const sfx = f.unit ? ` ${f.unit}` : '';
        return `${f.label}: ${f.newVal}${sfx}`;
      });
    };

    if (category === PolicyCategory.CHECKIN_TIMING) {
      const mOnTime = after.morningOnTimeCutoff || '09:00';
      const mCutoff = after.morningLockCutoff || '09:30';
      const eOnTime = after.eodOnTimeCutoff || '17:00';
      const eCutoff = after.eodLockCutoff || '21:00';

      const intro = isEffectiveToday
        ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), jam batas pengisian komitmen pagi dan evaluasi sore telah diperbarui.`
        : `Mulai ${effDateLabel}, jam batas pengisian komitmen pagi dan evaluasi sore akan disesuaikan dengan jadwal baru.`;

      const paramLines = buildChangedLines([
        { label: 'Batas Tepat Waktu Pagi', oldVal: before.morningOnTimeCutoff, newVal: mOnTime, unit: 'WIB' },
        { label: 'Batas Kunci Formulir Pagi (Cut-Off)', oldVal: before.morningLockCutoff, newVal: mCutoff, unit: 'WIB' },
        { label: 'Batas Tepat Waktu Sore (EOD)', oldVal: before.eodOnTimeCutoff, newVal: eOnTime, unit: 'WIB' },
        { label: 'Batas Kunci Formulir Sore (EOD Cut-Off)', oldVal: before.eodLockCutoff, newVal: eCutoff, unit: 'WIB' },
      ]);

      const message = [
        intro,
        'Kategori Kebijakan: Jam Kerja & Batas Pengiriman (Cut-Off)',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...paramLines,
        `Artinya bagi Anda: Isi Morning Commitment sebelum pukul ${mOnTime} WIB agar tercatat tepat waktu (formulir terkunci pukul ${mCutoff} WIB), serta EOD Outcome sebelum pukul ${eOnTime} WIB.`,
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      return {
        title: 'Perubahan Kebijakan Jam Batas Pengisian (Cut-Off)',
        message,
        actionUrl: '/daily/morning',
      };
    }

    if (category === PolicyCategory.HOLIDAY_WORK_POLICY) {
      const hOnTime = after.holidayExpectedMorningOnTimeCutoff || '12:00';
      const hLock = after.holidayExpectedMorningLockCutoff || '12:30';
      const optLock = after.optionalWorkdayMorningLockCutoff || '21:00';
      const exp = normalizeHolidayWorkExpectations(after.holidayWorkExpectations);

      const intro = isEffectiveToday
        ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), pengaturan Jadwal Tanggal Merah, Akhir Pekan & Kelompok Diwajarkan Masuk telah diperbarui.`
        : `Mulai ${effDateLabel}, pengaturan Jadwal Tanggal Merah, Akhir Pekan & Kelompok Diwajarkan Masuk akan disesuaikan.`;

      const paramLines = buildChangedLines([
        { label: 'Batas Tepat Waktu Pagi (Kelompok Tanggal Merah)', oldVal: before.holidayExpectedMorningOnTimeCutoff, newVal: hOnTime, unit: 'WIB' },
        { label: 'Batas Kunci Pagi (Kelompok Tanggal Merah)', oldVal: before.holidayExpectedMorningLockCutoff, newVal: hLock, unit: 'WIB' },
        { label: 'Batas Kunci Pagi (Akhir Pekan & Sukarela Libur)', oldVal: before.optionalWorkdayMorningLockCutoff, newVal: optLock, unit: 'WIB' },
      ]);

      const groupSummary =
        exp.divisions.length + exp.roles.length + exp.userIds.length > 0
          ? `Kelompok Diwajarkan Masuk Tanggal Merah: ${[
              exp.divisions.length > 0
                ? `Divisi (${exp.divisions.map((d) => formatCanonicalDivisionLabel(d)).join(', ')})`
                : '',
              exp.roles.length > 0 ? `Peran (${exp.roles.length})` : '',
              exp.userIds.length > 0 ? `Karyawan Khusus (${exp.userIds.length})` : '',
            ]
              .filter(Boolean)
              .join(' · ')}`
          : 'Kelompok Diwajarkan Masuk Tanggal Merah: Belum ditetapkan (seluruh karyawan bersifat sukarela di tanggal merah).';

      const message = [
        intro,
        'Kategori Kebijakan: Jadwal Tanggal Merah & Akhir Pekan',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...paramLines,
        groupSummary,
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      return {
        title: 'Perubahan Kebijakan Jadwal Tanggal Merah & Akhir Pekan',
        message,
        actionUrl: '/daily/morning',
      };
    }

    if (category === PolicyCategory.COMMITMENT_QUOTA) {
      const beforeLimits = before.divisionCommitmentLimits || {};
      const afterLimits = after.divisionCommitmentLimits || {};
      const changedDivisionLines: string[] = [];

      for (const divKey of getActiveDivisionCodes()) {
        const bLim = beforeLimits[divKey] || { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 };
        const aLim = afterLimits[divKey];
        if (!aLim) continue;
        const bStr = `${bLim.minCommitmentsPerDay ?? 1}–${bLim.maxCommitmentsPerDay ?? 3}`;
        const aStr = `${aLim.minCommitmentsPerDay ?? 1}–${aLim.maxCommitmentsPerDay ?? 3}`;
        if (bStr !== aStr) {
          changedDivisionLines.push(
            `• Batas Komitmen ${formatCanonicalDivisionLabel(divKey)}: ${bStr} → ${aStr} komitmen/hari`,
          );
        }
      }

      const intro = isEffectiveToday
        ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), Batas Komitmen Harian per Divisi telah diperbarui.`
        : `Mulai ${effDateLabel}, Batas Komitmen Harian per Divisi akan disesuaikan.`;

      const message = [
        intro,
        'Kategori Kebijakan: Batas Komitmen Harian per Divisi',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...(changedDivisionLines.length > 0
          ? changedDivisionLines
          : ['• Pengaturan batas komitmen harian per divisi diperbarui.']),
        'Artinya bagi Anda: Jumlah minimal dan maksimal Komitmen Pagi di formulir harian Anda otomatis menyesuaikan aturan terbaru divisi Anda.',
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      return {
        title: 'Perubahan Kebijakan Batas Komitmen Harian per Divisi',
        message,
        actionUrl: '/daily/morning',
      };
    }

    if (category === PolicyCategory.BLOCKER_SLA) {
      const l1 = after.level1Hours ?? 4;
      const l2 = after.level2Hours ?? 8;
      const esc = after.autoEscalateAfterHours ?? 4;

      const intro = isEffectiveToday
        ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), aturan Target Waktu Respon & Eskalasi Berjenjang Kendala (Blocker) telah diperbarui.`
        : `Mulai ${effDateLabel}, aturan Target Waktu Respon & Eskalasi Berjenjang Kendala (Blocker) akan disesuaikan.`;

      const paramLines = buildChangedLines([
        { label: 'Batas Respon Jenjang Pertama', oldVal: before.level1Hours, newVal: l1, unit: 'Jam Kerja' },
        { label: 'Batas Penanganan Jenjang Lanjutan', oldVal: before.level2Hours, newVal: l2, unit: 'Jam Kerja' },
        { label: 'Batas Waktu Naik ke Atasan Berikutnya', oldVal: before.autoEscalateAfterHours, newVal: esc, unit: 'Jam Kerja tanpa ditanggapi' },
      ]);

      const message = [
        intro,
        'Kategori Kebijakan: Target Waktu Penanganan Kendala',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...paramLines,
        `Artinya bagi Anda: Kendala yang dilaporkan wajib mulai ditanggapi penanggung jawab pertama dalam ${l1} jam kerja (jika tidak ditanggapi dalam ${esc} jam kerja otomatis naik ke atasan di atasnya), dengan batas penanganan jenjang lanjutan ${l2} jam kerja (dihitung Senin–Jumat pukul 09:00–17:00 WIB).`,
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      return {
        title: 'Perubahan Kebijakan Target Waktu Penanganan Kendala',
        message,
        actionUrl: null,
      };
    }

    if (category === PolicyCategory.COMPLIANCE_THRESHOLD) {
      const days = after.carryOverAmberDays ?? 3;
      const beforeLimits = before.divisionCommitmentLimits || {};
      const afterLimits = after.divisionCommitmentLimits || {};
      const changedDivisionLines: string[] = [];

      for (const divKey of getActiveDivisionCodes()) {
        const bLim = beforeLimits[divKey] || { minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 };
        const aLim = afterLimits[divKey];
        if (!aLim) continue;
        const bStr = `${bLim.minCommitmentsPerDay ?? 1}–${bLim.maxCommitmentsPerDay ?? 3}`;
        const aStr = `${aLim.minCommitmentsPerDay ?? 1}–${aLim.maxCommitmentsPerDay ?? 3}`;
        if (bStr !== aStr) {
          changedDivisionLines.push(
            `• Batas Komitmen ${formatCanonicalDivisionLabel(divKey)}: ${bStr} → ${aStr} komitmen/hari`,
          );
        }
      }

      const hasLimitChanges = changedDivisionLines.length > 0;
      const intro = isEffectiveToday
        ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), aturan Ambang Batas Kepatuhan & Komitmen Harian telah diperbarui.`
        : `Mulai ${effDateLabel}, aturan Ambang Batas Kepatuhan & Komitmen Harian akan disesuaikan.`;

      const paramLines = buildChangedLines([
        { label: 'Ambang Peringatan Saran YELLOW', oldVal: before.carryOverAmberDays, newVal: days, unit: 'Hari Berturut-turut' },
      ]);

      const meaningLines = [
        `Artinya bagi Anda: Tugas yang berlanjut selama ${days} hari berturut-turut akan memunculkan saran status YELLOW (Kuning / Waspada) sebagai bahan refleksi mandiri.`,
      ];
      if (hasLimitChanges) {
        meaningLines.push(
          'Jumlah minimal dan maksimal Komitmen Pagi di formulir harian Anda otomatis menyesuaikan aturan terbaru divisi Anda.',
        );
      }

      const message = [
        intro,
        'Kategori Kebijakan: Ambang Batas Kepatuhan & Komitmen Harian',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...paramLines,
        ...changedDivisionLines,
        'Proteksi Hak Opsi GREEN: Bebas Dipilih (Tidak Terkunci)',
        ...meaningLines,
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      return {
        title: hasLimitChanges
          ? 'Perubahan Kebijakan Batas Komitmen Divisi & Kepatuhan'
          : 'Perubahan Kebijakan Ambang Batas Tugas Berlanjut',
        message,
        actionUrl: null,
      };
    }

    if (category === PolicyCategory.CORRECTION_WINDOW) {
      const maxDays = after.maxCorrectionDays ?? 7;
      const intro = isEffectiveToday
        ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), batas waktu pengajuan koreksi komitmen dan evaluasi telah diperbarui.`
        : `Mulai ${effDateLabel}, batas waktu pengajuan koreksi komitmen dan evaluasi akan disesuaikan.`;

      const paramLines = buildChangedLines([
        { label: 'Batas Maksimal Pengajuan Koreksi', oldVal: before.maxCorrectionDays, newVal: maxDays, unit: 'Hari Kerja' },
      ]);

      const message = [
        intro,
        'Kategori Kebijakan: Jendela Pengajuan Koreksi',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...paramLines,
        `Artinya bagi Anda: Permohonan koreksi komitmen pagi atau evaluasi sore dapat diajukan maksimal ${maxDays} hari sejak tanggal kerja terkait.`,
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      return {
        title: 'Perubahan Kebijakan Jendela Pengajuan Koreksi',
        message,
        actionUrl: null,
      };
    }

    if (category === PolicyCategory.POINT_SYSTEM) {
      const modeLabel =
        after.validationMode === 'MODE_2_AI'
          ? 'Mode 2 (Pengesahan Otomatis Berbantuan AI + Pengaman Atasan)'
          : after.validationMode === 'MODE_1_SHADOW_AI'
            ? 'Mode 1 + Uji Akurasi AI di Belakang Layar'
            : 'Mode 1 (Pemeriksaan Penuh Atasan — Tanpa AI)';
      const intro = isEffectiveToday
        ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), Aturan Angka & Mode Sistem Poin Performa telah diperbarui.`
        : `Mulai ${effDateLabel}, Aturan Angka & Mode Sistem Poin Performa akan disesuaikan.`;

      const baseAfter = after.basePoints || { LOW: 5, MEDIUM: 10, HIGH: 20, VERY_HIGH: 30 };
      const message = [
        intro,
        'Kategori Kebijakan: Aturan Angka & Mode Sistem Poin Performa',
        `Mulai Berlaku: ${effectiveDisplay}`,
        `Mode Validasi Bobot: ${modeLabel}`,
        `Target Bulanan (20 Hari Kerja): Magang/Junior ${after.targetPointsJuniorIntern ?? 350} · Staf/Senior ${after.targetPointsStaffSenior ?? 500} · Lead/Head/PM ${after.targetPointsLeadManagement ?? 500}`,
        `Poin Dasar Hasil Kerja: Low +${baseAfter.LOW ?? 5} · Medium +${baseAfter.MEDIUM ?? 10} · High +${baseAfter.HIGH ?? 20} · Very High +${baseAfter.VERY_HIGH ?? 30}`,
        `Tambahan Waktu (Wajib Persetujuan Atasan): Lembur +${after.overtimeBonusPoints ?? 5} · Kerja Tanggal Merah (Karyawan Biasa) +${after.holidayWorkBonusPoints ?? 5} · Disiplin Tepat Waktu +${after.disciplineOnTimePoints ?? 2}/hari`,
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n');

      return {
        title: 'Perubahan Kebijakan Sistem Poin Performa',
        message,
        actionUrl: '/daily/morning',
      };
    }

    const morningReminder = after.morningReminderMinutesBefore ?? 60;
    const eodReminder = after.eodReminderMinutesBefore ?? 60;
    const blockerWarnPct = after.slaWarningPercent ?? 75;

    const intro = isEffectiveToday
      ? `Mulai hari ini (${effDateLabel}, berlaku mulai sekarang), pengaturan pengingat otomatis sistem telah diperbarui.`
      : `Mulai ${effDateLabel}, pengaturan pengingat otomatis sistem akan disesuaikan.`;

    const paramLines = buildChangedLines([
      {
        label: 'Pengingat Komitmen Pagi',
        oldVal: before.morningReminderMinutesBefore,
        newVal: morningReminder,
        unit: 'menit sebelum batas tepat waktu',
      },
      {
        label: 'Pengingat Evaluasi Sore (EOD)',
        oldVal: before.eodReminderMinutesBefore,
        newVal: eodReminder,
        unit: 'menit sebelum batas tepat waktu',
      },
      {
        label: 'Ambang Peringatan Batas Waktu Kendala',
        oldVal: before.slaWarningPercent,
        newVal: blockerWarnPct,
        unit: '%',
      },
    ]);

    return {
      title: 'Perubahan Kebijakan Pengingat Otomatis',
      message: [
        intro,
        'Kategori Kebijakan: Ambang Batas Pengingat & Notifikasi',
        `Mulai Berlaku: ${effectiveDisplay}`,
        ...paramLines,
        `Artinya bagi Anda: Pengingat komitmen pagi dikirim ${morningReminder} menit sebelum batas tepat waktu, pengingat evaluasi sore dikirim ${eodReminder} menit sebelum batas tepat waktu, dan peringatan batas waktu kendala muncul pada ${blockerWarnPct}% durasi target.`,
        `Alasan Perubahan: "${changeJustification}"`,
        `Diubah Oleh: ${issuerName}`,
      ].join('\n'),
      actionUrl: null,
    };
  }

  /**
   * Mengambil seluruh penugasan pemilik kebijakan aktif (Policy Owners).
   * Mendukung multiple owners per kategori (Multi-PIC) sesuai tata kelola operasional perusahaan.
   */
  async getPolicyOwners() {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const today = new Date(todayStr);

    // Pastikan sinkronisasi satu kali (one-time baseline sync) untuk Direktur, Admin, dan HRGA telah dijalankan
    await ensurePolicyOwnersBaselineSynced(this.prisma, today);

    const assignments = await this.prisma.policyOwnerAssignment.findMany({
      where: {
        effectiveDate: { lte: today },
        OR: [{ endDate: null }, { endDate: { gte: today } }],
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            orgAssignments: {
              where: {
                OR: [{ endDate: null }, { endDate: { gte: today } }],
              },
              select: {
                role: true,
                jobTitle: true,
                function: true,
              },
            },
          },
        },
      },
      orderBy: [{ policyCategory: 'asc' }, { effectiveDate: 'asc' }],
    });

    return assignments;
  }

  /**
   * Memperbarui penugasan pemilik kebijakan yang sudah ada (Update dalam CRUD Policy Owners).
   */
  async updatePolicyOwner(
    actorUserId: string,
    assignmentId: string,
    dto: UpdatePolicyOwnerDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');

    const txResult = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.policyOwnerAssignment.findUnique({
        where: { id: assignmentId },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
      });

      if (!existing) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Penugasan pemilik kebijakan tidak ditemukan.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }

      const existingEffectiveStr = existing.effectiveDate
        .toISOString()
        .split('T')[0];
      const nextEffectiveStr = dto.effectiveDate
        ? dto.effectiveDate.split('T')[0]
        : existingEffectiveStr;

      if (
        dto.effectiveDate &&
        nextEffectiveStr < todayStr &&
        nextEffectiveStr !== existingEffectiveStr
      ) {
        throw new AppException({
          code: ErrorCode.BUSINESS_RULE_BACKDATING_FORBIDDEN,
          message: `Tanggal penugasan pemilik kebijakan tidak boleh diubah surut ke masa lampau (${nextEffectiveStr} < ${todayStr}).`,
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      const nextEffectiveDate = new Date(nextEffectiveStr);
      const nextEndDate =
        dto.endDate === undefined
          ? existing.endDate
          : dto.endDate === null || dto.endDate === ''
            ? null
            : new Date(dto.endDate.split('T')[0]);

      if (nextEndDate && nextEndDate < nextEffectiveDate) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Tanggal berakhir penugasan tidak boleh mendahului tanggal mulai berlaku.',
          statusCode: HttpStatus.BAD_REQUEST,
        });
      }

      const nextUserId = dto.userId || existing.userId;
      const nextCategory = dto.policyCategory || existing.policyCategory;

      await assertUserIsNotIntern(this.prisma, nextUserId, 'Pemilik Kebijakan', nextEffectiveDate);

      if (nextCategory !== existing.policyCategory) {
        const today = new Date(todayStr);
        const remainingInOriginCategory = await tx.policyOwnerAssignment.count({
          where: {
            id: { not: assignmentId },
            policyCategory: existing.policyCategory,
            effectiveDate: { lte: today },
            OR: [{ endDate: null }, { endDate: { gte: today } }],
          },
        });

        if (remainingInOriginCategory < 1) {
          throw new AppException({
            code: ErrorCode.VALIDATION_FAILED,
            message:
              'Kategori kebijakan asal tidak boleh kosong tanpa penanggung jawab. Tetapkan pemilik kebijakan pengganti terlebih dahulu sebelum memindahkan pemilik terakhir ke kategori lain.',
            statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
          });
        }
      }

      // Periksa konflik duplikasi pemilik aktif pada kategori yang sama
      const duplicate = await tx.policyOwnerAssignment.findFirst({
        where: {
          id: { not: assignmentId },
          userId: nextUserId,
          policyCategory: nextCategory,
          effectiveDate: { lte: nextEffectiveDate },
          OR: [{ endDate: null }, { endDate: { gte: nextEffectiveDate } }],
        },
      });

      if (duplicate) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message:
            'Pengguna ini sudah terdaftar sebagai Pemilik Kebijakan aktif untuk kategori yang dipilih.',
          statusCode: HttpStatus.CONFLICT,
        });
      }

      const updated = await tx.policyOwnerAssignment.update({
        where: { id: assignmentId },
        data: {
          userId: nextUserId,
          policyCategory: nextCategory,
          effectiveDate: nextEffectiveDate,
          endDate: nextEndDate,
        },
        include: {
          user: {
            select: { id: true, fullName: true, email: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'POLICY_OWNER_UPDATED',
          relatedEntityType: 'policy_owner_assignments',
          relatedEntityId: updated.id,
          valueBefore: {
            userId: existing.userId,
            userName: existing.user?.fullName,
            category: existing.policyCategory,
            effectiveDate: existingEffectiveStr,
          },
          valueAfter: {
            userId: updated.userId,
            userName: updated.user?.fullName,
            category: updated.policyCategory,
            effectiveDate: nextEffectiveStr,
          },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        },
      });

      return { updated, previous: existing, effectiveDate: nextEffectiveDate };
    });

    await this.notifyPolicyOwnerMutation({
      action: 'UPDATED',
      actorUserId,
      assignmentId: txResult.updated.id,
      category: txResult.updated.policyCategory,
      previousCategory: txResult.previous.policyCategory,
      targetUserId: txResult.updated.userId,
      targetUserName: txResult.updated.user?.fullName,
      previousUserId: txResult.previous.userId,
      previousUserName: txResult.previous.user?.fullName,
      effectiveDate: txResult.effectiveDate,
    });

    return txResult.updated;
  }

  /**
   * Menugaskan pemilik kebijakan untuk suatu kategori (misal: Direktur/Head/HRGA).
   * Mendukung Multi-Owner (banyak penanggung jawab per kategori tanpa saling menimpa).
   */
  async assignPolicyOwner(
    actorUserId: string,
    dto: AssignPolicyOwnerDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const inputEffectiveStr = dto.effectiveDate.split('T')[0];

    if (inputEffectiveStr < todayStr) {
      throw new AppException({
        code: ErrorCode.BUSINESS_RULE_BACKDATING_FORBIDDEN,
        message: `Tanggal penugasan pemilik kebijakan tidak boleh di masa lampau (${inputEffectiveStr} < ${todayStr}).`,
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }

    const effectiveDate = new Date(inputEffectiveStr);
    const endDate = dto.endDate ? new Date(dto.endDate.split('T')[0]) : null;

    if (endDate && endDate < effectiveDate) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal berakhir penugasan tidak boleh mendahului tanggal mulai berlaku.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    await assertUserIsNotIntern(this.prisma, dto.userId, 'Pemilik Kebijakan', effectiveDate);

    const created = await this.prisma.$transaction(async (tx) => {
      // Periksa apakah personil ini sudah aktif ditugaskan pada kategori yang sama
      const existingSameUser = await tx.policyOwnerAssignment.findFirst({
        where: {
          userId: dto.userId,
          policyCategory: dto.policyCategory,
          effectiveDate: { lte: effectiveDate },
          OR: [{ endDate: null }, { endDate: { gte: effectiveDate } }],
        },
      });

      if (existingSameUser) {
        throw new AppException({
          code: ErrorCode.RESOURCE_CONFLICT,
          message: 'Pengguna ini sudah terdaftar sebagai Pemilik Kebijakan aktif untuk kategori yang dipilih.',
          statusCode: HttpStatus.CONFLICT,
        });
      }

      const createdRecord = await tx.policyOwnerAssignment.create({
        data: {
          userId: dto.userId,
          policyCategory: dto.policyCategory,
          effectiveDate,
          endDate,
          createdByUserId: actorUserId,
        },
        include: {
          user: {
            select: { id: true, fullName: true, email: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'POLICY_OWNER_ASSIGNED',
          relatedEntityType: 'policy_owner_assignments',
          relatedEntityId: createdRecord.id,
          valueAfter: {
            userId: createdRecord.userId,
            userName: createdRecord.user.fullName,
            category: createdRecord.policyCategory,
            effectiveDate: inputEffectiveStr,
          },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        },
      });

      return createdRecord;
    });

    await this.notifyPolicyOwnerMutation({
      action: 'ASSIGNED',
      actorUserId,
      assignmentId: created.id,
      category: created.policyCategory,
      targetUserId: created.userId,
      targetUserName: created.user?.fullName,
      effectiveDate,
    });

    return created;
  }

  /**
   * Mencabut penugasan pemilik kebijakan (Policy Owner).
   */
  async revokePolicyOwner(
    actorUserId: string,
    assignmentId: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const today = new Date(todayStr);

    const txResult = await this.prisma.$transaction(async (tx) => {
      const assignment = await tx.policyOwnerAssignment.findUnique({
        where: { id: assignmentId },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
      });

      if (!assignment) {
        throw new AppException({
          code: ErrorCode.RESOURCE_NOT_FOUND,
          message: 'Penugasan pemilik kebijakan tidak ditemukan.',
          statusCode: HttpStatus.NOT_FOUND,
        });
      }

      const remainingActiveOwners = await tx.policyOwnerAssignment.count({
        where: {
          id: { not: assignmentId },
          policyCategory: assignment.policyCategory,
          effectiveDate: { lte: today },
          OR: [{ endDate: null }, { endDate: { gte: today } }],
        },
      });

      if (remainingActiveOwners < 1) {
        throw new AppException({
          code: ErrorCode.VALIDATION_FAILED,
          message:
            'Kategori kebijakan tidak boleh kosong tanpa penanggung jawab. Tetapkan pemilik kebijakan pengganti terlebih dahulu sebelum mencabut pemilik terakhir pada kategori ini.',
          statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        });
      }

      // Jika assignment dimulai hari ini atau masa depan, hapus record langsung.
      // Jika sudah berlaku sebelumnya, tutup masa berlakunya kemarin (anti-backdating log historis).
      if (assignment.effectiveDate >= today) {
        await tx.policyOwnerAssignment.delete({
          where: { id: assignmentId },
        });
      } else {
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        await tx.policyOwnerAssignment.update({
          where: { id: assignmentId },
          data: { endDate: yesterday },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'POLICY_OWNER_REVOKED',
          relatedEntityType: 'policy_owner_assignments',
          relatedEntityId: assignmentId,
          valueBefore: {
            userId: assignment.userId,
            userName: assignment.user.fullName,
            category: assignment.policyCategory,
          },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        },
      });

      return { success: true, revokedId: assignmentId, assignment };
    });

    await this.notifyPolicyOwnerMutation({
      action: 'REVOKED',
      actorUserId,
      assignmentId,
      category: txResult.assignment.policyCategory,
      targetUserId: txResult.assignment.userId,
      targetUserName: txResult.assignment.user?.fullName,
      effectiveDate: today,
    });

    return { success: txResult.success, revokedId: txResult.revokedId };
  }

  private formatPolicyCategoryLabel(category: PolicyCategory): string {
    switch (category) {
      case PolicyCategory.CHECKIN_TIMING:
        return 'Jam Kerja & Batas Pengiriman Harian';
      case PolicyCategory.HOLIDAY_WORK_POLICY:
        return 'Jadwal Tanggal Merah & Akhir Pekan';
      case PolicyCategory.BLOCKER_SLA:
        return 'Target Waktu Respon & Penanganan Kendala';
      case PolicyCategory.COMPLIANCE_THRESHOLD:
        return 'Ambang Batas Tugas Berlanjut (Carry-Over)';
      case PolicyCategory.COMMITMENT_QUOTA:
        return 'Batas Komitmen Harian per Divisi';
      case PolicyCategory.CORRECTION_WINDOW:
        return 'Jendela Waktu Koreksi Mandiri';
      case PolicyCategory.NOTIFICATION_REMINDER_THRESHOLD:
        return 'Ambang Batas Pengingat & Notifikasi';
      case PolicyCategory.POINT_SYSTEM:
        return 'Aturan Angka & Mode Sistem Poin Performa';
      default:
        return String(category);
    }
  }

  /**
   * Mengirimkan notifikasi spesifik per peran (personal ke pihak terdampak dan pemberitahuan tata kelola
   * wajib ke Direktur, Admin, serta HRGA) setiap kali terjadi perubahan pada tabel Penugasan Pemilik Kebijakan.
   */
  private async notifyPolicyOwnerMutation(params: {
    action: 'ASSIGNED' | 'UPDATED' | 'REVOKED';
    actorUserId: string;
    assignmentId: string;
    category: PolicyCategory;
    previousCategory?: PolicyCategory;
    targetUserId: string;
    targetUserName?: string | null;
    previousUserId?: string;
    previousUserName?: string | null;
    effectiveDate: Date;
  }): Promise<void> {
    try {
      if (!this.prisma.notification?.createMany) {
        return;
      }

      const todayStr = this.clockService.todayString('Asia/Jakarta');
      const today = new Date(todayStr);

      const userIdsToLookup = Array.from(
        new Set(
          [params.actorUserId, params.targetUserId, params.previousUserId].filter(
            (id): id is string => Boolean(id),
          ),
        ),
      );

      const userDetailMap = new Map<
        string,
        { fullName: string; jobTitle?: string | null }
      >();

      const resolveDisplay = (userId: string, fallbackName?: string | null) => {
        const info = userDetailMap.get(userId);
        const name = info?.fullName || fallbackName || 'Pengguna';
        return info?.jobTitle ? `${name} (${info.jobTitle})` : name;
      };

      const resolveName = (userId: string, fallbackName?: string | null) => {
        return userDetailMap.get(userId)?.fullName || fallbackName || 'Pengguna';
      };

      // 1. Kumpulkan 3 akun tata kelola wajib (Direktur, Admin, HRGA) + detail nama pengguna terlibat
      const governanceIds = new Set<string>();

      if (this.prisma.organizationalAssignment?.findMany) {
        try {
          const orgRows = await this.prisma.organizationalAssignment.findMany({
            where: {
              role: {
                in: [
                  CanonicalRole.CEO_MANAGEMENT,
                  CanonicalRole.SYSTEM_ADMIN,
                  CanonicalRole.HRGA,
                ],
              },
              effectiveDate: { lte: today },
              OR: [{ endDate: null }, { endDate: { gte: today } }],
              user: { status: UserStatus.ACTIVE },
            },
            select: {
              userId: true,
              jobTitle: true,
              user: { select: { id: true, fullName: true } },
            },
          });
          if (Array.isArray(orgRows)) {
            for (const row of orgRows as any[]) {
              if (row?.userId && typeof row.userId === 'string') {
                governanceIds.add(row.userId);
                if (row.user?.fullName) {
                  userDetailMap.set(row.userId, {
                    fullName: row.user.fullName,
                    jobTitle: row.jobTitle || null,
                  });
                }
              }
            }
          }
        } catch {
          // Abaikan jika mock tidak menyertakan relasi lengkap
        }
      }

      if (this.prisma.user?.findMany && userIdsToLookup.length > 0) {
        try {
          const users = await this.prisma.user.findMany({
            where: {
              status: UserStatus.ACTIVE,
              id: { in: userIdsToLookup },
            },
            select: {
              id: true,
              fullName: true,
              email: true,
              orgAssignments: {
                where: {
                  OR: [{ endDate: null }, { endDate: { gte: today } }],
                },
                orderBy: { effectiveDate: 'desc' },
                select: { jobTitle: true },
              },
            },
          });

          if (Array.isArray(users)) {
            for (const u of users as any[]) {
              if (!u?.id) continue;
              if (u.fullName) {
                userDetailMap.set(u.id, {
                  fullName: u.fullName,
                  jobTitle: u.orgAssignments?.[0]?.jobTitle || null,
                });
              }
            }
          }
        } catch {
          // Fallback query tanpa relasi orgAssignments bila mock sederhana
        }
      }

      const actorName = resolveName(params.actorUserId, 'Sistem Administrator');
      const targetDisplay = resolveDisplay(
        params.targetUserId,
        params.targetUserName,
      );
      const prevDisplay = params.previousUserId
        ? resolveDisplay(params.previousUserId, params.previousUserName)
        : '';
      const prevName = params.previousUserId
        ? resolveName(params.previousUserId, params.previousUserName)
        : '';

      const categoryLabel = this.formatPolicyCategoryLabel(params.category);
      const prevCategoryLabel = params.previousCategory
        ? this.formatPolicyCategoryLabel(params.previousCategory)
        : categoryLabel;

      const effDateLabel = params.effectiveDate.toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });

      const notificationsToCreate: Array<{
        recipientUserId: string;
        triggerType: string;
        channel: NotificationChannel;
        title: string;
        message: string;
        actionUrl: string | null;
        relatedEntityType: string;
        relatedEntityId: string;
      }> = [];

      const notifiedUserIds = new Set<string>();
      const pushNotif = (
        recipientUserId: string,
        triggerType: string,
        title: string,
        lines: string[],
        actionUrl: string | null,
      ) => {
        if (!recipientUserId || notifiedUserIds.has(recipientUserId)) return;
        notifiedUserIds.add(recipientUserId);
        notificationsToCreate.push({
          recipientUserId,
          triggerType,
          channel: NotificationChannel.IN_APP_CENTER,
          title,
          message: lines.join('\n'),
          actionUrl,
          relatedEntityType: 'policy_owner_assignments',
          relatedEntityId: params.assignmentId,
        });
      };

      if (params.action === 'ASSIGNED') {
        pushNotif(
          params.targetUserId,
          'POLICY_OWNER_ASSIGNED',
          'Penugasan Baru sebagai Pemilik Kebijakan',
          [
            'Anda telah ditetapkan sebagai Pemilik Kebijakan (Policy Owner) baru.',
            `Kategori Kebijakan: ${categoryLabel}`,
            'Status Wewenang Anda: Aktif (Dapat menerbitkan versi kebijakan baru pada kategori ini)',
            `Mulai Berlaku: ${effDateLabel}`,
            `Ditetapkan Oleh: ${actorName}`,
          ],
          '/admin/policies',
        );

        for (const govId of governanceIds) {
          pushNotif(
            govId,
            'POLICY_OWNER_ASSIGNED',
            'Penambahan Pemilik Kebijakan Baru',
            [
              'Penugasan Pemilik Kebijakan baru telah ditambahkan pada sistem tata kelola.',
              `Kategori Kebijakan: ${categoryLabel}`,
              `Pemilik Kebijakan Baru: ${targetDisplay}`,
              'Status Wewenang: Aktif',
              `Mulai Berlaku: ${effDateLabel}`,
              `Ditetapkan Oleh: ${actorName}`,
            ],
            '/admin/policies',
          );
        }
      } else if (params.action === 'UPDATED') {
        const isReassigned =
          Boolean(params.previousUserId) &&
          params.previousUserId !== params.targetUserId;

        if (isReassigned && params.previousUserId) {
          pushNotif(
            params.previousUserId,
            'POLICY_OWNER_UPDATED',
            'Pengalihan Wewenang Pemilik Kebijakan',
            [
              'Wewenang Anda sebagai Pemilik Kebijakan untuk kategori berikut telah dialihkan kepada pejabat lain.',
              `Kategori Kebijakan: ${prevCategoryLabel}`,
              `Pemilik Sebelumnya: ${prevName} (Anda)`,
              `Dialihkan Kepada: ${targetDisplay}`,
              'Status Wewenang Anda: Nonaktif pada kategori ini',
              `Mulai Berlaku: ${effDateLabel}`,
              `Diubah Oleh: ${actorName}`,
            ],
            null,
          );

          pushNotif(
            params.targetUserId,
            'POLICY_OWNER_UPDATED',
            'Penugasan Baru sebagai Pemilik Kebijakan',
            [
              'Anda kini ditetapkan sebagai Pemilik Kebijakan menggantikan pejabat sebelumnya.',
              `Kategori Kebijakan: ${categoryLabel}`,
              `Pejabat Sebelumnya: ${prevDisplay}`,
              'Status Wewenang Anda: Aktif (Dapat menerbitkan versi kebijakan baru pada kategori ini)',
              `Mulai Berlaku: ${effDateLabel}`,
              `Diubah Oleh: ${actorName}`,
            ],
            '/admin/policies',
          );

          for (const govId of governanceIds) {
            pushNotif(
              govId,
              'POLICY_OWNER_UPDATED',
              'Perubahan Penugasan Pemilik Kebijakan',
              [
                'Data penugasan Pemilik Kebijakan telah diperbarui pada sistem tata kelola.',
                `Kategori Kebijakan: ${categoryLabel}`,
                `Pemilik Sebelumnya: ${prevDisplay}`,
                `Pemilik Baru: ${targetDisplay}`,
                `Mulai Berlaku: ${effDateLabel}`,
                `Diubah Oleh: ${actorName}`,
              ],
              '/admin/policies',
            );
          }
        } else {
          pushNotif(
            params.targetUserId,
            'POLICY_OWNER_UPDATED',
            'Pembaruan Penugasan Pemilik Kebijakan Anda',
            [
              'Ketentuan penugasan Anda sebagai Pemilik Kebijakan telah diperbarui.',
              `Kategori Kebijakan: ${categoryLabel}`,
              'Status Wewenang Anda: Aktif (Dapat menerbitkan versi kebijakan baru pada kategori ini)',
              `Mulai Berlaku: ${effDateLabel}`,
              `Diubah Oleh: ${actorName}`,
            ],
            '/admin/policies',
          );

          for (const govId of governanceIds) {
            pushNotif(
              govId,
              'POLICY_OWNER_UPDATED',
              'Perubahan Penugasan Pemilik Kebijakan',
              [
                'Data penugasan Pemilik Kebijakan telah diperbarui pada sistem tata kelola.',
                `Kategori Kebijakan: ${categoryLabel}`,
                `Pemilik Kebijakan: ${targetDisplay}`,
                `Mulai Berlaku: ${effDateLabel}`,
                `Diubah Oleh: ${actorName}`,
              ],
              '/admin/policies',
            );
          }
        }
      } else if (params.action === 'REVOKED') {
        pushNotif(
          params.targetUserId,
          'POLICY_OWNER_REVOKED',
          'Pencabutan Wewenang Pemilik Kebijakan',
          [
            'Wewenang Anda sebagai Pemilik Kebijakan untuk kategori berikut telah dicabut.',
            `Kategori Kebijakan: ${categoryLabel}`,
            'Status Wewenang Anda: Nonaktif (Tidak lagi dapat menerbitkan versi kebijakan pada kategori ini)',
            `Tanggal Pencabutan: ${effDateLabel}`,
            `Dicabut Oleh: ${actorName}`,
          ],
          null,
        );

        for (const govId of governanceIds) {
          pushNotif(
            govId,
            'POLICY_OWNER_REVOKED',
            'Pencabutan Penugasan Pemilik Kebijakan',
            [
              'Wewenang salah satu Pemilik Kebijakan telah dicabut dari sistem tata kelola.',
              `Kategori Kebijakan: ${categoryLabel}`,
              `Personil yang Dicabut: ${targetDisplay}`,
              'Status Wewenang: Nonaktif pada kategori ini',
              `Tanggal Pencabutan: ${effDateLabel}`,
              `Dicabut Oleh: ${actorName}`,
            ],
            '/admin/policies',
          );
        }
      }

      if (notificationsToCreate.length > 0) {
        await this.prisma.notification.createMany({
          data: notificationsToCreate,
        });
      }
    } catch (err) {
      console.error('Gagal mengirim notifikasi perubahan pemilik kebijakan:', err);
    }
  }

  /**
   * Memvalidasi apakah seorang pengguna memiliki wewenang aktif sebagai Pemilik Kebijakan
   * (Authorized Policy Owner) untuk kategori tertentu (BR-15, FR-34).
   *
   * Sumber kebenaran tunggal (Single Source of Truth) adalah tabel policy_owner_assignments.
   * Tidak ada jalur belakang (fallback) berdasarkan jabatan jika akun tidak tercatat di tabel.
   */
  async isUserAuthorizedPolicyOwner(
    userId: string,
    category: PolicyCategory,
    targetDate?: Date,
  ): Promise<boolean> {
    const todayStr = this.clockService.todayString('Asia/Jakarta');
    const today = targetDate || new Date(todayStr);

    await ensurePolicyOwnersBaselineSynced(this.prisma, new Date(todayStr));

    const activeAssignment = await this.prisma.policyOwnerAssignment.findFirst({
      where: {
        userId,
        policyCategory: category,
        effectiveDate: { lte: today },
        OR: [{ endDate: null }, { endDate: { gte: today } }],
      },
    });

    return Boolean(activeAssignment);
  }

  /**
   * Mengambil riwayat jejak audit (Audit Trail) kebijakan dan penugasan pemiliknya.
   */
  async getAuditTrail(category?: PolicyCategory) {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        relatedEntityType: { in: ['policies', 'policy_owner_assignments'] },
        actionCode: { not: 'POLICY_OWNERS_BASELINE_SYNCED_V1' },
      },
      include: {
        actor: {
          select: { id: true, fullName: true, email: true },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: category ? 200 : 100,
    });

    const mapped = logs.map((log) => {
      const valAfter = log.valueAfter as any;
      const valBefore = log.valueBefore as any;
      return {
        id: log.id,
        timestamp: log.timestamp,
        actor: log.actor || { fullName: 'System', email: 'system@workpulse' },
        actionCode: log.actionCode,
        category: valAfter?.category || valBefore?.category || category || 'GENERAL',
        effectiveDate: valAfter?.effectiveDate || null,
        changeJustification:
          valAfter?.changeJustification ||
          (log.actionCode === 'POLICY_OWNER_ASSIGNED'
            ? `Penetapan pemilik: ${valAfter?.userName || 'PIC'}`
            : log.actionCode === 'POLICY_OWNER_UPDATED'
              ? `Perubahan pemilik: ${valBefore?.userName || 'PIC'} → ${valAfter?.userName || 'PIC'}`
              : log.actionCode === 'POLICY_OWNER_REVOKED'
                ? `Pencabutan wewenang pemilik: ${valBefore?.userName || 'PIC'}`
                : 'Inisialisasi sistem'),
        valueBefore: valBefore,
        valueAfter: valAfter?.configurationValues || valAfter,
      };
    });

    if (category) {
      return mapped.filter((item) => item.category === category).slice(0, 100);
    }

    return mapped;
  }

  /**
   * Melakukan seed parameter ilustratif bertanda is_illustrative = true (DEC-011)
   * bila database masih kosong.
   */
  async seedIllustrativePolicies(creatorUserId: string) {
    const existingCount = await this.prisma.policy.count();
    if (existingCount > 0) {
      return { seeded: false, count: existingCount };
    }

    const today = new Date(this.clockService.todayString('Asia/Jakarta'));
    const categories = Object.values(PolicyCategory);
    const createdPolicies = [];

    for (const category of categories) {
      const p = await this.prisma.policy.create({
        data: {
          category,
          configurationValues: CANONICAL_POLICY_FALLBACKS[category],
          isIllustrative: true,
          effectiveDate: today,
          createdByUserId: creatorUserId,
        },
      });
      createdPolicies.push(p);
    }

    await ensurePolicyOwnersBaselineSynced(this.prisma, today);

    return { seeded: true, count: createdPolicies.length };
  }

  /**
   * Mengambil seluruh daftar Hari Libur Kantor (CompanyHoliday) urut tanggal terlama ke terbaru.
   */
  async listCompanyHolidays() {
    if (!(this.prisma as any).companyHoliday?.findMany) {
      return [];
    }
    return this.prisma.companyHoliday.findMany({
      orderBy: { holidayDate: 'asc' },
      include: {
        createdBy: {
          select: { id: true, fullName: true },
        },
      },
    });
  }

  /**
   * Menambahkan tanggal Hari Libur Kantor resmi agar perhitungan SLA Mode Jam Kerja & hari kerja akurat.
   */
  async createCompanyHoliday(
    actorUserId: string,
    dto: { holidayDate: string; holidayName: string; expectedWorkOverride?: any },
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const rawDate = String(dto?.holidayDate || '').trim();
    const rawName = String(dto?.holidayName || '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal hari libur wajib berformat YYYY-MM-DD.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }
    if (rawName.length < 3) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Nama hari libur minimal 3 karakter.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const parsedDate = new Date(`${rawDate}T00:00:00.000Z`);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: 'Tanggal hari libur tidak valid.',
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const existing = await this.prisma.companyHoliday.findUnique({
      where: { holidayDate: parsedDate },
    });
    if (existing) {
      throw new AppException({
        code: ErrorCode.VALIDATION_FAILED,
        message: `Tanggal ${rawDate} sudah terdaftar sebagai hari libur (${existing.holidayName}).`,
        statusCode: HttpStatus.BAD_REQUEST,
      });
    }

    const normalizedOverride =
      dto?.expectedWorkOverride !== undefined && dto?.expectedWorkOverride !== null
        ? normalizeHolidayWorkExpectations(dto.expectedWorkOverride)
        : undefined;

    const created = await this.prisma.companyHoliday.create({
      data: {
        holidayDate: parsedDate,
        holidayName: rawName,
        ...(normalizedOverride ? { expectedWorkOverride: normalizedOverride as any } : {}),
        createdByUserId: actorUserId,
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true },
        },
      },
    });

    if (this.prisma.auditLog?.create) {
      await this.prisma.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'COMPANY_HOLIDAY_CREATED',
          relatedEntityType: 'company_holidays',
          relatedEntityId: created.id,
          valueAfter: { holidayDate: rawDate, holidayName: rawName },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        },
      });
    }

    return created;
  }

  /**
   * Menghapus entri Hari Libur Kantor berdasarkan ID.
   */
  async deleteCompanyHoliday(
    actorUserId: string,
    id: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const existing = await this.prisma.companyHoliday.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new AppException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: 'Data hari libur tidak ditemukan.',
        statusCode: HttpStatus.NOT_FOUND,
      });
    }

    await this.prisma.companyHoliday.delete({
      where: { id },
    });

    if (this.prisma.auditLog?.create) {
      await this.prisma.auditLog.create({
        data: {
          actorUserId,
          actionCode: 'COMPANY_HOLIDAY_DELETED',
          relatedEntityType: 'company_holidays',
          relatedEntityId: existing.id,
          valueBefore: {
            holidayDate: existing.holidayDate.toISOString().slice(0, 10),
            holidayName: existing.holidayName,
          },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        },
      });
    }

    return { deleted: true, id };
  }
}
