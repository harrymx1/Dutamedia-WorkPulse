import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CommitmentOutcome,
  ContinuationStatus,
  DailyRiskStatus,
  BlockerType,
  BlockerSeverity,
  BlockerImpact,
  AuthorityContext,
  CanonicalFunction,
} from '@prisma/client';

export class CommitmentOutcomeItemDto {
  @IsUUID('4', { message: 'ID komitmen tidak valid' })
  commitmentId!: string;

  @IsEnum(CommitmentOutcome, { message: 'Hasil komitmen tidak valid' })
  outcome!: CommitmentOutcome;

  @IsOptional()
  @IsString()
  outcomeReason?: string;

  @IsOptional()
  @IsEnum(ContinuationStatus)
  continuation?: ContinuationStatus;

  @IsOptional()
  @IsString()
  continuationReason?: string;

  @IsOptional()
  @IsArray({ message: 'Daftar berkas bukti Sesudah harus berupa array' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 berkas bukti pada tahap Sesudah' })
  @ArrayUnique({ message: 'ID berkas bukti tidak boleh duplikat' })
  @IsUUID('4', { each: true, message: 'ID berkas bukti Sesudah tidak valid' })
  afterEvidenceIds?: string[];

  @IsOptional()
  @IsArray({ message: 'Daftar tautan bukti Sesudah harus berupa array' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 tautan bukti pada tahap Sesudah' })
  @IsString({ each: true, message: 'Setiap tautan bukti harus berupa teks' })
  afterEvidenceLinks?: string[];

  @IsOptional()
  @IsBoolean({ message: 'Penanda klaim lembur harus berupa boolean' })
  isOvertimeClaim?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Catatan lembur maksimal 500 karakter' })
  overtimeNote?: string;

  @IsOptional()
  @IsBoolean({ message: 'Penanda klaim kerja tanggal merah harus berupa boolean' })
  isHolidayWorkClaim?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Catatan kerja tanggal merah maksimal 500 karakter' })
  holidayWorkNote?: string;

  @IsOptional()
  @IsString()
  hinderedByBlockerId?: string;
}

export class AdditionalWorkOutcomeItemDto {
  @IsUUID('4', { message: 'ID pekerjaan tambahan tidak valid' })
  additionalWorkId!: string;

  @IsEnum(CommitmentOutcome, { message: 'Hasil pekerjaan tambahan tidak valid' })
  outcome!: CommitmentOutcome;

  @IsOptional()
  @IsString()
  outcomeReason?: string;

  @IsOptional()
  @IsEnum(ContinuationStatus)
  continuation?: ContinuationStatus;

  @IsOptional()
  @IsString()
  continuationReason?: string;

  @IsOptional()
  @IsArray({ message: 'Daftar berkas bukti Sesudah harus berupa array' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 berkas bukti pada tahap Sesudah' })
  @ArrayUnique({ message: 'ID berkas bukti tidak boleh duplikat' })
  @IsUUID('4', { each: true, message: 'ID berkas bukti Sesudah tidak valid' })
  afterEvidenceIds?: string[];

  @IsOptional()
  @IsArray({ message: 'Daftar tautan bukti Sesudah harus berupa array' })
  @ArrayMaxSize(3, { message: 'Maksimal 3 tautan bukti pada tahap Sesudah' })
  @IsString({ each: true, message: 'Setiap tautan bukti harus berupa teks' })
  afterEvidenceLinks?: string[];

  @IsOptional()
  @IsBoolean({ message: 'Penanda klaim lembur harus berupa boolean' })
  isOvertimeClaim?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Catatan lembur maksimal 500 karakter' })
  overtimeNote?: string;

  @IsOptional()
  @IsBoolean({ message: 'Penanda klaim kerja tanggal merah harus berupa boolean' })
  isHolidayWorkClaim?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Catatan kerja tanggal merah maksimal 500 karakter' })
  holidayWorkNote?: string;

  @IsOptional()
  @IsString()
  hinderedByBlockerId?: string;
}

export class InstantBlockerDto {
  @IsString()
  type!: string;

  @IsEnum(BlockerSeverity)
  severity!: BlockerSeverity;

  @IsOptional()
  @IsString()
  impact?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsString({ each: true })
  impacts?: string[];

  @IsOptional()
  @IsEnum(CanonicalFunction)
  waitingForFunction?: CanonicalFunction;

  @IsString()
  description!: string;

  @IsEnum(AuthorityContext)
  ownerNeededType!: AuthorityContext;

  @IsUUID('4')
  assignedOwnerId!: string;

  @IsOptional()
  @IsString()
  projectCodeReference?: string;
}

export class SubmitEodOutcomeDto {
  @IsISO8601({}, { message: 'Tanggal kerja harus berformat YYYY-MM-DD' })
  workDate!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommitmentOutcomeItemDto)
  commitmentOutcomes!: CommitmentOutcomeItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdditionalWorkOutcomeItemDto)
  additionalWorkOutcomes?: AdditionalWorkOutcomeItemDto[];

  @IsEnum(DailyRiskStatus, { message: 'Status refleksi mandiri harian tidak valid' })
  finalDailyStatus!: DailyRiskStatus;

  @IsOptional()
  @IsString()
  dailyRiskExplanation?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => InstantBlockerDto)
  instantBlocker?: InstantBlockerDto;

  @IsOptional()
  @IsString()
  tomorrowPriority?: string;
}

