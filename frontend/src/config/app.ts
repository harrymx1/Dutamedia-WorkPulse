export interface AppConfig {
  name: string;
  version: string;
  organization: string;
  legalName: string;
  brandVersionLabel: string;
}

export const APP_CONFIG: AppConfig = {
  name: 'WorkPulse',
  version: (import.meta.env?.VITE_APP_VERSION as string) || 'v1.5',
  organization: 'Dutamedia',
  legalName: 'CV CIPTA DUTA TEKNOLOGI',
  get brandVersionLabel(): string {
    return `${this.name} ${this.version} · ${this.organization}`;
  },
};

