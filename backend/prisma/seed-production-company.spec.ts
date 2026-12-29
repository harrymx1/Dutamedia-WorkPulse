import { describe, it, expect, vi } from 'vitest';
import * as os from 'os';
import * as path from 'path';
import {
  CanonicalFunction,
  CanonicalRole,
  EmploymentStatus,
  EvidenceStorageProvider,
} from '@prisma/client';
import {
  COMPANY_PRODUCTION_DATASET,
  CompanyProductionDataset,
} from './data/company-production-data';
import {
  assertCredentialsOutputPathOutsideRepo,
  assertProductionNotLocked,
  executeProductionSeed,
  generateStrongRandomPassword,
  validateProductionDataset,
} from './seed-production-company';

function cloneDataset(): CompanyProductionDataset {
  return JSON.parse(JSON.stringify(COMPANY_PRODUCTION_DATASET));
}

describe('seed-production-company.ts — Pre-Flight Validator, Pengiriman Undangan & Pengaman Produksi (Siklus 7.3 & 7.6)', () => {
  it('dataset produksi final 30 akun lulus 100% dengan 0 error dan 0 placeholder [MENUNGGU]', () => {
    const report = validateProductionDataset(COMPANY_PRODUCTION_DATASET, {
      todayWibStr: '2026-12-29',
      effectiveDateStr: '2026-12-29',
    });

    expect(report.valid).toBe(true);
    expect(report.hasPendingPlaceholders).toBe(false);
    expect(report.errors).toHaveLength(0);
    expect(report.pendingItems).toHaveLength(0);
    expect(report.normalizedDataset.users).toHaveLength(30);
    // Pastikan Farid Ghoni tidak termasuk dalam 30 akun
    expect(report.normalizedDataset.users.some((u) => /farid/i.test(u.fullName))).toBe(false);
    // Verifikasi penyesuaian final HRGA & Stakeholder
    const direktur = report.normalizedDataset.users.find((u) => u.email === 'dhika@dutamedia.com');
    expect(direktur?.role).toBe(CanonicalRole.CEO_MANAGEMENT);
    const ikhsan = report.normalizedDataset.users.find((u) => u.email === 'ikhsan@dutamedia.com');
    expect(ikhsan?.function).toBe(CanonicalFunction.Delivery);
    expect(ikhsan?.directManagerEmail).toBe('adisetiawan@gmail.com');
    const sugito = report.normalizedDataset.users.find((u) => u.email === 'sugito@dutamedia.com');
    expect(sugito?.personalEmail).toBe('gita@dutamedia.com');
    const financePic = report.normalizedDataset.categoryOwners.find(
      (c) => c.blockerType === 'FINANCE',
    );
    expect(financePic?.ownerEmail).toBe('lisa@dutamedia.com');
    const hari = report.normalizedDataset.users.find(
      (u) => u.email === 'hari.wibowo@dutamedia.com',
    );
    expect(hari?.role).toBe(CanonicalRole.EMPLOYEE);
    expect(hari?.directManagerEmail).toBe('dhika@dutamedia.com');
  });

  it('membersihkan spasi awal/akhir dan menormalkan email ke huruf kecil otomatis', () => {
    const dataset = cloneDataset();
    dataset.users[0].fullName = '  Sistem Administrator WorkPulse  ';
    dataset.users[0].email = '  ADMIN@DUTAMEDIA.COM  ';

    const report = validateProductionDataset(dataset, {
      todayWibStr: '2026-12-29',
      effectiveDateStr: '2026-12-29',
    });

    expect(report.valid).toBe(true);
    expect(report.normalizedDataset.users[0].fullName).toBe('Sistem Administrator WorkPulse');
    expect(report.normalizedDataset.users[0].email).toBe('admin@dutamedia.com');
  });

  it('menolak siklus atasan melingkar, email duplikat, magang jadi PIC/Reviewer, magang tanpa endDate, dan effectiveDate backdating', () => {
    const broken = cloneDataset();
    broken.users[3].email = broken.users[2].email;
    const uA = broken.users.find((u) => u.email === 'rohman@dutamedia.com')!;
    const uB = broken.users.find((u) => u.email === 'm.rifqi@dutamedia.com')!;
    uA.directManagerEmail = uB.email;
    uB.directManagerEmail = uA.email;
    const intern = broken.users.find((u) => u.employmentStatus === EmploymentStatus.INTERN)!;
    intern.role = CanonicalRole.SUPERVISOR;
    intern.assignmentEndDate = null;
    broken.categoryOwners.push({
      blockerType: 'OTHER',
      ownerEmail: intern.email,
      assignmentReason: 'Tidak sah',
    });
    broken.tempReviewers.push({
      delegateEmail: intern.email,
      targetFunction: CanonicalFunction.Sales,
      delegationReason: 'Tidak sah',
      durationDays: 30,
    });

    const report = validateProductionDataset(broken, {
      todayWibStr: '2026-12-29',
      effectiveDateStr: '2026-12-20',
    });

    expect(report.valid).toBe(false);
    const rules = report.errors.map((e) => e.rule);
    expect(rules).toContain('RULE_9_NO_BACKDATING');
    expect(rules).toContain('RULE_3_EMAIL_UNIQUE');
    expect(rules).toContain('RULE_4_MANAGER_CYCLE');
    expect(rules).toContain('RULE_5_INTERN_ROLE_RESTRICTION');
    expect(rules).toContain('RULE_6_INTERN_END_DATE');
    expect(rules).toContain('RULE_5_INTERN_NO_CATEGORY_OWNER');
    expect(rules).toContain('RULE_5_INTERN_NO_TEMP_REVIEWER');
  });

  it('menolak keras path keluaran kredensial di dalam repositori tetapi mengizinkan path di luar repositori', () => {
    const repoRoot = path.resolve('d:/PKL Duta Media/Dutamedia-WorkPulse');
    expect(() =>
      assertCredentialsOutputPathOutsideRepo(
        path.join(repoRoot, 'backend/credentials.json'),
        repoRoot,
      ),
    ).toThrow(/DITOLAK KEAMANAN/);

    const safePath = path.join(os.tmpdir(), 'workpulse-go-live-creds.json');
    expect(assertCredentialsOutputPathOutsideRepo(safePath, repoRoot)).toBe(
      path.resolve(safePath),
    );
  });

  it('memblokir wipe ketika PRODUCTION_LOCKED=true atau ketika pengguna non-dummy sudah punya laporan harian', () => {
    expect(() =>
      assertProductionNotLocked({
        env: { PRODUCTION_LOCKED: 'true' },
        mode: 'wipe-dummy',
      }),
    ).toThrow(/PRODUCTION_LOCKED=true/);

    expect(() =>
      assertProductionNotLocked({
        env: { PRODUCTION_LOCKED: 'true' },
        mode: 'wipe-transactions-only',
      }),
    ).toThrow(/PRODUCTION_LOCKED=true/);

    expect(() =>
      assertProductionNotLocked({
        env: { PRODUCTION_LOCKED: 'false' },
        existingNonDummyDailyRecordsCount: 3,
        mode: 'wipe-dummy',
      }),
    ).toThrow(/--confirm-wipe-transactions-only/);
  });

  it('menghapus berkas fisik di Object Storage via StorageService.deleteWorkEvidence lalu membersihkan 26 tabel transaksi pada mode wipe-transactions-only', async () => {
    const deleteCalls: string[] = [];
    const mockStorage = {
      deleteWorkEvidence: vi.fn().mockResolvedValue(undefined),
    };
    const makeModel = (name: string) => ({
      deleteMany: vi.fn().mockImplementation(async () => {
        deleteCalls.push(name);
        return { count: 0 };
      }),
    });

    const mockPrisma: any = {
      workEvidence: {
        findMany: vi.fn().mockResolvedValue([
          {
            storageProvider: EvidenceStorageProvider.SUPABASE,
            storageKey: 'evidences/2026/12/u1/abc.png',
          },
        ]),
        deleteMany: vi.fn().mockImplementation(async () => {
          deleteCalls.push('workEvidence');
          return { count: 1 };
        }),
      },
      user: { deleteMany: vi.fn() },
      organizationalAssignment: { deleteMany: vi.fn() },
      policy: { deleteMany: vi.fn() },
      pointDispute: makeModel('pointDispute'),
      pointIntegrityAlert: makeModel('pointIntegrityAlert'),
      pointLedgerEntry: makeModel('pointLedgerEntry'),
      monthlyPointClosing: makeModel('monthlyPointClosing'),
      aiWeightEvaluation: makeModel('aiWeightEvaluation'),
      correctionRequest: makeModel('correctionRequest'),
      overtimeReport: makeModel('overtimeReport'),
      supportContribution: makeModel('supportContribution'),
      blockerPauseLog: makeModel('blockerPauseLog'),
      blockerDependency: makeModel('blockerDependency'),
      blockerTicket: makeModel('blockerTicket'),
      additionalWork: makeModel('additionalWork'),
      commitment: makeModel('commitment'),
      complianceEvent: makeModel('complianceEvent'),
      dailyAccountabilityRecord: makeModel('dailyAccountabilityRecord'),
      managerNote: makeModel('managerNote'),
      leaveRequest: makeModel('leaveRequest'),
      boundedExemption: makeModel('boundedExemption'),
      notification: makeModel('notification'),
      auditLog: makeModel('auditLog'),
      session: makeModel('session'),
      telegramLinkToken: makeModel('telegramLinkToken'),
      passwordResetToken: makeModel('passwordResetToken'),
      userInvitation: makeModel('userInvitation'),
      systemJobLock: makeModel('systemJobLock'),
    };

    const res = await executeProductionSeed(mockPrisma, {
      mode: 'wipe-transactions-only',
      env: { PRODUCTION_LOCKED: 'false' },
      storageService: mockStorage,
    });

    expect(res.summary.deletedStorageFiles).toBe(1);
    expect(mockStorage.deleteWorkEvidence).toHaveBeenCalledWith({
      provider: EvidenceStorageProvider.SUPABASE,
      key: 'evidences/2026/12/u1/abc.png',
    });
    expect(deleteCalls).toHaveLength(26);
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.organizationalAssignment.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.policy.deleteMany).not.toHaveBeenCalled();
  });

  it('mengirim email undangan nyata ke personalEmail (Pak Sugito -> gita@dutamedia.com) pada mode send-invitations', async () => {
    const sentPayloads: any[] = [];
    const mockEmailAdapter = {
      sendEmail: vi.fn().mockImplementation(async (payload: any) => {
        sentPayloads.push(payload);
        return { ok: true, latencyMs: 120 };
      }),
    };
    const mockPrisma: any = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'u-admin', email: 'admin@dutamedia.com' }),
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'u-sugito',
            fullName: 'Sugito',
            email: 'sugito@dutamedia.com',
            personalEmail: 'gita@dutamedia.com',
            orgAssignments: [{ jobTitle: 'General Affairs (Security)', function: 'HRGA' }],
          },
          {
            id: 'u-gunawan',
            fullName: 'Gunawan',
            email: 'gunawan@dutamedia.com',
            personalEmail: null,
            orgAssignments: [{ jobTitle: 'Front End Developer', function: 'Engineering' }],
          },
        ]),
      },
      userInvitation: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockResolvedValue({ id: 'inv-1' }),
      },
    };

    const res = await executeProductionSeed(mockPrisma, {
      mode: 'send-invitations',
      emailAdapterOverride: mockEmailAdapter as any,
      invitationThrottleMs: 0,
    });

    expect(res.summary.issuedInvitationsCount).toBe(2);
    expect(res.summary.emailSentCount).toBe(2);
    expect(res.summary.emailFailedCount).toBe(0);
    expect(sentPayloads[0].to).toBe('gita@dutamedia.com');
    expect(sentPayloads[0].subject).toContain('CV CIPTA DUTA TEKNOLOGI');
    expect(sentPayloads[0].text).toContain('sugito@dutamedia.com');
    expect(sentPayloads[1].to).toBe('gunawan@dutamedia.com');
  });

  it('menghasilkan kata sandi acak kuat yang berbeda-beda dan memenuhi kompleksitas minimum', () => {
    const p1 = generateStrongRandomPassword(16);
    const p2 = generateStrongRandomPassword(16);
    expect(p1).toHaveLength(16);
    expect(p1).not.toBe(p2);
    expect(/[A-Z]/.test(p1)).toBe(true);
    expect(/[a-z]/.test(p1)).toBe(true);
    expect(/[0-9]/.test(p1)).toBe(true);
    expect(/[!@#$%^&*_\-+=]/.test(p1)).toBe(true);
  });

  it('menolak mode wipe-dummy sebelum menyentuh database jika masih ada placeholder [MENUNGGU HRGA]', async () => {
    const incomplete = cloneDataset();
    incomplete.users[1].email = '[MENUNGGU HRGA: email direktur]';
    const mockPrisma: any = {
      user: { upsert: vi.fn(), deleteMany: vi.fn() },
    };
    await expect(
      executeProductionSeed(mockPrisma, {
        mode: 'wipe-dummy',
        dataset: incomplete,
        todayWibStr: '2026-12-29',
        effectiveDateStr: '2026-12-29',
      }),
    ).rejects.toThrow(/Pre-Flight Validator gagal/);
    expect(mockPrisma.user.upsert).not.toHaveBeenCalled();
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();
  });
});
