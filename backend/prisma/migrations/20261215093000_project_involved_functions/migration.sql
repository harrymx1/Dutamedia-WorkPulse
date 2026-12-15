-- Non-destructive migration: support multiple equal involved divisions per project (Fase 1.6)
ALTER TABLE "project_authority_mappings"
  ADD COLUMN IF NOT EXISTS "involved_functions" "canonical_function_enum"[] NOT NULL DEFAULT ARRAY[]::"canonical_function_enum"[];

-- Backfill existing rows from involved_function so every existing project has at least 1 involved division
UPDATE "project_authority_mappings"
SET "involved_functions" = ARRAY["involved_function"]
WHERE cardinality("involved_functions") = 0;
