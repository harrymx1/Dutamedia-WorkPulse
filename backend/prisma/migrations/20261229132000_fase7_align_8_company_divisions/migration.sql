-- Fase 7 (Siklus 7.2): Penyelarasan CanonicalFunction ke tepat 8 nilai resmi perusahaan
-- (7 Divisi Resmi CV CIPTA DUTA TEKNOLOGI + Management), mencakup seluruh 8 kolom di 7 tabel
-- termasuk kolom array involved_functions serta pembaruan JSON policies & company_holidays.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'canonical_function_enum_new') THEN
    CREATE TYPE "canonical_function_enum_new" AS ENUM (
      'Engineering',
      'Operations & Infrastructure',
      'R&D',
      'Delivery',
      'Sales',
      'Finance',
      'HRGA',
      'Management'
    );
  END IF;
END $$;

-- 1. organizational_assignments.function
ALTER TABLE "organizational_assignments"
  ALTER COLUMN "function" TYPE "canonical_function_enum_new"
  USING (
    CASE "function"::text
      WHEN 'Business Development' THEN 'Sales'
      WHEN 'Sales Enablement & Presales' THEN 'Sales'
      WHEN 'Quality' THEN 'Delivery'
      ELSE "function"::text
    END
  )::"canonical_function_enum_new";

-- 2. project_authority_mappings.involved_function
ALTER TABLE "project_authority_mappings"
  ALTER COLUMN "involved_function" TYPE "canonical_function_enum_new"
  USING (
    CASE "involved_function"::text
      WHEN 'Business Development' THEN 'Sales'
      WHEN 'Sales Enablement & Presales' THEN 'Sales'
      WHEN 'Quality' THEN 'Delivery'
      ELSE "involved_function"::text
    END
  )::"canonical_function_enum_new";

-- 3. project_authority_mappings.involved_functions (kolom ARRAY — konversi aman lewat TEXT[] agar bebas subquery dalam USING)
ALTER TABLE "project_authority_mappings"
  ALTER COLUMN "involved_functions" DROP DEFAULT;

ALTER TABLE "project_authority_mappings"
  ALTER COLUMN "involved_functions" TYPE TEXT[]
  USING ("involved_functions"::TEXT[]);

UPDATE "project_authority_mappings"
SET "involved_functions" = COALESCE(
  ARRAY(
    SELECT DISTINCT (
      CASE v
        WHEN 'Business Development' THEN 'Sales'
        WHEN 'Sales Enablement & Presales' THEN 'Sales'
        WHEN 'Quality' THEN 'Delivery'
        ELSE v
      END
    )
    FROM unnest("involved_functions") AS v
  ),
  ARRAY[]::TEXT[]
);

ALTER TABLE "project_authority_mappings"
  ALTER COLUMN "involved_functions" TYPE "canonical_function_enum_new"[]
  USING ("involved_functions"::"canonical_function_enum_new"[]);

ALTER TABLE "project_authority_mappings"
  ALTER COLUMN "involved_functions" SET DEFAULT ARRAY[]::"canonical_function_enum_new"[];

-- 4. blocker_categories.default_division (nullable)
ALTER TABLE "blocker_categories"
  ALTER COLUMN "default_division" TYPE "canonical_function_enum_new"
  USING (
    CASE
      WHEN "default_division" IS NULL THEN NULL
      WHEN "default_division"::text IN ('Business Development', 'Sales Enablement & Presales') THEN 'Sales'
      WHEN "default_division"::text = 'Quality' THEN 'Delivery'
      ELSE "default_division"::text
    END
  )::"canonical_function_enum_new";

UPDATE "blocker_categories"
SET "default_division_label" = 'Sales'
WHERE "code" = 'CLIENT' AND "default_division" = 'Sales';

-- 5. temporary_reviewer_assignments.target_function
ALTER TABLE "temporary_reviewer_assignments"
  ALTER COLUMN "target_function" TYPE "canonical_function_enum_new"
  USING (
    CASE "target_function"::text
      WHEN 'Business Development' THEN 'Sales'
      WHEN 'Sales Enablement & Presales' THEN 'Sales'
      WHEN 'Quality' THEN 'Delivery'
      ELSE "target_function"::text
    END
  )::"canonical_function_enum_new";

-- 6. blocker_tickets.waiting_for_function (nullable)
ALTER TABLE "blocker_tickets"
  ALTER COLUMN "waiting_for_function" TYPE "canonical_function_enum_new"
  USING (
    CASE
      WHEN "waiting_for_function" IS NULL THEN NULL
      WHEN "waiting_for_function"::text IN ('Business Development', 'Sales Enablement & Presales') THEN 'Sales'
      WHEN "waiting_for_function"::text = 'Quality' THEN 'Delivery'
      ELSE "waiting_for_function"::text
    END
  )::"canonical_function_enum_new";

-- 7. work_weight_examples.function
ALTER TABLE "work_weight_examples"
  ALTER COLUMN "function" TYPE "canonical_function_enum_new"
  USING (
    CASE "function"::text
      WHEN 'Business Development' THEN 'Sales'
      WHEN 'Sales Enablement & Presales' THEN 'Sales'
      WHEN 'Quality' THEN 'Delivery'
      ELSE "function"::text
    END
  )::"canonical_function_enum_new";

-- 8. ai_weight_evaluations.division
ALTER TABLE "ai_weight_evaluations"
  ALTER COLUMN "division" TYPE "canonical_function_enum_new"
  USING (
    CASE "division"::text
      WHEN 'Business Development' THEN 'Sales'
      WHEN 'Sales Enablement & Presales' THEN 'Sales'
      WHEN 'Quality' THEN 'Delivery'
      ELSE "division"::text
    END
  )::"canonical_function_enum_new";

-- Ganti tipe enum lama dengan enum baru secara bersih
DROP TYPE "canonical_function_enum";
ALTER TYPE "canonical_function_enum_new" RENAME TO "canonical_function_enum";

-- 9. Penyelarasan JSON policies: COMMITMENT_QUOTA & COMPLIANCE_THRESHOLD (divisionCommitmentLimits)
UPDATE "policies"
SET "configuration_values" = jsonb_set(
  "configuration_values",
  '{divisionCommitmentLimits}',
  (
    ("configuration_values"->'divisionCommitmentLimits')
    - 'Quality'
    - 'BusinessDevelopment'
    - 'SalesEnablementPresales'
    - 'Business Development'
    - 'Sales Enablement & Presales'
  ) || jsonb_build_object(
    'Sales',
    COALESCE(
      ("configuration_values"->'divisionCommitmentLimits'->'Sales'),
      ("configuration_values"->'divisionCommitmentLimits'->'SalesEnablementPresales'),
      ("configuration_values"->'divisionCommitmentLimits'->'BusinessDevelopment'),
      jsonb_build_object('minCommitmentsPerDay', 1, 'maxCommitmentsPerDay', 3)
    )
  ),
  true
)
WHERE "category" IN ('COMMITMENT_QUOTA', 'COMPLIANCE_THRESHOLD')
  AND "configuration_values" ? 'divisionCommitmentLimits';

-- 10. Penyelarasan JSON policies: HOLIDAY_WORK_POLICY (holidayWorkExpectations.divisions)
UPDATE "policies"
SET "configuration_values" = jsonb_set(
  "configuration_values",
  '{holidayWorkExpectations,divisions}',
  COALESCE(
    (
      SELECT jsonb_agg(DISTINCT mapped)
      FROM (
        SELECT CASE elem
          WHEN 'BusinessDevelopment' THEN 'Sales'
          WHEN 'Business Development' THEN 'Sales'
          WHEN 'SalesEnablementPresales' THEN 'Sales'
          WHEN 'Sales Enablement & Presales' THEN 'Sales'
          ELSE elem
        END AS mapped
        FROM jsonb_array_elements_text("configuration_values"->'holidayWorkExpectations'->'divisions') AS elem
        WHERE elem NOT IN ('Quality')
      ) s
    ),
    '[]'::jsonb
  ),
  true
)
WHERE "category" = 'HOLIDAY_WORK_POLICY'
  AND jsonb_typeof("configuration_values"->'holidayWorkExpectations'->'divisions') = 'array';

-- 11. Penyelarasan JSON company_holidays (expected_work_override.divisions)
UPDATE "company_holidays"
SET "expected_work_override" = jsonb_set(
  "expected_work_override",
  '{divisions}',
  COALESCE(
    (
      SELECT jsonb_agg(DISTINCT mapped)
      FROM (
        SELECT CASE elem
          WHEN 'BusinessDevelopment' THEN 'Sales'
          WHEN 'Business Development' THEN 'Sales'
          WHEN 'SalesEnablementPresales' THEN 'Sales'
          WHEN 'Sales Enablement & Presales' THEN 'Sales'
          ELSE elem
        END AS mapped
        FROM jsonb_array_elements_text("expected_work_override"->'divisions') AS elem
        WHERE elem NOT IN ('Quality')
      ) s
    ),
    '[]'::jsonb
  ),
  true
)
WHERE "expected_work_override" IS NOT NULL
  AND jsonb_typeof("expected_work_override"->'divisions') = 'array';
