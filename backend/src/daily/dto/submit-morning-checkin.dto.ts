import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CommitmentRisk, TaskPriorityLevel, WorkWeight } from '@prisma/client';

export class CommitmentItemDto {
  @IsString()
  @MinLength(3, { message: 'Teks komitmen minimal 3 karakter' })
  taskText!: string;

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

  @IsEnum(CommitmentRisk, { message: 'Tingkat risiko awal komitmen harus GREEN, YELLOW, atau RED' })
  initialRisk!: CommitmentRisk;

  @IsOptional()
  @IsString()
  knownBlockerNote?: string;

  @IsOptional()
  @IsString()
  supportNeeded?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID komitmen asal tidak valid' })
  originCommitmentId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID pekerjaan tambahan asal tidak valid' })
  originAdditionalWorkId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID laporan lembur asal tidak valid' })
  originOvertimeReportId?: string;

  @IsOptional()
  @IsEnum(WorkWeight, { message: 'Ukuran bobot pekerjaan harus Low, Medium, High, atau Very High' })
  weight?: WorkWeight;

  @IsOptional()
  @IsEnum(TaskPriorityLevel, { message: 'Tingkat prioritas harus Normal atau Prioritas Tinggi' })
  priorityLevel?: TaskPriorityLevel;

  @IsOptional()
  @IsString()
  projectCode?: string;

  @IsOptional()
  @IsString()
  linkedBlockerId?: string;

  @IsOptional()
  @IsString()
  resolvingBlockerId?: string;
}

export class SubmitMorningCheckinDto {
  @IsISO8601({}, { message: 'Tanggal kerja harus berformat YYYY-MM-DD' })
  workDate!: string;

  @IsArray({ message: 'Komitmen harus berupa daftar (array)' })
  @ValidateNested({ each: true })
  @Type(() => CommitmentItemDto)
  commitments!: CommitmentItemDto[];

  @IsOptional()
  @IsString()
  zeroCommitmentReason?: string;
}

