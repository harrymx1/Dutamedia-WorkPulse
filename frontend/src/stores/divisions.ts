import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { apiClient } from '../api/client';

export interface DivisionUsageSummary {
  activeAssignments: number;
  activePositions: number;
  activeProjects: number;
  activeTempReviewers: number;
  activeBlockerCategories: number;
  totalActiveUsage: number;
  historicalAssignments: number;
  inactivePositions: number;
  historicalProjects: number;
  historicalTempReviewers: number;
  workWeightExamples: number;
  blockerTickets: number;
  aiWeightEvaluations: number;
  inactiveBlockerCategories: number;
  totalHistoricalUsage: number;
  canDeactivate: boolean;
  canDelete: boolean;
  deactivateBlockReasons: string[];
  deleteBlockReasons: string[];
}

export interface OrganizationDivisionItem {
  id: string;
  code: string;
  name: string;
  shortCode?: string | null;
  description?: string | null;
  sortOrder: number;
  isActive: boolean;
  isSystemProtected: boolean;
  usage?: DivisionUsageSummary;
}

export const FALLBACK_DIVISIONS: OrganizationDivisionItem[] = [
  {
    id: 'fallback-delivery',
    code: 'Delivery',
    name: 'Delivery',
    shortCode: 'DLV',
    description: 'Pengelolaan proyek, produk, dan koordinasi serah terima ke klien.',
    sortOrder: 10,
    isActive: true,
    isSystemProtected: false,
  },
  {
    id: 'fallback-engineering',
    code: 'Engineering',
    name: 'Engineering',
    shortCode: 'ENG',
    description: 'Pengembangan perangkat lunak, aplikasi web, mobile, dan pengujian teknis.',
    sortOrder: 20,
    isActive: true,
    isSystemProtected: false,
  },
  {
    id: 'fallback-ops',
    code: 'OperationsInfrastructure',
    name: 'Operations & Infrastructure',
    shortCode: 'OPS',
    description: 'Server, jaringan, dukungan teknis harian, dan keandalan infrastruktur IT.',
    sortOrder: 30,
    isActive: true,
    isSystemProtected: false,
  },
  {
    id: 'fallback-rnd',
    code: 'RnD',
    name: 'R&D & Technical Advisory',
    shortCode: 'R&D',
    description: 'Riset teknologi, arsitektur sistem, dan penasihat teknis lintas proyek.',
    sortOrder: 40,
    isActive: true,
    isSystemProtected: false,
  },
  {
    id: 'fallback-sales',
    code: 'Sales',
    name: 'Sales',
    shortCode: 'SLS',
    description: 'Pengembangan bisnis, kemitraan klien, penawaran, dan pemasaran.',
    sortOrder: 50,
    isActive: true,
    isSystemProtected: false,
  },
  {
    id: 'fallback-finance',
    code: 'Finance',
    name: 'Finance',
    shortCode: 'FIN',
    description: 'Keuangan, penagihan, pembayaran operasional, dan pembukuan perusahaan.',
    sortOrder: 60,
    isActive: true,
    isSystemProtected: false,
  },
  {
    id: 'fallback-hrga',
    code: 'HRGA',
    name: 'HR & GA',
    shortCode: 'HRGA',
    description: 'Sumber daya manusia, kepatuhan legal, fasilitas kantor, dan urusan umum.',
    sortOrder: 70,
    isActive: true,
    isSystemProtected: false,
  },
  {
    id: 'fallback-management',
    code: 'Management',
    name: 'Management',
    shortCode: 'MGT',
    description: 'Direksi, pimpinan eksekutif, dan administrasi inti sistem perusahaan.',
    sortOrder: 80,
    isActive: true,
    isSystemProtected: true,
  },
];

// Registri memori ringan agar utilitas non-komponen (blockerStatus.ts, prompts.ts) & unit test tanpa Pinia selalu sinkron
const runtimeDivisionMap = new Map<string, OrganizationDivisionItem>(
  FALLBACK_DIVISIONS.map((d) => [d.code, d]),
);
let runtimeActiveList: OrganizationDivisionItem[] = [...FALLBACK_DIVISIONS];

export function syncFrontendDivisionRegistry(items: OrganizationDivisionItem[]): void {
  if (!Array.isArray(items) || items.length === 0) return;
  runtimeDivisionMap.clear();
  for (const item of items) {
    if (item?.code) {
      runtimeDivisionMap.set(item.code, item);
    }
  }
  const active = items.filter((d) => d.isActive !== false);
  runtimeActiveList = active.length > 0 ? active : [...FALLBACK_DIVISIONS];
}

export function getRuntimeActiveDivisions(): OrganizationDivisionItem[] {
  return [...runtimeActiveList];
}

export function formatDynamicDivisionLabel(code?: string | null): string {
  const raw = String(code ?? '').trim();
  if (!raw) return '-';
  const direct = runtimeDivisionMap.get(raw);
  if (direct) return direct.name;

  const lower = raw.toLowerCase();
  if (lower === 'operationsinfrastructure' || lower === 'operations & infrastructure') {
    return runtimeDivisionMap.get('OperationsInfrastructure')?.name || 'Operations & Infrastructure';
  }
  if (lower === 'rnd' || lower === 'r&d' || lower === 'r&d & technical advisory') {
    return runtimeDivisionMap.get('RnD')?.name || 'R&D & Technical Advisory';
  }
  if (lower === 'hrga' || lower === 'hr & ga') {
    return runtimeDivisionMap.get('HRGA')?.name || 'HR & GA';
  }

  for (const item of runtimeDivisionMap.values()) {
    if (item.code.toLowerCase() === lower) {
      return item.name;
    }
  }
  return raw;
}

export const useDivisionsStore = defineStore('divisions', () => {
  const divisions = ref<OrganizationDivisionItem[]>([...runtimeActiveList]);
  const adminDivisions = ref<OrganizationDivisionItem[]>([]);
  const loading = ref(false);
  const loaded = ref(false);
  const adminLoading = ref(false);
  let inflightPromise: Promise<OrganizationDivisionItem[]> | null = null;

  const activeDivisions = computed(() =>
    divisions.value.filter((d) => d.isActive !== false),
  );

  const divisionOptions = computed(() =>
    activeDivisions.value.map((d) => ({
      value: d.code,
      label: d.name,
      shortCode: d.shortCode || null,
    })),
  );

  const defaultDivisionCode = computed(
    () => activeDivisions.value[0]?.code || '',
  );

  function formatLabel(code?: string | null): string {
    const raw = String(code ?? '').trim();
    if (!raw) return '-';
    const found =
      divisions.value.find((d) => d.code === raw) ||
      adminDivisions.value.find((d) => d.code === raw);
    if (found) return found.name;
    return formatDynamicDivisionLabel(raw);
  }

  async function fetchDivisions(force = false): Promise<OrganizationDivisionItem[]> {
    if (loaded.value && !force) {
      return divisions.value;
    }
    if (inflightPromise && !force) {
      return inflightPromise;
    }

    loading.value = true;
    inflightPromise = (async () => {
      try {
        const res = await apiClient<any>('/v1/organization/divisions?includeInactive=true');
        const list: OrganizationDivisionItem[] = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data?.data)
            ? res.data.data
            : [];
        if (list.length > 0) {
          divisions.value = list;
          syncFrontendDivisionRegistry(list);
          loaded.value = true;
        }
        return divisions.value;
      } catch {
        return divisions.value;
      } finally {
        loading.value = false;
        inflightPromise = null;
      }
    })();

    return inflightPromise;
  }

  async function fetchAdminDivisions(): Promise<OrganizationDivisionItem[]> {
    adminLoading.value = true;
    try {
      const res = await apiClient<any>('/v1/admin/organization/divisions?includeInactive=true');
      const list: OrganizationDivisionItem[] = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.data)
          ? res.data.data
          : [];
      adminDivisions.value = list;
      if (list.length > 0) {
        divisions.value = list;
        syncFrontendDivisionRegistry(list);
        loaded.value = true;
      }
      return list;
    } finally {
      adminLoading.value = false;
    }
  }

  async function refreshDivisions(includeAdminUsage = false): Promise<void> {
    if (includeAdminUsage) {
      await fetchAdminDivisions();
    } else {
      await fetchDivisions(true);
    }
  }

  async function createDivision(payload: {
    name: string;
    shortCode?: string;
    description?: string;
    sortOrder?: number;
  }) {
    const res = await apiClient('/v1/admin/organization/divisions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshDivisions(true);
    return res.data;
  }

  async function updateDivision(
    id: string,
    payload: {
      name?: string;
      shortCode?: string | null;
      description?: string | null;
      sortOrder?: number;
      isActive?: boolean;
    },
  ) {
    const res = await apiClient(`/v1/admin/organization/divisions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshDivisions(true);
    return res.data;
  }

  async function deleteDivision(id: string) {
    const res = await apiClient(`/v1/admin/organization/divisions/${id}`, {
      method: 'DELETE',
    });
    await refreshDivisions(true);
    return res.data;
  }

  return {
    divisions,
    adminDivisions,
    activeDivisions,
    divisionOptions,
    defaultDivisionCode,
    loading,
    loaded,
    adminLoading,
    formatLabel,
    fetchDivisions,
    fetchAdminDivisions,
    refreshDivisions,
    createDivision,
    updateDivision,
    deleteDivision,
  };
});
