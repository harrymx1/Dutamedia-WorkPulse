import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { usePositionsStore } from './positions';
import { apiClient } from '../api/client';

vi.mock('../api/client', () => ({
  apiClient: vi.fn(),
}));

describe('usePositionsStore (Siklus D.4)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('memuat daftar posisi, pohon hierarki, dan ringkasan kursi terisi/kosong', async () => {
    (apiClient as any).mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 'p1',
            code: 'DIR',
            title: 'Direktur',
            divisionCode: 'Management',
            divisionName: 'Management',
            defaultRole: 'CEO_MANAGEMENT',
            parentPositionId: null,
            parentPositionTitle: null,
            description: null,
            sortOrder: 10,
            isActive: true,
            holders: [{ assignmentId: 'a1', userId: 'u1', fullName: 'Eka Budi', email: 'dhika@dutamedia.com', status: 'ACTIVE', employmentStatus: 'PERMANENT', role: 'CEO_MANAGEMENT', jobTitle: 'Direktur' }],
            holderCount: 1,
            occupancyStatus: 'FILLED',
            temporaryHandlers: [],
            activeChildCount: 1,
            inactiveChildCount: 0,
            historicalAssignmentCount: 0,
            canDeactivate: false,
            canDelete: false,
            deactivateBlockReasons: [],
            deleteBlockReasons: [],
            children: [],
          },
        ],
        tree: [],
        summary: { totalPositions: 2, filledPositions: 1, vacantPositions: 1 },
      },
    });

    const store = usePositionsStore();
    await store.fetchPositions({ admin: true });

    expect(store.positions).toHaveLength(1);
    expect(store.summary).toEqual({ totalPositions: 2, filledPositions: 1, vacantPositions: 1 });
  });

  it('fetchAssignmentDefaults memanggil endpoint /assignment-defaults', async () => {
    (apiClient as any).mockResolvedValueOnce({
      data: {
        positionId: 'p2',
        divisionCode: 'Delivery',
        jobTitle: 'Project Manager',
        defaultRole: 'PROJECT_MANAGER',
        managerResolutionMode: 'FALLBACK_ANCESTOR',
        suggestedDirectManagerId: 'u-dir',
        candidateManagerIds: ['u-dir'],
        resolutionNotice: 'Saran atasan di atasnya.',
        reassignableSubordinatesCount: 0,
        reassignableSubordinates: [],
      },
    });

    const store = usePositionsStore();
    const res = await store.fetchAssignmentDefaults('p2');
    expect(res.managerResolutionMode).toBe('FALLBACK_ANCESTOR');
    expect(res.suggestedDirectManagerId).toBe('u-dir');
  });
});
