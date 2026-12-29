import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import ExecutiveReportsView from './ExecutiveReportsView.vue';
import { createPinia, setActivePinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';

function makeOkResponse(data: any) {
  return Promise.resolve({
    ok: true,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ success: true, data }),
  });
}

describe('ExecutiveReportsView.vue (Prototipe 23 / EP13 - Laporan Eksekutif & Analitik)', () => {
  let router: any;
  let fetchMock: any;

  const baseCompanyPayload = {
    period: 'today',
    scope: 'COMPANY',
    lockedFunction: null,
    functionFilter: 'ALL',
    availableFunctions: [
      { value: 'Delivery', label: 'Delivery' },
      { value: 'Engineering', label: 'Engineering' },
    ],
    periodRange: {
      startDate: '2026-11-23',
      endDate: '2026-11-23',
      workingDaysCount: 1,
    },
    policyTiming: {
      morningOnTimeCutoff: '09:00',
      morningLockCutoff: '09:30',
      eodOnTimeCutoff: '17:00',
      eodLockCutoff: '21:00',
    },
    summary: {
      totalEmployees: 24,
      participationRate: 87.5,
      onTimePercent: 75.0,
      latePercent: 12.5,
      noSubmissionPercent: 12.5,
      openBlockersCount: 3,
      resolvedBlockersCount: 2,
      avgBlockerMttrHours: 3.8,
      excludedSlotsCount: 1,
    },
    departmentBreakdown: [
      {
        functionCode: 'Engineering',
        department: 'Engineering',
        employmentStatus: 'Semua Status',
        totalMembers: 14,
        participationRate: 92.0,
        onTimePercent: 80.0,
        latePercent: 12.0,
        noSubmissionPercent: 8.0,
        openBlockersCount: 2,
        resolvedBlockersCount: 2,
        mttrHours: 3.8,
      },
    ],
  };

  beforeEach(() => {
    setActivePinia(createPinia());
    fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/reports/executive')) {
        return makeOkResponse(baseCompanyPayload);
      }
      return makeOkResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    router = createRouter({
      history: createWebHistory(),
      routes: [
        { path: '/', component: { template: '<div>Home</div>' } },
        { path: '/reports', component: ExecutiveReportsView },
      ],
    });
  });

  it('renders Laporan Eksekutif heading, canonical timing badges, policy cutoffs, real MTTR, and header actions', async () => {
    const wrapper = mount(ExecutiveReportsView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });

    await flushPromises();

    expect(wrapper.find('h1').text()).toBe('Laporan Eksekutif');
    expect(wrapper.find('[data-testid="reports-scope-badge"]').text()).toBe('Seluruh Perusahaan');
    expect(wrapper.find('[data-testid="cutoff-badge-ontime"]').text()).toContain('≤ 09:00 WIB');
    expect(wrapper.find('[data-testid="cutoff-badge-late"]').text()).toContain('09:00–09:30 WIB');
    expect(wrapper.find('[data-testid="cutoff-badge-nosub"]').text()).toContain('Lewat 09:30 WIB');
    expect(wrapper.find('[data-testid="cutoff-badge-ontime"]').classes()).toContain('timing-ontime');
    expect(wrapper.find('[data-testid="cutoff-badge-nosub"]').classes()).toContain('timing-nosub');
    expect(wrapper.find('[data-testid="metric-mttr"]').text()).toBe('3.8 Jam');
    expect(wrapper.text()).toContain('1 cuti/dispensasi dikecualikan');
    expect(wrapper.text()).toContain('Prinsip Non-Hukuman');
    expect(wrapper.find('[data-testid="btn-export-csv"]').text()).toContain('Unduh Laporan (CSV)');
    expect(wrapper.find('[data-testid="btn-print-report"]').text()).toContain('Cetak / PDF');
  });

  it('updates query params on period preset, division filter, and employment status filter changes', async () => {
    const wrapper = mount(ExecutiveReportsView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });

    await flushPromises();

    await wrapper.findAll('.preset-btn')[1].trigger('click');
    await flushPromises();
    expect(fetchMock.mock.calls.some(([u]: [string]) => u.includes('period=week'))).toBe(true);

    const divSelect = wrapper.find('[data-testid="reports-division-filter"]');
    await divSelect.setValue('Engineering');
    await flushPromises();
    expect(fetchMock.mock.calls.some(([u]: [string]) => u.includes('function=Engineering'))).toBe(true);

    const empSelect = wrapper.find('[data-testid="reports-employment-status-filter"]');
    await empSelect.setValue('INTERN');
    await flushPromises();
    expect(fetchMock.mock.calls.some(([u]: [string]) => u.includes('employmentStatus=INTERN'))).toBe(true);
  });

  it('hides division filter dropdown and locks badge when scope is DIVISION (HEAD)', async () => {
    fetchMock.mockImplementationOnce(() =>
      makeOkResponse({
        ...baseCompanyPayload,
        scope: 'DIVISION',
        lockedFunction: 'Engineering',
        functionFilter: 'Engineering',
        summary: {
          ...baseCompanyPayload.summary,
          resolvedBlockersCount: 0,
          avgBlockerMttrHours: 0,
        },
        departmentBreakdown: [
          {
            ...baseCompanyPayload.departmentBreakdown[0],
            resolvedBlockersCount: 0,
            mttrHours: 0,
          },
        ],
      }),
    );

    const wrapper = mount(ExecutiveReportsView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });

    await flushPromises();

    expect(wrapper.find('[data-testid="reports-scope-badge"]').text()).toBe('Khusus Divisi Engineering');
    expect(wrapper.find('[data-testid="reports-division-filter"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="reports-division-locked"]').text()).toContain('Engineering');
    expect(wrapper.find('[data-testid="metric-mttr"]').text()).toBe('—');
  });

  it('disables export & print buttons when table is empty and resets filters via Tampilkan Semua', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('employmentStatus=CONTRACT')) {
        return makeOkResponse({
          ...baseCompanyPayload,
          summary: {
            ...baseCompanyPayload.summary,
            totalEmployees: 0,
            participationRate: 0,
            onTimePercent: 0,
            latePercent: 0,
            noSubmissionPercent: 0,
            resolvedBlockersCount: 0,
            avgBlockerMttrHours: 0,
          },
          departmentBreakdown: [],
        });
      }
      return makeOkResponse(baseCompanyPayload);
    });

    const wrapper = mount(ExecutiveReportsView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });

    await flushPromises();

    await wrapper.find('[data-testid="reports-employment-status-filter"]').setValue('CONTRACT');
    await flushPromises();

    const exportBtn = wrapper.find('[data-testid="btn-export-csv"]');
    expect((exportBtn.element as HTMLButtonElement).disabled).toBe(true);
    expect(wrapper.text()).toContain('Belum ada data karyawan untuk penyaring yang dipilih.');

    await wrapper.find('[data-testid="empty-reset-filters"]').trigger('click');
    await flushPromises();

    expect((wrapper.find('[data-testid="btn-export-csv"]').element as HTMLButtonElement).disabled).toBe(false);
    expect(wrapper.text()).toContain('Engineering');
  });

  it('switches to Bantuan Lintas Tim tab, renders matrix & contributor summary, and exports matching CSV', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/reports/cross-team-support/export')) {
        return Promise.resolve({
          ok: true,
          headers: new Headers({
            'content-disposition': 'attachment; filename="workpulse-bantuan-lintas-tim.csv"',
          }),
          text: async () => 'Tanggal,Penolong\n',
        });
      }
      if (url.includes('/reports/cross-team-support')) {
        return makeOkResponse({
          period: 'month',
          scope: 'COMPANY',
          lockedFunction: null,
          functionFilter: 'ALL',
          availableFunctions: baseCompanyPayload.availableFunctions,
          periodRange: { startDate: '2026-11-01', endDate: '2026-11-23', workingDaysCount: 16 },
          summary: {
            totalSupportActions: 3,
            crossDivisionActions: 2,
            resolvedTicketsAssisted: 2,
            activeHelpersCount: 2,
            topHelperDivision: { division: 'Operations & Infrastructure', count: 2 },
            topAssistedDivision: { division: 'Engineering', count: 2 },
          },
          divisionMatrix: [
            {
              helperFunction: 'OperationsInfrastructure',
              helperDivision: 'Operations & Infrastructure',
              assistedFunction: 'Engineering',
              assistedDivision: 'Engineering',
              totalHelps: 2,
              resolvedHelps: 2,
              partialHelps: 0,
              isCrossDivision: true,
            },
          ],
          contributorSummary: [
            {
              userId: 'u-net',
              fullName: 'Reza Mahendra',
              jobTitle: 'Network Engineer',
              functionCode: 'OperationsInfrastructure',
              division: 'Operations & Infrastructure',
              totalHelps: 2,
              crossDivisionHelps: 2,
              resolvedHelps: 2,
              partialHelps: 0,
            },
          ],
          logs: [
            {
              id: 'sc-1',
              createdAt: '2026-11-23T02:00:00.000Z',
              blockerId: 'b-1',
              blockerTitle: 'VPN staging mati',
              blockerType: 'NETWORK',
              severity: 'HIGH',
              blockerStatus: 'RESOLVED',
              supporterUserId: 'u-net',
              supporterName: 'Reza Mahendra',
              supporterDivision: 'Operations & Infrastructure',
              requesterUserId: 'u-dev',
              requesterName: 'Aditya Nugroho',
              requesterDivision: 'Engineering',
              supportKind: 'CROSS_DIVISION',
              outcomeStatus: 'RESOLVED',
              actionTaken: 'Reset VPN gateway',
              resultNote: 'Berhasil normal kembali',
            },
          ],
        });
      }
      if (url.includes('/reports/executive')) {
        return makeOkResponse(baseCompanyPayload);
      }
      return makeOkResponse({});
    });

    const wrapper = mount(ExecutiveReportsView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });
    await flushPromises();

    await wrapper.find('[data-testid="report-tab-cross-team"]').trigger('click');
    await flushPromises();

    expect(
      fetchMock.mock.calls.some(([u]: [string]) =>
        u.includes('/v1/reports/cross-team-support?period=month'),
      ),
    ).toBe(true);
    expect(wrapper.find('[data-testid="cross-team-total-helps"]').text()).toBe('3');
    expect(wrapper.find('[data-testid="cross-team-cross-div"]').text()).toBe('2');
    expect(wrapper.text()).toContain('Reza Mahendra');
    expect(wrapper.text()).toContain('VPN staging mati');

    await wrapper.find('[data-testid="btn-export-csv"]').trigger('click');
    await flushPromises();
    expect(
      fetchMock.mock.calls.some(([u]: [string]) =>
        u.includes('/v1/reports/cross-team-support/export'),
      ),
    ).toBe(true);
  });

  it('switches to Kategori & Eskalasi tab, renders escalation cases, and filters by categoryCode', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/reports/category-analysis')) {
        const isFiltered = url.includes('categoryCode=NETWORK');
        return makeOkResponse({
          period: 'month',
          scope: 'COMPANY',
          lockedFunction: null,
          functionFilter: 'ALL',
          categoryFilter: isFiltered ? 'NETWORK' : 'ALL',
          availableFunctions: baseCompanyPayload.availableFunctions,
          availableCategories: [
            { code: 'NETWORK', name: 'Jaringan & Koneksi', groupName: '2. Kantor & Perangkat' },
            { code: 'TECHNICAL', name: 'Teknis & Kode Program', groupName: '1. Teknis & Sistem' },
          ],
          periodRange: { startDate: '2026-11-01', endDate: '2026-11-23', workingDaysCount: 16 },
          summary: {
            totalTickets: isFiltered ? 2 : 4,
            openTickets: 1,
            resolvedTickets: isFiltered ? 1 : 3,
            slaBreachedTickets: 1,
            recurringCategoriesCount: 1,
            escalationCasesCount: 1,
            avgMttrHours: 4.5,
          },
          categoryBreakdown: [
            {
              categoryCode: 'NETWORK',
              categoryName: 'Jaringan & Koneksi',
              groupName: '2. Kantor & Perangkat',
              totalTickets: 2,
              openCount: 1,
              resolvedCount: 1,
              slaBreachedCount: 1,
              avgMttrHours: 4.5,
              isRecurring: true,
              recurringDivisions: [{ division: 'Engineering', count: 2 }],
            },
          ],
          escalationCases: [
            {
              ticketId: 't-esc-1',
              description: 'Internet utama down berulang di lantai 2',
              categoryCode: 'NETWORK',
              categoryName: 'Jaringan & Koneksi',
              groupName: '2. Kantor & Perangkat',
              severity: 'CRITICAL',
              status: 'IN_PROGRESS',
              isPaused: false,
              raisedByName: 'Aditya Nugroho',
              raisedByDivision: 'Engineering',
              assignedOwnerName: 'Reza Mahendra',
              assignedOwnerDivision: 'Operations & Infrastructure',
              raisedAt: '2026-11-21T01:00:00.000Z',
              ageHours: 50,
              isSlaBreached: true,
              autoEscalationLevel: 1,
              recurrenceCount: 2,
              escalationReasons: ['Melewati batas waktu SLA', 'Berulang 2x di Engineering pada periode ini'],
              recommendedAction: 'Segera eskalasikan ke atasan Operations & Infrastructure.',
              ticketUrl: '/blockers?ticketId=t-esc-1',
            },
          ],
        });
      }
      if (url.includes('/reports/executive')) {
        return makeOkResponse(baseCompanyPayload);
      }
      return makeOkResponse({});
    });

    const wrapper = mount(ExecutiveReportsView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });
    await flushPromises();

    await wrapper.find('[data-testid="report-tab-category"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="category-total-tickets"]').text()).toBe('4');
    expect(wrapper.find('[data-testid="escalation-case-t-esc-1"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Internet utama down berulang di lantai 2');

    await wrapper.find('[data-testid="reports-category-filter"]').setValue('NETWORK');
    await flushPromises();

    expect(
      fetchMock.mock.calls.some(([u]: [string]) =>
        u.includes('/v1/reports/category-analysis') && u.includes('categoryCode=NETWORK'),
      ),
    ).toBe(true);
    expect(wrapper.find('[data-testid="category-total-tickets"]').text()).toBe('2');
  });

  it('switches to Beban Kerja Tim tab, displays High/Low badges, and expands member breakdown', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/reports/workload')) {
        return makeOkResponse({
          period: 'week',
          employmentStatusFilter: 'ALL',
          scope: 'COMPANY',
          lockedFunction: null,
          functionFilter: 'ALL',
          availableFunctions: baseCompanyPayload.availableFunctions,
          periodRange: { startDate: '2026-11-17', endDate: '2026-11-23', workingDaysCount: 5 },
          scoringNote: 'Rumus indeks beban kerja transparan.',
          summary: {
            totalOperationalMembers: 10,
            activeMembers: 9,
            exemptMembers: 1,
            totalCommitments: 42,
            avgCommitmentsPerMemberPerDay: 2.8,
            totalAdditionalWorks: 4,
            totalActiveBlockerPicCount: 3,
            totalCarryOvers: 5,
            highLoadDivisionsCount: 1,
            normalLoadDivisionsCount: 0,
            lowLoadDivisionsCount: 1,
          },
          divisionWorkloads: [
            {
              functionCode: 'Engineering',
              division: 'Engineering',
              activeMembers: 5,
              exemptMembers: 1,
              totalCommitments: 34,
              avgCommitmentsPerMemberPerDay: 3.4,
              totalAdditionalWorks: 4,
              activeBlockerPicCount: 3,
              totalCarryOvers: 5,
              recurringCarryOvers: 2,
              carryOverRatioPercent: 14.7,
              avgWorkloadIndex: 4.5,
              workloadLevel: 'HIGH',
              workloadLabel: 'Tinggi / Padat',
              workloadExplanation: 'Beban tinggi: indeks rata-rata 4.5.',
              highLoadMembersCount: 3,
              normalLoadMembersCount: 2,
              lowLoadMembersCount: 0,
              members: [
                {
                  userId: 'u-dev1',
                  fullName: 'Aditya Nugroho',
                  jobTitle: 'Frontend Engineer',
                  functionCode: 'Engineering',
                  division: 'Engineering',
                  employmentStatus: 'Karyawan Tetap',
                  effectiveWorkingDays: 5,
                  totalCommitments: 18,
                  avgCommitmentsPerDay: 3.6,
                  additionalWorksCount: 2,
                  activeBlockerPicCount: 2,
                  carryOverCount: 2,
                  recurringCarryOverCount: 1,
                  carryOverRatioPercent: 11.1,
                  workloadIndex: 4.9,
                  workloadLevel: 'HIGH',
                  workloadLabel: 'Tinggi / Padat',
                  workloadReason: 'Indeks 4.9 (3.6 komitmen/hari, 2 PIC blocker aktif).',
                },
              ],
            },
            {
              functionCode: 'Sales',
              division: 'Sales',
              activeMembers: 4,
              exemptMembers: 0,
              totalCommitments: 8,
              avgCommitmentsPerMemberPerDay: 1.0,
              totalAdditionalWorks: 0,
              activeBlockerPicCount: 0,
              totalCarryOvers: 0,
              recurringCarryOvers: 0,
              carryOverRatioPercent: 0,
              avgWorkloadIndex: 1.0,
              workloadLevel: 'LOW',
              workloadLabel: 'Rendah / Longgar',
              workloadExplanation: 'Kapasitas longgar: indeks rata-rata 1.0.',
              highLoadMembersCount: 0,
              normalLoadMembersCount: 0,
              lowLoadMembersCount: 4,
              members: [],
            },
          ],
        });
      }
      if (url.includes('/reports/executive')) {
        return makeOkResponse(baseCompanyPayload);
      }
      return makeOkResponse({});
    });

    const wrapper = mount(ExecutiveReportsView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });
    await flushPromises();

    await wrapper.find('[data-testid="report-tab-workload"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-testid="workload-active-members"]').text()).toBe('9');
    expect(wrapper.find('[data-testid="workload-badge-Engineering"]').text()).toBe('Tinggi / Padat');
    expect(wrapper.find('[data-testid="workload-badge-Sales"]').text()).toBe('Rendah / Longgar');
    expect(wrapper.text()).not.toContain('Frontend Engineer');

    await wrapper.find('[data-testid="btn-toggle-workload-members-Engineering"]').trigger('click');
    expect(wrapper.text()).toContain('Aditya Nugroho');
    expect(wrapper.text()).toContain('Frontend Engineer');
  });

  it('shows division filter dropdown for dual-division HEAD (scope DIVISION with lockedFunction null and >1 availableFunctions)', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/reports/executive')) {
        return makeOkResponse({
          ...baseCompanyPayload,
          scope: 'DIVISION',
          lockedFunction: null,
          functionFilter: url.includes('function=Delivery') ? 'Delivery' : 'ALL',
          availableFunctions: [
            { value: 'Delivery', label: 'Delivery' },
            { value: 'Engineering', label: 'Engineering' },
          ],
        });
      }
      return makeOkResponse({});
    });

    const wrapper = mount(ExecutiveReportsView, {
      global: {
        plugins: [router],
        stubs: { RouterLink: true },
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="reports-scope-badge"]').text()).toBe(
      'Divisi Binaan: Delivery & Engineering',
    );
    const divSelect = wrapper.find('[data-testid="reports-division-filter"]');
    expect(divSelect.exists()).toBe(true);
    expect(wrapper.find('[data-testid="reports-division-locked"]').exists()).toBe(false);
    expect(divSelect.text()).toContain('Semua Divisi Binaan');

    await divSelect.setValue('Delivery');
    await flushPromises();
    expect(fetchMock.mock.calls.some(([u]: [string]) => u.includes('function=Delivery'))).toBe(true);
    expect((divSelect.element as HTMLSelectElement).value).toBe('Delivery');
    expect(wrapper.find('[data-testid="reports-scope-badge"]').text()).toBe(
      'Filter Divisi: Delivery',
    );
  });
});

