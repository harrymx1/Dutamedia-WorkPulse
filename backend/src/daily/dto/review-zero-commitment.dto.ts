import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const ZERO_COMMITMENT_REVIEW_DECISIONS = [
  'APPROVE',
  'REJECT_AND_REOPEN',
  'REJECT_AS_VIOLATION',
] as const;

export type ZeroCommitmentReviewDecision =
  (typeof ZERO_COMMITMENT_REVIEW_DECISIONS)[number];

export class ReviewZeroCommitmentDto {
  @IsIn(ZERO_COMMITMENT_REVIEW_DECISIONS, {
    message:
      'Keputusan pemeriksaan harus salah satu dari: APPROVE, REJECT_AND_REOPEN, atau REJECT_AS_VIOLATION.',
  })
  decision!: ZeroCommitmentReviewDecision;

  @IsOptional()
  @IsString({ message: 'Catatan pemeriksaan harus berupa teks.' })
  @MaxLength(500, { message: 'Catatan pemeriksaan maksimal 500 karakter.' })
  note?: string;
}
