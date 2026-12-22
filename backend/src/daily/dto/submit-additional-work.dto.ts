import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  AdditionalWorkReason,
  TaskPriorityLevel,
  WorkWeight,
} from '@prisma/client';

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
  @IsUUID('4', { message: 'ID tiket Blocker tertaut tidak valid' })
  linkedBlockerId?: string;

  @IsOptional()
  @IsEnum(WorkWeight, { message: 'Ukuran bobot pekerjaan harus Low, Medium, High, atau Very High' })
  weight?: WorkWeight;

  @IsOptional()
  @IsEnum(TaskPriorityLevel, { message: 'Tingkat prioritas harus Normal atau Prioritas Tinggi' })
  priorityLevel?: TaskPriorityLevel;

  @IsOptional()
  @IsString({ message: 'Alasan mendesak melebihi kuota harus berupa teks' })
  @MaxLength(500, { message: 'Alasan mendesak melebihi kuota maksimal 500 karakter' })
  highPriorityReason?: string;

  @IsOptional()
  @IsBoolean({ message: 'Penanda klaim lembur harus berupa boolean' })
  isOvertimeClaim?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Catatan lembur maksimal 500 karakter' })
  overtimeNote?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Tanggal aktual pengerjaan harus berformat YYYY-MM-DD' })
  overtimeWorkDate?: string;

  @IsOptional()
  @IsBoolean({ message: 'Penanda klaim kerja tanggal merah harus berupa boolean' })
  isHolidayWorkClaim?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Catatan kerja tanggal merah maksimal 500 karakter' })
  holidayWorkNote?: string;
}

export class DeleteAdditionalWorkDto {
  @IsString({ message: 'Alasan penghapusan pekerjaan tambahan wajib diisi' })
  @MinLength(5, { message: 'Alasan penghapusan pekerjaan tambahan minimal 5 karakter' })
  reason!: string;
}

