import { describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAuthStore } from '../stores/auth';
import {
  navForRole,
  navGroups,
  OPERATIONAL_ROLES,
  ADMIN_LEVEL,
  canAccessRoute,
  getLandingRouteForRole,
  UserAccessContext,
} from './navigation';
import { router } from './index';

const flatten = (userOrRole: UserAccessContext | string) =>
  navForRole(userOrRole).flatMap((g) => g.items.map((i) => i.to));

describe('Navigasi & RBAC frontend (Aturan Poin 1, 2, dan 3)', () => {
  it('setiap tautan menu merujuk ke rute yang benar-benar terdaftar', () => {
    const registered = router.getRoutes().map((r) => r.path);
    for (const group of navGroups) {
      for (const item of group.items) {
        expect(registered, `rute untuk menu "${item.label}" (${item.to})`).toContain(item.to);
      }
    }
  });

  it('EMPLOYEE tanpa kewenangan tambahan hanya melihat Workspace (termasuk Antrean Blocker /blockers) dan tidak melihat menu Management/Administration', () => {
    const links = flatten({ role: 'EMPLOYEE', hasSubordinates: false, isTemporaryReviewer: false, isProjectLead: false });
    expect(links).not.toContain('/dashboard');
    expect(links).toContain('/daily/morning');
    expect(links).toContain('/blockers');
    expect(links).not.toContain('/blockers/aging');
    expect(links).not.toContain('/admin/users');
    expect(links).not.toContain('/reports');
    expect(links).not.toContain('/admin/leaves');
    expect(links).not.toContain('/coaching');

    const groups = navForRole({ role: 'EMPLOYEE', hasSubordinates: false }).map((g) => g.title);
    expect(groups).toEqual(['Workspace']);
  });

  it('Poin 1: Grup Administration HANYA tampil dan bisa diakses oleh SYSTEM_ADMIN, HRGA, dan CEO_MANAGEMENT (TIDAK untuk HEAD/SUPERVISOR/PM/EMPLOYEE)', () => {
    const adminPaths = [
      '/compliance',
      '/exemptions',
      '/admin/leaves',
      '/admin/users',
      '/admin/invitations',
      '/admin/organization',
      '/admin/temporary-reviewers',
      '/admin/policies',
      '/admin/notifications',
    ];

    // 1. SYSTEM_ADMIN, HRGA, CEO_MANAGEMENT melihat seluruh menu Administration
    for (const adminRole of ADMIN_LEVEL) {
      const groups = navForRole(adminRole).map((g) => g.title);
      expect(groups, `${adminRole} wajib melihat grup Administration`).toContain('Administration');
      const links = flatten(adminRole);
      for (const p of adminPaths) {
        expect(links, `${adminRole} wajib melihat ${p}`).toContain(p);
        expect(canAccessRoute(p, adminRole), `${adminRole} wajib bisa mengakses ${p}`).toBe(true);
      }
    }

    // 2. HEAD, SUPERVISOR, PROJECT_MANAGER, EMPLOYEE TIDAK boleh melihat grup Administration & ditolak aksesnya
    const nonAdminRoles = ['HEAD', 'SUPERVISOR', 'PROJECT_MANAGER', 'EMPLOYEE'];
    for (const role of nonAdminRoles) {
      const groups = navForRole(role).map((g) => g.title);
      expect(groups, `${role} TIDAK boleh melihat grup Administration`).not.toContain('Administration');
      const links = flatten(role);
      for (const p of adminPaths) {
        expect(links, `${role} TIDAK boleh melihat ${p}`).not.toContain(p);
        expect(canAccessRoute(p, role), `${role} harus ditolak mengakses ${p}`).toBe(false);
      }
    }
  });

  it('Poin 2: Menu Review Koreksi (/corrections/review) hanya untuk HEAD, CEO_MANAGEMENT, atau Reviewer Sementara aktif', () => {
    const hrPaths = ['/corrections/review'];

    // HEAD & CEO_MANAGEMENT berhak melihat dan mengakses
    for (const role of ['HEAD', 'CEO_MANAGEMENT']) {
      const links = flatten(role);
      for (const p of hrPaths) {
        expect(links).toContain(p);
        expect(canAccessRoute(p, role)).toBe(true);
      }
    }

    // SUPERVISOR (Tech Lead), PROJECT_MANAGER, EMPLOYEE, HRGA, SYSTEM_ADMIN tanpa delegasi Reviewer Sementara TIDAK melihat menu kepegawaian di Management
    for (const role of ['SUPERVISOR', 'PROJECT_MANAGER', 'EMPLOYEE', 'HRGA', 'SYSTEM_ADMIN']) {
      const ctx = { role, isTemporaryReviewer: false };
      const links = flatten(ctx);
      for (const p of hrPaths) {
        expect(links, `${role} tanpa delegasi tidak boleh melihat ${p}`).not.toContain(p);
        expect(canAccessRoute(p, ctx), `${role} tanpa delegasi harus ditolak di ${p}`).toBe(false);
      }
    }

    // Siapapun (misal SUPERVISOR atau EMPLOYEE) yang ditunjuk sebagai Reviewer Sementara aktif langsung melihat & bisa mengakses
    // antrean kepegawaian DAN antrean eskalasi blocker yang dilimpahkan!
    for (const role of ['SUPERVISOR', 'EMPLOYEE', 'PROJECT_MANAGER']) {
      const delegatedCtx = { role, isTemporaryReviewer: true };
      const links = flatten(delegatedCtx);
      for (const p of [...hrPaths, '/blockers', '/blockers/aging']) {
        expect(links, `${role} dengan isTemporaryReviewer=true wajib melihat ${p}`).toContain(p);
        expect(canAccessRoute(p, delegatedCtx)).toBe(true);
      }
    }
  });

  it('Poin 3: Catatan Coaching (/coaching) tampil & bisa diakses oleh siapapun yang memiliki bawahan (hasSubordinates=true), tidak terbatas pada jabatan/role', () => {
    const allRoles = ['EMPLOYEE', 'SUPERVISOR', 'PROJECT_MANAGER', 'HEAD', 'HRGA', 'CEO_MANAGEMENT', 'SYSTEM_ADMIN'];

    for (const role of allRoles) {
      // Memiliki bawahan -> tampil & bisa diakses
      const withSubs = { role, hasSubordinates: true };
      expect(flatten(withSubs), `${role} dengan bawahan wajib melihat /coaching`).toContain('/coaching');
      expect(canAccessRoute('/coaching', withSubs)).toBe(true);

      // Tidak memiliki bawahan -> sembunyi & ditolak
      const withoutSubs = { role, hasSubordinates: false };
      expect(flatten(withoutSubs), `${role} tanpa bawahan tidak boleh melihat /coaching`).not.toContain('/coaching');
      expect(canAccessRoute('/coaching', withoutSubs)).toBe(false);
    }
  });

  it('SYSTEM_ADMIN & CEO_MANAGEMENT melihat menu administrasi dan manajemen, tetapi tidak melihat menu Workspace (IMP-026, DEC-019)', () => {
    for (const execRole of ['SYSTEM_ADMIN', 'CEO_MANAGEMENT'] as const) {
      const links = flatten(execRole);
      expect(links).toContain('/admin/organization');
      expect(links).toContain('/admin/users');
      expect(links).toContain('/admin/policies');
      expect(links).toContain('/admin/leaves');
      expect(links).toContain('/reports');
      expect(links).toContain('/dashboard');

      expect(links).not.toContain('/daily/morning');
      expect(links).not.toContain('/raise-blockers');
      expect(links).not.toContain('/daily/history');
      expect(links).not.toContain('/corrections/morning');
      expect(links).not.toContain('/corrections/eod');
      expect(links).not.toContain('/notifications'); // Diakses melalui ikon lonceng + badge di TopBar

      const groups = navForRole(execRole).map((g) => g.title);
      expect(groups).not.toContain('Workspace');
      expect(groups).toContain('Management');
      expect(groups).toContain('Administration');

      // Tetap bisa mengakses /notifications & /profile via TopBar
      expect(canAccessRoute('/notifications', execRole)).toBe(true);
      expect(canAccessRoute('/profile', execRole)).toBe(true);
    }
  });

  it('seluruh peran operasional tetap memiliki akses ke grup Workspace (IMP-026)', () => {
    for (const role of OPERATIONAL_ROLES) {
      const groups = navForRole(role).map((g) => g.title);
      expect(groups, `peran ${role} harus memiliki grup Workspace`).toContain('Workspace');
      const links = flatten(role);
      expect(links, `peran ${role} harus memiliki My Today`).toContain('/daily/morning');
    }
  });

  it('rute operasional dilindungi oleh OPERATIONAL_ROLES dan menolak SYSTEM_ADMIN maupun CEO_MANAGEMENT (IMP-026, DEC-019)', () => {
    const operationalRoutes = [
      '/daily/morning',
      '/daily/additional-work',
      '/daily/eod',
      '/daily/history',
      '/raise-blockers',
      '/corrections/morning',
      '/corrections/eod',
    ];

    for (const path of operationalRoutes) {
      const route = router.getRoutes().find((r) => r.path === path);
      expect(route, `rute ${path} harus terdaftar`).toBeDefined();
      const allowedRoles = route?.meta?.roles as string[] | undefined;
      expect(allowedRoles, `rute ${path} harus mendefinisikan roles`).toBeDefined();
      expect(allowedRoles).toEqual(OPERATIONAL_ROLES);
      expect(allowedRoles).not.toContain('SYSTEM_ADMIN');
      expect(allowedRoles).not.toContain('CEO_MANAGEMENT');
      expect(canAccessRoute(path, 'SYSTEM_ADMIN')).toBe(false);
      expect(canAccessRoute(path, 'CEO_MANAGEMENT')).toBe(false);
    }

    // Rute cuti lama sudah dihapus dari sistem
    expect(router.getRoutes().find((r) => r.path === '/leave/my')).toBeUndefined();
    expect(router.getRoutes().find((r) => r.path === '/leave/queue')).toBeUndefined();
  });

  it('menu yang tampil di sidebar selalu diizinkan oleh canAccessRoute (Single Source of Truth)', () => {
    const roles = ['EMPLOYEE', 'SUPERVISOR', 'HEAD', 'PROJECT_MANAGER', 'HRGA', 'CEO_MANAGEMENT', 'SYSTEM_ADMIN'];
    for (const role of roles) {
      for (const to of flatten(role)) {
        expect(canAccessRoute(to, role), `${role} -> ${to}`).toBe(true);
      }
    }
  });

  it('peran tidak dikenal tidak mendapat menu', () => {
    expect(navForRole(undefined)).toEqual([]);
  });

  it('sinkronisasi dinamis /admin/policies: siapapun yang ditugaskan sebagai Pemilik Kebijakan dapat mengakses /admin/policies, dan HRGA kehilangan akses bila dicabut dari tabel', () => {
    // 1. Akun HEAD/SUPERVISOR/EMPLOYEE yang ditambahkan ke tabel Policy Owners (isPolicyOwner=true) langsung mendapat menu & akses /admin/policies
    const delegatedHead: UserAccessContext = {
      role: 'HEAD',
      isPolicyOwner: true,
      ownedPolicyCategories: ['BLOCKER_SLA'],
    };
    expect(flatten(delegatedHead)).toContain('/admin/policies');
    expect(canAccessRoute('/admin/policies', delegatedHead)).toBe(true);
    // Menu admin lain tetap terkunci bagi HEAD
    expect(canAccessRoute('/admin/users', delegatedHead)).toBe(false);

    // 2. HRGA yang seluruh kepemilikan kebijakannya dicabut di tabel (isPolicyOwner=false) kehilangan akses /admin/policies
    const revokedHrga: UserAccessContext = {
      role: 'HRGA',
      isPolicyOwner: false,
      ownedPolicyCategories: [],
    };
    expect(flatten(revokedHrga)).not.toContain('/admin/policies');
    expect(canAccessRoute('/admin/policies', revokedHrga)).toBe(false);

    // 3. Direktur (CEO_MANAGEMENT) & Admin (SYSTEM_ADMIN) selalu dapat mengakses /admin/policies untuk mengelola tabel Policy Owners
    expect(canAccessRoute('/admin/policies', { role: 'CEO_MANAGEMENT', isPolicyOwner: false, ownedPolicyCategories: [] })).toBe(true);
    expect(canAccessRoute('/admin/policies', { role: 'SYSTEM_ADMIN', isPolicyOwner: false, ownedPolicyCategories: [] })).toBe(true);
  });

  it('staf EMPLOYEE dengan mandat Penanggung Jawab Kategori (isCategoryOwner=true) dapat mengakses /blockers dan /blockers/aging (DEC-017)', () => {
    const categoryOwnerCtx: UserAccessContext = {
      role: 'EMPLOYEE',
      hasSubordinates: false,
      isTemporaryReviewer: false,
      isProjectLead: false,
      isCategoryOwner: true,
      ownedBlockerCategories: ['NETWORK', 'INFRA'],
    };

    const links = flatten(categoryOwnerCtx);
    expect(links).toContain('/blockers');
    expect(links).toContain('/blockers/aging');
    expect(canAccessRoute('/blockers', categoryOwnerCtx)).toBe(true);
    expect(canAccessRoute('/blockers/aging', categoryOwnerCtx)).toBe(true);
    // Menu manajerial lain tetap terkunci bagi staf biasa
    expect(links).not.toContain('/dashboard');
    expect(links).not.toContain('/corrections/review');
    expect(canAccessRoute('/dashboard', categoryOwnerCtx)).toBe(false);
  });

  it('memulihkan sesi auth saat mengakses rute 404 agar pengguna yang sudah masuk melihat tombol Kembali ke Beranda', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const authStore = useAuthStore(pinia);
    const fetchMeSpy = vi.spyOn(authStore, 'fetchMe').mockResolvedValue({
      id: 'usr-1',
      email: 'dev.frontend@dutamedia.com',
      fullName: 'Aditya Nugroho',
      role: 'EMPLOYEE',
      status: 'ACTIVE',
    } as any);

    await router.push('/halaman-tidak-ditemukan-uji-404');
    expect(fetchMeSpy).toHaveBeenCalledTimes(1);
    fetchMeSpy.mockRestore();
  });

  it('tidak memanggil ulang /auth/me saat berpindah tab Login <-> Aktivasi setelah sesi dicek sekali (T5-08)', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const authStore = useAuthStore(pinia);
    const fetchMeSpy = vi.spyOn(authStore, 'fetchMe').mockImplementation(async () => {
      authStore.user = null;
      authStore.hasCheckedSession = true;
      return null;
    });

    await router.push('/login');
    await router.push('/activate');
    await router.push('/login');
    await router.push('/reset-password');

    expect(fetchMeSpy).toHaveBeenCalledTimes(1);
    fetchMeSpy.mockRestore();
  });

  it('pengecualian permanen menyembunyikan menu & memblokir rute komitmen harian namun tetap membuka Lapor Blocker (DEC-022)', () => {
    const permanentExemptCtx: UserAccessContext = {
      role: 'EMPLOYEE',
      activeExemption: {
        type: 'PERMANENT',
        category: 'Pengecualian Permanen',
        startDate: '2026-11-25',
        endDate: null,
      },
    };

    const links = flatten(permanentExemptCtx);
    expect(links).not.toContain('/daily/morning');
    expect(links).not.toContain('/corrections/morning');
    expect(links).not.toContain('/corrections/eod');
    expect(links).toContain('/raise-blockers');
    expect(links).toContain('/daily/history');
    expect(links).toContain('/notifications');

    expect(canAccessRoute('/daily/morning', permanentExemptCtx)).toBe(false);
    expect(canAccessRoute('/daily/additional-work', permanentExemptCtx)).toBe(false);
    expect(canAccessRoute('/daily/eod', permanentExemptCtx)).toBe(false);
    expect(canAccessRoute('/corrections/morning', permanentExemptCtx)).toBe(false);
    expect(canAccessRoute('/corrections/eod', permanentExemptCtx)).toBe(false);
    expect(canAccessRoute('/raise-blockers', permanentExemptCtx)).toBe(true);
    expect(canAccessRoute('/daily/history', permanentExemptCtx)).toBe(true);
    expect(canAccessRoute('/notifications', permanentExemptCtx)).toBe(true);

    expect(getLandingRouteForRole(permanentExemptCtx)).toBe('/raise-blockers');
    expect(getLandingRouteForRole('EMPLOYEE')).toBe('/daily/morning');
  });

  it('menu Contoh Bobot Tugas (/point-examples) berada di grup Management untuk HEAD, HRGA, CEO_MANAGEMENT, dan SYSTEM_ADMIN', () => {
    for (const allowedRole of ['HEAD', 'HRGA', 'CEO_MANAGEMENT', 'SYSTEM_ADMIN']) {
      expect(flatten(allowedRole), `${allowedRole} wajib melihat /point-examples`).toContain('/point-examples');
      expect(canAccessRoute('/point-examples', allowedRole)).toBe(true);
    }
    for (const deniedRole of ['EMPLOYEE', 'SUPERVISOR', 'PROJECT_MANAGER']) {
      expect(flatten(deniedRole), `${deniedRole} tidak boleh melihat /point-examples`).not.toContain('/point-examples');
      expect(canAccessRoute('/point-examples', deniedRole)).toBe(false);
    }
  });

  it('menu Pemeriksaan Poin Tim (/points/reviews) tampil di grup Management untuk SUPERVISOR, HEAD, HRGA, CEO_MANAGEMENT, Reviewer Sementara aktif, dan atasan dengan bawahan langsung', () => {
    for (const allowedRole of ['SUPERVISOR', 'HEAD', 'HRGA', 'CEO_MANAGEMENT']) {
      expect(flatten(allowedRole), `${allowedRole} wajib melihat /points/reviews`).toContain('/points/reviews');
      expect(canAccessRoute('/points/reviews', allowedRole)).toBe(true);
    }
    expect(flatten({ role: 'EMPLOYEE', isTemporaryReviewer: false, hasSubordinates: false })).not.toContain('/points/reviews');
    expect(canAccessRoute('/points/reviews', { role: 'EMPLOYEE', isTemporaryReviewer: false, hasSubordinates: false })).toBe(false);
    expect(flatten({ role: 'PROJECT_MANAGER', isTemporaryReviewer: false, hasSubordinates: false })).not.toContain('/points/reviews');
    expect(canAccessRoute('/points/reviews', { role: 'PROJECT_MANAGER', isTemporaryReviewer: false, hasSubordinates: false })).toBe(false);
    expect(flatten({ role: 'EMPLOYEE', isTemporaryReviewer: true })).toContain('/points/reviews');
    expect(canAccessRoute('/points/reviews', { role: 'EMPLOYEE', isTemporaryReviewer: true })).toBe(true);
    expect(flatten({ role: 'PROJECT_MANAGER', hasSubordinates: true })).toContain('/points/reviews');
    expect(canAccessRoute('/points/reviews', { role: 'PROJECT_MANAGER', hasSubordinates: true })).toBe(true);
    expect(flatten({ role: 'EMPLOYEE', hasSubordinates: true })).toContain('/points/reviews');
    expect(canAccessRoute('/points/reviews', { role: 'EMPLOYEE', hasSubordinates: true })).toBe(true);
  });

  it('menu Rapor Poin Saya (/points/me) tampil di grup Workspace untuk seluruh peran operasional dan tersembunyi untuk SYSTEM_ADMIN / CEO_MANAGEMENT', () => {
    for (const opRole of OPERATIONAL_ROLES) {
      expect(flatten(opRole), `${opRole} wajib melihat /points/me`).toContain('/points/me');
      expect(canAccessRoute('/points/me', opRole)).toBe(true);
    }
    expect(flatten('SYSTEM_ADMIN')).not.toContain('/points/me');
    expect(flatten('CEO_MANAGEMENT')).not.toContain('/points/me');
    expect(canAccessRoute('/points/me', 'SYSTEM_ADMIN')).toBe(false);
    expect(canAccessRoute('/points/me', 'CEO_MANAGEMENT')).toBe(false);
  });

  it('menu Rekap Poin Tim (/points/team-recap) tampil di grup Management bagi seluruh peran manajerial & Project Lead, dan tersembunyi untuk EMPLOYEE biasa', () => {
    for (const mgrRole of ['SUPERVISOR', 'HEAD', 'PROJECT_MANAGER', 'HRGA', 'CEO_MANAGEMENT', 'SYSTEM_ADMIN']) {
      expect(flatten(mgrRole), `${mgrRole} wajib melihat /points/team-recap`).toContain('/points/team-recap');
      expect(canAccessRoute('/points/team-recap', mgrRole)).toBe(true);
    }
    expect(flatten({ role: 'EMPLOYEE', isProjectLead: false })).not.toContain('/points/team-recap');
    expect(canAccessRoute('/points/team-recap', { role: 'EMPLOYEE', isProjectLead: false })).toBe(false);
    expect(flatten({ role: 'EMPLOYEE', isProjectLead: true })).toContain('/points/team-recap');
    expect(canAccessRoute('/points/team-recap', { role: 'EMPLOYEE', isProjectLead: true })).toBe(true);
  });

  it('Butir 2.2: seluruh peran aktif melihat /blockers tepat 1 kali (tanpa duplikasi) dan EMPLOYEE PIC insidental tidak memunculkan /blockers/aging', () => {
    const contexts: UserAccessContext[] = [
      { role: 'EMPLOYEE', hasSubordinates: false, isTemporaryReviewer: false, isProjectLead: false, isCategoryOwner: false, hasAssignedBlockers: false },
      { role: 'EMPLOYEE', hasAssignedBlockers: true },
      { role: 'EMPLOYEE', isCategoryOwner: true },
      { role: 'EMPLOYEE', isTemporaryReviewer: true },
      { role: 'EMPLOYEE', isProjectLead: true },
      { role: 'EMPLOYEE', hasSubordinates: true },
      { role: 'SUPERVISOR' },
      { role: 'PROJECT_MANAGER' },
      { role: 'HEAD' },
      { role: 'HRGA' },
      { role: 'CEO_MANAGEMENT' },
      { role: 'SYSTEM_ADMIN' },
    ];

    for (const ctx of contexts) {
      const links = flatten(ctx);
      const countBlockers = links.filter((l) => l === '/blockers').length;
      expect(countBlockers, `konteks ${JSON.stringify(ctx)} wajib melihat /blockers tepat 1x`).toBe(1);
      expect(canAccessRoute('/blockers', ctx)).toBe(true);
    }

    // EMPLOYEE biasa (termasuk yang menerima pengalihan PIC insidental) tidak membuka menu manajerial /blockers/aging
    expect(canAccessRoute('/blockers/aging', { role: 'EMPLOYEE', hasAssignedBlockers: false })).toBe(false);
    expect(canAccessRoute('/blockers/aging', { role: 'EMPLOYEE', hasAssignedBlockers: true })).toBe(false);
    expect(flatten({ role: 'EMPLOYEE', hasAssignedBlockers: true })).not.toContain('/blockers/aging');
    // Penanggung Jawab Kategori resmi tetap dapat membuka /blockers/aging
    expect(canAccessRoute('/blockers/aging', { role: 'EMPLOYEE', isCategoryOwner: true })).toBe(true);
  });

  it('Fase 4: menu Pengaturan Layanan AI (/admin/ai-settings) hanya tampil dan dapat diakses oleh SYSTEM_ADMIN dan CEO_MANAGEMENT', () => {
    for (const allowedRole of ['SYSTEM_ADMIN', 'CEO_MANAGEMENT'] as const) {
      expect(flatten(allowedRole)).toContain('/admin/ai-settings');
      expect(canAccessRoute('/admin/ai-settings', allowedRole)).toBe(true);
    }
    for (const blockedRole of ['HRGA', 'HEAD', 'SUPERVISOR', 'PROJECT_MANAGER', 'EMPLOYEE'] as const) {
      expect(flatten(blockedRole)).not.toContain('/admin/ai-settings');
      expect(canAccessRoute('/admin/ai-settings', blockedRole)).toBe(false);
    }
  });
});
