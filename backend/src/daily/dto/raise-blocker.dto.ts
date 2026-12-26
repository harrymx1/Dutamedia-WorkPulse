import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  BlockerSeverity,
  AuthorityContext,
  CanonicalFunction,
  SlaClockMode,
} from '@prisma/client';
import { AddBlockerDependencyDto } from './blocker-dependency-pause.dto';

const TAXONOMY_CODE_REGEX = /^[A-Za-z0-9_]{2,64}$/;

export class RaiseBlockerDto {
  @IsString({ message: 'Jenis kendala wajib dipilih' })
  @Matches(TAXONOMY_CODE_REGEX, { message: 'Jenis kendala tidak valid' })
  type!: string;

  @IsEnum(BlockerSeverity, { message: 'Tingkat keparahan kendala tidak valid' })
  severity!: BlockerSeverity;

  @IsOptional()
  @IsString({ message: 'Dampak kendala tidak valid' })
  @Matches(TAXONOMY_CODE_REGEX, { message: 'Dampak kendala tidak valid' })
  impact?: string;

  @IsOptional()
  @IsArray({ message: 'Daftar dampak kendala harus berupa array' })
  @ArrayMinSize(1, { message: 'Pilih minimal 1 dampak kendala' })
  @ArrayMaxSize(3, { message: 'Pilih maksimal 3 dampak kendala' })
  @ArrayUnique({ message: 'Pilihan dampak kendala tidak boleh duplikat' })
  @IsString({ each: true, message: 'Pilihan dampak kendala tidak valid' })
  @Matches(TAXONOMY_CODE_REGEX, { each: true, message: 'Pilihan dampak kendala tidak valid' })
  impacts?: string[];

  @IsOptional()
  @IsEnum(CanonicalFunction, { message: 'Divisi yang ditunggu tidak valid' })
  waitingForFunction?: CanonicalFunction;

  @IsString({ message: 'Deskripsi kendala wajib diisi' })
  @MinLength(10, { message: 'Deskripsi kendala minimal 10 karakter' })
  description!: string;

  @IsEnum(AuthorityContext, { message: 'Konteks kewenangan pemilik tidak valid' })
  ownerNeededType!: AuthorityContext;

  @IsOptional()
  @IsUUID('4', { message: 'ID pemilik eskalasi tidak valid' })
  assignedOwnerId?: string;

  @IsOptional()
  @IsString()
  projectCodeReference?: string;

  @IsOptional()
  @IsUUID('4')
  linkedCommitmentId?: string;

  @IsOptional()
  @IsArray({ message: 'Daftar keterkaitan awal harus berupa array' })
  @ArrayMaxSize(5, { message: 'Maksimal 5 keterkaitan awal saat melapor kendala' })
  @ValidateNested({ each: true })
  @Type(() => AddBlockerDependencyDto)
  initialDependencies?: AddBlockerDependencyDto[];

  @IsOptional()
  @IsEnum(SlaClockMode, { message: 'Mode waktu SLA tidak valid' })
  slaClockMode?: SlaClockMode;

  @IsOptional()
  @IsArray({ message: 'Daftar rekan yang diundang harus berupa array' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 rekan yang dapat diundang membantu pada satu tiket.' })
  @ArrayUnique({ message: 'Daftar rekan yang diundang tidak boleh duplikat.' })
  @IsUUID('4', { each: true, message: 'ID rekan yang diundang tidak valid.' })
  invitedHelperUserIds?: string[];
}

export class AcknowledgeBlockerDto {
  @IsOptional()
  @IsString()
  acknowledgementNote?: string;
}

export class ResolveBlockerDto {
  @IsString({ message: 'Catatan resolusi wajib diisi' })
  @MinLength(10, { message: 'Catatan resolusi minimal 10 karakter' })
  resolutionNote!: string;
}

export class AcceptRiskBlockerDto {
  @IsString({ message: 'Justifikasi penerimaan risiko wajib diisi' })
  @MinLength(10, { message: 'Justifikasi penerimaan risiko minimal 10 karakter' })
  riskAcceptanceJustification!: string;

  @IsString({ message: 'Rencana mitigasi risiko wajib diisi' })
  @MinLength(10, { message: 'Rencana mitigasi risiko minimal 10 karakter' })
  riskMitigationPlan!: string;
}

export class ReopenBlockerDto {
  @IsString({ message: 'Alasan pembukaan kembali wajib diisi' })
  @MinLength(10, { message: 'Alasan pembukaan kembali minimal 10 karakter' })
  reopenReason!: string;
}

export type SupportContributionDecision =
  | 'RESOLVE_AND_CLOSE'
  | 'ACCEPT_AS_SUPPORT'
  | 'REJECT_SUPPORT';

export class RespondSupportContributionDto {
  @IsIn(['RESOLVE_AND_CLOSE', 'ACCEPT_AS_SUPPORT', 'REJECT_SUPPORT'], {
    message: 'Keputusan respons bantuan harus RESOLVE_AND_CLOSE, ACCEPT_AS_SUPPORT, atau REJECT_SUPPORT',
  })
  decision!: SupportContributionDecision;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateBlockerDto {
  @IsString({ message: 'Jenis kendala wajib dipilih' })
  @Matches(TAXONOMY_CODE_REGEX, { message: 'Jenis kendala tidak valid' })
  type!: string;

  @IsEnum(BlockerSeverity, { message: 'Tingkat keparahan kendala tidak valid' })
  severity!: BlockerSeverity;

  @IsOptional()
  @IsString({ message: 'Dampak kendala tidak valid' })
  @Matches(TAXONOMY_CODE_REGEX, { message: 'Dampak kendala tidak valid' })
  impact?: string;

  @IsOptional()
  @IsArray({ message: 'Daftar dampak kendala harus berupa array' })
  @ArrayMinSize(1, { message: 'Pilih minimal 1 dampak kendala' })
  @ArrayMaxSize(3, { message: 'Pilih maksimal 3 dampak kendala' })
  @ArrayUnique({ message: 'Pilihan dampak kendala tidak boleh duplikat' })
  @IsString({ each: true, message: 'Pilihan dampak kendala tidak valid' })
  @Matches(TAXONOMY_CODE_REGEX, { each: true, message: 'Pilihan dampak kendala tidak valid' })
  impacts?: string[];

  @IsOptional()
  @IsEnum(CanonicalFunction, { message: 'Divisi yang ditunggu tidak valid' })
  waitingForFunction?: CanonicalFunction;

  @IsString({ message: 'Deskripsi kendala wajib diisi' })
  @MinLength(10, { message: 'Deskripsi kendala minimal 10 karakter' })
  description!: string;

  @IsOptional()
  @IsEnum(SlaClockMode, { message: 'Mode waktu SLA tidak valid' })
  slaClockMode?: SlaClockMode;

  @IsOptional()
  @IsString({ message: 'ID komitmen tertaut tidak valid' })
  linkedCommitmentId?: string | null;

  @IsOptional()
  @IsEnum(AuthorityContext, { message: 'Jalur kewenangan tidak valid' })
  ownerNeededType?: AuthorityContext;

  @IsOptional()
  @IsString({ message: 'Kode proyek harus berupa teks' })
  projectCodeReference?: string | null;

  @IsOptional()
  @IsString({ message: 'ID penanggung jawab awal tidak valid' })
  assignedOwnerId?: string | null;

  @IsOptional()
  @IsArray({ message: 'Daftar rekan yang diundang harus berupa array' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 rekan yang dapat diundang membantu pada satu tiket.' })
  @ArrayUnique({ message: 'Daftar rekan yang diundang tidak boleh duplikat.' })
  @IsUUID('4', { each: true, message: 'ID rekan yang diundang tidak valid.' })
  invitedHelperUserIds?: string[];
}

export class UpdateBlockerSlaModeDto {
  @IsEnum(SlaClockMode, { message: 'Mode waktu SLA wajib BUSINESS_HOURS atau EMERGENCY_24_7' })
  slaClockMode!: SlaClockMode;

  @IsString({ message: 'Alasan perubahan mode waktu wajib diisi' })
  @MinLength(10, { message: 'Alasan perubahan mode waktu minimal 10 karakter' })
  reason!: string;
}

export type BlockerDeleteReasonCategory =
  | 'WRONG_INPUT_OR_DUPLICATE'
  | 'SELF_RESOLVED'
  | 'NO_LONGER_RELEVANT'
  | 'OTHER';

export class DeleteBlockerDto {
  @IsIn(
    [
      'WRONG_INPUT_OR_DUPLICATE',
      'SELF_RESOLVED',
      'NO_LONGER_RELEVANT',
      'OTHER',
    ],
    {
      message: 'Kategori alasan penghapusan tidak valid',
    },
  )
  reasonCategory!: BlockerDeleteReasonCategory;

  @IsOptional()
  @IsString({ message: 'Detail alasan penghapusan harus berupa teks' })
  reason?: string;
}

export class RequestPicTransferDto {
  @IsUUID('4', { message: 'ID calon PIC baru tidak valid.' })
  targetUserId!: string;

  @IsString({ message: 'Alasan pengalihan PIC wajib diisi.' })
  @MinLength(10, { message: 'Alasan pengalihan PIC wajib diisi minimal 10 karakter.' })
  @MaxLength(1000, { message: 'Alasan pengalihan PIC maksimal 1000 karakter.' })
  reason!: string;
}

export class RespondPicTransferDto {
  @IsIn(['ACCEPT', 'REJECT'], {
    message: 'Keputusan pengalihan PIC harus ACCEPT atau REJECT.',
  })
  decision!: 'ACCEPT' | 'REJECT';

  @IsOptional()
  @IsString({ message: 'Catatan keputusan pengalihan PIC harus berupa teks.' })
  @MaxLength(1000, { message: 'Catatan keputusan maksimal 1000 karakter.' })
  note?: string;
}

export class InviteBlockerHelpersDto {
  @IsArray({ message: 'Daftar rekan yang diundang wajib berupa array.' })
  @ArrayMinSize(1, { message: 'Pilih minimal 1 rekan yang ingin diundang membantu.' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 rekan yang dapat diundang membantu pada satu tiket.' })
  @ArrayUnique({ message: 'Daftar rekan yang diundang tidak boleh duplikat.' })
  @IsUUID('4', { each: true, message: 'ID rekan yang diundang tidak valid.' })
  helperUserIds!: string[];

  @IsOptional()
  @IsString({ message: 'Catatan permintaan bantuan harus berupa teks.' })
  @MaxLength(500, { message: 'Catatan permintaan bantuan maksimal 500 karakter.' })
  note?: string;
}

