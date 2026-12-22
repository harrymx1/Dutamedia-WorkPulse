import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { WorkWeight } from '@prisma/client';

export class TaskPointDecisionDto {
  @IsOptional()
  @IsEnum(['APPROVE', 'REVISE'], {
    message: 'Keputusan bobot harus APPROVE atau REVISE.',
  })
  weightDecision?: 'APPROVE' | 'REVISE';

  @IsOptional()
  @IsEnum(WorkWeight, {
    message: 'Bobot revisi harus LOW, MEDIUM, HIGH, atau VERY_HIGH.',
  })
  revisedWeight?: WorkWeight;

  @IsOptional()
  @IsString({ message: 'Catatan pemeriksaan bobot harus berupa teks.' })
  weightReviewNote?: string;

  @IsOptional()
  @IsBoolean({ message: 'Penanda simpan ke contoh divisi harus berupa boolean.' })
  saveAsDivisionExample?: boolean;

  @IsOptional()
  @IsEnum(['APPROVE', 'REJECT'], {
    message: 'Keputusan klaim waktu harus APPROVE atau REJECT.',
  })
  timeBonusDecision?: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString({ message: 'Catatan pemeriksaan klaim waktu harus berupa teks.' })
  timeBonusReviewNote?: string;

  @IsOptional()
  @IsEnum(['DOWNGRADE_TO_NORMAL'], {
    message: 'Keputusan prioritas harus DOWNGRADE_TO_NORMAL.',
  })
  priorityDecision?: 'DOWNGRADE_TO_NORMAL';
}

export class ResolveIntegrityAlertDto {
  @IsEnum(
    [
      'DISMISS_REASONABLE',
      'PENALTY_HIDDEN_RISK_25',
      'PROPOSE_HIDDEN_RISK_50',
      'PENALTY_INTEGRITY_20',
    ],
    {
      message:
        'Aksi penanganan peringatan harus DISMISS_REASONABLE, PENALTY_HIDDEN_RISK_25, PROPOSE_HIDDEN_RISK_50, atau PENALTY_INTEGRITY_20.',
    },
  )
  action!:
    | 'DISMISS_REASONABLE'
    | 'PENALTY_HIDDEN_RISK_25'
    | 'PROPOSE_HIDDEN_RISK_50'
    | 'PENALTY_INTEGRITY_20';

  @IsString({ message: 'Catatan alasan keputusan wajib diisi.' })
  @MinLength(10, {
    message: 'Catatan alasan keputusan minimal 10 karakter agar tercatat jelas di riwayat audit.',
  })
  reviewNote!: string;
}

export class DirectorAlertDecisionDto {
  @IsEnum(['APPROVE_50', 'DOWNGRADE_TO_25', 'REJECT_DISMISS'], {
    message:
      'Keputusan Direktur harus APPROVE_50, DOWNGRADE_TO_25, atau REJECT_DISMISS.',
  })
  decision!: 'APPROVE_50' | 'DOWNGRADE_TO_25' | 'REJECT_DISMISS';

  @IsString({ message: 'Catatan keputusan Direktur wajib diisi.' })
  @MinLength(10, {
    message: 'Catatan keputusan Direktur minimal 10 karakter.',
  })
  directorNote!: string;
}

export class ResolvePointDisputeDto {
  @IsEnum(['ACCEPT', 'REJECT'], {
    message: 'Keputusan klarifikasi/banding harus ACCEPT atau REJECT.',
  })
  decision!: 'ACCEPT' | 'REJECT';

  @IsString({ message: 'Catatan hasil pemeriksaan klarifikasi wajib diisi.' })
  @MinLength(10, {
    message: 'Catatan hasil pemeriksaan klarifikasi minimal 10 karakter.',
  })
  reviewerNote!: string;

  @IsOptional()
  @IsInt({ message: 'Nilai penyesuaian poin harus berupa bilangan bulat.' })
  @Min(-50)
  @Max(50)
  adjustmentPoints?: number;
}
