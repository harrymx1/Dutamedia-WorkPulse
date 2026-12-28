import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { EvidenceStorageProvider } from '@prisma/client';
import {
  ObjectStorageAdapter,
  StorageHealthCheckResult,
  StoredObjectLocation,
} from '../storage-provider.interface';

export interface S3StorageAdapterOptions {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  forcePathStyle?: boolean;
  clientOverride?: S3Client;
}

export class S3StorageAdapter implements ObjectStorageAdapter {
  readonly provider = EvidenceStorageProvider.S3;
  readonly bucket: string;
  private readonly client: S3Client;

  constructor(options: S3StorageAdapterOptions) {
    this.bucket = options.bucket;
    this.client =
      options.clientOverride ||
      new S3Client({
        endpoint: options.endpoint,
        region: options.region || 'auto',
        forcePathStyle: Boolean(options.forcePathStyle),
        credentials: {
          accessKeyId: options.accessKeyId,
          secretAccessKey: options.secretAccessKey,
        },
      });
  }

  async upload(
    key: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<StoredObjectLocation> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType || 'application/octet-stream',
      }),
    );
    return {
      provider: this.provider,
      bucket: this.bucket,
      key,
    };
  }

  async download(key: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );

    if (!res.Body) {
      throw new Error('Objek berkas pada penyimpanan S3 kosong.');
    }

    if (typeof (res.Body as any).transformToByteArray === 'function') {
      const bytes = await (res.Body as any).transformToByteArray();
      return Buffer.from(bytes);
    }

    const chunks: Buffer[] = [];
    for await (const chunk of res.Body as AsyncIterable<Uint8Array | Buffer | string>) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async healthCheck(): Promise<StorageHealthCheckResult> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return { ok: true, provider: this.provider };
    } catch (err: any) {
      return {
        ok: false,
        provider: this.provider,
        detail: err?.message || 'Bucket penyimpanan S3 tidak dapat dijangkau.',
      };
    }
  }
}
