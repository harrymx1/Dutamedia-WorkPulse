import {
  IsBoolean,
  IsEnum,
  IsIn,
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
import { WorkWeight } from '@prisma/client';

export type PointAdjustmentMode =
  | 'TASK_WEIGHT_OR_CLAIM_REVISION'
  | 'TASK_QUALITY_ADJUSTMENT'
  | 'PERFORMANCE_SCALE_BONUS'
  | 'PROJECT_CONTRIBUTION'
  | 'BLOCKER_IMPACT_COMPENSATION'
  | 'REVERSAL_WRONG_ENTRY';

export const POINT_ADJUSTMENT_MODES: readonly PointAdjustmentMode[] = [
  'TASK_WEIGHT_OR_CLAIM_REVISION',
  'TASK_QUALITY_ADJUSTMENT',
  'PERFORMANCE_SCALE_BONUS',
  'PROJECT_CONTRIBUTION',
  'BLOCKER_IMPACT_COMPENSATION',
  'REVERSAL_WRONG_ENTRY',
] as const;

export class CreateManualPointAdjustmentDto {
  @IsUUID('4', { message: 'ID karyawan target tidak valid.' })
  targetUserId!: string;

  @IsOptional()
  @IsIn(POINT_ADJUSTMENT_MODES as unknown as string[], {
    message: 'Jenis tujuan penyesuaian poin tidak valid.',
  })
  adjustmentMode?: PointAdjustmentMode;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Tanggal kejadian harus berformat YYYY-MM-DD.',
  })
  workDate?: string;

  @IsOptional()
  @IsEnum(['MANUAL_ADJUSTMENT', 'PROJECT_CONTRIBUTION'], {
    message:
      'Jenis penyesuaian harus MANUAL_ADJUSTMENT atau PROJECT_CONTRIBUTION.',
  })
  adjustmentType?: 'MANUAL_ADJUSTMENT' | 'PROJECT_CONTRIBUTION';

  @IsOptional()
  @IsInt({ message: 'Nilai penyesuaian poin harus berupa bilangan bulat.' })
  @Min(-100, { message: 'Nilai penyesuaian minimal -100 poin.' })
  @Max(100, { message: 'Nilai penyesuaian maksimal +100 poin.' })
  pointsDelta?: number;

  @IsOptional()
  @IsString({ message: 'Kategori alasan wajib berupa teks.' })
  @MinLength(3, { message: 'Kategori alasan minimal 3 karakter.' })
  @MaxLength(80, { message: 'Kategori alasan maksimal 80 karakter.' })
  reasonCategory?: string;

  @IsString({ message: 'Catatan alasan penyesuaian wajib diisi.' })
  @MinLength(15, {
    message:
      'Catatan alasan penyesuaian wajib diisi minimal 15 karakter agar tercatat jelas di riwayat catatan poin permanen.',
  })
  @MaxLength(2000, { message: 'Catatan alasan maksimal 2000 karakter.' })
  reasonNote!: string;

  @IsOptional()
  @IsIn(['commitments', 'additional_works', 'overtime_reports'], {
    message: 'Jenis objek tugas tidak valid.',
  })
  sourceEntityType?: 'commitments' | 'additional_works' | 'overtime_reports';

  @IsOptional()
  @IsString({ message: 'ID tugas target tidak valid.' })
  @MaxLength(100)
  sourceEntityId?: string;

  @IsOptional()
  @IsEnum(WorkWeight, { message: 'Bobot revisi tidak valid.' })
  revisedWeight?: WorkWeight;

  @IsOptional()
  @IsIn(['APPROVE', 'REJECT'], {
    message: 'Keputusan klaim waktu harus APPROVE atau REJECT.',
  })
  timeBonusDecision?: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString({ message: 'ID tiket Blocker tidak valid.' })
  @MaxLength(100)
  blockerId?: string;

  @IsOptional()
  @IsString({ message: 'ID catatan poin target tidak valid.' })
  @MaxLength(100)
  targetLedgerEntryId?: string;

  @IsOptional()
  @IsString({ message: 'Kode proyek harus berupa teks.' })
  @MaxLength(50, { message: 'Kode proyek maksimal 50 karakter.' })
  projectCode?: string;

  @IsOptional()
  @IsBoolean({ message: 'Pilihan simpan ke contoh bobot divisi harus berupa boolean.' })
  saveAsDivisionExample?: boolean;
}

export class CloseMonthlyPointsDto {
  @Matches(/^\d{4}-\d{2}$/, {
    message: 'Bulan periode tutup buku harus berformat YYYY-MM (contoh: 2026-12).',
  })
  periodMonth!: string;
}
