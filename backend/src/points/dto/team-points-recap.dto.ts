import {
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
} from 'class-validator';

export class CreateManualPointAdjustmentDto {
  @IsUUID('4', { message: 'ID karyawan target tidak valid.' })
  targetUserId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Tanggal kejadian harus berformat YYYY-MM-DD.',
  })
  workDate!: string;

  @IsEnum(['MANUAL_ADJUSTMENT', 'PROJECT_CONTRIBUTION'], {
    message:
      'Jenis penyesuaian harus MANUAL_ADJUSTMENT atau PROJECT_CONTRIBUTION.',
  })
  adjustmentType!: 'MANUAL_ADJUSTMENT' | 'PROJECT_CONTRIBUTION';

  @IsInt({ message: 'Nilai penyesuaian poin harus berupa bilangan bulat.' })
  @Min(-100, { message: 'Nilai penyesuaian minimal -100 poin.' })
  @Max(100, { message: 'Nilai penyesuaian maksimal +100 poin.' })
  pointsDelta!: number;

  @IsString({ message: 'Kategori alasan wajib dipilih.' })
  @MinLength(3, { message: 'Kategori alasan minimal 3 karakter.' })
  @MaxLength(80, { message: 'Kategori alasan maksimal 80 karakter.' })
  reasonCategory!: string;

  @IsString({ message: 'Catatan alasan penyesuaian wajib diisi.' })
  @MinLength(15, {
    message:
      'Catatan alasan penyesuaian manual wajib diisi minimal 15 karakter agar tercatat jelas di riwayat poin permanen.',
  })
  @MaxLength(2000, { message: 'Catatan alasan maksimal 2000 karakter.' })
  reasonNote!: string;

  @IsOptional()
  @IsString({ message: 'Kode proyek harus berupa teks.' })
  @MaxLength(50, { message: 'Kode proyek maksimal 50 karakter.' })
  projectCode?: string;
}

export class CloseMonthlyPointsDto {
  @Matches(/^\d{4}-\d{2}$/, {
    message: 'Bulan periode tutup buku harus berformat YYYY-MM (contoh: 2026-12).',
  })
  periodMonth!: string;
}
