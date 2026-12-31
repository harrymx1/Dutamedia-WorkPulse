import { WorkWeight } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateWorkWeightExampleDto {
  @IsString({ message: 'Divisi contoh pekerjaan tidak valid.' })
  @IsNotEmpty({ message: 'Divisi wajib dipilih.' })
  @MaxLength(64)
  function!: string;

  @IsEnum(WorkWeight, { message: 'Ukuran bobot hanya boleh LOW, MEDIUM, HIGH, atau VERY_HIGH.' })
  @IsNotEmpty({ message: 'Ukuran bobot pekerjaan wajib dipilih.' })
  weight!: WorkWeight;

  @IsOptional()
  @IsString({ message: 'Cakupan jabatan harus berupa teks.' })
  @MaxLength(120, { message: 'Cakupan jabatan maksimal 120 karakter.' })
  roleTitleScope?: string | null;

  @IsString({ message: 'Deskripsi contoh pekerjaan harus berupa teks.' })
  @MinLength(5, { message: 'Deskripsi contoh pekerjaan minimal 5 karakter.' })
  @MaxLength(500, { message: 'Deskripsi contoh pekerjaan maksimal 500 karakter.' })
  exampleText!: string;

  @IsOptional()
  @IsString({ message: 'Catatan bukti / ukuran hasil harus berupa teks.' })
  @MaxLength(500, { message: 'Catatan bukti / ukuran hasil maksimal 500 karakter.' })
  hintNote?: string | null;

  @IsOptional()
  @IsInt({ message: 'Urutan tampil harus berupa bilangan bulat.' })
  @Min(1)
  @Max(9999)
  sortOrder?: number;
}

export class UpdateWorkWeightExampleDto {
  @IsOptional()
  @IsString({ message: 'Divisi contoh pekerjaan tidak valid.' })
  @MaxLength(64)
  function?: string;

  @IsOptional()
  @IsEnum(WorkWeight, { message: 'Ukuran bobot hanya boleh LOW, MEDIUM, HIGH, atau VERY_HIGH.' })
  weight?: WorkWeight;

  @IsOptional()
  @IsString({ message: 'Cakupan jabatan harus berupa teks.' })
  @MaxLength(120, { message: 'Cakupan jabatan maksimal 120 karakter.' })
  roleTitleScope?: string | null;

  @IsOptional()
  @IsString({ message: 'Deskripsi contoh pekerjaan harus berupa teks.' })
  @MinLength(5, { message: 'Deskripsi contoh pekerjaan minimal 5 karakter.' })
  @MaxLength(500, { message: 'Deskripsi contoh pekerjaan maksimal 500 karakter.' })
  exampleText?: string;

  @IsOptional()
  @IsString({ message: 'Catatan bukti / ukuran hasil harus berupa teks.' })
  @MaxLength(500, { message: 'Catatan bukti / ukuran hasil maksimal 500 karakter.' })
  hintNote?: string | null;

  @IsOptional()
  @IsInt({ message: 'Urutan tampil harus berupa bilangan bulat.' })
  @Min(1)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean({ message: 'Status aktif harus berupa boolean.' })
  isActive?: boolean;
}

export class SeedDivisionExamplesDto {
  @IsString({ message: 'Divisi tujuan tidak valid.' })
  @IsNotEmpty({ message: 'Divisi tujuan wajib dipilih.' })
  @MaxLength(64)
  function!: string;
}
