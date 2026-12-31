import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateDivisionDto {
  @IsString({ message: 'Nama divisi wajib berupa teks.' })
  @MinLength(2, { message: 'Nama divisi minimal 2 karakter.' })
  @MaxLength(120, { message: 'Nama divisi maksimal 120 karakter.' })
  name!: string;

  @IsOptional()
  @IsString({ message: 'Kode singkat divisi harus berupa teks.' })
  @MaxLength(20, { message: 'Kode singkat divisi maksimal 20 karakter.' })
  shortCode?: string;

  @IsOptional()
  @IsString({ message: 'Keterangan singkat harus berupa teks.' })
  @MaxLength(500, { message: 'Keterangan singkat maksimal 500 karakter.' })
  description?: string;

  @IsOptional()
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  @Max(9999, { message: 'Urutan tampilan maksimal 9999.' })
  sortOrder?: number;
}

export class UpdateDivisionDto {
  @IsOptional()
  @IsString({ message: 'Nama divisi wajib berupa teks.' })
  @MinLength(2, { message: 'Nama divisi minimal 2 karakter.' })
  @MaxLength(120, { message: 'Nama divisi maksimal 120 karakter.' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'Kode singkat divisi harus berupa teks.' })
  @MaxLength(20, { message: 'Kode singkat divisi maksimal 20 karakter.' })
  shortCode?: string | null;

  @IsOptional()
  @IsString({ message: 'Keterangan singkat harus berupa teks.' })
  @MaxLength(500, { message: 'Keterangan singkat maksimal 500 karakter.' })
  description?: string | null;

  @IsOptional()
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  @Max(9999, { message: 'Urutan tampilan maksimal 9999.' })
  sortOrder?: number;

  @IsOptional()
  @IsBoolean({ message: 'Status aktif divisi harus bernilai benar atau salah.' })
  isActive?: boolean;
}
