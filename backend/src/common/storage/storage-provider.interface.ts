import { EvidenceStorageProvider } from '@prisma/client';

export interface StoredObjectLocation {
  provider: EvidenceStorageProvider;
  bucket: string;
  key: string;
}

export interface StorageHealthCheckResult {
  ok: boolean;
  provider: EvidenceStorageProvider;
  detail?: string;
}

export interface ObjectStorageAdapter {
  readonly provider: EvidenceStorageProvider;
  readonly bucket: string;
  upload(key: string, buffer: Buffer, contentType: string): Promise<StoredObjectLocation>;
  download(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  healthCheck(): Promise<StorageHealthCheckResult>;
}
