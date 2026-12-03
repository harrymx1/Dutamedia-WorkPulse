import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CanonicalFunction } from '@prisma/client';

export class CreateBlockerCategoryDto {
  @IsOptional()
  @IsString({ message: 'Kode kategori harus berupa teks' })
  @Matches(/^[A-Za-z0-9_\-\s]{2,64}$/, {
    message: 'Kode kategori hanya boleh berisi huruf, angka, spasi, strip, atau underscore (2-64 karakter)',
  })
  code?: string;

  @IsString({ message: 'Nama kelompok kategori wajib diisi' })
  @MinLength(2, { message: 'Nama kelompok minimal 2 karakter' })
  @MaxLength(120, { message: 'Nama kelompok maksimal 120 karakter' })
  groupName!: string;

  @IsOptional()
  @IsInt({ message: 'Urutan kelompok harus berupa bilangan bulat' })
  @Min(1)
  @Max(9999)
  groupOrder?: number;

  @IsString({ message: 'Nama kategori kendala wajib diisi' })
  @MinLength(2, { message: 'Nama kategori minimal 2 karakter' })
  @MaxLength(150, { message: 'Nama kategori maksimal 150 karakter' })
  name!: string;

  @IsString({ message: 'Contoh nyata kendala wajib diisi' })
  @MinLength(5, { message: 'Contoh nyata minimal 5 karakter' })
  examples!: string;

  @IsOptional()
  @IsEnum(CanonicalFunction, { message: 'Divisi rekomendasi tidak valid' })
  defaultDivision?: CanonicalFunction | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultDivisionLabel?: string | null;

  @IsOptional()
  @IsInt({ message: 'Urutan tampil harus berupa bilangan bulat' })
  @Min(1)
  @Max(9999)
  sortOrder?: number;
}

export class UpdateBlockerCategoryDto {
  @IsOptional()
  @IsString({ message: 'Nama kelompok kategori harus berupa teks' })
  @MinLength(2, { message: 'Nama kelompok minimal 2 karakter' })
  @MaxLength(120, { message: 'Nama kelompok maksimal 120 karakter' })
  groupName?: string;

  @IsOptional()
  @IsInt({ message: 'Urutan kelompok harus berupa bilangan bulat' })
  @Min(1)
  @Max(9999)
  groupOrder?: number;

  @IsOptional()
  @IsString({ message: 'Nama kategori kendala harus berupa teks' })
  @MinLength(2, { message: 'Nama kategori minimal 2 karakter' })
  @MaxLength(150, { message: 'Nama kategori maksimal 150 karakter' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'Contoh nyata kendala harus berupa teks' })
  @MinLength(5, { message: 'Contoh nyata minimal 5 karakter' })
  examples?: string;

  @IsOptional()
  @IsEnum(CanonicalFunction, { message: 'Divisi rekomendasi tidak valid' })
  defaultDivision?: CanonicalFunction | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultDivisionLabel?: string | null;

  @IsOptional()
  @IsInt({ message: 'Urutan tampil harus berupa bilangan bulat' })
  @Min(1)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean({ message: 'Status aktif harus berupa boolean' })
  isActive?: boolean;
}

export class ReorderBlockerCategoryGroupItemDto {
  @IsString({ message: 'Nama kelompok wajib diisi' })
  @MinLength(2, { message: 'Nama kelompok minimal 2 karakter' })
  @MaxLength(120, { message: 'Nama kelompok maksimal 120 karakter' })
  groupName!: string;

  @IsInt({ message: 'Urutan kelompok harus berupa bilangan bulat' })
  @Min(1)
  @Max(9999)
  groupOrder!: number;
}

export class ReorderBlockerCategoryGroupsDto {
  @IsArray({ message: 'Daftar kelompok wajib berupa array' })
  @ArrayMinSize(1, { message: 'Minimal harus ada 1 kelompok yang diatur urutannya' })
  @ValidateNested({ each: true })
  @Type(() => ReorderBlockerCategoryGroupItemDto)
  groups!: ReorderBlockerCategoryGroupItemDto[];
}

export class CreateBlockerImpactDto {
  @IsOptional()
  @IsString({ message: 'Kode dampak harus berupa teks' })
  @Matches(/^[A-Za-z0-9_\-\s]{2,64}$/, {
    message: 'Kode dampak hanya boleh berisi huruf, angka, spasi, strip, atau underscore (2-64 karakter)',
  })
  code?: string;

  @IsString({ message: 'Nama jenis dampak wajib diisi' })
  @MinLength(2, { message: 'Nama jenis dampak minimal 2 karakter' })
  @MaxLength(150, { message: 'Nama jenis dampak maksimal 150 karakter' })
  name!: string;

  @IsString({ message: 'Arti / penjelasan dampak wajib diisi' })
  @MinLength(5, { message: 'Arti dampak minimal 5 karakter' })
  meaning!: string;

  @IsString({ message: 'Contoh nyata dampak wajib diisi' })
  @MinLength(5, { message: 'Contoh nyata dampak minimal 5 karakter' })
  examples!: string;

  @IsOptional()
  @IsInt({ message: 'Urutan tampil harus berupa bilangan bulat' })
  @Min(1)
  @Max(9999)
  sortOrder?: number;
}

export class UpdateBlockerImpactDto {
  @IsOptional()
  @IsString({ message: 'Nama jenis dampak harus berupa teks' })
  @MinLength(2, { message: 'Nama jenis dampak minimal 2 karakter' })
  @MaxLength(150, { message: 'Nama jenis dampak maksimal 150 karakter' })
  name?: string;

  @IsOptional()
  @IsString({ message: 'Arti dampak harus berupa teks' })
  @MinLength(5, { message: 'Arti dampak minimal 5 karakter' })
  meaning?: string;

  @IsOptional()
  @IsString({ message: 'Contoh nyata dampak harus berupa teks' })
  @MinLength(5, { message: 'Contoh nyata dampak minimal 5 karakter' })
  examples?: string;

  @IsOptional()
  @IsInt({ message: 'Urutan tampil harus berupa bilangan bulat' })
  @Min(1)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean({ message: 'Status aktif harus berupa boolean' })
  isActive?: boolean;
}

export class AssignBlockerCategoryOwnerDto {
  @IsUUID('4', { message: 'ID pengguna penanggung jawab kategori tidak valid' })
  ownerUserId!: string;

  @IsString({ message: 'Alasan penunjukan penanggung jawab kategori wajib diisi' })
  @MinLength(5, { message: 'Alasan penunjukan minimal 5 karakter' })
  assignmentReason!: string;
}
