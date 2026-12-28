import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ContinuationStatus,
  OvertimeOutcome,
  OvertimeReportType,
  TaskPriorityLevel,
  WorkWeight,
} from '@prisma/client';

export class CreateOvertimeReportDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Tanggal lembur wajib berformat YYYY-MM-DD.',
  })
  workDate!: string;

  @IsEnum(OvertimeReportType, {
    message: 'Jenis laporan lembur tidak valid.',
  })
  reportType!: OvertimeReportType;

  @IsOptional()
  @IsUUID('4', { message: 'ID Komitmen Pagi sumber tidak valid.' })
  sourceCommitmentId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID Pekerjaan Tambahan sumber tidak valid.' })
  sourceAdditionalWorkId?: string;

  @IsOptional()
  @IsString({ message: 'Deskripsi tugas lembur harus berupa teks.' })
  @MaxLength(2000, { message: 'Deskripsi tugas lembur maksimal 2000 karakter.' })
  taskText?: string;

  @IsOptional()
  @IsString({ message: 'Kode proyek harus berupa teks.' })
  @MaxLength(50, { message: 'Kode proyek maksimal 50 karakter.' })
  projectCode?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID tiket Blocker tertaut tidak valid.' })
  linkedBlockerId?: string;

  @IsOptional()
  @IsBoolean({ message: 'Penanda perbaikan error/bug kritis tidak valid.' })
  isOperationalIncident?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'Penanda penugasan baru dari atasan tidak valid.' })
  isManagerAssigned?: boolean;

  @IsOptional()
  @IsUUID('4', { message: 'ID atasan pemberi tugas tidak valid.' })
  assignedByUserId?: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Jam mulai lembur wajib berformat HH:mm (contoh: 17:30).',
  })
  startTime!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Jam selesai lembur wajib berformat HH:mm (contoh: 20:30).',
  })
  endTime!: string;

  @IsEnum(OvertimeOutcome, {
    message: 'Hasil pekerjaan lembur tidak valid.',
  })
  outcome!: OvertimeOutcome;

  @IsOptional()
  @IsEnum(ContinuationStatus, {
    message: 'Status kelanjutan tugas tidak valid.',
  })
  continuation?: ContinuationStatus;

  @IsString({ message: 'Catatan pekerjaan lembur wajib diisi.' })
  @MinLength(10, {
    message: 'Catatan pekerjaan lembur wajib diisi minimal 10 karakter.',
  })
  @MaxLength(2000, { message: 'Catatan pekerjaan lembur maksimal 2000 karakter.' })
  overtimeNote!: string;

  @IsOptional()
  @IsEnum(WorkWeight, { message: 'Ukuran bobot pekerjaan tidak valid.' })
  weight?: WorkWeight;

  @IsOptional()
  @IsEnum(TaskPriorityLevel, { message: 'Tingkat prioritas tidak valid.' })
  priorityLevel?: TaskPriorityLevel;

  @IsOptional()
  @IsBoolean({ message: 'Penanda bukti awal tidak valid.' })
  noBeforeEvidenceDeclared?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true, message: 'ID berkas bukti awal tidak valid.' })
  beforeEvidenceIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  beforeEvidenceLinks?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true, message: 'ID berkas bukti hasil tidak valid.' })
  afterEvidenceIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  afterEvidenceLinks?: string[];
}

export class UpdateOvertimeReportDto {
  @IsOptional()
  @IsString({ message: 'Deskripsi tugas lembur harus berupa teks.' })
  @MaxLength(2000, { message: 'Deskripsi tugas lembur maksimal 2000 karakter.' })
  taskText?: string;

  @IsOptional()
  @IsString({ message: 'Kode proyek harus berupa teks.' })
  @MaxLength(50, { message: 'Kode proyek maksimal 50 karakter.' })
  projectCode?: string;

  @IsOptional()
  @IsString({ message: 'ID tiket Blocker tertaut harus berupa teks.' })
  linkedBlockerId?: string;

  @IsOptional()
  @IsBoolean({ message: 'Penanda perbaikan error/bug kritis tidak valid.' })
  isOperationalIncident?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'Penanda penugasan baru dari atasan tidak valid.' })
  isManagerAssigned?: boolean;

  @IsOptional()
  @IsString({ message: 'ID atasan pemberi tugas harus berupa teks.' })
  assignedByUserId?: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Jam mulai lembur wajib berformat HH:mm (contoh: 17:30).',
  })
  startTime!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'Jam selesai lembur wajib berformat HH:mm (contoh: 20:30).',
  })
  endTime!: string;

  @IsEnum(OvertimeOutcome, {
    message: 'Hasil pekerjaan lembur tidak valid.',
  })
  outcome!: OvertimeOutcome;

  @IsOptional()
  @IsEnum(ContinuationStatus, {
    message: 'Status kelanjutan tugas tidak valid.',
  })
  continuation?: ContinuationStatus;

  @IsString({ message: 'Ringkasan hasil & keterangan lembur wajib diisi.' })
  @MinLength(10, {
    message: 'Ringkasan hasil & keterangan lembur wajib diisi minimal 10 karakter.',
  })
  @MaxLength(2000, { message: 'Ringkasan hasil & keterangan lembur maksimal 2000 karakter.' })
  overtimeNote!: string;

  @IsOptional()
  @IsEnum(WorkWeight, { message: 'Ukuran bobot pekerjaan tidak valid.' })
  weight?: WorkWeight;

  @IsOptional()
  @IsEnum(TaskPriorityLevel, { message: 'Tingkat prioritas tidak valid.' })
  priorityLevel?: TaskPriorityLevel;

  @IsOptional()
  @IsBoolean({ message: 'Penanda bukti awal tidak valid.' })
  noBeforeEvidenceDeclared?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true, message: 'ID berkas bukti awal tidak valid.' })
  beforeEvidenceIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  beforeEvidenceLinks?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true, message: 'ID berkas bukti hasil tidak valid.' })
  afterEvidenceIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  afterEvidenceLinks?: string[];
}
