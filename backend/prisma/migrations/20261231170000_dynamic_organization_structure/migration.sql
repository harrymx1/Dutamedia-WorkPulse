-- Migrasi ke-28: Struktur Organisasi Dinamis 3 Lapis (organization_divisions, organization_positions, organizational_assignments.position_id)
-- dan konversi non-destruktif 8 kolom enum canonical_function_enum pada 7 tabel menjadi VARCHAR(64) / VARCHAR(64)[]
-- dengan pemetaan wajib nilai @map PostgreSQL ('Operations & Infrastructure' -> 'OperationsInfrastructure' dan 'R&D' -> 'RnD').
-- Catatan: organization_positions dibuat kosong pada migrasi skema (data posisi resmi perusahaan diisi oleh seed-production-company.ts).

-- 1. Buat tabel master Divisi (organization_divisions)
CREATE TABLE IF NOT EXISTS "organization_divisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "short_code" VARCHAR(20),
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 100,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_system_protected" BOOLEAN NOT NULL DEFAULT false,
    "created_by_user_id" UUID,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_divisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_divisions_code_key" ON "organization_divisions"("code");
CREATE INDEX IF NOT EXISTS "idx_org_divisions_active_sort" ON "organization_divisions"("is_active", "sort_order");

-- Isi 8 divisi bawaan secara idempoten (aman untuk server kosong maupun server berisi data lama)
INSERT INTO "organization_divisions" ("code", "name", "short_code", "description", "sort_order", "is_active", "is_system_protected")
VALUES
    ('Delivery', 'Delivery', 'DLV', 'Pengelolaan proyek, produk, dan koordinasi serah terima ke klien.', 10, true, false),
    ('Engineering', 'Engineering', 'ENG', 'Pengembangan perangkat lunak, aplikasi web, mobile, dan pengujian teknis.', 20, true, false),
    ('OperationsInfrastructure', 'Operations & Infrastructure', 'OPS', 'Server, jaringan, dukungan teknis harian, dan keandalan infrastruktur IT.', 30, true, false),
    ('RnD', 'R&D & Technical Advisory', 'R&D', 'Riset teknologi, arsitektur sistem, dan penasihat teknis lintas proyek.', 40, true, false),
    ('Sales', 'Sales', 'SLS', 'Pengembangan bisnis, kemitraan klien, penawaran, dan pemasaran.', 50, true, false),
    ('Finance', 'Finance', 'FIN', 'Keuangan, penagihan, pembayaran operasional, dan pembukuan perusahaan.', 60, true, false),
    ('HRGA', 'HR & GA', 'HRGA', 'Sumber daya manusia, kepatuhan legal, fasilitas kantor, dan urusan umum.', 70, true, false),
    ('Management', 'Management', 'MGT', 'Direksi, pimpinan eksekutif, dan administrasi inti sistem perusahaan.', 80, true, true)
ON CONFLICT ("code") DO NOTHING;

-- 2. Buat tabel Posisi & Bagan Struktur (organization_positions — kosong pada migrasi skema)
CREATE TABLE IF NOT EXISTS "organization_positions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "division_code" VARCHAR(64) NOT NULL,
    "default_role" "canonical_role_enum" NOT NULL DEFAULT 'EMPLOYEE',
    "parent_position_id" UUID,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 100,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_user_id" UUID,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_positions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_positions_code_key" ON "organization_positions"("code");
CREATE INDEX IF NOT EXISTS "idx_org_positions_div_active_sort" ON "organization_positions"("division_code", "is_active", "sort_order");
CREATE INDEX IF NOT EXISTS "idx_org_positions_parent" ON "organization_positions"("parent_position_id");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'organization_positions_parent_position_id_fkey'
    ) THEN
        ALTER TABLE "organization_positions"
            ADD CONSTRAINT "organization_positions_parent_position_id_fkey"
            FOREIGN KEY ("parent_position_id") REFERENCES "organization_positions"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- 3. Tambahkan kolom opsional position_id pada organizational_assignments
ALTER TABLE "organizational_assignments"
    ADD COLUMN IF NOT EXISTS "position_id" UUID;

CREATE INDEX IF NOT EXISTS "idx_org_asg_position_id" ON "organizational_assignments"("position_id");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'organizational_assignments_position_id_fkey'
    ) THEN
        ALTER TABLE "organizational_assignments"
            ADD CONSTRAINT "organizational_assignments_position_id_fkey"
            FOREIGN KEY ("position_id") REFERENCES "organization_positions"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- 4. Konversi 8 kolom pada 7 tabel dari canonical_function_enum menjadi VARCHAR(64) / VARCHAR(64)[]
--    dengan pemetaan nilai @map PostgreSQL agar 100% cocok dengan organization_divisions.code

-- 4.1 organizational_assignments.function
ALTER TABLE "organizational_assignments"
    ALTER COLUMN "function" TYPE VARCHAR(64)
    USING (
        CASE "function"::text
            WHEN 'Operations & Infrastructure' THEN 'OperationsInfrastructure'
            WHEN 'R&D' THEN 'RnD'
            ELSE "function"::text
        END
    );

-- 4.2 project_authority_mappings.involved_function
ALTER TABLE "project_authority_mappings"
    ALTER COLUMN "involved_function" TYPE VARCHAR(64)
    USING (
        CASE "involved_function"::text
            WHEN 'Operations & Infrastructure' THEN 'OperationsInfrastructure'
            WHEN 'R&D' THEN 'RnD'
            ELSE "involved_function"::text
        END
    );

-- 4.3 project_authority_mappings.involved_functions (kolom array)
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
                WHEN 'Operations & Infrastructure' THEN 'OperationsInfrastructure'
                WHEN 'R&D' THEN 'RnD'
                ELSE v
            END
        )
        FROM unnest("involved_functions") AS v
    ),
    ARRAY[]::TEXT[]
);

ALTER TABLE "project_authority_mappings"
    ALTER COLUMN "involved_functions" TYPE VARCHAR(64)[]
    USING ("involved_functions"::VARCHAR(64)[]);

ALTER TABLE "project_authority_mappings"
    ALTER COLUMN "involved_functions" SET DEFAULT ARRAY[]::VARCHAR(64)[];

-- 4.4 blocker_categories.default_division (nullable)
ALTER TABLE "blocker_categories"
    ALTER COLUMN "default_division" TYPE VARCHAR(64)
    USING (
        CASE
            WHEN "default_division" IS NULL THEN NULL
            WHEN "default_division"::text = 'Operations & Infrastructure' THEN 'OperationsInfrastructure'
            WHEN "default_division"::text = 'R&D' THEN 'RnD'
            ELSE "default_division"::text
        END
    );

-- 4.5 temporary_reviewer_assignments.target_function
ALTER TABLE "temporary_reviewer_assignments"
    ALTER COLUMN "target_function" TYPE VARCHAR(64)
    USING (
        CASE "target_function"::text
            WHEN 'Operations & Infrastructure' THEN 'OperationsInfrastructure'
            WHEN 'R&D' THEN 'RnD'
            ELSE "target_function"::text
        END
    );

-- 4.6 blocker_tickets.waiting_for_function (nullable)
ALTER TABLE "blocker_tickets"
    ALTER COLUMN "waiting_for_function" TYPE VARCHAR(64)
    USING (
        CASE
            WHEN "waiting_for_function" IS NULL THEN NULL
            WHEN "waiting_for_function"::text = 'Operations & Infrastructure' THEN 'OperationsInfrastructure'
            WHEN "waiting_for_function"::text = 'R&D' THEN 'RnD'
            ELSE "waiting_for_function"::text
        END
    );

-- 4.7 work_weight_examples.function
ALTER TABLE "work_weight_examples"
    ALTER COLUMN "function" TYPE VARCHAR(64)
    USING (
        CASE "function"::text
            WHEN 'Operations & Infrastructure' THEN 'OperationsInfrastructure'
            WHEN 'R&D' THEN 'RnD'
            ELSE "function"::text
        END
    );

-- 4.8 ai_weight_evaluations.division
ALTER TABLE "ai_weight_evaluations"
    ALTER COLUMN "division" TYPE VARCHAR(64)
    USING (
        CASE "division"::text
            WHEN 'Operations & Infrastructure' THEN 'OperationsInfrastructure'
            WHEN 'R&D' THEN 'RnD'
            ELSE "division"::text
        END
    );

-- 5. Hapus enum lama yang sudah tidak digunakan
DROP TYPE IF EXISTS "canonical_function_enum";
