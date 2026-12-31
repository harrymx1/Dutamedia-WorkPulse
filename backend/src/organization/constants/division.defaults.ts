export interface DefaultDivisionSpec {
  code: string;
  name: string;
  shortCode: string;
  description: string;
  sortOrder: number;
  isSystemProtected: boolean;
}

export const DEFAULT_ORGANIZATION_DIVISIONS: DefaultDivisionSpec[] = [
  {
    code: 'Delivery',
    name: 'Delivery',
    shortCode: 'DLV',
    description: 'Pengelolaan proyek, produk, dan koordinasi serah terima ke klien.',
    sortOrder: 10,
    isSystemProtected: false,
  },
  {
    code: 'Engineering',
    name: 'Engineering',
    shortCode: 'ENG',
    description: 'Pengembangan perangkat lunak, aplikasi web, mobile, dan pengujian teknis.',
    sortOrder: 20,
    isSystemProtected: false,
  },
  {
    code: 'OperationsInfrastructure',
    name: 'Operations & Infrastructure',
    shortCode: 'OPS',
    description: 'Server, jaringan, dukungan teknis harian, dan keandalan infrastruktur IT.',
    sortOrder: 30,
    isSystemProtected: false,
  },
  {
    code: 'RnD',
    name: 'R&D & Technical Advisory',
    shortCode: 'R&D',
    description: 'Riset teknologi, arsitektur sistem, dan penasihat teknis lintas proyek.',
    sortOrder: 40,
    isSystemProtected: false,
  },
  {
    code: 'Sales',
    name: 'Sales',
    shortCode: 'SLS',
    description: 'Pengembangan bisnis, kemitraan klien, penawaran, dan pemasaran.',
    sortOrder: 50,
    isSystemProtected: false,
  },
  {
    code: 'Finance',
    name: 'Finance',
    shortCode: 'FIN',
    description: 'Keuangan, penagihan, pembayaran operasional, dan pembukuan perusahaan.',
    sortOrder: 60,
    isSystemProtected: false,
  },
  {
    code: 'HRGA',
    name: 'HR & GA',
    shortCode: 'HRGA',
    description: 'Sumber daya manusia, kepatuhan legal, fasilitas kantor, dan urusan umum.',
    sortOrder: 70,
    isSystemProtected: false,
  },
  {
    code: 'Management',
    name: 'Management',
    shortCode: 'MGT',
    description: 'Direksi, pimpinan eksekutif, dan administrasi inti sistem perusahaan.',
    sortOrder: 80,
    isSystemProtected: true,
  },
];

export const DEFAULT_DIVISION_CODE_LIST: string[] = DEFAULT_ORGANIZATION_DIVISIONS.map(
  (d) => d.code,
);

const LEGACY_DIVISION_ALIASES: Record<string, string> = {
  engineering: 'Engineering',
  operationsinfrastructure: 'OperationsInfrastructure',
  'operations & infrastructure': 'OperationsInfrastructure',
  operations_infrastructure: 'OperationsInfrastructure',
  ops: 'OperationsInfrastructure',
  rnd: 'RnD',
  'r&d': 'RnD',
  'r&d & technical advisory': 'RnD',
  delivery: 'Delivery',
  sales: 'Sales',
  finance: 'Finance',
  hrga: 'HRGA',
  'hr & ga': 'HRGA',
  management: 'Management',
};

export interface RuntimeDivisionEntry {
  code: string;
  name: string;
  shortCode?: string | null;
  sortOrder?: number;
  isActive?: boolean;
  isSystemProtected?: boolean;
}

const dynamicDivisionLabels: Record<string, string> = {};
let dynamicActiveDivisionCodes: string[] = [...DEFAULT_DIVISION_CODE_LIST];
const dynamicKnownDivisionCodes = new Set<string>(DEFAULT_DIVISION_CODE_LIST);

function resetRegistryToDefaults(): void {
  for (const key of Object.keys(dynamicDivisionLabels)) {
    delete dynamicDivisionLabels[key];
  }
  dynamicKnownDivisionCodes.clear();
  for (const d of DEFAULT_ORGANIZATION_DIVISIONS) {
    dynamicDivisionLabels[d.code] = d.name;
    dynamicKnownDivisionCodes.add(d.code);
  }
  dynamicActiveDivisionCodes = [...DEFAULT_DIVISION_CODE_LIST];
}

resetRegistryToDefaults();

export function syncDynamicDivisionRegistry(rows: RuntimeDivisionEntry[]): void {
  if (!Array.isArray(rows) || rows.length === 0) {
    resetRegistryToDefaults();
    return;
  }

  for (const key of Object.keys(dynamicDivisionLabels)) {
    delete dynamicDivisionLabels[key];
  }
  dynamicKnownDivisionCodes.clear();

  const sorted = [...rows].sort((a, b) => {
    const sa = Number(a.sortOrder ?? 100);
    const sb = Number(b.sortOrder ?? 100);
    if (sa !== sb) return sa - sb;
    return String(a.name || a.code).localeCompare(String(b.name || b.code), 'id');
  });

  const activeCodes: string[] = [];
  for (const row of sorted) {
    const code = String(row.code || '').trim();
    if (!code) continue;
    const name = String(row.name || code).trim();
    dynamicDivisionLabels[code] = name;
    dynamicKnownDivisionCodes.add(code);
    if (row.isActive !== false) {
      activeCodes.push(code);
    }
  }

  dynamicActiveDivisionCodes =
    activeCodes.length > 0 ? activeCodes : [...DEFAULT_DIVISION_CODE_LIST];
}

export function getActiveDivisionCodes(): string[] {
  return [...dynamicActiveDivisionCodes];
}

export function getAllKnownDivisionCodes(): string[] {
  return Array.from(dynamicKnownDivisionCodes);
}

export function normalizeDivisionCode(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';

  if (dynamicKnownDivisionCodes.has(trimmed)) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (LEGACY_DIVISION_ALIASES[lower]) {
    return LEGACY_DIVISION_ALIASES[lower];
  }

  for (const known of dynamicKnownDivisionCodes) {
    if (known.toLowerCase() === lower) {
      return known;
    }
  }

  return trimmed;
}

export function isActiveDivisionCode(raw?: string | null): boolean {
  const code = normalizeDivisionCode(raw);
  if (!code) return false;
  return dynamicActiveDivisionCodes.includes(code);
}

export function isKnownDivisionCode(raw?: string | null): boolean {
  const code = normalizeDivisionCode(raw);
  if (!code) return false;
  return dynamicKnownDivisionCodes.has(code);
}

export function formatDivisionLabel(raw?: string | null): string {
  const code = normalizeDivisionCode(raw);
  if (!code) return '-';
  return dynamicDivisionLabels[code] || code;
}

export function getDefaultFallbackDivisionCode(): string {
  if (dynamicActiveDivisionCodes.includes('Engineering')) {
    return 'Engineering';
  }
  return dynamicActiveDivisionCodes[0] || 'Engineering';
}

export function generateDivisionCode(name: string): string {
  const tokens = String(name || '')
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (tokens.length === 0) return '';
  const pascal = tokens
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1))
    .join('');
  return pascal.slice(0, 64);
}

export function generatePositionCode(title: string): string {
  const cleaned = String(title || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 64);
}
