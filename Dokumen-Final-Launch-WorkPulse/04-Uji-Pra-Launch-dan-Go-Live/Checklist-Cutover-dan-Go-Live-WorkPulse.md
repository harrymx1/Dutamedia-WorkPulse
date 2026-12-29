# Daftar Periksa *Cutover* & *Go-Live* WorkPulse — CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)

**Kode Dokumen:** `WP-CUTOVER-GOLIVE-2026`  
**Target Lingkungan:** Frontend (`https://dutamedia-workpulse.vercel.app`) · Backend (`https://dutamedia-workpulse-backend.onrender.com`) · PostgreSQL & Object Storage (`Supabase` / Server Kantor)

---

## Tahap 1 — Persiapan H-3 s.d. H-2 (Konfigurasi Lingkungan & Persetujuan Akhir)
- [ ] **Verifikasi 30 Akun Final** di `backend/prisma/data/company-production-data.ts` (sudah 100% lengkap: 3 akun inti `ACTIVE_CORE` + 27 akun `INVITED`, termasuk `dhika@dutamedia.com`, `lisa@dutamedia.com` PIC `FINANCE`, `ikhsan@dutamedia.com` di `Delivery`, `hari.wibowo@dutamedia.com` sejajar di `Sales`, dan `sugito@dutamedia.com` dengan `personalEmail: gita@dutamedia.com`).
- [ ] **Konfirmasi 11 Penanggung Jawab Kategori Blocker** bersama Kepala Divisi terkait (dan siapkan daftar proyek aktif `Dio` & `Aisyaharani` bila ingin dimasukkan langsung di Hari ke-1).
- [ ] **Verifikasi Variabel Lingkungan Backend di Render:**
  - `COMPANY_DISPLAY_NAME="CV Cipta Duta Teknologi (Dutamedia)"`
  - `ALLOW_VERCEL_PREVIEW_CORS` *(tidak perlu ditambahkan — pastikan tidak bernilai `"true"` karena bawaan produksi sudah terkunci `false`)*
  - `STORAGE_DRIVER="SUPABASE"` *(atau `S3`/`LOCAL_DISK` bila pindah ke server kantor)*
  - `APP_PUBLIC_URL="https://dutamedia-workpulse.vercel.app"`
  - `BACKEND_PUBLIC_URL="https://dutamedia-workpulse-backend.onrender.com"`
  - `AI_CONFIG_ENCRYPTION_KEY` *(64 karakter hex permanen, salinan cadangan tersimpan aman di brankas tim IT/Manajemen)*
- [ ] **Verifikasi Deploy Terbaru:** Render (`Live`) dan Vercel (`Ready`), serta `GET /api/v1/health` mengembalikan `status: ok`, `database: ok`, dan `storage: ok`.

---

## Tahap 2 — *Cutover* & Simulasi Uji Nyata (H-1)
- [ ] **1. *Backup* Penuh Database Sebelum Pembersihan:** jalankan prosedur *backup* PostgreSQL terenkripsi sesuai `Dokumen-Rencana-Final-Launch/Panduan-Operasi-Server-Produksi-dan-Backup-WorkPulse.md`.
- [ ] **2. Jalankan `--dry-run` (Wajib 0 Error & `readyForLiveExecution: true`):**
  ```powershell
  Set-Location "d:\PKL Duta Media\Dutamedia-WorkPulse\backend"
  npx ts-node prisma/seed-production-company.ts --dry-run
  ```
- [ ] **3. Bersihkan Data Contoh & Impor 30 Akun Asli (`--confirm-wipe-dummy`):**
  *(Arahkan `--export-credentials-out` ke folder sementara **di luar repositori proyek**, misalnya `$env:TEMP`)*
  ```powershell
  npx ts-node prisma/seed-production-company.ts --confirm-wipe-dummy --export-credentials-out "$env:TEMP\wp-core-creds.json"
  ```
- [ ] **4. Serahkan 3 Kata Sandi Acak Akun Inti Secara Pribadi** (`admin@dutamedia.com`, `dhika@dutamedia.com`, `gita@dutamedia.com`) lalu minta ketiganya langsung mengganti kata sandi di `/profile`. Segera **hapus berkas `$env:TEMP\wp-core-creds.json`** setelah diserahkan.
- [ ] **5. Pastikan Saluran Email & Bot Telegram Resmi Kantor Aktif** di `/admin/notifications` (jalankan **`Uji Kirim Pesan Nyata`** untuk Email dan Telegram, pastikan Webhook Telegram berstatus `Aktif`).
- [ ] **6. Jalankan Simulasi Uji Nyata 12 Skenario** sesuai [Panduan-Simulasi-Uji-Nyata-Pra-Launch-CV-Cipta-Duta-Teknologi.md](Panduan-Simulasi-Uji-Nyata-Pra-Launch-CV-Cipta-Duta-Teknologi.md) sekaligus ambil 12 gambar final buku panduan dan cetak ulang PDF via `node scripts/render-docs-pdf.mjs --manuals`.
- [ ] **7. Bersihkan Seluruh Data Transaksi Uji Pasca-Simulasi (Mempertahankan 30 Akun Asli & Konfigurasi):**
  ```powershell
  npx ts-node prisma/seed-production-company.ts --confirm-wipe-transactions-only
  ```
- [ ] **8. Kunci Tanggal Mulai Poin & Kunci Keamanan Produksi:**
  - Di `/admin/policies` Bagian 8 (`Sistem Poin`), pastikan **`pointsEffectiveStartDate`** dikunci tepat pada **tanggal Hari ke-1 *Go-Live*** dan mode awal pada **`Mode 1 — Pemeriksaan Penuh Atasan`**.
  - Pasang variabel lingkungan **`PRODUCTION_LOCKED="true"`** di dashboard **Render** agar perintah hapus database produksi terkunci permanen.

---

## Tahap 3 — Peluncuran Resmi (*Go-Live* — Hari-H)
- [ ] **1. Kirim Undangan Aktivasi 72 Jam ke Seluruh 27 Akun `INVITED`:**
  ```powershell
  npx ts-node prisma/seed-production-company.ts --send-go-live-invitations --export-credentials-out "$env:TEMP\wp-invite-backup.json"
  ```
  *(Sistem otomatis mengirim email undangan resmi lewat konfigurasi Email Fase 6 dengan jeda 500 ms antar penerima — termasuk mengarahkan undangan Pak Sugito ke `gita@dutamedia.com` — dan menyimpan cadangan tautan di `$env:TEMP` bila ada alamat yang gagal kirim. Hapus berkas cadangan tersebut setelah seluruh aktivasi selesai.)*
- [ ] **2. Aktivasi Pendampingan Pak Sugito (`sugito@dutamedia.com`):** Kak Gita (HR & GA) mengaktifkan akun Pak Sugito dari tautan yang masuk ke `gita@dutamedia.com` bersama 1–2 pendamping tetap unit HR & GA.
- [ ] **3. Bagikan Paket Materi Sosialisasi ke Grup Kantor:**
  - `Infografis-Panduan-Harian-Karyawan-dan-Magang.png` & `Buku-Panduan-WorkPulse-Karyawan-dan-Magang.pdf` (untuk seluruh staf & magang).
  - `Infografis-Panduan-Pengawasan-Atasan-HRGA-dan-PM.png` & `Buku-Panduan-WorkPulse-Atasan-HRGA-dan-Pimpinan.pdf` (untuk Supervisor, PM, Head, HR & GA, dan Direktur).
- [ ] **4. Dampingi Aktivasi & Tautkan Telegram 1 Klik:** pastikan seluruh karyawan aktif sudah login dan berstatus Telegram **`Tersambung`** di `/admin/users` *(kecuali Pak Sugito)*.

---

## Tahap 4 — Pemantauan Minggu Pertama & Evaluasi Bulan ke-1 Uji Coba (H+1 s.d. H+30)
- [ ] **H+1 s.d. H+7:** Pantau `Riwayat Pengiriman` di `/admin/notifications`, pengingat harian pagi/sore, antrean `Blocker`, dan jadwal `Libur Pengganti Jadwal Shift` mingguan dari Head Ops (`Moch. Nasrulloh`) ke HR & GA (`Sagita Wulandari`) setiap Jumat sore.
- [ ] **H+7 s.d. H+14:** Bersama seluruh Kepala Divisi, tinjau dan perkaya daftar contoh nyata di **`Contoh Bobot Tugas`** (`/point-examples`).
- [ ] **Akhir Bulan ke-1 (Evaluasi Masa Uji Coba):**
  - Evaluasi ketercapaian target poin (`350 / 500`), kenyamanan jadwal *shift* Ops & Infra (apakah tetap satu pintu HRGA atau dibuka izin input terbatas ke Head Ops), pola pendampingan akun Pak Sugito (tetap didampingi atau `Dispensasi Permanen`), serta jadwal hari Sabtu Security & OB.
  - Putuskan bersama Direktur apakah tetap di **Mode 1** atau mulai menguji **Mode 1 + Uji Bayangan AI (*Shadow Mode*)** sesuai `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md`.
