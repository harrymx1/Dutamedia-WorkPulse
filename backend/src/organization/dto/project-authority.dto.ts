import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateProjectAuthorityDto {
  @IsOptional()
  @MaxLength(50, { message: 'Kode proyek maksimal 50 karakter' })
  projectCode?: string;

  @IsNotEmpty({ message: 'Nama proyek wajib diisi' })
  @MaxLength(150, { message: 'Nama proyek maksimal 150 karakter' })
  projectName!: string;

  @IsUUID('4', { message: 'ID Project Manager harus berupa format UUID yang valid' })
  @IsNotEmpty({ message: 'Project Manager wajib dipilih' })
  projectManagerId!: string;

  @IsUUID('4', { message: 'ID Pengarah Proyek harus berupa format UUID yang valid' })
  @IsNotEmpty({ message: 'Pengarah Proyek wajib dipilih' })
  escalationReviewerId!: string;

  @IsOptional()
  @IsArray({ message: 'Divisi terlibat harus berupa daftar' })
  @ArrayMinSize(1, { message: 'Minimal 1 divisi terlibat wajib dipilih' })
  @IsString({ each: true, message: 'Divisi terlibat tidak valid' })
  involvedFunctions?: string[];

  @IsOptional()
  @IsString({ message: 'Divisi terlibat tidak valid' })
  @MaxLength(64, { message: 'Kode divisi maksimal 64 karakter' })
  involvedFunction?: string;

  @IsDateString({}, { message: 'Format tanggal efektif harus YYYY-MM-DD' })
  @IsNotEmpty({ message: 'Tanggal efektif penugasan wajib diisi' })
  effectiveDate!: string;

  @IsOptional()
  @MaxLength(500, { message: 'Catatan penunjukan maksimal 500 karakter' })
  assignmentReason?: string;
}

export class UpdateProjectAuthorityDto {
  @IsOptional()
  @IsNotEmpty({ message: 'Nama proyek tidak boleh kosong' })
  @MaxLength(150, { message: 'Nama proyek maksimal 150 karakter' })
  projectName?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID Project Manager harus berupa format UUID yang valid' })
  projectManagerId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID Pengarah Proyek harus berupa format UUID yang valid' })
  escalationReviewerId?: string;

  @IsOptional()
  @IsArray({ message: 'Divisi terlibat harus berupa daftar' })
  @ArrayMinSize(1, { message: 'Minimal 1 divisi terlibat wajib dipilih' })
  @IsString({ each: true, message: 'Divisi terlibat tidak valid' })
  involvedFunctions?: string[];

  @IsOptional()
  @IsString({ message: 'Divisi terlibat tidak valid' })
  @MaxLength(64, { message: 'Kode divisi maksimal 64 karakter' })
  involvedFunction?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Format tanggal efektif harus YYYY-MM-DD' })
  effectiveDate?: string;

  @IsOptional()
  @MaxLength(500, { message: 'Catatan perubahan maksimal 500 karakter' })
  assignmentReason?: string;
}
