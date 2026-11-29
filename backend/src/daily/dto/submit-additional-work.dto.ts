import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';
import { AdditionalWorkReason } from '@prisma/client';

export class SubmitAdditionalWorkDto {
  @IsString({ message: 'Deskripsi pekerjaan tambahan wajib diisi' })
  @MinLength(5, { message: 'Deskripsi pekerjaan tambahan minimal 5 karakter' })
  taskText!: string;

  @IsEnum(AdditionalWorkReason, { message: 'Alasan pekerjaan tambahan tidak valid' })
  reason!: AdditionalWorkReason;

  @IsOptional()
  @IsUUID('4', { message: 'ID atasan penugasan tidak valid' })
  assignedByUserId?: string;

  @IsOptional()
  @IsString()
  referenceLink?: string;

  @IsOptional()
  @IsArray({ message: 'Daftar bukti berkas Sebelum harus berupa array' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 berkas bukti pada tahap Sebelum' })
  @ArrayUnique({ message: 'ID berkas bukti tidak boleh duplikat' })
  @IsUUID('4', { each: true, message: 'ID berkas bukti Sebelum tidak valid' })
  beforeEvidenceIds?: string[];

  @IsOptional()
  @IsArray({ message: 'Daftar tautan bukti Sebelum harus berupa array' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 tautan bukti pada tahap Sebelum' })
  @IsString({ each: true, message: 'Setiap tautan bukti harus berupa teks' })
  beforeEvidenceLinks?: string[];

  @IsOptional()
  @IsBoolean({ message: 'Penanda belum ada berkas awal harus berupa boolean' })
  noBeforeEvidenceDeclared?: boolean;

  @IsOptional()
  @IsString()
  projectCode?: string;

  @IsOptional()
  @IsString()
  linkedBlockerId?: string;
}

export class DeleteAdditionalWorkDto {
  @IsString({ message: 'Alasan penghapusan pekerjaan tambahan wajib diisi' })
  @MinLength(5, { message: 'Alasan penghapusan pekerjaan tambahan minimal 5 karakter' })
  reason!: string;
}

