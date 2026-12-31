# Rencana & Persiapan Matang — Struktur Organisasi Dinamis 3 Lapis (`Daftar Divisi`, `Bagan & Posisi`, & `Penugasan Karyawan`)

**Proyek:** Dutamedia WorkPulse — **CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)**  
**Tanggal Penyusunan & Audit:** Kamis, 31 Desember 2026  
**Status Dokumen:** **FINAL — SIAP EKSEKUSI (LULUS LANGKAH 1–4 & 10 TEMUAN AUDIT INDEPENDEN SUDAH DIPERBAIKI)**  
**Titik Berangkat Kode:** Commit **`7e8b506`** *(pasca-penyesuaian UI/UX Tahap 5 `T5-01` s.d. `T5-15`; 27 migrasi & 39 tabel)*  
**Dokumen Acuan Terkait:**
- `Dokumen-Rencana-Final-Launch/Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md`
- `Dokumen-Rencana-Final-Launch/Rencana-dan-Persiapan-Matang-Fase-7-Data-Asli-Dokumentasi-dan-Pra-Launch.md`
- `backend/prisma/schema.prisma` *(pola tabel dinamis teruji `BlockerCategory` & `BlockerImpactConfig`)*

---

## 1. Tujuan, Latar Belakang, & Arsitektur Terpadu 3 Lapis

### A. Latar Belakang Permintaan Atasan
Dari pengujian langsung atasan di server perusahaan (`https://workpulse.dutamedia.com`), ditemukan **2 kebutuhan mendasar** agar WorkPulse benar-benar dapat menyesuaikan diri dalam jangka panjang tanpa mengubah kode program:
1. **Kelola Divisi Dinamis (`Tambah`, `Ubah`, `Nonaktifkan / Aktifkan`, `Hapus`):** mengganti daftar 8 divisi kaku (`enum CanonicalFunction` & array tetap di frontend) menjadi data dinamis yang dapat dikelola langsung dari layar oleh Admin Sistem, HRGA, dan Direktur.
2. **Menyusun Struktur Organisasi Tanpa Wajib Ada Karyawan Terlebih Dahulu:** memisahkan kerangka posisi/jabatan dari penugasan orang nyata agar perusahaan dapat membangun bagan organisasi lengkap sebelum karyawan didaftarkan, melihat posisi kosong *(seperti `Head of Delivery` atau posisi setelah karyawan resign)*, serta mengisi otomatis data jabatan saat karyawan baru diundang atau ditugaskan.

### B. Arsitektur 3 Lapis yang Saling Terhubung *(Tanpa Ketergantungan Melingkar)*
1. **Lapis 1 — `Daftar Divisi` (`organization_divisions`):** daftar datar unit/divisi perusahaan (tanpa `Divisi Induk` agar tidak membingungkan HRGA antara hierarki divisi dan hierarki posisi — seluruh alur atasan–bawahan dipusatkan di Lapis 2).
2. **Lapis 2 — `Bagan & Posisi` (`organization_positions`):** susunan posisi/jabatan resmi per divisi lengkap dengan `Posisi Atasan Induk`-nya. Dapat dibangun utuh saat `0` karyawan, mendukung lebih dari 1 pengisi per posisi tanpa batas angka kaku, dan memperlihatkan pengisi aktif maupun yang belum aktivasi (`ACTIVE` & `INVITED`).
3. **Lapis 3 — `Penugasan Karyawan` (`organizational_assignments` + kolom opsional `positionId`):** penempatan orang nyata ke struktur. Memilih Posisi bersifat **opsional** — bila dipilih (baik di `Atur Penugasan Baru` maupun di `Undang Pengguna Baru`), `Divisi`, `Nama Jabatan`, `Peran`, dan saran `Atasan Langsung` langsung terisi otomatis dari 1 layanan backend yang sama.

### C. Diagram Ketergantungan Layanan Backend *(100% Satu Arah / Nol Ketergantungan Melingkar)*
`OrganizationModule` (`backend/src/organization/organization.module.ts`) sudah berstatus `@Global()`. Arah ketergantungan layanan di dalamnya dikunci ketat satu arah:
- `DivisionService` → hanya bergantung pada `PrismaService` *(dan menyegarkan penyimpanan memori label divisi)*
- `OrganizationService` → bergantung pada `PrismaService` + `DivisionService`
- `TemporaryReviewerService` → bergantung pada `PrismaService` + `DivisionService`
- `PositionService` → bergantung pada `PrismaService` + `DivisionService` *(membaca `organizational_assignments` dan `temporary_reviewer_assignments` langsung via `PrismaService` sehingga tidak saling injeksi dengan `OrganizationService`)*
- `AdminUsersService`, `PolicyService`, `AiConfigService`, `BlockerTaxonomyService`, `WorkWeightExamplesService`, `ProjectAuthorityService`, `BlockerService` → memanggil `DivisionService` / `OrganizationService` dari `@Global() OrganizationModule`.

---

## 2. Rancangan Skema Database & Migrasi Non-Destruktif ke-28 (41 Model Tabel)

### A. Tabel Baru #1: `OrganizationDivision` (`organization_divisions`)
*(Perbaikan Audit #6 & #7: tanpa kolom `parentDivisionId` dan tanpa relasi pemblokir FK pada `createdByUserId` / `updatedByUserId`, selaras dengan pola teruji `BlockerCategory` di `schema.prisma`.)*

```prisma
model OrganizationDivision {
  id                String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  code              String    @unique @db.VarChar(64)
  name              String    @db.VarChar(120)
  shortCode         String?   @map("short_code") @db.VarChar(20)
  description       String?   @db.Text
  sortOrder         Int       @default(100) @map("sort_order")
  isActive          Boolean   @default(true) @map("is_active")
  isSystemProtected Boolean   @default(false) @map("is_system_protected")
  createdByUserId   String?   @map("created_by_user_id") @db.Uuid
  updatedByUserId   String?   @map("updated_by_user_id") @db.Uuid
  createdAt         DateTime  @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt         DateTime  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz()

  @@index([isActive, sortOrder], map: "idx_org_divisions_active_sort")
  @@map("organization_divisions")
}
```

### B. Tabel Baru #2: `OrganizationPosition` (`organization_positions`)
*(Keunikan `title` divalidasi secara case-insensitive per divisi `(divisionCode, LOWER(title))` agar dua divisi berbeda boleh memiliki nama jabatan sama seperti `Admin Staff`, sedangkan `code` unik secara global.)*

```prisma
model OrganizationPosition {
  id               String        @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  code             String        @unique @db.VarChar(64)
  title            String        @db.VarChar(150)
  divisionCode     String        @map("division_code") @db.VarChar(64)
  defaultRole      CanonicalRole @default(EMPLOYEE) @map("default_role")
  parentPositionId String?       @map("parent_position_id") @db.Uuid
  description      String?       @db.Text
  sortOrder        Int           @default(100) @map("sort_order")
  isActive         Boolean       @default(true) @map("is_active")
  createdByUserId  String?       @map("created_by_user_id") @db.Uuid
  updatedByUserId  String?       @map("updated_by_user_id") @db.Uuid
  createdAt        DateTime      @default(now()) @map("created_at") @db.Timestamptz()
  updatedAt        DateTime      @default(now()) @updatedAt @map("updated_at") @db.Timestamptz()

  parentPosition OrganizationPosition?      @relation("PositionHierarchy", fields: [parentPositionId], references: [id], onDelete: Restrict)
  childPositions OrganizationPosition[]     @relation("PositionHierarchy")
  assignments    OrganizationalAssignment[] @relation("PositionAssignments")

  @@index([divisionCode, isActive, sortOrder], map: "idx_org_positions_div_active_sort")
  @@index([parentPositionId], map: "idx_org_positions_parent")
  @@map("organization_positions")
}
```

### C. Pembaruan `OrganizationalAssignment` & Ruang Lingkup Tegas Migrasi SQL ke-28
*(Perbaikan Audit #10: Migrasi SQL ke-28 TIDAK menyisipkan jabatan khusus perusahaan secara paksa agar server kosong maupun server berisi data sama-sama bersih; 28 posisi resmi CV CIPTA DUTA TEKNOLOGI diisi oleh skrip `seed-production-company.ts`.)*

1. **Tambahkan kolom opsional `position_id`** pada `organizational_assignments`:
   - `positionId String? @map("position_id") @db.Uuid` + relasi `onDelete: SetNull` + indeks `idx_org_asg_position_id`.
   - Seluruh kolom lama (`jobTitle`, `role`, `function`, `employmentStatus`, `pointTargetTier`, `directManagerId`, `effectiveDate`, `endDate`) **tetap dipertahankan 100%**.
2. **Buat tabel `organization_divisions` + isi 8 divisi bawaan (`ON CONFLICT (code) DO NOTHING`):**
   - `10: Delivery (DLV)`, `20: Engineering (ENG)`, `30: OperationsInfrastructure ("Operations & Infrastructure", OPS)`, `40: RnD ("R&D & Technical Advisory", R&D)`, `50: Sales (SLS)`, `60: Finance (FIN)`, `70: HRGA ("HR & GA", HRGA)`, `80: Management (MGT, isSystemProtected = true)`.
3. **Buat tabel `organization_positions` dalam keadaan kosong** + indeks `idx_org_positions_div_active_sort` & `idx_org_positions_parent`.
4. **Konversi non-destruktif 8 kolom pada 7 tabel** dari `"canonical_function_enum"` menjadi `VARCHAR(64)` / `VARCHAR(64)[]` **dengan pemetaan wajib nilai `@map` PostgreSQL (`'Operations & Infrastructure' → 'OperationsInfrastructure'` dan `'R&D' → 'RnD'`):**
   - 7 kolom tunggal: `organizational_assignments.function`, `project_authority_mappings.involved_function`, `blocker_categories.default_division`, `temporary_reviewer_assignments.target_function`, `blocker_tickets.waiting_for_function`, `work_weight_examples.function`, `ai_weight_evaluations.division`.
   - 1 kolom array (`project_authority_mappings.involved_functions`): `DROP DEFAULT` → `TYPE TEXT[] USING ("involved_functions"::TEXT[])` → `UPDATE ... unnest` memetakan kedua nilai `@map` → `TYPE VARCHAR(64)[]` → `SET DEFAULT ARRAY[]::VARCHAR(64)[]`.
5. **Hapus enum lama:** `DROP TYPE IF EXISTS "canonical_function_enum";`.
6. Total model di `schema.prisma` menjadi **41 tabel** (`39 + OrganizationDivision + OrganizationPosition`), total migrasi menjadi **28 migrasi**.

---

## 3. Aturan Bisnis Lengkap & Seluruh Pengaman Hasil Audit Langkah 4

### A. Hak Akses (`RBAC`) & Pencatatan Riwayat (`AuditLog`)
- **Baca daftar divisi & daftar posisi:** seluruh pengguna yang sudah login (`GET /api/v1/organization/divisions`, `GET /api/v1/organization/positions`).
- **Kelola divisi, posisi, & penugasan:** khusus **`SYSTEM_ADMIN`**, **`HRGA`**, dan **`CEO_MANAGEMENT`**. Seluruh aksi `Tambah`, `Ubah`, `Nonaktifkan`, `Aktifkan`, `Hapus`, sinkronisasi nama jabatan, dan pengalihan atasan dicatat pada `AuditLog` (`before` & `after`).

### B. Aturan Kelola Divisi (`Daftar Divisi`)
1. **Tambah Divisi (`POST /api/v1/admin/organization/divisions`):**
   - Formulir 4 kolom datar: `Nama Divisi` *(wajib, 2–120 karakter, unik case-insensitive)*, `Kode Singkat` *(opsional, 2–20 karakter, huruf besar)*, `Keterangan Singkat` *(opsional, maks. 500 karakter)*, `Urutan Tampilan` *(opsional, otomatis `maxSortOrder + 10`)*.
   - `code` internal dibangkitkan otomatis dalam bentuk alfanumerik aman (contoh: `"Product Design"` → `ProductDesign`, tambah `_2`, `_3` jika bentrok) dan **dikunci permanen** setelah dibuat.
   - Divisi baru otomatis mendapat batas komitmen bawaan `min: 1, max: 3` dan otomatis terhitung pada Kartu 3 kesiapan contoh bobot AI (`X / Y Siap`).
2. **Ubah Divisi (`PATCH /api/v1/admin/organization/divisions/:id`) — Perbaikan Audit #4:**
   - Dapat mengubah `name`, `shortCode`, `description`, `sortOrder`, dan `isActive` (`code` tidak dapat diubah).
   - **Sinkron label kategori Blocker:** apabila `name` berubah, `DivisionService.updateDivision` otomatis memperbarui `blocker_categories.default_division_label` pada semua kategori dengan `defaultDivision = code`, DAN `BlockerTaxonomyService` memprioritaskan `formatDivisionLabel(c.defaultDivision)` dari daftar divisi dinamis terbaru sebelum teks cadangan lama.
   - **Kompatibilitas `PolicyService` terhadap divisi nonaktif (Perbaikan Audit #5):** ganti seluruh pemakaian array tetap `CANONICAL_DIVISION_KEYS` di `PolicyService` & `AiConfigService` dengan pemanggilan fungsi dinamis (`getActiveDivisionCodes()` & `isKnownDivisionCode()`). Saat menyimpan `COMMITMENT_QUOTA` atau `HOLIDAY_WORK_POLICY`, `PolicyService` tetap menolak kode divisi yang tidak pernah terdaftar, tetapi **menyaring keluar secara bersih** kunci milik divisi yang berstatus nonaktif agar HRGA tidak pernah gagal menyimpan perubahan kebijakan divisi lain.
3. **Aturan Aman 3 Tingkat (Nonaktifkan vs Hapus Permanen):**
   - `Management` (`isSystemProtected = true`) & divisi aktif terakhir (`activeCount <= 1`): **ditolak (`400`)** untuk dinonaktifkan/dihapus (nama tampilan bebas diubah).
   - **Tingkat 1 (Masih dipakai aktif):** punya ≥ 1 penugasan aktif milik akun `ACTIVE`/`INVITED`, ATAU ≥ 1 posisi aktif, ATAU ≥ 1 proyek aktif, ATAU ≥ 1 `Reviewer Sementara` aktif, ATAU menjadi `defaultDivision` kategori Blocker aktif → **ditolak (`400`)** dengan rincian angka pasti.
   - **Tingkat 2 (`0` aktif, ada riwayat):** ada penugasan lama, posisi nonaktif, proyek lama, reviewer lama, contoh bobot, tiket Blocker, atau evaluasi AI → **boleh Dinonaktifkan**, **ditolak Dihapus Permanen (`400`)** dengan penjelasan menjaga riwayat laporan.
   - **Tingkat 3 (`0` aktif & `0` riwayat):** **boleh Dinonaktifkan maupun Dihapus Permanen (`200`)** dengan modal konfirmasi menyebut nama divisi.

### C. Aturan Kelola Posisi (`Bagan & Posisi`)
1. **Multi-pengisi tanpa batas angka kaku & Penghitungan Akun `ACTIVE` + `INVITED` (Perbaikan Audit #1):**
   - Setiap posisi boleh ditempati `0`, `1`, atau lebih karyawan tanpa batas kaku (menghindari pemblokiran saat masa serah terima karyawan resign–pengganti).
   - `PositionService` menghitung pengisi posisi langsung dari database **(tanpa batas `limit=100` — Perbaikan Audit #8)** untuk penugasan aktif milik akun berstatus **`ACTIVE` maupun `INVITED`** *(bukan `INACTIVE`)*.
   - Tampilan status pengisi:
     - `0` orang → **`Belum Terisi`** *(apabila posisi berperan `HEAD` dan terdapat `TemporaryReviewerAssignment` aktif untuk `divisionCode` tersebut, tampilkan keterangan kecil: `Ditangani sementara oleh: [Nama]`)*,
     - `1` orang → **`Terisi — [Nama]`** *(ditambah lencana kecil `(Belum Aktivasi)` bila `user.status === 'INVITED'`)*,
     - `>1` orang → **`Terisi (N orang)`** *(klik untuk melihat daftar nama lengkap beserta status aktivasinya)*.
2. **Pencegahan jalur atasan melingkar:** backend menolak jika `parentPositionId` menunjuk dirinya sendiri atau salah satu posisi di bawahnya (deteksi siklus hierarki).
3. **Pemisahan 3 jenis perubahan saat Ubah Posisi (`PATCH /api/v1/admin/organization/positions/:id`) — Perbaikan Audit #3:**
   - **Ubah `Nama Posisi` (`title`):** bila nama berubah dan ada ≥ 1 pengisi aktif, muncul kotak centang opsional *(tercentang bawaan dengan jumlah nyata)*: **`Perbarui juga nama jabatan pada N karyawan aktif di posisi ini (tidak mengubah laporan hari-hari lalu)`**. Jika dicentang, backend hanya melakukan `UPDATE` kolom `jobTitle` pada baris penugasan aktif terkait + mencatat di `AuditLog` — **dilarang mengubah `pointTargetTier` secara diam-diam di tengah bulan!**
   - **Ubah `Peran Bawaan` (`defaultRole`):** tidak mengubah peran karyawan aktif; hanya berlaku otomatis bagi penugasan/undangan baru, dengan teks penjelas tepat di bawah kolom.
   - **Ubah `Divisi` (`divisionCode`):** bebas diubah jika `0` pengisi aktif; **dikunci** (baik di layar maupun ditolak `400` di backend) selama masih ditempati ≥ 1 karyawan aktif, dengan penjelasan jelas agar HRGA memindahkan penugasan karyawan terlebih dahulu atau membuat posisi baru di divisi tujuan.
4. **Aturan Aman 3 Tingkat untuk Posisi:**
   - **Tingkat 1 (Masih aktif):** ditempati ≥ 1 pengisi aktif (`ACTIVE`/`INVITED`) ATAU menjadi `parentPositionId` dari ≥ 1 posisi aktif lain → **ditolak (`400`)** dengan rincian nama/jumlah.
   - **Tingkat 2 (`0` aktif, punya riwayat):** pernah tertaut pada riwayat penugasan lama atau punya posisi bawahan nonaktif → **boleh Dinonaktifkan**, **ditolak Dihapus Permanen (`400`)**.
   - **Tingkat 3 (`0` aktif & `0` riwayat):** **boleh Dihapus Permanen (`200`)** dengan modal konfirmasi tegas.

### D. Keterhubungan Terpadu ke `Atur Penugasan Baru` & `Undang Pengguna Baru` *(Perbaikan Audit #1, #2, & #3)*
1. **Satu Sumber Validasi Bersama (`OrganizationService.validateAssignmentGovernance` — Perbaikan Audit #2):**
   - Baik `OrganizationService.assignUser` maupun `AdminUsersService.createUser` **wajib memanggil validasi yang sama persis**:
     - Validasi `function` harus divisi aktif yang valid (`DivisionService.assertValidActiveDivisionCode`),
     - Jika `positionId` diisi: posisi harus ada, berstatus `isActive = true`, dan `position.divisionCode === dto.function`,
     - Jika `directManagerId` diisi: akun atasan harus ada, berstatus `ACTIVE` atau `INVITED` *(bukan `INACTIVE`)*, bukan berstatus `INTERN`, pangkat perannya `ROLE_RANK >= assigneeRole`, serta tidak membentuk siklus melingkar (pada mutasi),
     - Jika peran baru adalah `HEAD`: tetap wajib lolos aturan **maksimal 1 `Kepala Divisi (HEAD)` aktif per divisi**!
2. **Satu Endpoint Bantu Pengisian Otomatis (`GET /api/v1/admin/organization/positions/:id/assignment-defaults`):**
   - Dipakai bersama oleh modal `Atur Penugasan Baru` (`/admin/organization`) **dan** modal `Undang Pengguna Baru` (`/admin/users` & `/admin/invitations`).
   - Mengembalikan: `divisionCode`, `jobTitle`, `defaultRole`, `managerResolutionMode` (`EXACT_SINGLE` | `MULTIPLE_HOLDERS` | `FALLBACK_ANCESTOR` | `TOP_LEVEL` | `NO_ELIGIBLE_HOLDER`), `suggestedDirectManagerId`, `suggestedDirectManagerName`, `suggestedDirectManagerStatus`, `candidateManagerIds`, `resolutionNotice` *(kalimat penjelas Bahasa Indonesia)*, serta `reassignableSubordinatesCount` & daftar singkatnya.
   - **4 Kasus Resolusi `Atasan Langsung`:**
     - **1 pengisi non-magang** di posisi induk → langsung terpilih otomatis (`EXACT_SINGLE`).
     - **0 pengisi** di posisi induk (misal `Head of Delivery` kosong) → otomatis menelusuri naik ke posisi induk di atasnya (`Direktur`) sebagai saran awal + `resolutionNotice` jelas (`FALLBACK_ANCESTOR`).
     - **>1 pengisi non-magang** di posisi induk (misal 2 `Technical Lead`) → tidak menebak acak; menaikkan seluruh `candidateManagerIds` ke urutan paling atas dropdown `Atasan Langsung` dengan label *(Pemegang posisi induk)* (`MULTIPLE_HOLDERS`).
     - **Posisi puncak** (`parentPositionId === null`) → saran `-- Tanpa Atasan (Pucuk Pimpinan) --` (`TOP_LEVEL`).
3. **Pengalihan Atasan Karyawan di Posisi Bawahan yang Patuh `trg_no_backdating` (Perbaikan Audit #3):**
   - Saat menempatkan karyawan ke posisi induk yang sebelumnya kosong (misal `Head of Delivery` baru masuk) dan ada karyawan aktif pada posisi bawahan langsung yang saat ini melapor ke atasan lain, modal menawarkan kotak centang opsional: **`Sekalian arahkan atasan langsung N karyawan di posisi bawahan ke [Nama Karyawan Ini]`** (`reassignDirectChildSubordinates?: boolean`).
   - **Cara kerja backend yang aman & patuh riwayat:** dalam 1 transaksi yang sama, untuk setiap bawahan yang memenuhi syarat *(pangkat peran pejabat baru `>=` pangkat bawahan dan tidak membentuk siklus melingkar)*, sistem **menutup baris penugasan lama pada `H-1` dan membuat baris penugasan efektif baru pada `effectiveDate` (`>= hari ini WIB` agar patuh `trg_no_backdating`)** dengan `directManagerId = userId baru` + mencatat di `AuditLog`, lalu mengembalikan jumlah yang berhasil dialihkan (serta jumlah yang dilewati bila ada).
4. **Daftar Pilihan Karyawan di `Atur Penugasan Baru` (Perbaikan Audit #1):**
   - Menyediakan daftar akun `ACTIVE` dan `INVITED` (dengan tanda `(Belum Aktivasi)` untuk akun `INVITED`), sehingga HRGA tetap dapat menyesuaikan penugasan karyawan yang baru diundang sebelum mereka aktivasi.

---

## 4. Rancangan Antarmuka Ramah Non-IT (Admin, HRGA, & Direktur)

### A. Susunan 4 Tab Halaman `Struktur Organisasi` (`/admin/organization`)
```text
[ Bagan & Posisi (Bawaan) ]  [ Penugasan Karyawan ]  [ Daftar Divisi ]  [ Kewenangan Proyek ]
```
- Mendukung tautan langsung `?tab=positions|assignments|divisions|projects`.
- Di atas tab tampil **1 baris panduan singkat** *(dapat ditutup `×`)*:
  > *"Panduan singkat: pastikan unit perusahaan sudah sesuai di **Daftar Divisi**, susun susunan jabatan di **Bagan & Posisi** (bisa dilakukan meski karyawan belum ada), lalu tempatkan orangnya di **Penugasan Karyawan**."*
- Dipecah modular agar `OrgMappingView.vue` (1.855 baris) tidak membengkak:
  - `frontend/src/components/organization/PositionStructureTab.vue` (Tab 1)
  - `frontend/src/components/organization/DivisionManagementTab.vue` (Tab 3)
  - `OrgMappingView.vue` menjadi kerangka 4 tab + Tab 2 (`Penugasan Karyawan`) + Tab 4 (`Kewenangan Proyek`).

### B. Fitur Kenyamanan di Setiap Tab & Formulir
1. **Tab 1 — `Bagan & Posisi`:**
   - Sakelar **`Bagan Struktur`** *(bawaan — pohon vertikal bertingkat nyaman di layar laptop 13 inci & HP `375px`)* vs **`Daftar Tabel`** *(pencarian + filter `Divisi` + filter `Semua / Sudah Terisi / Belum Terisi`)*.
   - Keadaan kosong (server baru): 2 tombol berdampingan **`+ Tambah Posisi Pertama`** dan **`Kelola Daftar Divisi`**.
   - Tombol langsung pada setiap posisi: **`+ Bawahan`** *(isi otomatis `Posisi Induk` & saran `Divisi`)*, **`Isi Posisi`** *(menawarkan 2 jalan pintas: `Tugaskan Karyawan yang Sudah Ada` atau `Undang Karyawan Baru ke Posisi Ini`)*, **`Ubah`**, dan **`Nonaktifkan / Hapus`**.
   - Di modal `Tambah / Ubah Posisi`, bawah dropdown `Divisi` ada tautan kecil: *"Divisi yang dibutuhkan belum ada? Kelola di Daftar Divisi."*
2. **Tab 2 — `Penugasan Karyawan` (Perbaikan Audit #8):**
   - Filter status bawaan adalah **`Aktif`** *(bisa diubah ke `Semua` atau `Riwayat`)* + tombol pindah halaman (`Sebelumnya / Berikutnya`) apabila data melebihi 1 halaman, sehingga tidak ada karyawan aktif yang terpotong batas `100` baris di masa depan.
   - Modal `Atur Penugasan Baru` memiliki pemilih paling atas **`Pilih dari Struktur Posisi (Opsional)`**; saat dipilih langsung menampilkan 1 baris keterangan jelas bahwa Divisi, Jabatan, Peran, dan saran Atasan telah diisi otomatis dan tetap dapat disesuaikan.
3. **Tab 3 — `Daftar Divisi`:**
   - Tabel bersih (Urutan, Nama Divisi + lencana Kode Singkat & keterangan, Status + lencana `Dilindungi Sistem`, Ringkasan Penggunaan aktif & historis, tombol `Ubah`, `Nonaktifkan`/`Aktifkan`, & `Hapus`).
   - Tombol `Nonaktifkan`/`Hapus` selalu menampilkan rincian jelas saat belum bisa dilakukan.
4. **Pembersihan Total Istilah Teknis Bahasa Inggris:**
   - `Nama Jabatan (Job Title)` → **`Nama Jabatan`**, `Atasan Langsung (Direct Manager)` → **`Atasan Langsung`**, `Alasan Penugasan (Audit Log)` → **`Alasan Penugasan`**, `Fungsi / Divisi` → **`Divisi`**, `Kewenangan Proyek (Project Authority)` → **`Kewenangan Proyek`**.
   - Ganti seluruh nilai awal `'Engineering'` yang tertulis mati di 5 layar (`OrgMappingView`, `AdminUsersView`, `TempReviewerView`, `WorkWeightExamplesView`, `PointReviewsView`) dengan `divisionsStore.activeDivisions[0]?.code || ''` **(Perbaikan Audit #8)**.

---

## 5. Pemetaan Resmi 28 Posisi Perusahaan (`PRODUCTION_POSITIONS` — 30 Akun + 1 Kursi Kosong)
*(Perbaikan Audit #6: Diisi idempoten oleh `seed-production-company.ts` pada `--confirm-wipe-dummy` dan dipertahankan utuh oleh `--confirm-wipe-transactions-only`.)*

| No | `code` | Nama Posisi (`title`) | Divisi | Peran Bawaan | Posisi Induk | Pengisi Awal (`30` Akun) |
|---|---|---|---|---|---|---|
| 1 | `DIR_UTAMA` | `Direktur` | `Management` | `CEO_MANAGEMENT` | *(Pucuk)* | Eka Budi Mahardhika Putra (`1`) |
| 2 | `SYS_ADMIN` | `Administrator Sistem WorkPulse` | `Management` | `SYSTEM_ADMIN` | *(Pucuk)* | Sistem Administrator WorkPulse (`1`) |
| 3 | `HEAD_RND` | `Research and Development` | `RnD` | `HEAD` | `DIR_UTAMA` | Mohammad Annas Al-Hariri (`1`) |
| 4 | `HEAD_DELIVERY` | `Head of Delivery` | `Delivery` | `HEAD` | `DIR_UTAMA` | **`Belum Terisi` (`0`)** *(Reviewer Sementara: Adi Setiawan)* |
| 5 | `PRODUCT_MGR` | `Product Manager` | `Delivery` | `PROJECT_MANAGER` | `HEAD_DELIVERY` | Dio Bayu Bagaskara (`1`) |
| 6 | `PROJECT_MGR` | `Project Manager` | `Delivery` | `PROJECT_MANAGER` | `HEAD_DELIVERY` | Aisyaharani Nuriyanto (`1`) |
| 7 | `PRESALES_MKT_SUPPORT` | `Presales and Marketing Support` | `Delivery` | `EMPLOYEE` | `HEAD_DELIVERY` | Ikhsan Maulana Yusup (`1`) |
| 8 | `HEAD_ENG` | `Head of Engineering` | `Engineering` | `HEAD` | `DIR_UTAMA` | Adi Setiawan (`1`) |
| 9 | `TECH_LEAD` | `Technical Lead` | `Engineering` | `SUPERVISOR` | `HEAD_ENG` | Nicko Yan Utama (`1`) |
| 10 | `SR_SWE` | `Senior Software Engineer` | `Engineering` | `EMPLOYEE` | `HEAD_ENG` | Thoriqul Aziz (`1`) |
| 11 | `FULLSTACK_DEV` | `Fullstack Developer` | `Engineering` | `EMPLOYEE` | `HEAD_ENG` | M. Rifqi Aulia Rochman (`1`) |
| 12 | `FULLSTACK_MOBILE_DEV` | `Fullstack Mobile Developer` | `Engineering` | `EMPLOYEE` | `HEAD_ENG` | Abdur Rohman (`1`) |
| 13 | `FRONTEND_DEV` | `Front End Developer` | `Engineering` | `EMPLOYEE` | `HEAD_ENG` | Gunawan (`1`) |
| 14 | `INTERN_WEB_DEV` | `Intern Web Developer` | `Engineering` | `EMPLOYEE` | `HEAD_ENG` | Harry Phalosa Telumbanua (`1`) |
| 15 | `HEAD_OPS_INFRA` | `Head of Operations & Infrastructure` | `OperationsInfrastructure` | `HEAD` | `DIR_UTAMA` | Moch. Nasrulloh (`1`) |
| 16 | `NETWORK_INFRA` | `Network and Infrastructure` | `OperationsInfrastructure` | `EMPLOYEE` | `HEAD_OPS_INFRA` | Fakhrizal Asshiddiq (`1`) |
| 17 | `IT_SPECIALIST` | `IT Specialist` | `OperationsInfrastructure` | `EMPLOYEE` | `HEAD_OPS_INFRA` | Achmad Noer Wahid Eka Putra (`1`) |
| 18 | `TECH_SUPPORT` | `Technical Support` | `OperationsInfrastructure` | `EMPLOYEE` | `HEAD_OPS_INFRA` | Rahian M. Suari (`1`) |
| 19 | `IT_SUPPORT` | `IT Support` | `OperationsInfrastructure` | `EMPLOYEE` | `HEAD_OPS_INFRA` | Bintang Setiawan, Pranata Dito, Lailatul Fadhilla (**`3`**) |
| 20 | `HEAD_SALES` | `Head Sales` | `Sales` | `HEAD` | `DIR_UTAMA` | Fatchur Rozi (`1`) |
| 21 | `BIZ_DEV_EXEC` | `Business Development Executive` | `Sales` | `EMPLOYEE` | `DIR_UTAMA` | Hari Wibowo (`1`) *(sejajar Head Sales, langsung ke Direktur)* |
| 22 | `INTERN_EBM` | `Intern Employer Branding & Marketing` | `Sales` | `EMPLOYEE` | `HEAD_SALES` | Srikandini, Adyatma (**`2`**) |
| 23 | `HEAD_FINANCE` | `Head of Finance` | `Finance` | `HEAD` | `DIR_UTAMA` | Lisa Yusti Innah (`1`) |
| 24 | `FINANCE_STAFF` | `Finance Staff` | `Finance` | `EMPLOYEE` | `HEAD_FINANCE` | Oivi Deasepta Riyani (`1`) |
| 25 | `HRGA_CORP_LEGAL` | `HRGA and Corporate Legal` | `HRGA` | `HRGA` | `DIR_UTAMA` | Sagita Wulandari (`1`) |
| 26 | `GA_SECURITY` | `General Affairs (Security)` | `HRGA` | `EMPLOYEE` | `HRGA_CORP_LEGAL` | Sugito (`1`) |
| 27 | `GA_OB_MESSENGER` | `General Affairs (Office Boy & Messenger)` | `HRGA` | `EMPLOYEE` | `HRGA_CORP_LEGAL` | Erik Fajar Setya Budi (`1`) |
| 28 | `INTERN_ADMIN_HR` | `Intern Admin HR` | `HRGA` | `EMPLOYEE` | `HRGA_CORP_LEGAL` | Dinda Fajar Anggraini (`1`) |

---

## 6. Rencana Langkah Kerja Detail & Terverifikasi (`Siklus D.1` s.d. `Siklus D.7`)

> **Batas Berkas Terproteksi (WAJIB TIDAK DISENTUH di Seluruh Siklus):** `.gitignore`, `Dokumen-Sistem-Poin/Panduan-Presentasi-Sistem-Poin-WorkPulse.md`, `Panduan-Serah-Terima/*`, `UAT-Manual-Test-Cases.md`, `UAT/*`, `PKL dan Skripsi/*`.

### Siklus D.1 — Skema Database (`OrganizationDivision`, `OrganizationPosition`, `positionId`) & Migrasi Non-Destruktif ke-28
- **Berkas:** `backend/prisma/schema.prisma`, `backend/prisma/migrations/<timestamp>_dynamic_organization_structure/migration.sql`.
- **Ketentuan wajib:**
  - `OrganizationDivision` tanpa `parentDivisionId`, dan `createdByUserId` / `updatedByUserId` pada `OrganizationDivision` & `OrganizationPosition` berupa kolom UUID tanpa FK pemblokir ke `users`.
  - Migrasi SQL ke-28 menyisipkan 8 divisi bawaan (`ON CONFLICT (code) DO NOTHING`), membuat `organization_positions` dalam keadaan kosong, menambah `organizational_assignments.position_id` (`ON DELETE SET NULL`), mengonversi 8 kolom pada 7 tabel ke `VARCHAR(64)` / `VARCHAR(64)[]` dengan pemetaan `'Operations & Infrastructure' → 'OperationsInfrastructure'` & `'R&D' → 'RnD'`, lalu `DROP TYPE IF EXISTS "canonical_function_enum"`.
- **Syarat Selesai (*DoD*):** `npx prisma migrate deploy` lulus pada database berisi data lama maupun kosong dari awal (28 migrasi), `npx prisma generate` lulus `0` error, total 41 model di `schema.prisma`.

### Siklus D.2 — Layanan Inti Backend: `DivisionService`, `PositionService`, Controller, & Unit Test
- **Berkas baru:**
  - `backend/src/organization/constants/division.defaults.ts` (8 divisi bawaan, *runtime registry* label & kode aktif/riwayat, `getActiveDivisionCodes()`, `isKnownDivisionCode()`, `formatDivisionLabel()`, `normalizeDivisionCode()`, `generateDivisionCode()`).
  - `backend/src/organization/dto/division.dto.ts`, `backend/src/organization/services/division.service.ts` (`OnModuleInit`, CRUD + sinkron `blocker_categories.default_division_label` saat rename + pengaman 3 tingkat + `AuditLog`), `backend/src/organization/controllers/division.controller.ts`, `backend/src/organization/services/division.service.spec.ts`.
  - `backend/src/organization/dto/position.dto.ts`, `backend/src/organization/services/position.service.ts` (CRUD, pohon hierarki, deteksi siklus induk, penghitungan pengisi `ACTIVE` + `INVITED` tanpa batas 100 + info `Reviewer Sementara` pada posisi `HEAD` kosong, aturan edit terpisah Nama/Peran/Divisi tanpa ubah `pointTargetTier`, pengaman 3 tingkat, dan `getAssignmentDefaults(positionId)` untuk resolusi 4 kasus atasan + deteksi bawahan yang bisa dialihkan), `backend/src/organization/controllers/position.controller.ts`, `backend/src/organization/services/position.service.spec.ts`.
- **Perbarui:** `backend/src/organization/organization.module.ts` (daftarkan & ekspor keduanya sesuai diagram satu arah).
- **Syarat Selesai (*DoD*):** `division.service.spec.ts` dan `position.service.spec.ts` lulus 100% mencakup seluruh skenario aturan 3 tingkat, deteksi siklus, penghitungan `ACTIVE`+`INVITED`, `Reviewer Sementara`, dan 4 kasus resolusi atasan.

### Siklus D.3 — Penyelarasan Seluruh 34 Berkas Backend, Validasi Bersama, Policy, AI, Blocker Taxonomy, & Skrip *Seed*
- **Validasi penugasan bersama & pengalihan bawahan:**
  - Ekstrak `validateAssignmentGovernance` pada `OrganizationService` dan pakai bersama di `OrganizationService.assignUser` **dan** `AdminUsersService.createUser` (mendukung `positionId` & `directManagerId` opsional pada `CreateUserDto` dan `AssignOrgDto`, serta opsi `reassignDirectChildSubordinates` yang patuh `trg_no_backdating`).
  - Tambahkan daftar pengguna `ACTIVE` + `INVITED` (beserta status) untuk dropdown penugasan di `OrganizationController`.
- **Penyelarasan enum mati & perbaikan audit:**
  - Hapus 100% `CanonicalFunction` dari **34 berkas backend non-spec & 17 berkas `.spec.ts`**.
  - Perbarui `PolicyService` (pakai `getActiveDivisionCodes()` / `isKnownDivisionCode()` + saring bersih kunci divisi nonaktif saat menyimpan), `AiConfigService` (Kartu 3 `readyDivisionsCount / totalDivisionsCount` dari divisi aktif DB), dan `BlockerTaxonomyService` (prioritaskan `formatDivisionLabel(c.defaultDivision)` sebelum `defaultDivisionLabel` lama).
  - Perbarui `company-production-data.ts` (tambah `PRODUCTION_POSITIONS` 28 posisi + `positionCode` 30 akun), `seed-production-company.ts` (sinkron `organization_divisions` + 28 `organization_positions` + tautan `positionId` pada `--confirm-wipe-dummy`, pertahankan utuh pada `--confirm-wipe-transactions-only`, dinamis `ALLOWED_FUNCTIONS`), dan `seed.ts` (+ `seed-production-company.spec.ts`).
- **Syarat Selesai (*DoD*):** Pencarian `CanonicalFunction` di `backend/src` & `backend/prisma` = **`0` temuan**; `npm run lint:backend`, `npm run typecheck:backend`, `npm run test:backend`, dan `npm run build:backend` lulus 100%.

### Siklus D.4 — Store Terpusat Frontend (`useDivisionsStore`, `usePositionsStore`) & 2 Komponen Modular Baru
- **Berkas baru:**
  - `frontend/src/stores/divisions.ts` + `divisions.spec.ts`
  - `frontend/src/stores/positions.ts` + `positions.spec.ts`
  - `frontend/src/components/organization/PositionStructureTab.vue` + `PositionStructureTab.spec.ts` (mode `Bagan Struktur` pohon vertikal + mode `Daftar Tabel`, lencana `Belum Terisi` + `Ditangani sementara oleh`, lencana `(Belum Aktivasi)` untuk `INVITED`, tombol `+ Bawahan`, `Isi Posisi`, modal Tambah/Ubah Posisi dengan 3 aturan edit terpisah, modal Konfirmasi Nonaktifkan/Hapus, keadaan kosong dengan 2 tombol jelas).
  - `frontend/src/components/organization/DivisionManagementTab.vue` + `DivisionManagementTab.spec.ts` (tabel 4 kolom datar, ringkasan penggunaan aktif & historis, modal Tambah/Ubah Divisi, modal Konfirmasi Nonaktifkan/Hapus, `refreshDivisions(true)` otomatis).
- **Syarat Selesai (*DoD*):** Seluruh 4 berkas tes baru lulus 100%, tampilan rapi di Desktop (`1440px`) dan HP (`375px`).

### Siklus D.5 — Integrasi 4 Tab di `OrgMappingView.vue` & Jalur Cepat di `AdminUsersView.vue`
- **Perbarui `OrgMappingView.vue` + `OrgMappingView.spec.ts`:**
  - Susunan 4 tab: **`Bagan & Posisi` (Bawaan)** → **`Penugasan Karyawan`** → **`Daftar Divisi`** → **`Kewenangan Proyek`**, sinkron `?tab=`, panduan singkat 1 baris yang bisa ditutup.
  - Bersihkan seluruh label teknis bahasa Inggris (`(Job Title)`, `(Direct Manager)`, `(Audit Log)`, `(Project Authority)`, `Fungsi / Divisi` → `Divisi`).
  - Pada Tab `Penugasan Karyawan`: filter status bawaan **`Aktif`** + tombol pindah halaman saat data >1 halaman; modal `Atur Penugasan Baru` memuat pemilih **`Pilih dari Struktur Posisi (Opsional)`** (memanggil `/assignment-defaults`, mendukung 4 kasus resolusi atasan, pesan penjelas otomatis, serta kotak centang opsional pengalihan atasan bawahan saat posisi induk kosong terisi); pilihan karyawan memuat `ACTIVE` + `INVITED (Belum Aktivasi)`.
  - Hubungkan tombol `Isi Posisi` → `Tugaskan Karyawan yang Sudah Ada` (buka modal langsung) & `Undang Karyawan Baru ke Posisi Ini` (arahkan ke `/admin/users?invitePositionId=...`).
- **Perbarui `AdminUsersView.vue` + `AdminUsersView.spec.ts`:**
  - Modal `Undang Pengguna Baru` ditambah **`Pilih dari Struktur Posisi (Opsional)`** dan **`Atasan Langsung (Opsional)`** (memakai `/assignment-defaults` yang sama), serta otomatis membuka modal terisi penuh saat menerima query `?invitePositionId=...`.
- **Syarat Selesai (*DoD*):** `OrgMappingView.spec.ts` & `AdminUsersView.spec.ts` lulus 100%.

### Siklus D.6 — Penyelarasan Seluruh Layar Frontend ke `useDivisionsStore` & Hapus Nilai Mati `'Engineering'`
- **Berkas yang diperbarui:**
  - Utilitas: `frontend/src/utils/blockerStatus.ts`, `frontend/src/config/prompts.ts` (tambah panduan bawaan umum bagi divisi baru).
  - Seluruh halaman Vue terdampak: `PolicySettingsView.vue`, `AiSettingsView.vue`, `BlockerTaxonomyAdminView.vue`, `TempReviewerView.vue`, `WorkWeightExamplesView.vue`, `PulseDashboardView.vue`, `ExecutiveReportsView.vue`, `CorrectionReviewView.vue`, `PointReviewsView.vue`, `RaiseBlockerView.vue`, **`BlockerQueueView.vue`**, dan `ProfileView.vue` (+ `.spec.ts` terkait).
  - Ganti seluruh nilai bawaan mati `'Engineering'` pada ke-5 halaman form (`OrgMappingView`, `AdminUsersView`, `TempReviewerView`, `WorkWeightExamplesView`, `PointReviewsView`) dengan `divisionsStore.activeDivisions[0]?.code || ''`.
- **Syarat Selesai (*DoD*):** Pencarian daftar tetap `Operations & Infrastructure` pada array dropdown di `frontend/src/views/**` = **`0` temuan**; `npm run lint:frontend`, `npm run typecheck:frontend`, `npm run test:frontend`, dan `npm run build:frontend` lulus 100%.

### Siklus D.7 — Dokumentasi Final (41 Tabel & PDF), Gerbang Kualitas Penuh, Uji Browser Nyata, & Sinkronisasi 2 Repo
- **Dokumentasi:**
  - `Dokumen-Final-Launch-WorkPulse/01-Diagram-Teknis/Dokumen-Diagram-Teknis-WorkPulse.md` & `scripts/render-docs-pdf.mjs` (tambah `organization_divisions` & `organization_positions` pada ERD Domain 1 → **41 tabel**).
  - `Dokumen-Final-Launch-WorkPulse/03-Buku-Panduan-Manual/Buku-Panduan-WorkPulse-Atasan-HRGA-dan-Pimpinan.md` (perbarui Bab 6 `Struktur Organisasi` menjelaskan 4 tab: `Bagan & Posisi`, `Penugasan Karyawan`, `Daftar Divisi`, & `Kewenangan Proyek`).
  - `README.md` (perbarui 41 tabel & 28 migrasi).
  - Jalankan `node scripts/render-docs-pdf.mjs --diagrams --manuals`.
- **Verifikasi Penuh:**
  1. Jalankan `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` (`0` error, `0` gagal).
  2. Uji nyata alur end-to-end di browser (Desktop `1440px` & HP `375px`):
     - Tambah divisi baru `Marketing` (`MKT`) → langsung tampil di `Bagan & Posisi`, `Kelola Pengguna`, `Kebijakan`, `Contoh Bobot`, `AI Settings` (`8 / 9 Siap`), `Lapor Blocker`, & `Antrean Blocker` tanpa `F5`.
     - Buat posisi baru di divisi `Marketing` tanpa karyawan (`Head of Marketing` → `+ Bawahan` `Social Media Specialist`) → tampil di bagan pohon dengan status `Belum Terisi`.
     - Klik `Isi Posisi` → uji `Undang Karyawan Baru ke Posisi Ini` (terisi otomatis Divisi, Jabatan, Peran, & saran Atasan) dan uji `Tugaskan Karyawan yang Sudah Ada`.
     - Uji ubah nama divisi `Marketing` → `Marketing & Branding` (sinkron di semua halaman termasuk `Kategori Blocker`) dan ubah nama posisi dengan centang sinkronisasi jabatan aktif (tanpa ubah `pointTargetTier`).
     - Uji aturan 3 tingkat: tolak nonaktif/hapus divisi/posisi yang masih aktif dengan rincian angka; tolak nonaktif/hapus `Management`; hapus permanen posisi & divisi uji yang `0` pemakaian → bersih 100% dan `AI Settings` kembali `8 / 8 Siap`.
  3. Staging eksplisit (`0` berkas terproteksi/pribadi) → commit → push ke **`origin/main`** dan **`company/main`**.
