import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrganizationService } from './organization.service';
import { CanonicalFunction, CanonicalRole, EmploymentStatus, PointTargetTier } from '@prisma/client';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/constants/error-codes';

describe('OrganizationService (WP-EP03-TK002 & TK003)', () => {
  let service: OrganizationService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
      organizationalAssignment: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
      },
      $transaction: vi.fn().mockImplementation(async (callback) => {
        return await callback(mockPrisma);
      }),
    };

    service = new OrganizationService(mockPrisma);
  });

  describe('assignUser (Effective-Dating & Constraints)', () => {
    it('should reject self-reporting when userId === directManagerId', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'usr-self' });

      await expect(
        service.assignUser(
          {
            userId: 'usr-self',
            jobTitle: 'Lead',
            role: CanonicalRole.HEAD,
            function: CanonicalFunction.Engineering,
            directManagerId: 'usr-self',
            effectiveDate: '2026-11-01',
            assignmentReason: 'Self reporting test',
          },
          'admin-id',
        ),
      ).rejects.toThrowError(AppException);
    });

    it('should close existing open assignment and create new assignment in transaction', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr-emp' }); // User
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr-mgr' }); // Manager

      // Simulasi penugasan lama yang aktif tanpa endDate
      const existingAssignment = {
        id: 'asg-old',
        userId: 'usr-emp',
        effectiveDate: new Date('2026-01-01'),
        endDate: null,
      };
      mockPrisma.organizationalAssignment.findMany.mockResolvedValue([existingAssignment]);
      mockPrisma.organizationalAssignment.findFirst.mockResolvedValue(null);
      mockPrisma.organizationalAssignment.create.mockResolvedValue({
        id: 'asg-new',
        userId: 'usr-emp',
        effectiveDate: new Date('2026-11-01'),
      });

      const res = await service.assignUser(
        {
          userId: 'usr-emp',
          jobTitle: 'Senior Engineer',
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Engineering,
          directManagerId: 'usr-mgr',
          effectiveDate: '2026-11-01',
          assignmentReason: 'Promotion',
        },
        'admin-id',
      );

      expect(res.id).toBe('asg-new');

      // Memastikan penugasan lama ditutup pada tanggal effectiveDate - 1 hari
      expect(mockPrisma.organizationalAssignment.update).toHaveBeenCalledWith({
        where: { id: 'asg-old' },
        data: expect.objectContaining({
          endDate: new Date('2026-10-31'),
        }),
      });

      // Memastikan baris baru dimasukkan
      expect(mockPrisma.organizationalAssignment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'usr-emp',
            directManagerId: 'usr-mgr',
            role: CanonicalRole.EMPLOYEE,
            effectiveDate: new Date('2026-11-01'),
          }),
        }),
      );
    });

    it('should reject reporting cycle (A -> B -> A) with BUSINESS_RULE_REPORTING_CYCLE', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValue({ id: 'usr-a', fullName: 'Arif Budiman' });
      mockPrisma.user.findMany.mockResolvedValue([
        { id: 'usr-a', fullName: 'Arif Budiman' },
        { id: 'usr-b', fullName: 'Aditya Nugroho' },
      ]);

      // Skenario: USR-B saat ini melapor ke USR-A
      // Jika mencoba menugaskan USR-A melapor ke USR-B -> timbul siklus melingkar!
      mockPrisma.organizationalAssignment.findFirst.mockImplementation(
        async (args: any) => {
          if (args.where.userId === 'usr-b') {
            return { userId: 'usr-b', directManagerId: 'usr-a' };
          }
          return null;
        },
      );

      await expect(
        service.assignUser(
          {
            userId: 'usr-a',
            jobTitle: 'Tech Lead',
            role: CanonicalRole.SUPERVISOR,
            function: CanonicalFunction.Engineering,
            directManagerId: 'usr-b',
            effectiveDate: '2026-11-01',
            assignmentReason: 'Circular assignment',
          },
          'admin-id',
        ),
      ).rejects.toThrowError(AppException);

      try {
        await service.assignUser(
          {
            userId: 'usr-a',
            jobTitle: 'Tech Lead',
            role: CanonicalRole.SUPERVISOR,
            function: CanonicalFunction.Engineering,
            directManagerId: 'usr-b',
            effectiveDate: '2026-11-01',
            assignmentReason: 'Circular assignment',
          },
          'admin-id',
        );
      } catch (err: any) {
        expect(err.code).toBe(ErrorCode.BUSINESS_RULE_REPORTING_CYCLE);
        expect(err.message).toContain('Arif Budiman → Aditya Nugroho → Arif Budiman');
        expect(err.message).not.toContain('usr-a');
        expect(err.message).not.toContain('usr-b');
      }
    });

    it('should reject assigning a second active HEAD in the same division', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'usr-bambang', fullName: 'Bambang Pratama' })
        .mockResolvedValueOnce({ id: 'usr-ceo', fullName: 'Hendra Wijaya' });

      mockPrisma.organizationalAssignment.findFirst.mockImplementation(
        async (args: any) => {
          if (args.where?.userId === 'usr-ceo') {
            return { userId: 'usr-ceo', role: CanonicalRole.CEO_MANAGEMENT, directManagerId: null };
          }
          if (
            args.where?.function === CanonicalFunction.Engineering &&
            args.where?.role === CanonicalRole.HEAD
          ) {
            return {
              id: 'asg-head-eng',
              userId: 'usr-arif',
              role: CanonicalRole.HEAD,
              function: CanonicalFunction.Engineering,
              user: { id: 'usr-arif', fullName: 'Arif Budiman' },
            };
          }
          return null;
        },
      );

      await expect(
        service.assignUser(
          {
            userId: 'usr-bambang',
            jobTitle: 'Co-Head of Engineering',
            role: CanonicalRole.HEAD,
            function: CanonicalFunction.Engineering,
            directManagerId: 'usr-ceo',
            effectiveDate: '2026-11-29',
            assignmentReason: 'Tes duplikat HEAD divisi',
          },
          'admin-id',
        ),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
        message: expect.stringMatching(/Divisi Engineering.*Arif Budiman/),
      });
      expect(mockPrisma.organizationalAssignment.create).not.toHaveBeenCalled();
    });

    it('should allow updating assignment for the same existing HEAD in that division', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'usr-arif', fullName: 'Arif Budiman' })
        .mockResolvedValueOnce({ id: 'usr-ceo', fullName: 'Hendra Wijaya' });

      mockPrisma.organizationalAssignment.findFirst.mockImplementation(
        async (args: any) => {
          if (args.where?.userId === 'usr-ceo') {
            return { userId: 'usr-ceo', role: CanonicalRole.CEO_MANAGEMENT, directManagerId: null };
          }
          // Query excludes usr-arif via userId: { not: 'usr-arif' }, so no conflicting HEAD returned
          return null;
        },
      );
      mockPrisma.organizationalAssignment.findMany.mockResolvedValue([]);
      mockPrisma.organizationalAssignment.create.mockResolvedValue({
        id: 'asg-arif-new',
        userId: 'usr-arif',
      });

      const res = await service.assignUser(
        {
          userId: 'usr-arif',
          jobTitle: 'VP / Head of Engineering',
          role: CanonicalRole.HEAD,
          function: CanonicalFunction.Engineering,
          directManagerId: 'usr-ceo',
          effectiveDate: '2026-11-29',
          assignmentReason: 'Pembaruan penugasan HEAD yang sama',
        },
        'admin-id',
      );

      expect(res.id).toBe('asg-arif-new');
    });

    it('should reject assigning a direct manager whose role rank is lower than the assignee (e.g., HEAD/PROJECT_MANAGER -> EMPLOYEE)', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'usr-head', fullName: 'Arif Budiman' })
        .mockResolvedValueOnce({ id: 'usr-staff', fullName: 'Intan Permata' });

      mockPrisma.organizationalAssignment.findFirst.mockImplementation(
        async (args: any) => {
          if (args.where?.userId === 'usr-staff') {
            return { userId: 'usr-staff', role: CanonicalRole.EMPLOYEE, directManagerId: 'usr-fin' };
          }
          return null;
        },
      );

      await expect(
        service.assignUser(
          {
            userId: 'usr-head',
            jobTitle: 'Head of Engineering',
            role: CanonicalRole.HEAD,
            function: CanonicalFunction.Engineering,
            directManagerId: 'usr-staff',
            effectiveDate: '2026-11-29',
            assignmentReason: 'Tes atasan pangkat lebih rendah untuk HEAD',
          },
          'admin-id',
        ),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
        message: expect.stringMatching(/Intan Permata.*Karyawan.*Kepala Divisi/),
      });

      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'usr-pm', fullName: 'Dimas Prakoso' })
        .mockResolvedValueOnce({ id: 'usr-staff', fullName: 'Intan Permata' });

      await expect(
        service.assignUser(
          {
            userId: 'usr-pm',
            jobTitle: 'Project Manager 1',
            role: CanonicalRole.PROJECT_MANAGER,
            function: CanonicalFunction.Delivery,
            directManagerId: 'usr-staff',
            effectiveDate: '2026-11-29',
            assignmentReason: 'Tes atasan pangkat lebih rendah untuk PM',
          },
          'admin-id',
        ),
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
        message: expect.stringMatching(/Intan Permata.*Karyawan.*Manajer Proyek/),
      });
    });

    it('should allow equal-rank reporting (EMPLOYEE -> EMPLOYEE such as Finance lead) and upward reporting (HEAD -> CEO_MANAGEMENT)', async () => {
      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'usr-fin-staff', fullName: 'Intan Permata' })
        .mockResolvedValueOnce({ id: 'usr-fin-lead', fullName: 'PJ Finance' });

      mockPrisma.organizationalAssignment.findFirst.mockImplementation(
        async (args: any) => {
          if (args.where?.userId === 'usr-fin-lead') {
            return { userId: 'usr-fin-lead', role: CanonicalRole.EMPLOYEE, directManagerId: 'usr-ceo' };
          }
          return null;
        },
      );
      mockPrisma.organizationalAssignment.findMany.mockResolvedValue([]);
      mockPrisma.organizationalAssignment.create
        .mockResolvedValueOnce({ id: 'asg-fin-1' })
        .mockResolvedValueOnce({ id: 'asg-head-1' });

      const resEqual = await service.assignUser(
        {
          userId: 'usr-fin-staff',
          jobTitle: 'Staff Finance',
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Finance,
          directManagerId: 'usr-fin-lead',
          effectiveDate: '2026-11-29',
          assignmentReason: 'Pelaporan sejajar tim Finance',
        },
        'admin-id',
      );
      expect(resEqual.id).toBe('asg-fin-1');

      mockPrisma.user.findUnique
        .mockResolvedValueOnce({ id: 'usr-head', fullName: 'Arif Budiman' })
        .mockResolvedValueOnce({ id: 'usr-ceo', fullName: 'Hendra Wijaya' });

      mockPrisma.organizationalAssignment.findFirst.mockImplementation(
        async (args: any) => {
          if (args.where?.userId === 'usr-ceo') {
            return { userId: 'usr-ceo', role: CanonicalRole.CEO_MANAGEMENT, directManagerId: null };
          }
          return null;
        },
      );

      const resUpward = await service.assignUser(
        {
          userId: 'usr-head',
          jobTitle: 'Head of Engineering',
          role: CanonicalRole.HEAD,
          function: CanonicalFunction.Engineering,
          directManagerId: 'usr-ceo',
          effectiveDate: '2026-11-29',
          assignmentReason: 'Pelaporan ke CEO',
        },
        'admin-id',
      );
      expect(resUpward.id).toBe('asg-head-1');
    });

    it('menentukan kelompok target poin secara otomatis dari peran, status karyawan, dan nama jabatan', async () => {
      // 1. EMPLOYEE dengan jabatan "Junior Developer" otomatis menjadi JUNIOR_INTERN
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr-jr' });
      mockPrisma.organizationalAssignment.findMany.mockResolvedValueOnce([]);
      mockPrisma.organizationalAssignment.create.mockResolvedValueOnce({
        id: 'asg-jr',
        pointTargetTier: PointTargetTier.JUNIOR_INTERN,
      });

      await service.assignUser(
        {
          userId: 'usr-jr',
          jobTitle: 'Junior Developer',
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Engineering,
          effectiveDate: '2026-12-16',
          assignmentReason: 'Penetapan staf level Junior',
        },
        'admin-id',
      );
      expect(mockPrisma.organizationalAssignment.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            pointTargetTier: PointTargetTier.JUNIOR_INTERN,
          }),
        }),
      );

      // 2. Karyawan status INTERN otomatis menjadi JUNIOR_INTERN
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr-intern' });
      mockPrisma.organizationalAssignment.findMany.mockResolvedValueOnce([]);
      mockPrisma.organizationalAssignment.create.mockResolvedValueOnce({
        id: 'asg-intern',
        pointTargetTier: PointTargetTier.JUNIOR_INTERN,
      });
      await service.assignUser(
        {
          userId: 'usr-intern',
          jobTitle: 'Frontend Developer',
          role: CanonicalRole.EMPLOYEE,
          function: CanonicalFunction.Engineering,
          employmentStatus: EmploymentStatus.INTERN,
          effectiveDate: '2026-12-16',
          endDate: '2027-03-16',
          assignmentReason: 'Penempatan peserta magang',
        },
        'admin-id',
      );
      expect(mockPrisma.organizationalAssignment.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            pointTargetTier: PointTargetTier.JUNIOR_INTERN,
          }),
        }),
      );

      // 3. Peran HEAD otomatis menjadi LEAD_MANAGEMENT
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr-head' });
      mockPrisma.organizationalAssignment.findMany.mockResolvedValueOnce([]);
      mockPrisma.organizationalAssignment.create.mockResolvedValueOnce({
        id: 'asg-head',
        pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
      });
      await service.assignUser(
        {
          userId: 'usr-head',
          jobTitle: 'Head of Engineering',
          role: CanonicalRole.HEAD,
          function: CanonicalFunction.Engineering,
          effectiveDate: '2026-12-16',
          assignmentReason: 'Pengangkatan Kepala Divisi',
        },
        'admin-id',
      );
      expect(mockPrisma.organizationalAssignment.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            pointTargetTier: PointTargetTier.LEAD_MANAGEMENT,
          }),
        }),
      );

      // 4. Peran CEO_MANAGEMENT otomatis menjadi EXEMPT
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'usr-ceo' });
      mockPrisma.organizationalAssignment.findMany.mockResolvedValueOnce([]);
      mockPrisma.organizationalAssignment.create.mockResolvedValueOnce({
        id: 'asg-ceo',
        pointTargetTier: PointTargetTier.EXEMPT,
      });
      await service.assignUser(
        {
          userId: 'usr-ceo',
          jobTitle: 'Chief Executive Officer',
          role: CanonicalRole.CEO_MANAGEMENT,
          function: CanonicalFunction.Management,
          effectiveDate: '2026-12-16',
          assignmentReason: 'Penetapan pucuk pimpinan',
        },
        'admin-id',
      );
      expect(mockPrisma.organizationalAssignment.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            pointTargetTier: PointTargetTier.EXEMPT,
          }),
        }),
      );
    });
  });
});

