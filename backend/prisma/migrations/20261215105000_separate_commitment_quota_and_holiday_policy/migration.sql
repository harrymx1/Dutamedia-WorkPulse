-- Non-destructive migration: add dedicated PolicyCategory enum values for
-- Holiday Work Policy (HOLIDAY_WORK_POLICY) and Per-Division Commitment Quota (COMMITMENT_QUOTA)
ALTER TYPE "policy_category_enum" ADD VALUE IF NOT EXISTS 'HOLIDAY_WORK_POLICY';
ALTER TYPE "policy_category_enum" ADD VALUE IF NOT EXISTS 'COMMITMENT_QUOTA';
