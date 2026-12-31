import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CanonicalRole, EmploymentStatus } from '@prisma/client';

export class AssignOrgDto {
  @IsUUID('4', { message: 'ID pengguna harus berupa format UUID yang valid' })
  @IsNotEmpty({ message: 'ID pengguna wajib disertakan' })
  userId!: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID posisi harus berupa format UUID yang valid' })
  positionId?: string | null;

  @IsNotEmpty({ message: 'Nama jabatan wajib diisi' })
  @MaxLength(150, { message: 'Nama jabatan maksimal 150 karakter' })
  jobTitle!: string;

  @IsEnum(CanonicalRole, { message: 'Peran kanonikal tidak valid' })
  @IsNotEmpty({ message: 'Peran kanonikal wajib diisi' })
  role!: CanonicalRole;

  @IsString({ message: 'Divisi harus berupa teks kode divisi yang valid' })
  @IsNotEmpty({ message: 'Divisi wajib diisi' })
  @MaxLength(64, { message: 'Kode divisi maksimal 64 karakter' })
  function!: string;

  @IsOptional()
  @IsEnum(EmploymentStatus, { message: 'Status karyawan tidak valid (PERMANENT, CONTRACT, PROBATION, INTERN)' })
  employmentStatus?: EmploymentStatus;

  @IsOptional()
  @IsUUID('4', { message: 'ID atasan langsung harus berupa format UUID' })
  directManagerId?: string | null;

  @IsDateString({}, { message: 'Format tanggal efektif harus YYYY-MM-DD' })
  @IsNotEmpty({ message: 'Tanggal efektif penugasan wajib diisi' })
  effectiveDate!: string;

  @IsOptional()
  @IsDateString({}, { message: 'Format tanggal selesai harus YYYY-MM-DD' })
  endDate?: string | null;

  @IsNotEmpty({ message: 'Alasan penugasan wajib diisi untuk rekam audit' })
  assignmentReason!: string;

  @IsOptional()
  @IsBoolean({ message: 'Opsi pengalihan atasan bawahan harus bernilai benar atau salah' })
  reassignDirectChildSubordinates?: boolean;
}

