# Dokumen Diagram Teknis Sistem WorkPulse

**Badan Usaha:** CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)  
**Alamat Kantor:** Ruko Permata Tunggulwulung, Jl. Akordion No. Kav. 10–11, Tunggulwulung, Lowokwaru, Kota Malang, Jawa Timur – 65143  
**Cakupan Teknis:** Kode dan skema database aktual (`41` model tabel PostgreSQL, `28` migrasi, divisi & bagan posisi dinamis bawaan `8` divisi & `28` posisi resmi, `4` status karyawan, `3` mode validasi poin, `16` kategori & `9` dampak Blocker, penyimpanan berkas *Object Storage* privat, serta saluran Email & Telegram Bot).

---

## 1. DFD Level 0 (Diagram Konteks) & DFD Level 1 (7 Proses Utama)

Diagram Aliran Data (*Data Flow Diagram*) berikut menggambarkan batas sistem WorkPulse, seluruh aliran masukan dan keluaran antara 5 kelompok peran internal perusahaan (`Karyawan & Magang`, `Atasan / Supervisor / PM / Head`, `HRGA & Corporate Legal`, `Direktur / CEO`, `Admin Sistem`), 3 layanan eksternal (`Layanan AI API`, `Layanan Email Kantor`, `Telegram Bot API`), serta 7 proses inti bisnis.

![DFD Level 0 — Diagram Konteks Sistem WorkPulse](gambar/DFD-Level-0.png)

### Ringkasan 7 Proses Utama pada DFD Level 1

| Kode | Nama Proses | Fungsi Utama | Penyimpanan Data Utama |
|---|---|---|---|
| **1.0** | Otentikasi & Struktur Organisasi | Login, undangan 72 jam ke `Email Pribadi`, reset sandi, divisi dinamis, bagan & posisi jabatan, penugasan karyawan, proyek, `Reviewer Sementara`, & 8 Kebijakan | `users`, `user_invitations`, `sessions`, `organization_divisions`, `organization_positions`, `organizational_assignments`, `temporary_reviewer_assignments`, `policies` |
| **2.0** | Laporan Harian 4 Tab & Bukti | `Morning Commitment`, `Additional Work`, `EOD Outcome`, `Laporan Lembur` terpisah, bukti *Before–After* di *Object Storage*, & Koreksi | `daily_accountability_records`, `commitments`, `additional_work`, `overtime_reports`, `work_evidences`, `correction_requests` |
| **3.0** | Pengelolaan & Eskalasi Blocker | Pelaporan 16 kategori & 1–3 dampak, penentuan penanggung jawab otomatis (`Penanggung Jawab Kategori` / PM / Atasan), Jeda SLA sah, `Beri Bantuan`, & eskalasi | `blocker_categories`, `blocker_impacts`, `blocker_category_owners`, `blocker_tickets`, `blocker_dependencies`, `blocker_pause_logs`, `support_contributions` |
| **4.0** | Mesin Hitung & Persetujuan Poin | Penghitungan poin pasti (`Low/Medium/High/Very High`), bonus prioritas/lembur/tanggal merah/disiplin/Blocker, pengurangan pasti, pemeriksaan atasan, klarifikasi 2 hari kerja | `point_ledger_entries`, `point_disputes`, `point_integrity_alerts` |
| **5.0** | Modul Rekomendasi Bobot AI | Opsional 3 Mode (`Mode 1`, `Shadow Mode`, `Mode 2`), penyaringan data pribadi, *cache* 24 jam, batas kuota harian, & pemutus gangguan otomatis (*circuit breaker*) | `ai_provider_configs`, `ai_weight_evaluations`, `work_weight_examples` |
| **6.0** | Notifikasi Luar & Pengingat | Pengiriman 12 pemicu resmi ke Pusat Notifikasi, Email (SMTP/Brevo/Resend), & Telegram Bot (tautan 1 klik via *webhook* rahasia) | `notifications`, `notification_channel_configs`, `telegram_link_tokens` |
| **7.0** | Laporan, Kepatuhan, & Tutup Buku | `Pulse Dashboard`, `Laporan Eksekutif` 4 tab + CSV, `Pencatatan Cuti Resmi` & `Manajemen Dispensasi` satu pintu HRGA, `Catatan Coaching`, Cron `00:15 WIB`, & Tutup Buku Hari Kerja ke-3 | `leave_requests`, `bounded_exemptions`, `compliance_events`, `manager_notes`, `monthly_point_closings`, `audit_logs`, `system_job_locks` |

![DFD Level 1 — 7 Proses Utama & Penyimpanan Data WorkPulse](gambar/DFD-Level-1.png)

---

## 2. Diagram Arsitektur Produksi 24 Jam

Arsitektur produksi WorkPulse dirancang agar berjalan stabil 24 jam sehari pada domain resmi `https://workpulse.dutamedia.com`, mudah dipantau lewat `/api/health/ready` (dan `/api/health/live`), aman dengan enkripsi `AES-256-GCM` untuk seluruh kunci rahasia, dan **100% portabel** (siap dijalankan pada server Docker/Nginx internal kantor maupun layanan cloud cukup dengan mengubah variabel lingkungan `.env` tanpa mengubah kode aplikasi).

![Diagram Arsitektur Produksi 24 Jam WorkPulse](gambar/Arsitektur-Produksi-24-Jam.png)

### Ringkasan Lapisan Infrastruktur & Keamanan

| Lapisan | Komponen Aktif | Mekanisme Keamanan & Keandalan |
|---|---|---|
| **Antarmuka Web (SPA)** | Vue 3 + TypeScript + Vite (Vercel / Nginx kantor) | Cookie sesi `HttpOnly`, penjaga rute per peran, CORS terkunci (`ALLOW_VERCEL_PREVIEW_CORS=false`). |
| **Layanan Backend & Cron** | NestJS + Prisma ORM v7 (Render / server Node.js kantor) | Sandi `Argon2id`, `Helmet`, *rate-limit*, penjadwal Cron 5-menitan & `00:15 WIB` terkunci atomik di `system_job_locks` dengan pemulihan otomatis (*catch-up*). |
| **Basis Data Relasional** | PostgreSQL 16 (41 model tabel + 6 trigger `trg_no_backdating`) | Buku besar poin *append-only* + kunci anti-ganda `idempotency_key`; *backup* harian terenkripsi. |
| **Penyimpanan Berkas** | *Object Storage* Privat (`SUPABASE` / `S3` / `LOCAL_DISK`) | Validasi *magic bytes* & batas `≤ 5 MB`; berkas hanya dapat diunduh melalui `/api/v1/daily/evidences/:id/file` yang memeriksa hak akses pengguna. |
| **Integrasi Eksternal** | AI API, Email (SMTP/Brevo/Resend), & Telegram Bot API | Seluruh kunci rahasia dienkripsi `AES-256-GCM` di database; masing-masing saluran memiliki pemutus gangguan mandiri agar gangguan pihak luar tidak memengaruhi aplikasi utama. |

---

## 3. Entity-Relationship Diagram (ERD) Lengkap — 41 Model Tabel

Seluruh 41 model tabel di `backend/prisma/schema.prisma` dikelompokkan menjadi **3 domain utama** agar setiap kolom kunci, tipe data, dan relasi antar tabel terbaca tajam saat dicetak pada ukuran A4.

### Peta Ringkas Lintas Domain (41 Model Tabel)

| Kelompok Domain | Jumlah Tabel | Peran Utama | Klasifikasi Saat Reset *Go-Live* (`R-03`) |
|---|---|---|---|
| **Domain 1 — Pengguna, Organisasi, Kebijakan, & Audit** | **15 tabel** | Identitas 30 akun, master divisi dinamis (`organization_divisions`), struktur posisi berjenjang (`organization_positions`), penugasan karyawan, proyek, `Reviewer Sementara`, 8 kebijakan, tanggal merah, cuti/dispensasi, & jejak audit | `policies`, `organization_divisions`, & `organization_positions` dipertahankan; master akun/penugasan/libur diganti data asli perusahaan; `sessions`, `invitations`, `leave`, `exemptions`, & `audit_logs` contoh dibersihkan. |
| **Domain 2 — Laporan Harian, Bukti Kerja, & Blocker** | **15 tabel** | Laporan harian 4 tab, bukti *Before–After*, koreksi, kepatuhan, catatan pembinaan, & ekosistem Blocker (16 kategori, 9 dampak, jeda, bantuan) | `blocker_categories` & `blocker_impacts` dipertahankan; `blocker_category_owners` diganti 11 PIC asli; seluruh tabel transaksi & berkas *Object Storage* contoh dibersihkan. |
| **Domain 3 — Sistem Poin, Modul AI, & Saluran Notifikasi** | **11 tabel** | Contoh bobot divisi aktif, buku besar poin, klarifikasi, peringatan integritas, tutup buku, konfigurasi & evaluasi AI, notifikasi, Telegram, & pengunci Cron | `ai_provider_configs` & `notification_channel_configs` dipertahankan; `work_weight_examples` diisi contoh bawaan divisi aktif (`8/8 Siap`); seluruh transaksi poin, evaluasi AI, notifikasi, & token dibersihkan. |
| **TOTAL KESELURUHAN** | **41 tabel** | **26 tabel transaksi · 10 tabel master · 5 tabel konfigurasi** | **100% terverifikasi terhadap `backend/prisma/schema.prisma`** |

### 3A. ERD Domain 1 — Pengguna, Struktur Organisasi, Kebijakan, & Audit (15 Tabel)

![ERD Domain 1 — Pengguna, Organisasi, Kebijakan, dan Audit](gambar/ERD-Domain-1-Organisasi-dan-Kebijakan.png)

### 3B. ERD Domain 2 — Laporan Harian 4 Tab, Bukti Kerja, Kepatuhan, & Blocker (15 Tabel)

![ERD Domain 2 — Laporan Harian 4 Tab, Bukti Kerja, Kepatuhan, dan Blocker](gambar/ERD-Domain-2-Laporan-Harian-dan-Blocker.png)

### 3C. ERD Domain 3 — Sistem Poin, Modul AI, Saluran Notifikasi, & Penjadwal (11 Tabel)

![ERD Domain 3 — Sistem Poin, Modul AI, Saluran Notifikasi, dan Penjadwal](gambar/ERD-Domain-3-Sistem-Poin-AI-dan-Notifikasi.png)

---

## 4. Diagram Alur Persetujuan Sistem Poin (3 Mode Validasi Lengkap)

Diagram berikut menjelaskan alur keputusan lengkap sejak karyawan mengirim `Evaluasi Sore` (`EOD Outcome`) atau `Laporan Lembur`, pencabangan 3 mode validasi poin (`Mode 1 Manual Penuh`, `Uji Bayangan AI`, dan `Mode 2 Rekomendasi AI`), 6 syarat ketat persetujuan otomatis di Mode 2, pengaman gangguan otomatis (*auto-fallback*), pencatatan permanen 2 tanggal di `Catatan Riwayat Poin`, hak `Klarifikasi 2 Hari Kerja`, hingga penguncian `Tutup Buku Akhir Bulan`.

![Diagram Alur Persetujuan Sistem Poin 3 Mode](gambar/Alur-Persetujuan-Sistem-Poin-3-Mode.png)

### Matriks Ringkas Perbandingan 3 Mode Validasi Bobot

| Aspek | Mode 1 — Manual Penuh *(Bawaan)* | Mode 1 + Uji Bayangan *(Shadow Mode)* | Mode 2 — Rekomendasi AI |
|---|---|---|---|
| **Tombol Saran AI di Layar Karyawan** | Tidak tampil | Tidak tampil *(nol bias)* | Tampil *(bantuan non-mengunci)* |
| **Kotak Pembanding AI di Layar Atasan** | Tidak tampil | Tidak tampil *(nol bias)* | Tampil untuk pembanding cepat |
| **Tugas Biasa yang Cocok dengan Acuan** | Diperiksa atasan | Diperiksa atasan *(AI mencatat di belakang layar)* | **Sah Otomatis** jika 6 syarat ketat terpenuhi |
| **Tugas `Very High`, `Laporan Lembur`, & Pilihan Berbeda** | Diperiksa atasan | Diperiksa atasan | **Tetap wajib diperiksa atasan** |
| **Saat Penyedia AI Gangguan** | Tidak terpengaruh | Dialihkan diam-diam, laporan tetap jalan | **Otomatis kembali ke Mode 1** + notifikasi ke Direktur/Admin |
| **Syarat Pengaktifan di Produksi** | Langsung siap Hari ke-1 | Setelah `8/8` divisi `Siap Contoh` & Uji Akurasi `≥ 80%` | Setelah Akurasi Nyata `Shadow Mode` stabil `≥ 85%` |
