import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { apiClient } from '../api/client';

export interface PositionHolderSummary {
  assignmentId: string;
  userId: string;
  fullName: string;
  email: string;
  status: 'ACTIVE' | 'INVITED' | 'INACTIVE';
  employmentStatus: string;
  role: string;
  jobTitle: string;
}

export interface TemporaryHandlerSummary {
  userId: string;
  fullName: string;
  email: string;
  expiryDate: string;
}

export interface OrganizationPositionItem {
  id: string;
  code: string;
  title: string;
  divisionCode: string;
  divisionName: string;
  defaultRole: string;
  parentPositionId: string | null;
  parentPositionTitle: string | null;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  holders: PositionHolderSummary[];
  holderCount: number;
  occupancyStatus: 'FILLED' | 'VACANT';
  temporaryHandlers: TemporaryHandlerSummary[];
  activeChildCount: number;
  inactiveChildCount: number;
  historicalAssignmentCount: number;
  canDeactivate: boolean;
  canDelete: boolean;
  deactivateBlockReasons: string[];
  deleteBlockReasons: string[];
  children: OrganizationPositionItem[];
}

export interface PositionAssignmentDefaults {
  positionId: string;
  positionCode: string;
  divisionCode: string;
  divisionName: string;
  jobTitle: string;
  defaultRole: string;
  parentPositionId: string | null;
  parentPositionTitle: string | null;
  managerResolutionMode:
    | 'EXACT_SINGLE'
    | 'MULTIPLE_HOLDERS'
    | 'FALLBACK_ANCESTOR'
    | 'TOP_LEVEL'
    | 'NO_ELIGIBLE_HOLDER';
  suggestedDirectManagerId: string | null;
  suggestedDirectManagerName: string | null;
  suggestedDirectManagerStatus: 'ACTIVE' | 'INVITED' | 'INACTIVE' | null;
  candidateManagerIds: string[];
  resolutionNotice: string;
  reassignableSubordinatesCount: number;
  reassignableSubordinates: Array<{
    userId: string;
    fullName: string;
    jobTitle: string;
    status: string;
  }>;
}

export const usePositionsStore = defineStore('positions', () => {
  const positions = ref<OrganizationPositionItem[]>([]);
  const tree = ref<OrganizationPositionItem[]>([]);
  const summary = ref({ totalPositions: 0, filledPositions: 0, vacantPositions: 0 });
  const loading = ref(false);
  const loaded = ref(false);

  const activePositions = computed(() =>
    positions.value.filter((p) => p.isActive !== false),
  );

  async function fetchPositions(params?: {
    includeInactive?: boolean;
    divisionCode?: string;
    occupancy?: 'ALL' | 'FILLED' | 'VACANT';
    search?: string;
    admin?: boolean;
  }) {
    loading.value = true;
    try {
      const qs = new URLSearchParams();
      if (params?.includeInactive) qs.set('includeInactive', 'true');
      if (params?.divisionCode && params.divisionCode !== 'ALL') {
        qs.set('divisionCode', params.divisionCode);
      }
      if (params?.occupancy && params.occupancy !== 'ALL') {
        qs.set('occupancy', params.occupancy);
      }
      if (params?.search?.trim()) {
        qs.set('search', params.search.trim());
      }
      const base = params?.admin
        ? '/v1/admin/organization/positions'
        : '/v1/organization/positions';
      const queryStr = qs.toString();
      const res = await apiClient<any>(queryStr ? `${base}?${queryStr}` : base);
      const payload = res.data?.data ? res.data : { data: res.data || [], tree: [], summary: null };
      positions.value = Array.isArray(payload.data) ? payload.data : [];
      tree.value = Array.isArray(payload.tree) ? payload.tree : [];
      if (payload.summary) {
        summary.value = payload.summary;
      } else {
        const total = positions.value.length;
        const filled = positions.value.filter((p) => p.holderCount > 0).length;
        summary.value = { totalPositions: total, filledPositions: filled, vacantPositions: total - filled };
      }
      loaded.value = true;
      return positions.value;
    } finally {
      loading.value = false;
    }
  }

  async function fetchAssignmentDefaults(positionId: string): Promise<PositionAssignmentDefaults> {
    const res = await apiClient<PositionAssignmentDefaults>(
      `/v1/admin/organization/positions/${positionId}/assignment-defaults`,
    );
    return res.data;
  }

  async function createPosition(payload: {
    title: string;
    divisionCode: string;
    defaultRole: string;
    parentPositionId?: string | null;
    description?: string | null;
    sortOrder?: number;
  }) {
    const res = await apiClient('/v1/admin/organization/positions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  }

  async function updatePosition(
    id: string,
    payload: {
      title?: string;
      divisionCode?: string;
      defaultRole?: string;
      parentPositionId?: string | null;
      description?: string | null;
      sortOrder?: number;
      isActive?: boolean;
      syncActiveHoldersJobTitle?: boolean;
    },
  ) {
    const res = await apiClient(`/v1/admin/organization/positions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  }

  async function deletePosition(id: string) {
    const res = await apiClient(`/v1/admin/organization/positions/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  }

  return {
    positions,
    activePositions,
    tree,
    summary,
    loading,
    loaded,
    fetchPositions,
    fetchAssignmentDefaults,
    createPosition,
    updatePosition,
    deletePosition,
  };
});
