# Rencana & Persiapan Matang Fase 5 — Penyimpanan Berkas Bukti (*Object Storage*) & Penguatan Server Produksi 24 Jam (v1.1)

**Nama Proyek:** Dutamedia WorkPulse — Sistem Akuntabilitas Kerja Harian, Penanganan Kendala (*Blocker*), & Sistem Poin Performa  
**Organisasi:** PT Dutamedia Mandiri Pratama  
**Tanggal Penyusunan:** 29 Desember 2026 *(v1.1 — sudah memuat seluruh 8 perbaikan hasil audit teknis independen)*  
**Cakupan Item Master Plan:** **`L-03`** (Pemindahan Penyimpanan Berkas Bukti ke Penyimpanan File) dan **`L-04`** (Penguatan Keamanan, Kestabilan Server Produksi 24 Jam, & Cadangan Database)  
**Dokumen Induk:** `Dokumen-Rencana-Final-Launch/Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md`  
**Status Dokumen:** **SELESAI & TERUJI PENUH (`Siklus 5.1`–`5.5` + Penuntasan Docker Produksi — 61/61 BE, 51/51 FE, 13/13 Uji Live `T-01`–`T-13`, Uji Build Nyata Docker `backend` & `frontend`, serta Uji Offline `npx prisma` Lulus 100%)**

---

## 1. Tujuan & Batasan Ruang Lingkup Fase 5

Fase 5 bertujuan memastikan WorkPulse **aman, ringan, stabil menyala 24 jam penuh, dan siap dipindahkan ke server produksi resmi perusahaan** tanpa mengubah atau merusak seluruh fitur yang sudah lulus pada Fase 1–4.

### Yang Masuk di Fase 5
1. **Memindahkan penyimpanan berkas bukti kerja (`L-03`):** memindahkan berkas unggahan (`JPG`, `PNG`, `WEBP`, `PDF`, `DOCX`, `XLSX`, `TXT`, `MD`) keluar dari kolom `file_data` (`Bytes`) di tabel PostgreSQL `work_evidences` ke penyimpanan file khusus (*Object Storage* / disk persisten) yang mudah diganti lewat pengaturan lingkungan server (`.env`), lengkap dengan cadangan baca data lama, penghapusan file fisik saat induk/bukti dihapus, serta pembersihan berkas draf yatim (`> 24 jam`).
2. **Menutup celah keamanan konfigurasi & startup produksi (`L-04`):** mengunci `CORS`, menolak startup produksi (*fail-fast*) bila variabel rahasia (`JWT_SECRET`, `DATABASE_URL`, `FRONTEND_URL`, kredensial storage) kosong atau masih memakai nilai contoh, menyelaraskan atribut cookie saat logout, dan menambah validasi isi byte awal berkas (*magic bytes*).
3. **Menjaga keandalan layanan & penjadwal otomatis 24 jam (`L-04`):** memperkuat `/health/ready` dan `/api/health/ready` agar memeriksa database + penyimpanan file, serta mengganti pengunci memori lokal dengan **tabel pengunci atomik PostgreSQL (`system_job_locks`)** yang aman di Supabase Transaction Pooler (`PgBouncer :6543`) sekaligus mendukung pemulihan otomatis (*startup catch-up*) bila server sempat mati melewati jadwal harian `00:15 WIB`.
4. **Menyiapkan paket operasional server kantor 24 jam & cadangan database (`L-04`):** menyiapkan `frontend/Dockerfile` (build context root workspace), `frontend/nginx.conf`, `docker-compose.prod.yml`, audit `backend/Dockerfile`, pembaruan `.env.production.example`, skrip *backup* & *restore* PostgreSQL otomatis (retensi 14 hari), serta panduan operasi produksi.

### Yang Tidak Masuk di Fase 5 (Tetap di Fase Berikutnya)
- Integrasi kirim pesan keluar Telegram Bot & Email SMTP (**Fase 6**).
- Impor data asli karyawan/divisi dari Excel HR, diagram teknis (DFD/ERD), infografis, dan buku panduan akhir (**Fase 7**).

---

## 2. Hasil Audit Nyata Kondisi Kode, Database, & Perbaikan Desain v1.1 (29 Desember 2026)

Seluruh rincian pada versi **v1.1** ini didasarkan langsung pada pembacaan kode sumber aktual, pengecekan database live Supabase, serta hasil audit teknis independen atas draf v1.0.

### A. Kondisi Kode & Database Saat Ini
| No | Area yang Diaudit | Kondisi Nyata Saat Ini | Bukti Lokasi | Risiko Jika Tidak Diperbaiki |
|---|---|---|---|---|
| 1 | **Penyimpanan berkas bukti (`work_evidences`)** | Setiap unggahan berkas disimpan langsung sebagai data biner (`Bytes`) di kolom `file_data` PostgreSQL. Pada database live Supabase saat ini tercatat **`25` tautan (`LINK`)** dan **`0` berkas biner (`file_data`)**. | `backend/prisma/schema.prisma` (L844–860), `backend/src/daily/services/work-evidence.service.ts` (L283–295) | Saat dipakai harian puluhan karyawan, ukuran database cepat membengkak, memori query meningkat, dan proses *backup* database melambat. |
| 2 | **Bucket privat Supabase Storage** | Bucket privat `workpulse-evidence` sudah ada di Supabase (`public = false`, batas `10 MB`), tetapi `allowed_mime_types`-nya baru 4 jenis (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`). Padahal aplikasi mengizinkan **8 jenis** termasuk `DOCX`, `XLSX`, `TXT`, dan `MD`. | `scripts/setup-storage.js`, `backend/src/common/storage/storage.service.ts` (L9–19) | Unggahan file Word, Excel, TXT, dan Markdown akan langsung ditolak oleh Supabase. |
| 3 | **Validasi isi file, penghapusan cascade, & berkas yatim** | Validasi baru memeriksa `mimetype` kiriman browser (bisa dipalsukan). Penghapusan `AdditionalWork` (`deleteAdditionalWork`) & `OvertimeReport` (`deleteOvertimeReport`) mengandalkan `onDelete: Cascade` di DB tanpa menghapus file fisik di storage; berkas draf yang ditinggalkan `> 24 jam` juga belum dibersihkan. | `backend/src/common/storage/storage.service.ts`, `backend/src/daily/services/daily.service.ts` (L3711), `backend/src/daily/services/overtime-report.service.ts` (L2111) | File berbahaya yang diganti ekstensinya bisa lolos validasi, dan berkas fisik di storage akan menumpuk menjadi sampah yang tidak pernah terhapus. |
| 4 | **`CORS` produksi masih longgar** | `origin.endsWith('.vercel.app')` dan daftar `localhost` selalu diizinkan bahkan saat `NODE_ENV=production`. | `backend/src/main.ts` (L43–63) | Situs pihak lain di subdomain `*.vercel.app` dapat mengirim permintaan lintas-origin ke backend produksi. |
| 5 | **Nilai rahasia cadangan terbuka & urutan boot `JWT_SECRET`** | `JwtModule.register` di `auth.module.ts` langsung mengevaluasi cadangan teks terbuka (`workpulse-default-dev-jwt-secret-...`) pada saat impor modul (sebelum `bootstrap()` di `main.ts` berjalan); `prisma.service.ts` jatuh ke `localhost:5432`; `clearCookie` pada logout belum menyertakan `secure` & `sameSite`. | `backend/src/auth/auth.module.ts` (L13–18), `backend/src/prisma/prisma.service.ts` (L14–16), `backend/src/auth/auth.controller.ts` (L97–98) | Jika admin lupa mengisi `JWT_SECRET` di server produksi, aplikasi tetap menyala diam-diam memakai kunci publik dari kode sehingga token login bisa dipalsukan. |
| 6 | **Pemeriksaan kesehatan (`/health/ready`) & jalur Vercel** | `/health/ready` baru mengecek `database` (`SELECT 1`), belum mengecek `storage`. Selain itu, `HealthController` baru terpasang di `@Controller('health')`, sedangkan `frontend/vercel.json` hanya meneruskan `/api/:path*`. | `backend/src/health/health.controller.ts` (L17–64), `frontend/vercel.json` (L4–6) | Pemantau server tidak tahu jika storage mati, dan pemeriksaan `/api/health/ready` lewat domain frontend tidak terjangkau. |
| 7 | **Ketahanan penjadwal (`cron`) & paket deploy kantor** | `BlockerEscalationWorker` (5 menit) dan `PointDailyScheduler` (`00:15 WIB`) baru memakai flag memori lokal, tanpa pengunci lintas-proses dan tanpa *startup catch-up*. `DATABASE_URL` produksi memakai Supabase PgBouncer `:6543`, `frontend/package-lock.json` tidak ada (memakai workspace root `package-lock.json`), dan belum ada `docker-compose.prod.yml`, `frontend/Dockerfile`, `nginx.conf`, maupun skrip *backup/restore* DB. | `.env.production`, `docker-compose.yml`, `backend/src/daily/services/blocker-escalation.worker.ts`, `backend/src/points/services/point-daily-scheduler.service.ts` | Server mati listrik/tidur jam `00:15 WIB` menyebabkan tugas harian terlewat; tim IT kantor belum memiliki paket deploy Docker dan skrip *backup* siap pakai. |

### B. Ringkasan 8 Perbaikan Desain yang Sudah Dimasukkan ke v1.1 (Hasil Audit Independen)
1. **Mengganti `pg_try_advisory_lock` dengan tabel `system_job_locks` (*atomic lease*):** `pg_try_advisory_lock` adalah *session lock* yang berisiko bocor permanen di Supabase Transaction Pooler (`PgBouncer :6543`). Tabel `system_job_locks` berbasis `locked_until` bekerja 100% aman di PgBouncer maupun PostgreSQL kantor.
2. **Tidak menyalahgunakan `audit_logs.related_entity_id` (`UUID`) untuk menyimpan tanggal `"YYYY-MM-DD"`:** kolom `last_success_run_date` (`VARCHAR(10)`) dan `last_run_summary` (`JSONB`) disimpan rapi di tabel `system_job_locks` yang sama.
3. **Menghindari ketergantungan melingkar (`DailyModule ↔ PointsModule`):** pembersihan draf yatim pada `PointDailySchedulerService` (`PointsModule`) menyuntikkan **`StorageService`** (dari `StorageModule` yang mandiri) + `PrismaService`, bukan mengimpor `WorkEvidenceService` dari `DailyModule`.
4. **Menghapus file fisik saat induk (`AdditionalWork` / `OvertimeReport`) dihapus:** sebelum `additionalWork.delete` dan `overtimeReport.delete`, daftar `storageKey` terkait diambil dulu dan dihapus fisiknya di storage setelah transaksi DB selesai.
5. **Build context root workspace pada `frontend/Dockerfile`:** karena `frontend/package-lock.json` tidak ada (memakai `package-lock.json` di root repo), `frontend/Dockerfile` memakai build context root (`.`) dengan `npm ci --workspace=frontend`.
6. **Mendukung jalur ganda `@Controller(['health', 'api/health'])`:** agar Docker internal dapat memanggil `/health/ready` dan domain frontend/Nginx/Vercel dapat memanggil `/api/health/ready` tanpa membocorkan detail kredensial/nama bucket.
7. **Menggunakan `JwtModule.registerAsync` + validasi startup sebelum `NestFactory.create`:** mencegah nilai default `JWT_SECRET` terevaluasi lebih dulu sebelum validasi produksi berjalan.
8. **Menggunakan paket resmi `@aws-sdk/client-s3` untuk `S3StorageAdapter`:** menggantikan penandatanganan AWS SigV4 manual agar 100% kompatibel dengan Cloudflare R2, MinIO, dan AWS S3; sekaligus mendukung `SUPABASE_URL` maupun `SUPABASE_PROJECT_REF` serta menandai metode lama `generateSignedUrlPath` tiruan agar tidak menyesatkan.

---

## 3. Enam Keputusan Arsitektur & Operasional Fase 5

### Keputusan #1 — Arsitektur Penyimpanan Berkas Multi-Driver Lewat `STORAGE_DRIVER` *(DIKUNCI: Opsi A)*
- **Keputusan:** Menggunakan 3 driver resmi yang dipilih lewat 1 variabel lingkungan `STORAGE_DRIVER`:
  1. **`SUPABASE`** — REST API privat Supabase Storage memakai `fetch` bawaan Node 22 (mendukung `SUPABASE_URL` atau `SUPABASE_PROJECT_REF` + `SUPABASE_SERVICE_ROLE_KEY`).
  2. **`LOCAL_DISK`** — direktori/volume persisten server kantor (`LOCAL_STORAGE_DIR`), anti-path-traversal, bawaan untuk pengembangan lokal.
  3. **`S3`** — memakai paket resmi `@aws-sdk/client-s3` untuk Cloudflare R2, MinIO lokal, atau AWS S3.
  - Ditambah **cadangan baca otomatis dari kolom `file_data` lama (`DATABASE_LEGACY`)** agar data historis tidak pernah error saat dibaca.

### Keputusan #2 — Akses Berkas Lewat Endpoint Backend Terotentikasi + Validasi *Magic Bytes* *(DIKUNCI)*
- **Keputusan:** Bucket penyimpanan dijaga **100% privat**. Seluruh pratinjau dan unduhan tetap melewati `GET /api/daily/evidences/:id/file` yang dilindungi `AuthGuard` + `ScopeResolverService` + `X-Content-Type-Options: nosniff`. Unggahan wajib lolos validasi ukuran (`<= 5 MB`), daftar MIME, dan pemeriksaan byte awal isi berkas (*magic bytes*). Penghapusan bukti/induk ikut menghapus file fisik di storage, dan draf yatim `> 24 jam` dibersihkan otomatis tiap `00:15 WIB`.

### Keputusan #3 — Penguncian `CORS` Ketat di Produksi *(DIKUNCI)*
- **Keputusan:** Saat `NODE_ENV=production`, `localhost` dan `*.vercel.app` **dimatikan secara bawaan**; hanya alamat persis pada `FRONTEND_URL` yang diizinkan. Disediakan sakelar opsional `ALLOW_VERCEL_PREVIEW_CORS=true` (bawaan `false`) khusus bila suatu saat perlu menguji tautan preview Vercel. Pada server uji Render, pastikan `FRONTEND_URL` diisi tepat `https://dutamedia-workpulse.vercel.app`.

### Keputusan #4 — Validasi Startup Ketat (*Fail-Fast*) di Produksi *(DIKUNCI)*
- **Keputusan:** Khusus saat `NODE_ENV=production`, backend wajib menolak menyala dengan pesan jelas apabila `JWT_SECRET` kosong / `< 32` karakter / masih nilai default, `DATABASE_URL` kosong atau memakai `localhost:5432/workpulse_dev`, `FRONTEND_URL` kosong, atau variabel wajib `STORAGE_DRIVER` aktif belum lengkap. Pengembangan lokal & unit test tidak terganggu.

### Keputusan #5 — Pengunci Job Atomik PostgreSQL (`system_job_locks`), *Startup Catch-Up*, & Paket Deploy Kantor *(DIKUNCI)*
- **Keputusan:** Menggunakan tabel `system_job_locks` (*atomic lease* aman untuk PgBouncer `:6543`) pada `BlockerEscalationWorker` dan `PointDailyScheduler`, mekanisme *startup catch-up* non-blocking bila server menyala setelah `00:15 WIB` dan jadwal hari itu belum berjalan, penguatan `/health/ready` & `/api/health/ready` (`database` + `storage`), paket produksi Docker (`frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.prod.yml`, audit `backend/Dockerfile`), serta skrip *backup/restore* PostgreSQL otomatis dengan retensi 14 hari.

### Keputusan #6 — Target Infrastruktur Produksi & Uji Live Supabase Storage *(DIKUNCI — 29 Des 2026)*
1. **Fokus infrastruktur produksi perusahaan:** Kemungkinan besar **tidak** memakai Render, Vercel, maupun Supabase — melainkan server/VPS kantor mandiri berbasis Docker + Nginx + PostgreSQL + volume penyimpanan persisten (`STORAGE_DRIVER=LOCAL_DISK` atau `S3`). Oleh karena itu panduan operasi produksi difokuskan utamanya ke pemasangan mandiri berbasis Docker Compose tanpa ketergantungan vendor cloud.
2. **Uji live lingkungan pengembangan saat ini (Render + Supabase):** Tetap mendukung penuh `STORAGE_DRIVER=SUPABASE` sehingga di Render uji live dapat langsung diverifikasi end-to-end dengan menambahkan `STORAGE_DRIVER=SUPABASE`, `SUPABASE_URL`/`SUPABASE_PROJECT_REF`, dan `SUPABASE_SERVICE_ROLE_KEY`.
3. **Nama resmi perusahaan:** Penggantian nama perusahaan dari `PT Dutamedia Mandiri Pratama` ke nama resmi perusahaan dilakukan serentak di **Fase 7 (`R-03`)**.

---

## 4. Rencana Langkah Kerja Detail Fase 5 (5 Siklus Berurutan: `5.1` → `5.5`)

Setiap siklus mengikuti 7 langkah standar pengerjaan (*SOP Eksekusi*) dan tidak boleh melompati urutan.

---

### Siklus 5.1 — Fondasi Skema Database & Mesin Penyimpanan Berkas Multi-Driver (`L-03`)
**Tujuan:** Menambahkan kolom metadata storage pada `WorkEvidence`, tabel `system_job_locks` (sekalian dalam 1 migrasi bersih), mesin penyimpanan multi-driver, dan penyelarasan bucket privat Supabase.

1. **Migrasi Database Non-Destruktif (`backend/prisma/schema.prisma` + migrasi SQL `20261229040000_fase5_storage_and_job_locks`):**
   - Tambah enum `EvidenceStorageProvider` (`DATABASE_LEGACY`, `LOCAL_DISK`, `SUPABASE`, `S3`).
   - Tambah 3 kolom opsional pada `WorkEvidence`:
     - `storageProvider EvidenceStorageProvider? @map("storage_provider")`
     - `storageBucket   String?                  @map("storage_bucket") @db.VarChar(120)`
     - `storageKey      String?                  @map("storage_key") @db.VarChar(500)`
     - Indeks: `@@index([storageKey], map: "idx_work_evidences_storage_key")`
     - Indeks tambahan untuk pembersihan draf yatim cepat: `@@index([createdAt], map: "idx_work_evidences_created_at")`
   - Kolom `fileData Bytes?` tetap dipertahankan sementara untuk membaca data historis secara aman.
   - Tambah model ringan `SystemJobLock` (`@@map("system_job_locks")`):
     - `jobName String @id @map("job_name") @db.VarChar(80)`
     - `lockedBy String? @map("locked_by") @db.VarChar(120)`
     - `lockedUntil DateTime? @map("locked_until") @db.Timestamptz()`
     - `lastSuccessRunDate String? @map("last_success_run_date") @db.VarChar(10)`
     - `lastSuccessAt DateTime? @map("last_success_at") @db.Timestamptz()`
     - `lastRunSummary Json? @map("last_run_summary") @db.JsonB`
     - `updatedAt DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz()`
2. **Pasang Paket Resmi S3:**
   - Tambahkan `@aws-sdk/client-s3` pada workspace `backend` (`npm install --workspace=backend @aws-sdk/client-s3`) khusus untuk `S3StorageAdapter`.
3. **Bangun Modul Penyimpanan (`backend/src/common/storage/`):**
   - `storage-provider.interface.ts`: antarmuka `ObjectStorageProvider` (`provider`, `bucket`, `upload`, `download`, `delete`, `healthCheck`).
   - `utils/file-magic-bytes.util.ts`: validasi byte awal isi berkas asli:
     - `image/png` (`89 50 4E 47 0D 0A 1A 0A`), `image/jpeg` (`FF D8 FF`), `image/webp` (`RIFF....WEBP`), `application/pdf` (`%PDF-`), `DOCX`/`XLSX` (`50 4B 03 04` / `50 4B 05 06` / `50 4B 07 08`), `TXT`/`MD` (tolak byte NUL `0x00` yang menandakan berkas biner/eksekusi menyamar).
   - `adapters/supabase-storage.adapter.ts`: REST API Supabase Storage (mendukung `SUPABASE_URL` langsung maupun `SUPABASE_PROJECT_REF` otomatis → `https://${ref}.supabase.co`), autentikasi `Bearer` + `apikey` (`SUPABASE_SERVICE_ROLE_KEY`), batas waktu 15 detik, `healthCheck()` mengecek endpoint metadata bucket privat.
   - `adapters/local-disk-storage.adapter.ts`: simpan ke `LOCAL_STORAGE_DIR` (bawaan `./uploads/workpulse-evidence`), pengamanan ketat anti-path-traversal (`path.resolve` wajib di dalam root), `healthCheck()` memverifikasi izin tulis/baca direktori.
   - `adapters/s3-storage.adapter.ts`: memakai `@aws-sdk/client-s3` (`PutObjectCommand`, `GetObjectCommand`, `DeleteObjectCommand`, `HeadBucketCommand`) mendukung `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_FORCE_PATH_STYLE`.
   - Perbarui `storage.service.ts`:
     - Memilih driver aktif dari `STORAGE_DRIVER` (`SUPABASE` | `LOCAL_DISK` | `S3`, bawaan `LOCAL_DISK` di non-produksi).
     - Membentuk `storageKey` aman: `evidences/YYYY/MM/<userId>/<uuid>.<ext>`.
     - Menyediakan `uploadWorkEvidence`, `downloadWorkEvidence`, `deleteWorkEvidence` (aman bila objek sudah tidak ada / `404`), `healthCheck`, dan `validateWorkEvidenceFile` (termasuk cek `buffer` *magic bytes*).
     - Memberi keterangan jelas `@deprecated` pada `generateSignedUrlPath` lama agar tidak menyesatkan (tetap menjaga kompatibilitas test lama).
4. **Perbarui `scripts/setup-storage.js`:**
   - Selaraskan bucket privat `workpulse-evidence` agar `public = false`, `file_size_limit = 5242880` (`5 MB`), dan `allowed_mime_types` mencakup seluruh **8 tipe resmi WorkPulse** (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `text/plain`, `text/markdown`).
5. **Unit Test Siklus 5.1:**
   - `file-magic-bytes.util.spec.ts`, `storage-adapters.spec.ts`, dan pembaruan `storage.service.spec.ts`.

---

### Siklus 5.2 — Integrasi `WorkEvidenceService`, Hapus Fisik Cascade, & Pembersihan Draf Yatim (`L-03`)
**Tujuan:** Mengalihkan 100% alur unggah/unduh/hapus bukti ke *Object Storage* tanpa kebocoran berkas fisik dan tanpa *circular dependency*.

1. **Perbarui `backend/src/daily/services/work-evidence.service.ts`:**
   - `uploadDraftEvidence`: validasi ukuran + MIME + *magic bytes* → unggah ke driver aktif → simpan metadata (`storageProvider`, `storageBucket`, `storageKey`, **`fileData: null`**). Jika `prisma.workEvidence.create` gagal, otomatis hapus kembali objek di storage pada blok `catch`.
   - `getEvidenceFileForDownload`: cek `AuthGuard` + `ScopeResolverService` → jika `storageKey` & `storageProvider` ada (bukan `DATABASE_LEGACY`), unduh dari `storageService.downloadWorkEvidence(...)`; jika baris lama (`fileData != null`), tetap baca dari `fileData`; jika keduanya kosong, kembalikan `404`.
   - `deleteEvidence`: hapus baris DB sesuai aturan anti-backdating, lalu hapus berkas fisik di storage (kegagalan hapus fisik dicatat log tanpa mematahkan hasil hapus DB).
   - Tambah helper publik `cleanupStorageObjects(evidences)` untuk dipakai saat penghapusan induk.
2. **Hapus Fisik pada Penghapusan Induk (`AdditionalWork` & `OvertimeReport`):**
   - Di `daily.service.ts` (`deleteAdditionalWork`) dan `overtime-report.service.ts` (`deleteOvertimeReport`): sebelum menghapus induk di DB, ambil daftar `{ storageProvider, storageBucket, storageKey }` dari `work_evidences` milik induk tersebut → hapus di DB → setelah DB commit sukses, panggil `storageService.deleteWorkEvidence(...)` untuk setiap berkas fisik.
3. **Pembersihan Otomatis Draf Yatim (`> 24 jam`) Tanpa Impor Melingkar:**
   - Impor `StorageModule` ke `PointsModule` (modul utilitas searah, **0 ketergantungan melingkar**).
   - Di `PointDailySchedulerService.runDailyMaintenanceJob()` (`00:15 WIB`), tambahkan tahap pembersihan berkas `work_evidences` yang `commitmentId = null`, `additionalWorkId = null`, `overtimeReportId = null`, dan `createdAt < now - 24 jam` → hapus berkas fisik di storage + hapus baris DB, laporkan `orphanEvidencesPurged` di ringkasan log harian.
4. **Unit Test Siklus 5.2:**
   - Perbarui `work-evidence.service.spec.ts`, `daily.service.spec.ts`, `overtime-report.service.spec.ts`, dan `point-daily-scheduler.service.spec.ts` (uji unggah ke storage, rollback saat DB error, fallback `fileData` lama, hapus fisik pada hapus bukti & hapus induk, dan pembersihan draf yatim tanpa menyentuh bukti yang sudah tertaut).

---

### Siklus 5.3 — Penguatan Startup Produksi, `CORS` Ketat, Cookie, & `/health/ready` (`L-04`)
**Tujuan:** Menutup seluruh celah konfigurasi keamanan produksi dan memastikan `/health/ready` serta `/api/health/ready` akurat.

1. **Validator Startup & CORS (`backend/src/common/config/production-env.validator.ts`):**
   - `validateProductionEnvironment(env)`: khusus `NODE_ENV === 'production'`, memvalidasi `JWT_SECRET` (`>= 32` karakter, bukan default/placeholder), `DATABASE_URL` (bukan dev localhost), `FRONTEND_URL` (minimal 1 URL `https://` sah), dan variabel wajib `STORAGE_DRIVER` aktif (`SUPABASE`: `SUPABASE_URL` atau `SUPABASE_PROJECT_REF` + `SUPABASE_SERVICE_ROLE_KEY`; `S3`: `STORAGE_ENDPOINT` + `STORAGE_ACCESS_KEY` + `STORAGE_SECRET_KEY` + `STORAGE_BUCKET`).
   - `isCorsOriginAllowed(origin, env)`: tanpa `origin` diizinkan; daftar `FRONTEND_URL` persis diizinkan; `localhost`/`127.0.0.1` hanya non-produksi; `*.vercel.app` hanya non-produksi atau bila `ALLOW_VERCEL_PREVIEW_CORS === 'true'`.
2. **Perbarui `main.ts`, `auth.module.ts`, `auth.controller.ts`, dan `prisma.service.ts`:**
   - `main.ts`: panggil `validateProductionEnvironment(process.env)` di baris paling awal `bootstrap()` sebelum `NestFactory.create(AppModule)`, dan gunakan `isCorsOriginAllowed`.
   - `auth.module.ts`: ganti `JwtModule.register(...)` menjadi `JwtModule.registerAsync({ useFactory: ... })` yang menolak nilai fallback di `NODE_ENV === 'production'`.
   - `prisma.service.ts`: tolak fallback `localhost:5432/workpulse_dev` saat `NODE_ENV === 'production'`.
   - `auth.controller.ts` (`logout`): `clearCookie` menyertakan atribut `{ httpOnly, secure: isProd, sameSite: 'strict', path: '/' }` identik dengan saat `res.cookie`.
3. **Perkuat `backend/src/health/health.controller.ts` & `health.module.ts`:**
   - Ubah rute menjadi `@Controller(['health', 'api/health'])` agar terjangkau baik secara internal Docker (`/health/ready`) maupun lewat proxy Nginx/Vercel (`/api/health/ready`).
   - Impor `StorageModule` ke `HealthModule`, suntikkan `@Optional() StorageService` ke `HealthController`.
   - `GET /health/ready` (dan `/api/health/ready`) memeriksa `database` (`SELECT 1`) dan `storage` (`storageService.healthCheck()`) — kembalikan `200 OK` jika keduanya `up` atau `503` jika salah satu `down`, tanpa membocorkan nama bucket, URL, maupun kredensial.
4. **Unit Test Siklus 5.3:**
   - `production-env.validator.spec.ts` dan pembaruan `health.controller.spec.ts`.

---

### Siklus 5.4 — Ketahanan Penjadwal 24 Jam (Tabel `system_job_locks` + *Startup Catch-Up*) (`L-04`)
**Tujuan:** Menjamin penjadwal 5 menit dan `00:15 WIB` anti-dobel di Supabase PgBouncer maupun PostgreSQL kantor, dan otomatis mengejar bila server sempat mati melewati `00:15 WIB`.

1. **Layanan Pengunci Job Atomik (`backend/src/common/concurrency/system-job-lock.service.ts`):**
   - `acquireLease(jobName, leaseSeconds)`: 1 query atomik `INSERT INTO system_job_locks ... ON CONFLICT (job_name) DO UPDATE SET locked_by = ..., locked_until = ... WHERE locked_until IS NULL OR locked_until < NOW() RETURNING job_name`.
   - `releaseLease(jobName, ownerToken)`: hanya melepas jika `locked_by = ownerToken`.
   - `recordDailySuccess(jobName, runDateStr, summary)`: memperbarui `last_success_run_date`, `last_success_at`, dan `last_run_summary`.
   - `hasSucceededOnDate(jobName, runDateStr)`: memeriksa apakah pemeliharaan harian untuk tanggal WIB tertentu sudah pernah selesai.
   - Fallback aman bila berjalan di unit test dengan mock Prisma sederhana.
2. **Terapkan pada Kedua Penjadwal:**
   - `BlockerEscalationWorkerService.handleScheduledEvaluation()`: memakai lease `blocker_escalation_5m` (masa lease `4 menit`).
   - `PointDailySchedulerService`:
     - Memakai lease `point_daily_maintenance` (masa lease `15 menit`).
     - Setelah `runDailyMaintenanceJob()` selesai sukses, memanggil `recordDailySuccess('point_daily_maintenance', summary.runDate, summary)`.
     - Implementasi `OnApplicationBootstrap`: khusus di luar unit test (`!VITEST && NODE_ENV !== 'test'`), menunggu 10 detik non-blocking lalu mengecek apakah jam WIB saat ini sudah `>= 00:15` dan `hasSucceededOnDate('point_daily_maintenance', todayStr)` masih `false` — bila iya, jalankan `runDailyMaintenanceJob()` 1 kali di latar belakang melalui pengunci atomik.
3. **Unit Test Siklus 5.4:**
   - `system-job-lock.service.spec.ts` dan penambahan kasus *startup catch-up* di `point-daily-scheduler.service.spec.ts`.

---

### Siklus 5.5 — Paket Deploy Server Kantor 24 Jam, Skrip Backup/Restore DB, & Verifikasi Penuh (`L-04`)
**Tujuan:** Menyediakan paket produksi siap pasang di server kantor dan membuktikan seluruh Fase 5 lulus 100% pada tes otomatis maupun uji live.

1. **Paket Docker & Nginx Siap Produksi:**
   - Audit & rapikan `backend/Dockerfile`: pastikan direktori penyimpanan lokal (`/app/uploads`) dibuat dan dimiliki user `node`, build Prisma 7 mulus, serta `HEALTHCHECK` mengarah ke `/health/live`.
   - Buat `frontend/Dockerfile` (build context root repo `.`: menyalin `package.json`, `package-lock.json`, `frontend/package.json` → `npm ci --workspace=frontend` → `npm run build:frontend` → `nginx:1.27-alpine`).
   - Buat `frontend/nginx.conf`: reverse proxy `/api/` dan `/health/` ke `http://backend:3000`, `client_max_body_size 10m`, SPA fallback `try_files $uri $uri/ /index.html;`, header keamanan (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`), dan caching aset statis.
   - Buat `docker-compose.prod.yml` di root proyek: layanan `postgres` (PostgreSQL 16 Alpine + volume `pgdata_prod` + healthcheck), `backend` (volume `evidence_storage_prod` untuk `LOCAL_DISK`, `restart: unless-stopped`, rahasia wajib lewat `${VAR:?wajib diisi}` tanpa sandi contoh), dan `frontend` (Nginx, `restart: unless-stopped`).
   - Perbarui `.env.production.example` agar 100% sinkron (`STORAGE_DRIVER`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LOCAL_STORAGE_DIR`, `ALLOW_VERCEL_PREVIEW_CORS`, `GLOBAL_RATE_LIMIT=400`, `AI_CONFIG_ENCRYPTION_KEY`, dll.).
2. **Skrip *Backup* & *Restore* PostgreSQL Terjadwal + Panduan Operasi:**
   - `scripts/backup-db.sh` (Linux/VPS kantor) dan `scripts/backup-db.ps1` (Windows): `pg_dump --format=custom --no-owner --no-privileges`, validasi ukuran berkas hasil `> 0 byte`, dan rotasi otomatis retensi 14 hari (`BACKUP_RETENTION_DAYS`).
   - `Dokumen-Rencana-Final-Launch/Panduan-Operasi-Server-Produksi-dan-Backup-WorkPulse.md`: langkah pasang Docker Compose di server kantor, konfigurasi HTTPS, jadwal cron `backup-db.sh` jam `02:00 WIB`, prosedur uji *restore*, cara ganti `STORAGE_DRIVER`, serta pengingat 4 syarat produksi AI dari `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md`.
3. **Quality Gate & Uji Live Fase 5:**
   - **Tes Otomatis & Build:** `npm run test:backend` (100% lulus), `npm run build:backend` (`0` error), `npm run test:frontend` (100% lulus), `npm run build:frontend` (`0` error).
   - **Migrasi & Bucket Supabase Live:** terapkan migrasi SQL ke Supabase live dan jalankan `scripts/setup-storage.js` agar bucket privat `workpulse-evidence` mendukung ke-8 tipe MIME resmi (batas `5 MB`).
   - **Uji Live End-to-End (Browser & API):**
     1. Cek `GET /api/health/ready` → `200 OK`, `checks.database: "up"`, `checks.storage: "up"`.
     2. Unggah berkas bukti nyata (**PNG**, **PDF**, dan **DOCX**) pada formulir harian → verifikasi di DB live: `storage_provider = 'SUPABASE'`, `storage_key` terisi, **`file_data IS NULL`**.
     3. Unggah berkas palsu (file teks yang diganti ekstensinya menjadi `.png`) → verifikasi **ditolak (`400`)** oleh validasi *magic bytes*.
     4. Pratinjau & unduh berkas oleh pemilik dan atasan langsung → **berhasil (`200`)**; akses oleh karyawan divisi lain → **ditolak (`403`)**.
     5. Hapus berkas bukti draf **dan** hapus `AdditionalWork` yang punya bukti file → verifikasi baris DB **dan** file fisik di bucket privat Supabase **keduanya terhapus**.
     6. Uji permintaan lintas-origin dari origin tak terdaftar (`https://situs-palsu.vercel.app`) → verifikasi **ditolak oleh CORS**.

---

## 5. Daftar Risiko Utama & Pencegahannya

| Risiko | Dampak | Pencegahan di v1.1 |
|---|---|---|
| Deploy Render gagal boot karena validator *fail-fast* | Backend tidak menyala setelah push | Sebelum push Siklus 5.3 ke produksi Render, verifikasi daftar variabel wajib di Render (`JWT_SECRET`, `DATABASE_URL`, `FRONTEND_URL`, serta variabel `STORAGE_DRIVER` aktif). |
| Unggahan `.docx`/`.xlsx`/`.md` ditolak Supabase | Karyawan gagal melampirkan bukti dokumen | Jalankan `scripts/setup-storage.js` terbaru ke Supabase live sebelum uji unggah. |
| Lock penjadwal macet di Supabase PgBouncer `:6543` | Penjadwal harian & eskalasi berhenti | Memakai tabel `system_job_locks` (*atomic lease* berbasis waktu), bukan `pg_try_advisory_lock`. |
| File lama yang sempat disimpan di `file_data` tidak bisa dibuka | Error `404` pada riwayat lama | `getEvidenceFileForDownload` selalu punya cadangan baca `file_data` jika `storageKey` kosong. |
| `frontend/Dockerfile` gagal build karena tidak ada `frontend/package-lock.json` | Build Docker kantor gagal | Memakai build context root workspace (`.`) dengan `package-lock.json` root dan `npm ci --workspace=frontend`. |
| `docker-compose.prod.yml` memakai sandi contoh | Celah keamanan saat dipasang di kantor | Seluruh rahasia wajib dibaca dari `.env.production` dengan `${VAR:?wajib diisi}` tanpa sandi hardcoded. |
| File terproteksi ikut berubah/ter-commit | Melanggar aturan proyek | Seluruh berkas UAT lama, `Panduan-Serah-Terima/*`, dan `.gitignore` tidak disentuh sama sekali. |
