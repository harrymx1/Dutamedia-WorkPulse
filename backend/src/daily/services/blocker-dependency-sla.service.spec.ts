import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  BlockerDependencyType,
  BlockerPauseCategory,
  BlockerStatus,
} from '@prisma/client';
import {
  BlockerDependencySlaService,
  assertNoBlockerDependencyCycle,
  computeAdaptiveSlaMetrics,
  extractBlockerTitle,
  formatWibDateTime,
} from './blocker-dependency-sla.service';
import { AppException } from '../../common/exceptions/app.exception';

describe('BlockerDependencySlaService (Gelombang 3 — Dependensi DAG, Pause/Resume, SLA Adaptif)', () => {
  let service: BlockerDependencySlaService;
  let mockPrisma: any;
  let mockClock: any;

  beforeEach(() => {
    mockPrisma = {
      blockerTicket: {
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
      blockerDependency: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
        delete: vi.fn(),
      },
      blockerPauseLog: {
        create: vi.fn().mockResolvedValue({ id: 'plog-1' }),
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn(),
      },
      supportContribution: {
        create: vi.fn().mockResolvedValue({ id: 'sc-1' }),
      },
      organizationalAssignment: {
        findFirst: vi.fn().mockResolvedValue({ directManagerId: 'mgr-1' }),
      },
      notification: {
        create: vi.fn().mockResolvedValue({ id: 'notif-1' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'aud-1' }),
      },
    };
    mockClock = {
      now: vi.fn(() => new Date('2026-11-29T10:00:00.000Z')),
    };
    service = new BlockerDependencySlaService(mockPrisma, mockClock);
  });

  describe('Deteksi Siklus Dependensi (Cycle-Free DAG)', () => {
    it('menolak tiket menunggu dirinya sendiri', async () => {
      await expect(
        assertNoBlockerDependencyCycle(mockPrisma, 'blk-a', 'blk-a'),
      ).rejects.toThrow(/dirinya sendiri/i);
    });

    it('menolak siklus 2-node (A menunggu B, lalu B menunggu A)', async () => {
      mockPrisma.blockerDependency.findMany.mockResolvedValue([
        { blockerId: 'blk-a', dependsOnBlockerId: 'blk-b' },
      ]);
      mockPrisma.blockerTicket.findMany.mockResolvedValue([
        { id: 'blk-a', description: '[Halaman Checkout Gagal Uji] Detail' },
        { id: 'blk-b', description: '[API Pembayaran Error 502] Detail' },
      ]);

      await expect(
        assertNoBlockerDependencyCycle(mockPrisma, 'blk-b', 'blk-a'),
      ).rejects.toThrow(/saling menunggu.*"Halaman Checkout Gagal Uji".*"API Pembayaran Error 502"/i);
    });

    it('menolak siklus 3-node transitif (A -> B -> C, lalu C -> A)', async () => {
      mockPrisma.blockerDependency.findMany.mockResolvedValue([
        { blockerId: 'blk-a', dependsOnBlockerId: 'blk-b' },
        { blockerId: 'blk-b', dependsOnBlockerId: 'blk-c' },
      ]);

      await expect(
        assertNoBlockerDependencyCycle(mockPrisma, 'blk-c', 'blk-a'),
      ).rejects.toThrow(/rantai saling menunggu/i);
    });

    it('mengizinkan rantai bertingkat tanpa siklus (A -> B -> C -> D)', async () => {
      mockPrisma.blockerDependency.findMany.mockResolvedValue([
        { blockerId: 'blk-a', dependsOnBlockerId: 'blk-b' },
        { blockerId: 'blk-b', dependsOnBlockerId: 'blk-c' },
      ]);

      await expect(
        assertNoBlockerDependencyCycle(mockPrisma, 'blk-c', 'blk-d'),
      ).resolves.toBeUndefined();
    });

    it('mengekstrak judul utuh meski mengandung tanda kurung siku bertingkat seperti [[UJI-G13] ...]', () => {
      expect(
        extractBlockerTitle(
          '[[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi] Pengujian akhir gagal (Ekspektasi: Cek API)',
        ),
      ).toBe('[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi');
      expect(
        extractBlockerTitle(
          '[[PRJ-PORTAL] [P0] Error API Checkout] Deskripsi kendala lengkap',
        ),
      ).toBe('[PRJ-PORTAL] [P0] Error API Checkout');
    });
  });

  describe('Pause Tiket (Eksternal, Dependensi, & Internal Alasan Kuat)', () => {
    const baseOpenTicket = {
      id: 'blk-1',
      status: BlockerStatus.ACKNOWLEDGED,
      raisedByUserId: 'emp-1',
      assignedOwnerId: 'pic-1',
      raisedAt: new Date('2026-11-29T08:00:00.000Z'),
      targetResolutionAt: new Date('2026-11-29T12:00:00.000Z'),
      totalPausedSeconds: 0,
      dependencies: [],
    };

    it('menolak jeda eksternal jika nama pihak luar kosong', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue(baseOpenTicket);

      await expect(
        service.pauseBlocker('pic-1', 'blk-1', {
          category: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
          reason: 'Menunggu konfirmasi whitelist IP dari pihak luar',
          externalPartyName: '',
        }),
      ).rejects.toThrow(/nama pihak luar/i);
    });

    it('menerima jeda eksternal yang lengkap dan membekukan SLA', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue(baseOpenTicket);
      mockPrisma.blockerTicket.update.mockResolvedValue({
        ...baseOpenTicket,
        status: BlockerStatus.PAUSED,
        isPaused: true,
        pausedAt: new Date('2026-11-29T10:00:00.000Z'),
        pauseCategory: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
        pauseExternalParty: 'Vendor Midtrans',
      });

      const res = await service.pauseBlocker('pic-1', 'blk-1', {
        category: BlockerPauseCategory.EXTERNAL_DEPENDENCY,
        externalPartyName: 'Vendor Midtrans',
        reason: 'Menunggu verifikasi aktivasi merchant production dari tim Midtrans',
      });

      expect(res.status).toBe(BlockerStatus.PAUSED);
      expect(res.slaMetrics.isPaused).toBe(true);
      expect(res.slaMetrics.isBreached).toBe(false);
    });

    it('menolak jeda internal bila alasan < 20 karakter, tanpa tanggal rencana lanjut, atau > 14 hari', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue(baseOpenTicket);

      // Alasan terlalu pendek (< 20 karakter)
      await expect(
        service.pauseBlocker('pic-1', 'blk-1', {
          category: BlockerPauseCategory.INTERNAL_JUSTIFIED,
          reason: 'Lagi sibuk rapat',
          expectedResumeAt: '2026-12-01T09:00:00.000Z',
          evidenceNote: 'Akan dilanjutkan setelah rapat selesai',
        }),
      ).rejects.toThrow(/minimal 20 karakter/i);

      // Tanpa tanggal lanjut
      await expect(
        service.pauseBlocker('pic-1', 'blk-1', {
          category: BlockerPauseCategory.INTERNAL_JUSTIFIED,
          reason: 'Harus menunggu jendela maintenance resmi malam hari pukul 23:00 WIB sesuai prosedur',
          evidenceNote: 'Sudah disetujui di grup rilis produksi',
        }),
      ).rejects.toThrow(/tanggal & jam rencana dilanjutkan/i);

      // Lebih dari 14 hari
      await expect(
        service.pauseBlocker('pic-1', 'blk-1', {
          category: BlockerPauseCategory.INTERNAL_JUSTIFIED,
          reason: 'Harus menunggu jendela maintenance resmi malam hari pukul 23:00 WIB sesuai prosedur',
          expectedResumeAt: '2026-12-30T09:00:00.000Z',
          evidenceNote: 'Sudah disetujui di grup rilis produksi',
        }),
      ).rejects.toThrow(/maksimal 14 hari/i);
    });

    it('menerima jeda internal dengan alasan kuat dan otomatis mengirim notifikasi ke pelapor DAN atasan langsung PIC', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue(baseOpenTicket);
      mockPrisma.blockerTicket.update.mockResolvedValue({
        ...baseOpenTicket,
        status: BlockerStatus.PAUSED,
        isPaused: true,
        pausedAt: new Date('2026-11-29T10:00:00.000Z'),
        pauseCategory: BlockerPauseCategory.INTERNAL_JUSTIFIED,
        pauseExpectedResumeAt: new Date('2026-11-30T15:00:00.000Z'),
      });

      await service.pauseBlocker('pic-1', 'blk-1', {
        category: BlockerPauseCategory.INTERNAL_JUSTIFIED,
        reason: 'Migrasi indeks database produksi hanya diizinkan pada jendela maintenance malam pukul 22:00 WIB',
        expectedResumeAt: '2026-11-30T15:00:00.000Z',
        evidenceNote: 'Skrip migrasi sudah siap di staging; layanan sementara dialihkan ke read-replica',
      });

      const notifiedUsers = mockPrisma.notification.create.mock.calls.map(
        (call: any[]) => call[0].data.recipientUserId,
      );
      expect(notifiedUsers).toContain('emp-1'); // Pelapor
      expect(notifiedUsers).toContain('mgr-1'); // Atasan langsung PIC
    });

    it('menolak jeda DEPENDENCY_WAIT jika belum ada tiket prasyarat aktif', async () => {
      mockPrisma.blockerTicket.findUnique.mockResolvedValue(baseOpenTicket);
      mockPrisma.blockerDependency.findMany.mockResolvedValue([]);

      await expect(
        service.pauseBlocker('pic-1', 'blk-1', {
          category: BlockerPauseCategory.DEPENDENCY_WAIT,
          reason: 'Menunggu tiket jaringan selesai dulu',
        }),
      ).rejects.toThrow(AppException);
    });
  });

  describe('Resume & SLA Adaptif (Perpanjangan Matematis + Auto-Resume)', () => {
    it('memperpanjang targetResolutionAt persis sebesar durasi jeda dan mengembalikan status semula', async () => {
      // Dijeda 2 jam: dari 10:00 sampai 12:00 UTC
      mockClock.now.mockReturnValue(new Date('2026-11-29T12:00:00.000Z'));
      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-1',
        status: BlockerStatus.PAUSED,
        isPaused: true,
        pausedAt: new Date('2026-11-29T10:00:00.000Z'),
        previousStatusBeforePause: BlockerStatus.ACKNOWLEDGED,
        raisedAt: new Date('2026-11-29T08:00:00.000Z'),
        targetResolutionAt: new Date('2026-11-29T12:00:00.000Z'),
        totalPausedSeconds: 1800, // sudah pernah jeda 30 menit sebelumnya
        raisedByUserId: 'emp-1',
        assignedOwnerId: 'pic-1',
      });
      mockPrisma.blockerPauseLog.findFirst.mockResolvedValue({ id: 'plog-open' });
      mockPrisma.blockerTicket.update.mockImplementation(async ({ data }: any) => ({
        id: 'blk-1',
        raisedAt: new Date('2026-11-29T08:00:00.000Z'),
        ...data,
      }));

      const res = await service.resumeBlocker('pic-1', 'blk-1', {
        resumeNote: 'Balasan vendor sudah masuk, lanjut eksekusi',
      });

      expect(res.status).toBe(BlockerStatus.ACKNOWLEDGED);
      expect(res.sessionPausedSeconds).toBe(7200);
      expect(res.totalPausedSeconds).toBe(9000); // 1800 + 7200
      // targetResolutionAt bergeser dari 12:00 -> 14:00 UTC
      expect(new Date(res.targetResolutionAt!).toISOString()).toBe('2026-11-29T14:00:00.000Z');
      expect(res.slaMetrics.isBreached).toBe(false);
    });

    it('otomatis Auto-Resume Tiket A saat seluruh prasyarat (Tiket B) selesai, tetapi TIDAK auto-resume jika masih ada prasyarat C yang belum selesai', async () => {
      mockPrisma.blockerDependency.findMany.mockResolvedValue([
        {
          blockerId: 'blk-a-ready',
          dependsOnBlockerId: 'blk-b',
          relationType: BlockerDependencyType.BLOCKS,
          blocker: {
            id: 'blk-a-ready',
            status: BlockerStatus.PAUSED,
            pauseCategory: BlockerPauseCategory.DEPENDENCY_WAIT,
            assignedOwnerId: 'pic-a',
            raisedByUserId: 'emp-a',
            dependencies: [
              {
                dependsOnBlockerId: 'blk-b',
                dependsOnBlocker: { id: 'blk-b', status: BlockerStatus.RESOLVED },
              },
            ],
          },
        },
        {
          blockerId: 'blk-a-still-blocked',
          dependsOnBlockerId: 'blk-b',
          relationType: BlockerDependencyType.BLOCKS,
          blocker: {
            id: 'blk-a-still-blocked',
            status: BlockerStatus.PAUSED,
            pauseCategory: BlockerPauseCategory.DEPENDENCY_WAIT,
            assignedOwnerId: 'pic-a2',
            raisedByUserId: 'emp-a2',
            dependencies: [
              {
                dependsOnBlockerId: 'blk-b',
                dependsOnBlocker: { id: 'blk-b', status: BlockerStatus.RESOLVED },
              },
              {
                dependsOnBlockerId: 'blk-c',
                dependsOnBlocker: { id: 'blk-c', status: BlockerStatus.OPEN },
              },
            ],
          },
        },
      ]);

      mockPrisma.blockerTicket.findUnique.mockResolvedValue({
        id: 'blk-a-ready',
        status: BlockerStatus.PAUSED,
        isPaused: true,
        pausedAt: new Date('2026-11-29T09:00:00.000Z'),
        previousStatusBeforePause: BlockerStatus.ACKNOWLEDGED,
        raisedAt: new Date('2026-11-29T08:00:00.000Z'),
        targetResolutionAt: new Date('2026-11-29T12:00:00.000Z'),
        totalPausedSeconds: 0,
        assignedOwnerId: 'pic-a',
        raisedByUserId: 'emp-a',
      });
      mockPrisma.blockerTicket.update.mockImplementation(async ({ data }: any) => ({
        id: 'blk-a-ready',
        raisedAt: new Date('2026-11-29T08:00:00.000Z'),
        ...data,
      }));

      const result = await service.handlePrerequisiteCompleted('blk-b', 'pic-b');

      expect(result.autoResumedIds).toEqual(['blk-a-ready']);
      expect(result.notifiedTicketIds).toEqual(['blk-a-ready']);
    });

    it('menandai isBreached=false selama dijeda dan isPauseOverdue=true bila melewati estimasi lanjut', () => {
      const sla = computeAdaptiveSlaMetrics(
        {
          status: BlockerStatus.PAUSED,
          isPaused: true,
          raisedAt: new Date('2026-11-29T06:00:00.000Z'),
          targetResolutionAt: new Date('2026-11-29T08:00:00.000Z'),
          pausedAt: new Date('2026-11-29T07:00:00.000Z'),
          pauseExpectedResumeAt: new Date('2026-11-29T09:00:00.000Z'),
          totalPausedSeconds: 0,
        },
        new Date('2026-11-29T10:00:00.000Z'),
      );

      expect(sla.isPaused).toBe(true);
      expect(sla.isBreached).toBe(false);
      expect(sla.isPauseOverdue).toBe(true);
      expect(sla.totalPausedMinutes).toBe(180); // 3 jam jeda
      expect(sla.activeElapsedHours).toBe(1); // hanya 1 jam aktif sebelum jeda
    });

    it('memformat tanggal estimasi lanjut dalam format WIB yang mudah dibaca (bukan ISO UTC mentah)', () => {
      const formatted = formatWibDateTime(new Date('2026-11-30T08:00:00.000Z'));
      expect(formatted).toBe('30 Nov 2026, 15:00 WIB');
    });

    it('Butir 2.2: menolak addDependency dan removeDependency dari penonton EMPLOYEE non-PIC non-Pelapor', async () => {
      const prismaWithOrg: any = {
        blockerTicket: {
          findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.id === 'blk-a') {
              return {
                id: 'blk-a',
                type: 'TECHNICAL',
                status: BlockerStatus.OPEN,
                raisedByUserId: 'emp-reporter',
                assignedOwnerId: 'lead-pic',
              };
            }
            return {
              id: 'blk-b',
              type: 'TECHNICAL',
              status: BlockerStatus.OPEN,
              raisedByUserId: 'emp-2',
              assignedOwnerId: 'lead-pic',
            };
          }),
        },
        blockerDependency: {
          findFirst: vi.fn().mockResolvedValue(null),
          findUnique: vi.fn().mockResolvedValue({
            id: 'dep-1',
            blockerId: 'blk-a',
            dependsOnBlockerId: 'blk-b',
            relationType: 'BLOCKS',
          }),
          create: vi.fn(),
          delete: vi.fn(),
        },
        organizationalAssignment: {
          findMany: vi.fn().mockResolvedValue([
            { userId: 'emp-spectator', role: 'EMPLOYEE', function: 'Quality', directManagerId: 'head-qa' },
            { userId: 'emp-reporter', role: 'EMPLOYEE', function: 'Engineering', directManagerId: 'lead-pic' },
            { userId: 'lead-pic', role: 'SUPERVISOR', function: 'Engineering', directManagerId: 'head-eng' },
          ]),
        },
      };
      const clock = { now: () => new Date('2026-12-22T03:00:00.000Z') } as any;
      const guardedSvc = new BlockerDependencySlaService(prismaWithOrg, clock);

      await expect(
        guardedSvc.addDependency('emp-spectator', 'blk-a', {
          dependsOnBlockerId: 'blk-b',
          relationType: 'BLOCKS' as any,
        }),
      ).rejects.toThrow(/Pelapor, PIC tiket, atau pengelola berwenang/i);

      await expect(
        guardedSvc.removeDependency('emp-spectator', 'blk-a', 'dep-1'),
      ).rejects.toThrow(/Pelapor, PIC tiket, atau pengelola berwenang/i);
    });

    it('mendukung updateDependency (ubah jenis hubungan & catatan) untuk Pelapor/PIC dan menolak penonton non-berwenang', async () => {
      const updateMock = vi.fn().mockResolvedValue({
        id: 'dep-1',
        blockerId: 'blk-a',
        dependsOnBlockerId: 'blk-b',
        relationType: 'RELATED',
        note: 'Hanya saling berkaitan modul API',
      });
      const prismaForUpdate: any = {
        blockerTicket: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'blk-a',
            type: 'TECHNICAL',
            status: BlockerStatus.OPEN,
            raisedByUserId: 'emp-reporter',
            assignedOwnerId: 'lead-pic',
          }),
        },
        blockerDependency: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'dep-1',
            blockerId: 'blk-a',
            dependsOnBlockerId: 'blk-b',
            relationType: 'BLOCKS',
            note: 'Menunggu selesai',
          }),
          update: updateMock,
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) },
        organizationalAssignment: {
          findMany: vi.fn().mockResolvedValue([
            { userId: 'emp-spectator', role: 'EMPLOYEE', function: 'Quality', directManagerId: 'head-qa' },
            { userId: 'emp-reporter', role: 'EMPLOYEE', function: 'Engineering', directManagerId: 'lead-pic' },
          ]),
        },
      };
      const clock = { now: () => new Date('2026-12-26T09:00:00.000Z') } as any;
      const svc = new BlockerDependencySlaService(prismaForUpdate, clock);

      const updated = await svc.updateDependency('emp-reporter', 'blk-a', 'dep-1', {
        relationType: 'RELATED' as any,
        note: 'Hanya saling berkaitan modul API',
      });
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'dep-1' },
          data: { relationType: 'RELATED', note: 'Hanya saling berkaitan modul API' },
        }),
      );
      expect(updated.relationType).toBe('RELATED');

      await expect(
        svc.updateDependency('emp-spectator', 'blk-a', 'dep-1', {
          relationType: 'RELATED' as any,
          note: 'Coba ubah tanpa izin',
        }),
      ).rejects.toThrow(/Pelapor, PIC tiket, atau pengelola berwenang/i);
    });

    it('mengirim notifikasi ke PIC sumber & PIC tiket prasyarat (kecuali pelaku) saat tambah, ubah, dan hapus keterkaitan', async () => {
      const createdNotifs: any[] = [];
      const prismaNotif: any = {
        user: {
          findUnique: vi.fn().mockResolvedValue({ fullName: 'Aditya Nugroho' }),
        },
        blockerTicket: {
          findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
            if (where.id === 'blk-src') {
              return {
                id: 'blk-src',
                type: 'TECHNICAL',
                status: BlockerStatus.OPEN,
                description: '[Cache Redis Staging Timeout] Detail',
                raisedByUserId: 'u-aditya',
                assignedOwnerId: 'u-bambang',
              };
            }
            return {
              id: 'blk-target',
              type: 'NETWORK',
              status: BlockerStatus.OPEN,
              description: '[WiFi & VPN Lantai 2 Terputus] Detail',
              raisedByUserId: 'u-aditya',
              assignedOwnerId: 'u-reza',
            };
          }),
        },
        blockerDependency: {
          findFirst: vi.fn().mockResolvedValue(null),
          findMany: vi.fn().mockResolvedValue([]),
          findUnique: vi.fn().mockResolvedValue({
            id: 'dep-99',
            blockerId: 'blk-src',
            dependsOnBlockerId: 'blk-target',
            relationType: 'BLOCKS',
            note: 'Menunggu jaringan stabil',
          }),
          create: vi.fn().mockResolvedValue({
            id: 'dep-99',
            blockerId: 'blk-src',
            dependsOnBlockerId: 'blk-target',
            relationType: 'BLOCKS',
            note: 'Menunggu jaringan stabil',
          }),
          update: vi.fn().mockResolvedValue({
            id: 'dep-99',
            blockerId: 'blk-src',
            dependsOnBlockerId: 'blk-target',
            relationType: 'RELATED',
            note: 'Terkait infrastruktur bersama',
          }),
          delete: vi.fn().mockResolvedValue({ id: 'dep-99' }),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) },
        notification: {
          create: vi.fn().mockImplementation(async ({ data }: any) => {
            createdNotifs.push(data);
            return { id: `ntf-${createdNotifs.length}`, ...data };
          }),
        },
        organizationalAssignment: {
          findMany: vi.fn().mockResolvedValue([]),
        },
      };
      const clock = { now: () => new Date('2026-12-26T10:00:00.000Z') } as any;
      const svc = new BlockerDependencySlaService(prismaNotif, clock);

      // 1. Tambah (BLOCKS) oleh Aditya -> Bambang (PIC sumber) & Reza (PIC prasyarat) dapat notifikasi; Aditya tidak
      await svc.addDependency('u-aditya', 'blk-src', {
        dependsOnBlockerId: 'blk-target',
        relationType: 'BLOCKS' as any,
        note: 'Menunggu jaringan stabil',
      });
      const addedRecipients = createdNotifs
        .filter((n) => n.triggerType === 'BLOCKER_DEPENDENCY_ADDED')
        .map((n) => n.recipientUserId);
      expect(addedRecipients).toEqual(['u-bambang', 'u-reza']);
      expect(createdNotifs.find((n) => n.recipientUserId === 'u-reza')?.title).toContain(
        'Tiket Anda Ditunggu Kendala Lain',
      );

      // 2. Edit (BLOCKS -> RELATED) oleh Aditya -> Bambang & Reza dapat notifikasi BLOCKER_DEPENDENCY_UPDATED
      await svc.updateDependency('u-aditya', 'blk-src', 'dep-99', {
        relationType: 'RELATED' as any,
        note: 'Terkait infrastruktur bersama',
      });
      const updatedNotifs = createdNotifs.filter(
        (n) => n.triggerType === 'BLOCKER_DEPENDENCY_UPDATED',
      );
      expect(updatedNotifs.map((n) => n.recipientUserId)).toEqual(['u-bambang', 'u-reza']);
      expect(updatedNotifs[0].message).toContain(
        'Aditya Nugroho memperbarui keterkaitan antar tiket kendala, yaitu mengubah jenis hubungan dan catatan hubungan.',
      );
      expect(updatedNotifs[0].message).toContain('Menunggu kendala tersebut selesai dulu → Sekadar berkaitan');
      expect(updatedNotifs[0].message).toContain('Menunggu jaringan stabil → Terkait infrastruktur bersama');

      // 3. Hapus oleh Aditya -> Bambang & Reza dapat notifikasi BLOCKER_DEPENDENCY_REMOVED
      await svc.removeDependency('u-aditya', 'blk-src', 'dep-99');
      const removedNotifs = createdNotifs.filter(
        (n) => n.triggerType === 'BLOCKER_DEPENDENCY_REMOVED',
      );
      expect(removedNotifs.map((n) => n.recipientUserId)).toEqual(['u-bambang', 'u-reza']);
    });
  });
});
