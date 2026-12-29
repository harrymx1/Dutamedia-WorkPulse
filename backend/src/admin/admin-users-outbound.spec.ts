import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CanonicalFunction, CanonicalRole, TelegramLinkStatus, UserStatus } from '@prisma/client';
import { AdminUsersService } from './admin-users.service';

describe('AdminUsersService Outbound Invitation, PersonalEmail, & Telegram (Fase 6 — Siklus 6.4)', () => {
  let mockPrisma: any;
  let mockTokenService: any;
  let mockOutbound: any;
  let service: AdminUsersService;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(async () => null),
        create: vi.fn(async ({ data }: any) => ({ id: 'usr-new', ...data })),
        update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      },
      userInvitation: {
        create: vi.fn(async ({ data }: any) => ({ id: 'inv-1', ...data })),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      passwordResetToken: {
        create: vi.fn(async ({ data }: any) => ({ id: 'rst-1', ...data })),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      session: {
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      organizationalAssignment: {
        create: vi.fn(async () => ({ id: 'oa-1' })),
      },
      auditLog: {
        create: vi.fn(async () => ({ id: 'aud-1' })),
      },
      $transaction: vi.fn(async (cb: any) => cb(mockPrisma)),
    };

    mockTokenService = {
      generateRandomToken: vi.fn(() => 'raw-token-abc-123'),
      hashToken: vi.fn((t: string) => `hash_${t}`),
    };

    mockOutbound = {
      sendAccountInvitation: vi.fn(async () => ({
        email: { status: 'SENT', target: 'budi.pribadi@gmail.com', latencyMs: 210 },
        telegram: { status: 'SKIPPED', target: null },
      })),
      sendPasswordReset: vi.fn(async () => ({
        email: { status: 'SENT', target: 'budi@dutamedia.com', latencyMs: 190 },
        telegram: { status: 'SENT', target: '****9999', latencyMs: 110 },
        personalEmailCopy: { status: 'SENT', target: 'budi.pribadi@gmail.com', latencyMs: 180 },
      })),
    };

    service = new AdminUsersService(mockPrisma, mockTokenService, mockOutbound);
  });

  it('createUser mengirim undangan otomatis ke personalEmail bila diisi dan mengembalikan activationLink + delivery', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await service.createUser(
      {
        fullName: 'Budi Santoso',
        email: 'budi@dutamedia.com',
        personalEmail: 'budi.pribadi@gmail.com',
        role: CanonicalRole.EMPLOYEE,
        function: CanonicalFunction.Engineering,
        jobTitle: 'Backend Developer',
      },
      'admin-1',
    );

    expect(res.user.personalEmail).toBe('budi.pribadi@gmail.com');
    expect(res.invitation.activationLink).toContain('/activate?token=raw-token-abc-123');
    expect(res.delivery?.email.status).toBe('SENT');
    expect(mockOutbound.sendAccountInvitation).toHaveBeenCalledWith(
      expect.objectContaining({
        companyEmail: 'budi@dutamedia.com',
        personalEmail: 'budi.pribadi@gmail.com',
        rawToken: 'raw-token-abc-123',
      }),
    );
  });

  it('resendInvitation mengoreksi personalEmail sebelum mengirim ulang undangan baru', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'usr-1',
      fullName: 'Budi Santoso',
      email: 'budi@dutamedia.com',
      personalEmail: 'salah.ketik@gmail.com',
      status: UserStatus.INVITED,
    });

    const res = await service.resendInvitation(
      'usr-1',
      'hrga-1',
      'Koreksi email pribadi',
      'benar.budi@gmail.com',
    );

    expect(res.user.personalEmail).toBe('benar.budi@gmail.com');
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'usr-1' },
      data: { personalEmail: 'benar.budi@gmail.com' },
    });
    expect(mockOutbound.sendAccountInvitation).toHaveBeenCalledWith(
      expect.objectContaining({ personalEmail: 'benar.budi@gmail.com' }),
    );
  });

  it('issuePasswordResetToken mengirim ke Email Perusahaan + Telegram dan salinan ke personalEmail saat diminta', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'usr-active',
      fullName: 'Budi Santoso',
      email: 'budi@dutamedia.com',
      personalEmail: 'budi.pribadi@gmail.com',
      telegramChatId: '8889999',
      telegramStatus: TelegramLinkStatus.CONNECTED,
      status: UserStatus.ACTIVE,
    });

    const res = await service.issuePasswordResetToken('usr-active', 'admin-1', 'Lupa sandi', true);
    expect(res.resetLink).toContain('/reset-password?token=raw-token-abc-123');
    expect(res.delivery?.personalEmailCopy?.status).toBe('SENT');
    expect(mockOutbound.sendPasswordReset).toHaveBeenCalledWith(
      expect.objectContaining({
        companyEmail: 'budi@dutamedia.com',
        personalEmail: 'budi.pribadi@gmail.com',
        alsoSendToPersonalEmail: true,
      }),
    );
  });

  it('updateUserContactChannels menolak telegramChatId duplikat dan mendukung unlinkTelegram', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'usr-1', status: UserStatus.ACTIVE });
    mockPrisma.user.findFirst.mockResolvedValue({ id: 'usr-lain' });

    await expect(
      service.updateUserContactChannels('usr-1', { telegramChatId: '123456789' }, 'admin-1'),
    ).rejects.toMatchObject({ status: 409 });

    mockPrisma.user.findFirst.mockResolvedValue(null);
    const unlinked = await service.updateUserContactChannels(
      'usr-1',
      { unlinkTelegram: true },
      'admin-1',
    );
    expect(unlinked.telegramStatus).toBe(TelegramLinkStatus.UNLINKED);
    expect(unlinked.hasTelegramChatId).toBe(false);
  });
});
