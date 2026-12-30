/**
 * Peta navigasi tunggal (Single Source of Truth) WorkPulse.
 * Memuat 3 grup navigasi baku WorkPulse Enterprise:
 * 1. Workspace
 * 2. Management
 * 3. Administration
 *
 * Sesuai Design System v1.5.0, PDD / PRD / UI/UX Spec, dan Aturan Wewenang CR-013.
 */

export type RoleName =
  | 'EMPLOYEE'
  | 'SUPERVISOR'
  | 'HEAD'
  | 'PROJECT_MANAGER'
  | 'HRGA'
  | 'CEO_MANAGEMENT'
  | 'SYSTEM_ADMIN';

export interface UserAccessContext {
  role?: string | null;
  hasSubordinates?: boolean;
  isTemporaryReviewer?: boolean;
  isProjectLead?: boolean;
  isPolicyOwner?: boolean;
  ownedPolicyCategories?: string[];
  isCategoryOwner?: boolean;
  ownedBlockerCategories?: string[];
  hasAssignedBlockers?: boolean;
  activeExemption?: {
    type?: string;
    category?: string;
    startDate?: string | null;
    endDate?: string | null;
  } | null;
}

export interface ResolvedAccessContext {
  role: RoleName | null;
  hasSubordinates: boolean;
  isTemporaryReviewer: boolean;
  isProjectLead: boolean;
  isPolicyOwner: boolean;
  isCategoryOwner: boolean;
  hasAssignedBlockers: boolean;
  isPermanentlyDailyExempt: boolean;
}

/** Rute kerja harian rutin yang disembunyikan & diblokir jika pengguna dikecualikan permanen (DEC-022). Lapor Blocker tetap terbuka. */
export const DAILY_ROUTINE_EXEMPT_PATHS = [
  '/daily/morning',
  '/corrections/morning',
  '/corrections/eod',
];

export interface NavItem {
  label: string;
  to: string;
  iconName: string;
  roles?: RoleName[];
  requiresSubordinates?: boolean;
  allowSubordinates?: boolean;
  allowTemporaryReviewer?: boolean;
  allowProjectLead?: boolean;
  allowPolicyOwner?: boolean;
  allowCategoryOwner?: boolean;
  allowAssignedBlockerPic?: boolean;
  onlyWhenNotInManagementBlockers?: boolean;
  badge?: string;
  badgeType?: 'amber' | 'red' | 'neutral' | 'green';
}

export interface NavGroup {
  key: 'workspace' | 'management' | 'administration';
  title: 'Ruang Kerja' | 'Manajemen' | 'Administrasi';
  items: NavItem[];
}

export const ALL_MANAGERIAL: RoleName[] = [
  'SUPERVISOR',
  'HEAD',
  'PROJECT_MANAGER',
  'HRGA',
  'CEO_MANAGEMENT',
  'SYSTEM_ADMIN',
];

/**
 * Aturan Poin 1: Grup Administration hanya dapat dilihat & diakses oleh System Admin, HRGA, dan CEO/Direktur.
 */
export const ADMIN_LEVEL: RoleName[] = [
  'SYSTEM_ADMIN',
  'HRGA',
  'CEO_MANAGEMENT',
];

/**
 * Aturan Poin 2: Menu review koreksi di grup Management
 * hanya untuk Kepala Divisi (HEAD) dan CEO/Direktur (untuk bagian tanpa HEAD),
 * serta siapapun yang sedang ditunjuk aktif sebagai Reviewer Sementara.
 */
export const HR_APPROVAL_ROLES: RoleName[] = [
  'HEAD',
  'CEO_MANAGEMENT',
];

/** Peran staf operasional yang memiliki kewajiban komitmen harian (IMP-026 & DEC-019). */
export const OPERATIONAL_ROLES: RoleName[] = [
  'EMPLOYEE',
  'SUPERVISOR',
  'HEAD',
  'PROJECT_MANAGER',
  'HRGA',
];

/** Seluruh peran aktif terautentikasi yang diizinkan mengakses Antrean Blocker (/blockers). */
export const ALL_AUTHENTICATED_ROLES: RoleName[] = [
  ...OPERATIONAL_ROLES,
  'CEO_MANAGEMENT',
  'SYSTEM_ADMIN',
];

function seesBlockersInManagementGroup(ctx: ResolvedAccessContext): boolean {
  if (!ctx.role) return false;
  if (ALL_MANAGERIAL.includes(ctx.role)) return true;
  return Boolean(
    ctx.isProjectLead ||
      ctx.isTemporaryReviewer ||
      ctx.isCategoryOwner,
  );
}

export const navGroups: NavGroup[] = [
  {
    key: 'workspace',
    title: 'Ruang Kerja',
    items: [
      { label: 'Hari Ini', to: '/daily/morning', roles: OPERATIONAL_ROLES, iconName: 'Clock' },
      { label: 'Lapor Blocker', to: '/raise-blockers', roles: OPERATIONAL_ROLES, iconName: 'AlertTriangle' },
      { label: 'Antrean Blocker', to: '/blockers', roles: ['EMPLOYEE'], onlyWhenNotInManagementBlockers: true, iconName: 'ShieldAlert' },
      { label: 'Riwayat Saya', to: '/daily/history', roles: OPERATIONAL_ROLES, iconName: 'CalendarDays' },
      { label: 'Rapor Poin Saya', to: '/points/me', roles: OPERATIONAL_ROLES, iconName: 'Award' },
      { label: 'Koreksi Komitmen Pagi', to: '/corrections/morning', roles: OPERATIONAL_ROLES, iconName: 'FileEdit' },
      { label: 'Koreksi Evaluasi Sore', to: '/corrections/eod', roles: OPERATIONAL_ROLES, iconName: 'FilePenLine' },
      { label: 'Notifikasi', to: '/notifications', iconName: 'Bell' },
    ],
  },
  {
    key: 'management',
    title: 'Manajemen',
    items: [
      { label: 'Dasbor WorkPulse', to: '/dashboard', roles: ALL_MANAGERIAL, allowProjectLead: true, iconName: 'Activity' },
      { label: 'Antrean Blocker', to: '/blockers', roles: ALL_MANAGERIAL, allowProjectLead: true, allowTemporaryReviewer: true, allowCategoryOwner: true, iconName: 'ShieldAlert' },
      { label: 'Catatan Coaching', to: '/coaching', requiresSubordinates: true, iconName: 'MessagesSquare' },
      { label: 'Radar Risiko Proyek', to: '/projects/risk', roles: ALL_MANAGERIAL, allowProjectLead: true, iconName: 'FolderGit2' },
      { label: 'Penuaan & Eskalasi', to: '/blockers/aging', roles: ALL_MANAGERIAL, allowProjectLead: true, allowTemporaryReviewer: true, allowCategoryOwner: true, iconName: 'Clock' },
      { label: 'Review Koreksi', to: '/corrections/review', roles: HR_APPROVAL_ROLES, allowTemporaryReviewer: true, iconName: 'FileCheck' },
      { label: 'Pemeriksaan Poin Tim', to: '/points/reviews', roles: ['SUPERVISOR', 'HEAD', 'HRGA', 'CEO_MANAGEMENT'], allowTemporaryReviewer: true, allowSubordinates: true, iconName: 'CheckSquare' },
      { label: 'Rekap Poin Tim', to: '/points/team-recap', roles: ALL_MANAGERIAL, allowProjectLead: true, iconName: 'Award' },
      { label: 'Contoh Bobot Tugas', to: '/point-examples', roles: ['SYSTEM_ADMIN', 'CEO_MANAGEMENT', 'HEAD', 'HRGA'], iconName: 'ListChecks' },
      { label: 'Laporan Eksekutif', to: '/reports', roles: ['SYSTEM_ADMIN', 'CEO_MANAGEMENT', 'HEAD', 'HRGA'], iconName: 'BarChart3' },
    ],
  },
  {
    key: 'administration',
    title: 'Administrasi',
    items: [
      { label: 'Antrean Kepatuhan', to: '/compliance', roles: ADMIN_LEVEL, iconName: 'ClipboardCheck' },
      { label: 'Manajemen Dispensasi', to: '/exemptions', roles: ADMIN_LEVEL, iconName: 'CalendarRange' },
      { label: 'Pencatatan Cuti Resmi', to: '/admin/leaves', roles: ADMIN_LEVEL, iconName: 'Plane' },
      { label: 'Kelola Pengguna', to: '/admin/users', roles: ADMIN_LEVEL, iconName: 'Users' },
      { label: 'Undangan Karyawan', to: '/admin/invitations', roles: ADMIN_LEVEL, iconName: 'UserPlus' },
      { label: 'Struktur Organisasi', to: '/admin/organization', roles: ADMIN_LEVEL, iconName: 'Network' },
      { label: 'Reviewer Sementara', to: '/admin/temporary-reviewers', roles: ADMIN_LEVEL, iconName: 'UserCheck' },
      { label: 'Pengaturan Kebijakan', to: '/admin/policies', roles: ['SYSTEM_ADMIN', 'CEO_MANAGEMENT'], allowPolicyOwner: true, iconName: 'Sliders' },
      { label: 'Pengaturan Layanan AI', to: '/admin/ai-settings', roles: ['SYSTEM_ADMIN', 'CEO_MANAGEMENT'], iconName: 'Sparkles' },
      { label: 'Kategori & Dampak Blocker', to: '/admin/blocker-taxonomy', roles: ADMIN_LEVEL, iconName: 'Tags' },
      { label: 'Saluran Notifikasi', to: '/admin/notifications', roles: ADMIN_LEVEL, iconName: 'Megaphone' },
    ],
  },
];

export function resolveAccessContext(
  userOrRole: UserAccessContext | string | undefined | null,
): ResolvedAccessContext {
  if (!userOrRole) {
    return {
      role: null,
      hasSubordinates: false,
      isTemporaryReviewer: false,
      isProjectLead: false,
      isPolicyOwner: false,
      isCategoryOwner: false,
      hasAssignedBlockers: false,
      isPermanentlyDailyExempt: false,
    };
  }
  if (typeof userOrRole === 'string') {
    const role = userOrRole as RoleName;
    return {
      role,
      hasSubordinates: role === 'HEAD' || role === 'CEO_MANAGEMENT',
      isTemporaryReviewer: false,
      isProjectLead: role === 'SUPERVISOR' || role === 'PROJECT_MANAGER',
      isPolicyOwner:
        role === 'SYSTEM_ADMIN' || role === 'CEO_MANAGEMENT' || role === 'HRGA',
      isCategoryOwner: false,
      hasAssignedBlockers: false,
      isPermanentlyDailyExempt: false,
    };
  }
  const role = (userOrRole.role as RoleName) || null;
  const hasOwnedCategories =
    Array.isArray(userOrRole.ownedPolicyCategories) &&
    userOrRole.ownedPolicyCategories.length > 0;
  const hasOwnedBlockerCategories =
    Array.isArray(userOrRole.ownedBlockerCategories) &&
    userOrRole.ownedBlockerCategories.length > 0;
  return {
    role,
    hasSubordinates:
      typeof userOrRole.hasSubordinates === 'boolean'
        ? userOrRole.hasSubordinates
        : role === 'HEAD' || role === 'CEO_MANAGEMENT',
    isTemporaryReviewer: Boolean(userOrRole.isTemporaryReviewer),
    isProjectLead:
      typeof userOrRole.isProjectLead === 'boolean'
        ? userOrRole.isProjectLead
        : role === 'SUPERVISOR' || role === 'PROJECT_MANAGER',
    isPolicyOwner:
      typeof userOrRole.isPolicyOwner === 'boolean'
        ? userOrRole.isPolicyOwner
        : Array.isArray(userOrRole.ownedPolicyCategories)
          ? hasOwnedCategories
          : role === 'SYSTEM_ADMIN' ||
            role === 'CEO_MANAGEMENT' ||
            role === 'HRGA',
    isCategoryOwner:
      typeof userOrRole.isCategoryOwner === 'boolean'
        ? userOrRole.isCategoryOwner
        : hasOwnedBlockerCategories,
    hasAssignedBlockers: Boolean(userOrRole.hasAssignedBlockers),
    isPermanentlyDailyExempt: userOrRole.activeExemption?.type === 'PERMANENT',
  };
}

export function canAccessNavItem(item: NavItem, ctx: ResolvedAccessContext): boolean {
  if (!ctx.role) return false;

  if (ctx.isPermanentlyDailyExempt && DAILY_ROUTINE_EXEMPT_PATHS.includes(item.to)) {
    return false;
  }

  // Cegah duplikasi menu Antrean Blocker antara grup Workspace dan Management
  if (item.onlyWhenNotInManagementBlockers && seesBlockersInManagementGroup(ctx)) {
    return false;
  }

  // Aturan Poin 3: Catatan Coaching murni untuk siapapun yang memiliki bawahan langsung aktif (tidak terbatas role/jabatan)
  if (item.requiresSubordinates) {
    return ctx.hasSubordinates === true;
  }

  // Aturan Poin 2: Menu kepegawaian mengizinkan Reviewer Sementara aktif (siapapun orangnya)
  if (item.allowTemporaryReviewer && ctx.isTemporaryReviewer) {
    return true;
  }

  // Wewenang Atasan Langsung yang memiliki bawahan aktif (termasuk PM/spesialis dengan bawahan)
  if (item.allowSubordinates && ctx.hasSubordinates) {
    return true;
  }

  // Wewenang Proyek Dinamis (Project Lead)
  if (item.allowProjectLead && ctx.isProjectLead) {
    return true;
  }

  // Wewenang Pemilik Kebijakan Dinamis (Authorized Policy Owner dari tabel policy_owner_assignments)
  if (item.allowPolicyOwner && ctx.isPolicyOwner) {
    return true;
  }

  // Wewenang Penanggung Jawab Kategori Kendala Resmi (DEC-017)
  if (item.allowCategoryOwner && ctx.isCategoryOwner) {
    return true;
  }

  // Wewenang staf yang sedang ditunjuk sebagai PIC tiket Blocker aktif atau target pengalihan PIC
  if (item.allowAssignedBlockerPic && ctx.hasAssignedBlockers) {
    return true;
  }

  if (!item.roles) {
    return true;
  }

  return item.roles.includes(ctx.role);
}

/**
 * Mengevaluasi apakah pengguna berhak mengakses suatu rute halaman.
 * Menggunakan aturan yang 100% identik dengan visibilitas Sidebar (Single Source of Truth).
 */
export function canAccessRoute(
  path: string,
  userOrRole: UserAccessContext | string | undefined | null,
): boolean {
  const ctx = resolveAccessContext(userOrRole);
  if (!ctx.role) return false;

  // Rute umum terautentikasi
  if (path === '/profile' || path === '/notifications' || path === '/forbidden') {
    return true;
  }

  // Antrean Blocker (/blockers) terbuka bagi seluruh peran aktif terautentikasi (kolaborasi Beri Bantuan Non-Sensitif)
  if (path === '/blockers') {
    return ALL_AUTHENTICATED_ROLES.includes(ctx.role);
  }

  // Sub-rute Hari Ini mengikuti aturan Ruang Kerja (/daily/morning)
  const normalizedPath =
    path === '/daily/additional-work' ||
    path === '/daily/eod' ||
    path === '/daily/overtime' ||
    path === '/daily'
      ? '/daily/morning'
      : path;

  if (ctx.role === 'SYSTEM_ADMIN' || ctx.role === 'CEO_MANAGEMENT') {
    const workspacePaths =
      navGroups.find((g) => g.key === 'workspace')?.items.map((i) => i.to) || [];
    if (
      workspacePaths.includes(normalizedPath) &&
      normalizedPath !== '/notifications' &&
      normalizedPath !== '/blockers'
    ) {
      return false;
    }
  }

  if (ctx.isPermanentlyDailyExempt && DAILY_ROUTINE_EXEMPT_PATHS.includes(normalizedPath)) {
    return false;
  }

  for (const group of navGroups) {
    for (const item of group.items) {
      if (item.to === normalizedPath) {
        return canAccessNavItem(item, ctx);
      }
    }
  }

  return true;
}

/** Menyaring grup menu sesuai peran & kewenangan; grup kosong dibuang secara otomatis. */
export function navForRole(
  userOrRole: UserAccessContext | string | undefined | null,
): NavGroup[] {
  const ctx = resolveAccessContext(userOrRole);
  if (!ctx.role) return [];
  return navGroups
    .filter((g) => {
      // IMP-026 & DEC-019: SYSTEM_ADMIN dan CEO_MANAGEMENT tidak mengisi komitmen harian operasional,
      // grup 'Ruang Kerja' disembunyikan (notifikasi tetap diakses lewat lonceng + badge merah di TopBar kanan atas).
      if ((ctx.role === 'SYSTEM_ADMIN' || ctx.role === 'CEO_MANAGEMENT') && g.key === 'workspace') {
        return false;
      }
      return true;
    })
    .map((g) => ({
      key: g.key,
      title: g.title,
      items: g.items.filter((i) => canAccessNavItem(i, ctx)),
    }))
    .filter((g) => g.items.length > 0);
}

/**
 * Resolver rute pendaratan resmi berdasarkan peran (SSOT Penjelasan-Halaman-01).
 * - EMPLOYEE -> /daily/morning (Morning Commitment)
 * - SUPERVISOR / HEAD / CEO_MANAGEMENT / PROJECT_MANAGER -> /dashboard (Pulse Dashboard)
 * - HRGA -> /compliance (Antrean Kepatuhan)
 * - SYSTEM_ADMIN -> /admin/organization (Struktur Organisasi)
 */
export function getLandingRouteForRole(
  userOrRole: UserAccessContext | string | undefined | null,
): string {
  const ctx = resolveAccessContext(userOrRole);
  switch (ctx.role) {
    case 'EMPLOYEE':
      return ctx.isPermanentlyDailyExempt ? '/raise-blockers' : '/daily/morning';
    case 'SUPERVISOR':
    case 'HEAD':
    case 'CEO_MANAGEMENT':
    case 'PROJECT_MANAGER':
      return '/dashboard';
    case 'HRGA':
      return '/compliance';
    case 'SYSTEM_ADMIN':
      return '/admin/organization';
    default:
      return ctx.isPermanentlyDailyExempt ? '/raise-blockers' : '/daily/morning';
  }
}
