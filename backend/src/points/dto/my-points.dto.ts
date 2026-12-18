import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreatePointDisputeDto {
  @IsUUID('4', { message: 'ID transaksi poin tidak valid.' })
  ledgerEntryId!: string;

  @IsString({ message: 'Alasan klarifikasi wajib diisi.' })
  @MinLength(10, {
    message: 'Alasan klarifikasi wajib diisi minimal 10 karakter agar jelas bagi atasan peninjau.',
  })
  @MaxLength(2000, { message: 'Alasan klarifikasi maksimal 2000 karakter.' })
  disputeReason!: string;

  @IsOptional()
  @IsString({ message: 'Tautan bukti pendukung harus berupa teks.' })
  @MaxLength(1000, { message: 'Tautan bukti pendukung maksimal 1000 karakter.' })
  evidenceUrl?: string;
}

export class EscalatePointDisputeDto {
  @IsString({ message: 'Alasan banding lanjutan wajib diisi.' })
  @MinLength(10, {
    message: 'Alasan banding lanjutan wajib diisi minimal 10 karakter.',
  })
  @MaxLength(2000, { message: 'Alasan banding lanjutan maksimal 2000 karakter.' })
  escalationReason!: string;
}
