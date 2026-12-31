import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CanonicalRole } from '@prisma/client';

export class CreatePositionDto {
  @IsString({ message: 'Nama posisi/jabatan wajib berupa teks.' })
  @MinLength(2, { message: 'Nama posisi minimal 2 karakter.' })
  @MaxLength(150, { message: 'Nama posisi maksimal 150 karakter.' })
  title!: string;

  @IsString({ message: 'Divisi wajib dipilih.' })
  @MinLength(2, { message: 'Kode divisi tidak valid.' })
  @MaxLength(64, { message: 'Kode divisi maksimal 64 karakter.' })
  divisionCode!: string;

  @IsEnum(CanonicalRole, { message: 'Peran bawaan tidak valid.' })
  defaultRole!: CanonicalRole;

  @IsOptional()
  @IsUUID('4', { message: 'Posisi atasan induk harus berupa UUID yang valid.' })
  parentPositionId?: string | null;

  @IsOptional()
  @IsString({ message: 'Deskripsi posisi harus berupa teks.' })
  @MaxLength(500, { message: 'Deskripsi posisi maksimal 500 karakter.' })
  description?: string | null;

  @IsOptional()
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  @Max(9999, { message: 'Urutan tampilan maksimal 9999.' })
  sortOrder?: number;
}

export class UpdatePositionDto {
  @IsOptional()
  @IsString({ message: 'Nama posisi/jabatan wajib berupa teks.' })
  @MinLength(2, { message: 'Nama posisi minimal 2 karakter.' })
  @MaxLength(150, { message: 'Nama posisi maksimal 150 karakter.' })
  title?: string;

  @IsOptional()
  @IsString({ message: 'Divisi tidak valid.' })
  @MinLength(2, { message: 'Kode divisi tidak valid.' })
  @MaxLength(64, { message: 'Kode divisi maksimal 64 karakter.' })
  divisionCode?: string;

  @IsOptional()
  @IsEnum(CanonicalRole, { message: 'Peran bawaan tidak valid.' })
  defaultRole?: CanonicalRole;

  @IsOptional()
  @IsUUID('4', { message: 'Posisi atasan induk harus berupa UUID yang valid.' })
  parentPositionId?: string | null;

  @IsOptional()
  @IsString({ message: 'Deskripsi posisi harus berupa teks.' })
  @MaxLength(500, { message: 'Deskripsi posisi maksimal 500 karakter.' })
  description?: string | null;

  @IsOptional()
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  @Max(9999, { message: 'Urutan tampilan maksimal 9999.' })
  sortOrder?: number;

  @IsOptional()
  @IsBoolean({ message: 'Status aktif posisi harus bernilai benar atau salah.' })
  isActive?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'Opsi sinkronisasi nama jabatan harus bernilai benar atau salah.' })
  syncActiveHoldersJobTitle?: boolean;
}
