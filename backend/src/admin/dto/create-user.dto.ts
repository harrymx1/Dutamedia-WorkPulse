import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { CanonicalFunction, CanonicalRole, EmploymentStatus } from '@prisma/client';

export class CreateUserDto {
  @IsNotEmpty({ message: 'Nama lengkap pengguna wajib diisi' })
  @MaxLength(150, { message: 'Nama lengkap maksimal 150 karakter' })
  fullName!: string;

  @IsEmail({}, { message: 'Format alamat email perusahaan tidak valid' })
  @IsNotEmpty({ message: 'Alamat email perusahaan wajib diisi' })
  email!: string;

  @IsOptional()
  @ValidateIf((o) => o.personalEmail !== undefined && String(o.personalEmail).trim() !== '')
  @IsEmail({}, { message: 'Format alamat email pribadi tidak valid' })
  @MaxLength(255, { message: 'Alamat email pribadi maksimal 255 karakter' })
  personalEmail?: string;

  @IsOptional()
  @ValidateIf((o) => o.telegramChatId !== undefined && String(o.telegramChatId).trim() !== '')
  @Matches(/^-?\d{5,20}$/, {
    message: 'Telegram Chat ID harus berupa angka 5 sampai 20 digit',
  })
  telegramChatId?: string;

  @IsOptional()
  @IsEnum(CanonicalRole, { message: 'Peran kanonikal tidak valid' })
  role?: CanonicalRole;

  @IsOptional()
  @IsEnum(CanonicalFunction, { message: 'Fungsi kanonikal tidak valid' })
  function?: CanonicalFunction;

  @IsOptional()
  @IsEnum(EmploymentStatus, { message: 'Status karyawan tidak valid (PERMANENT, CONTRACT, PROBATION, INTERN)' })
  employmentStatus?: EmploymentStatus;

  @IsOptional()
  @IsDateString({}, { message: 'Format tanggal selesai harus YYYY-MM-DD' })
  endDate?: string;

  @IsOptional()
  jobTitle?: string;
}

