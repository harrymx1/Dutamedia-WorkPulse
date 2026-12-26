import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { BlockerDependencyType, BlockerPauseCategory } from '@prisma/client';

export class AddBlockerDependencyDto {
  @IsUUID('4', { message: 'ID tiket kendala tujuan tidak valid' })
  dependsOnBlockerId!: string;

  @IsEnum(BlockerDependencyType, {
    message: 'Jenis keterkaitan harus BLOCKS (Menunggu Prasyarat) atau RELATED (Terkait)',
  })
  relationType!: BlockerDependencyType;

  @IsOptional()
  @IsString({ message: 'Catatan keterkaitan harus berupa teks' })
  @MaxLength(500, { message: 'Catatan keterkaitan maksimal 500 karakter' })
  note?: string;
}

export class UpdateBlockerDependencyDto {
  @IsEnum(BlockerDependencyType, {
    message: 'Jenis keterkaitan harus BLOCKS (Menunggu Prasyarat) atau RELATED (Terkait)',
  })
  relationType!: BlockerDependencyType;

  @IsOptional()
  @IsString({ message: 'Catatan keterkaitan harus berupa teks' })
  @MaxLength(500, { message: 'Catatan keterkaitan maksimal 500 karakter' })
  note?: string | null;
}

export class PauseBlockerDto {
  @IsEnum(BlockerPauseCategory, {
    message:
      'Kategori jeda harus EXTERNAL_DEPENDENCY, DEPENDENCY_WAIT, atau INTERNAL_JUSTIFIED',
  })
  category!: BlockerPauseCategory;

  @IsString({ message: 'Alasan jeda wajib diisi' })
  @MinLength(10, { message: 'Alasan jeda minimal 10 karakter' })
  @MaxLength(1500, { message: 'Alasan jeda maksimal 1500 karakter' })
  reason!: string;

  @IsOptional()
  @IsString({ message: 'Nama pihak eksternal harus berupa teks' })
  @MaxLength(150, { message: 'Nama pihak eksternal maksimal 150 karakter' })
  externalPartyName?: string;

  @IsOptional()
  @IsString({ message: 'Catatan pendukung / rencana sementara harus berupa teks' })
  @MaxLength(1000, { message: 'Catatan pendukung maksimal 1000 karakter' })
  evidenceNote?: string;

  @IsOptional()
  @IsISO8601({}, { message: 'Format tanggal estimasi lanjut tidak valid (gunakan format ISO8601)' })
  expectedResumeAt?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID tiket prasyarat tidak valid' })
  dependencyBlockerId?: string;
}

export class ResumeBlockerDto {
  @IsOptional()
  @IsString({ message: 'Catatan lanjut penanganan harus berupa teks' })
  @MaxLength(1000, { message: 'Catatan lanjut penanganan maksimal 1000 karakter' })
  resumeNote?: string;
}
