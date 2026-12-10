# Dokumen Serah Terima Proyek (*Project Handover*) — Dutamedia WorkPulse

**Nama Proyek:** Dutamedia WorkPulse — Sistem Akuntabilitas Kerja Harian & Penanganan Kendala (*Blocker*)  
**Organisasi:** PT Dutamedia Mandiri Pratama  
**Tanggal Serah Terima:** 11 Desember 2026  
**Disusun Untuk:** Pimpinan / Stakeholder & Penanggung Jawab Pengembangan Berikutnya  
**Alamat Aplikasi Live:** `https://dutamedia-workpulse.vercel.app`  
**Alamat Server API Live:** `https://dutamedia-workpulse-backend.onrender.com`  
**Repositori Kode Sumber:** `https://github.com/harrymx1/Dutamedia-WorkPulse.git` (branch `main`)

---

## 1. Ringkasan Posisi Proyek Saat Ini

Sampai tanggal serah terima ini, **seluruh fitur inti aplikasi WorkPulse, seluruh perbaikan dari Presentasi ke-1 dan Presentasi ke-2 (Gelombang 1, 2A, 2B, dan 3), serta dokumen rancangan lengkap Sistem Poin Performa v1.5 telah 100% selesai, lulus pengujian otomatis maupun uji langsung di browser, dan aktif berjalan di server produksi.**

| Kelompok Pekerjaan | Cakupan Utama | Status Saat Serah Terima |
|---|---|---|
| **1. Aplikasi Inti WorkPulse (23 Menu)** | Autentikasi undangan 72 jam, Siklus Kerja Harian, Koreksi Laporan, Siklus Penanganan Blocker, Cuti & Dispensasi, Kepatuhan, Coaching, Notifikasi, Dashboard, Risiko Proyek, Laporan, Struktur Organisasi, Reviewer Sementara, & Kebijakan Terversi | **SELESAI 100% & LIVE** |
| **2. Revisi Tahap Pertama (Pasca-Pres #1)** | Bahasa kantor sehari-hari (`YELLOW`, `Beri Bantuan`, `Tutup Tiket`, `Lanjut dengan Mitigasi`), Bukti Kerja *Before–After* (*Smart Mandatory*), Master Kategori & Dampak Blocker Dinamis, Rantai Prasyarat (`A → B → C`) anti-siklus, & 3 Jenis Jeda + *Auto-Resume* | **SELESAI 100% & LIVE** |
| **3. Revisi Tahap Kedua — Gelombang 1, 2A, 2B, & 3** | Master Kategori 2 Tingkat tanpa Kode Sistem manual, Penanda `Carry-Over` Hari ke-1 vs Berulang, `Daily Team Pulse` + Deteksi `Indikasi Risiko Disembunyikan` + Pratinjau Foto *Before–After*, 4 Tab `Laporan Eksekutif` (termasuk Bantuan Lintas Tim & Beban Kerja Tim `Padat/Normal/Longgar`), serta Mesin `Jam Kerja Adil (09:00–17:00 WIB + Hari Libur)` vs `Darurat 24/7` + Eskalasi Otomatis Tiket Macet | **SELESAI 100% & LIVE** |
| **4. Rancangan Sistem Poin Performa (v1.5)** | Proposal aturan bisnis lengkap, analisis objektif Opsi 1 (Tanpa AI) vs Opsi 2 (Dengan AI), Lembar Persetujuan Stakeholder (11 Poin Keputusan), Panduan Presentasi, & Lampiran Teknis pemetaan skema/kode | **DOKUMEN FINAL SIAP DISETUJUI** |
| **5. Pekerjaan Lanjutan #1 (Gelombang 4)** | Sambungan Notifikasi Kritis ke Atasan via **Telegram Bot** *(+ slot Email SMTP opsional)* | **BELUM DIKERJAKAN** *(Spesifikasi siap)* |
| **6. Pekerjaan Lanjutan #2 (Gelombang 5)** | Penggantian akun contoh (*dummy*) dengan **Data Asli Perusahaan, Divisi, Struktur Organisasi, & Karyawan Dutamedia** + Skenario Uji Nyata | **BELUM DIKERJAKAN** *(Menunggu data final HRGA)* |
| **7. Pekerjaan Lanjutan #3 (Gelombang 6)** | **Implementasi Kode Sistem Poin Performa** (+ modul opsional AI hanya bila dipilih pimpinan) | **MENUNGGU TANDA TANGAN 11 POIN PDF v1.5** |

---

## 2. Daftar Lengkap 23 Menu & Kapabilitas yang Sudah Selesai dan Berjalan Live

Penanggung jawab berikutnya tidak perlu membangun ulang modul-modul di bawah ini karena seluruhnya sudah berjalan stabil di `frontend` maupun `backend`:

### A. Ruang Kerja Harian Karyawan (`Workspace`)
1. **`My Today — Komitmen Pagi` (`/daily/morning`):** Maksimal 3 komitmen fokus/hari, pengingat *Prioritas Kemarin Sore*, tarik draf tugas lanjutan kemarin (*Copy-Forward*) dengan pembeda visual **`Carry-Over · Hari ke-1`** vs **`Carry-Over Berulang · Hari ke-2+`**, bukti awal (*Before*) wajib cerdas (unggah berkas/gambar, tautan, atau centang tugas baru dari nol), status `GREEN / YELLOW / RED` (`RED` wajib tertaut tiket Blocker aktif + jalan pintas pembuatan tiket), opsi **`0 Komitmen`** ber-notifikasi langsung ke atasan, simpan draf lokal, serta penguncian otomatis sesuai jam *Cut-Off* dan status Cuti/Dispensasi Resmi.
2. **`My Today — Pekerjaan Tambahan` (`/daily/additional-work`):** Pencatatan tugas mendadak siang hari (`Penugasan Baru dari Atasan` dengan filter otomatis mengecualikan akun magang, `Perbaikan Error / Bug Kritis`, `Pengalihan Prioritas`, `Tugas Terlewat Dicatat Pagi`, `Komitmen Pagi Terlewat`), edit, dan hapus wajib alasan.
3. **`My Today — Evaluasi Sore / EOD` (`/daily/eod`):** Pelaporan hasil (`Selesai`, `Sebagian`, `Belum Selesai`, `Dibatalkan`) dan kelanjutan (`Lanjutkan Besok` / `Tidak Dilanjutkan`), **wajib bukti hasil (*After*)** untuk tugas `Selesai` dan `Sebagian` lengkap dengan pratinjau gambar langsung, perhitungan **`Saran Status Sistem`** otomatis, serta penguncian laporan harian setelah terkirim.
4. **`Lapor Blocker & Blocker Saya` (`/raise-blockers`):** Formulir pelaporan kendala dengan 16 kategori dalam 5 kelompok dinamis, pilihan 1–3 dampak, penentuan otomatis **`Mode Jam Kerja (09:00–17:00 WIB)`** vs **`Mode Darurat 24/7`** (otomatis aktif saat `Critical` + dampak `Layanan Langsung Pengguna`), pengarahan otomatis ke Penanggung Jawab Kategori (`DEC-017`) dengan kenaikan vertikal otomatis ke atasan saat PIC sedang cuti resmi (`DEC-014`), penautan kendala prasyarat (`Menunggu kendala tersebut selesai dulu` & `Sekadar berkaitan`), respons bantuan (`Tutup Tiket`, `Terima Bantuan Sebagian`, `Kembalikan Tiket`), serta fitur **`Edit Tiket`** (pindah divisi tujuan otomatis memindahkan PIC) dan **`Hapus Tiket`** wajib alasan selama tiket masih aktif.
5. **`Riwayat Saya` (`/daily/history`):** Arsip rekam kerja harian, penanda `Carry-Over`, pratinjau bukti kerja, riwayat cuti/dispensasi resmi, dan unduh CSV pribadi.
6. **`Koreksi Komitmen Pagi` (`/corrections/morning`) & `Koreksi Evaluasi Sore` (`/corrections/eod`):** Pemisahan **`Perubahan Minor`** (langsung diterapkan otomatis + catatan audit) dan **`Perubahan Material`** (masuk persetujuan Kepala Divisi, dilengkapi tombol **`Gunakan Draf Sebelumnya & Sesuaikan`** bila ditolak; batas 48 jam kerja untuk koreksi sore).
7. **`Notifikasi` (`/notifications`) & `Profil Saya` (`/profile`):** Pusat notifikasi dalam aplikasi dengan penyembunyian otomatis tautan halaman admin bagi staf biasa, isolasi penuh catatan `Rahasia Manajemen`, kartu identitas penugasan aktif, dan ganti kata sandi + cabut sesi perangkat lain.

### B. Pemantauan, Penanganan Kendala, & Keputusan Pimpinan (`Management`)
8. **`Pulse Dashboard & Daily Team Pulse` (`/dashboard`):** Filter periode (`Hari Ini`, `Pekan Ini`, `1 Bulan`), 4 kartu peringatan otomatis (**`Indikasi Risiko Disembunyikan`**, `Carry-Over Berulang Tanpa Blocker`, `Blocker Kritis / Lewat Batas Waktu`, & `Anggota Belum Lengkap Mengisi Laporan`), tab **`Output Tim Lengkap`** dengan modal **`Detail Output`** & pratinjau foto *Before–After*, tab **`Belum Submit`** (otomatis mengecualikan Direktur, System Admin, dan karyawan Cuti/Dispensasi Resmi), tab **`Carry-Over`** (`Tertahan Blocker Aktif` vs `Tanpa Blocker Sah`), panel **`Riwayat Bantuan Tim`** (bersih dari log teknis sistem), serta isolasi ketat per divisi bagi Kepala Divisi (`HEAD`).
9. **`Antrean Blocker` (`/blockers`):** Terbuka bagi atasan, pemimpin proyek, `Reviewer Sementara`, dan staf `Penanggung Jawab Kategori`. Mendukung `Terima & Tangani`, penelusuran rantai keterkaitan 2 arah + **penolakan otomatis saling menunggu 2 maupun 3 tingkat**, **3 jenis `Jeda Tiket`** (`Menunggu Pihak Eksternal`, `Menunggu Blocker Lain` dengan **aktif kembali otomatis / *Auto-Resume*** saat prasyarat tuntas, dan `Kondisi Internal` ber-pengaman ketat + notifikasi otomatis ke atasan langsung PIC), pergeseran batas waktu adil sesuai durasi jeda dan jam kerja kantor, tombol **`Ubah Mode Waktu`** (`Jam Kerja ↔ Darurat 24/7` wajib alasan min. 10 karakter), `Beri Bantuan`, `Lanjut dengan Mitigasi`, dan `Selesaikan`.
10. **`Penuaan & Eskalasi` (`/blockers/aging`):** Pemisahan kartu **`Dijeda Sementara`**, penanda merah **`Estimasi Jeda Lewat`** untuk jeda internal yang melewati janji lanjut, lencana `Jam Kerja` vs `Darurat 24/7`, serta mesin latar belakang (*Background Escalation Worker* setiap 5 menit) yang menaikkan `Eskalasi Lv. 1 / Lv. 2` otomatis pada tiket macet dan mengirim notifikasi ke Kepala Divisi hingga Direktur.
11. **`Catatan Coaching` (`/coaching`):** Pencatatan bimbingan/apresiasi 1-on-1 dengan template cepat dan 2 tingkat kerahasiaan (`Dibagikan ke Karyawan` vs `Rahasia Manajemen`).
12. **`Radar Risiko Proyek` (`/projects/risk`):** Skor kesehatan tiap proyek aktif beserta rincian kendala kritisnya.
13. **`Review Koreksi` (`/corrections/review`):** Layar perbandingan *Sebelum vs Diajukan* untuk menyetujui atau menolak koreksi material anggota divisi (termasuk dukungan `Reviewer Sementara`).
14. **`Laporan Eksekutif` 4 Tab Lengkap (`/reports`):** (1) *Kepatuhan & Kendala Unit Kerja*, (2) *Bantuan Lintas Tim* (matriks antardivisi, rekap penolong, log bersih), (3) *Kategori & Eskalasi* (deteksi pola kendala berulang & daftar siap eskalasi), dan (4) *Beban Kerja Tim* (`Tinggi / Padat`, `Normal / Seimbang`, `Rendah / Longgar` + rincian per anggota + filter status `Intern/Tetap`), lengkap dengan ekspor CSV & cetak PDF serta isolasi ketat per divisi untuk `HEAD`.

### C. Tata Kelola Perusahaan & Pengaturan Mandiri (`Administration`)
15. **`Kelola Pengguna` (`/admin/users`) & `Undangan Karyawan` (`/admin/invitations` + `/activate`):** Penerbitan token aktivasi 72 jam (64 karakter, di-hash SHA-256 di database), cabut token, kirim ulang token, aktivasi mandiri, serta nonaktifkan/aktifkan kembali akun (otomatis memutus sesi aktif).
16. **`Struktur Organisasi & Kewenangan Proyek` (`/admin/organization`):** Pemetaan jabatan, divisi, status (`PERMANENT / CONTRACT / INTERN`), garis atasan langsung (dilengkapi pendeteksi siklus melingkar & pelindung anti-backdating), serta pemetaan `Project Manager` vs `Escalation Reviewer` (wajib dua orang berbeda).
17. **`Reviewer Sementara` (`/admin/temporary-reviewers`):** Delegasi wewenang pemeriksaan berbatas tanggal dengan pembukaan dan penutupan hak akses menu secara instan.
18. **`Pencatatan Cuti Resmi` (`/admin/leaves`) & `Manajemen Dispensasi` (`/exemptions`):** Pencatatan satu pintu cuti resmi (menolak hari libur 0 hari kerja, jadwal bentrok, dan Cuti Tahunan untuk `Intern`) serta dispensasi bertanggal maupun **`Pengecualian Permanen`** (menyembunyikan menu komitmen harian sementara `Lapor Blocker` tetap terbuka).
19. **`Antrean Kepatuhan` (`/compliance`):** Pemantauan dan pencatatan tindak lanjut HRGA atas pola keterlambatan/ketidakpatuhan berulang (`3x`).
20. **`Kebijakan & Cut-off` (`/admin/policies`):** Pengaturan versi kebijakan jam batas pengisian laporan, jam operasional perhitungan kendala (`09:00–17:00 WIB`), **pengelolaan kalender Hari Libur Kantor (`CompanyHoliday`)**, penugasan `Pemilik Kebijakan`, serta unduh riwayat audit CSV.
21. **`Kategori & Dampak Blocker` (`/admin/blocker-taxonomy`):** Pengelolaan master kategori & dampak tanpa ketik kode sistem manual, pembuatan kelompok baru otomatis di atas `5. Lainnya`, penggeseran urutan 2 tingkat (*Kelompok → Kategori*) yang langsung sinkron ke seluruh aplikasi.
22. **`Saluran Notifikasi` (`/admin/notifications`):** Pemantauan status saluran, matriks pemicu notifikasi, dan instrumen uji kirim notifikasi.

---

## 3. Rincian 3 Pekerjaan yang Belum Dikerjakan & Panduan Eksekusinya

Seluruh spesifikasi detail ketiga pekerjaan di bawah ini juga telah terdokumentasi di `Dokumen-Revisi-Presentasi-2/Rencana-Master-6-Gelombang-dan-Aturan-Pengerjaan.md` dan `Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.md`.

### Pekerjaan Lanjutan 1 — Sambungan Notifikasi Kritis ke Atasan via Telegram Bot *(+ Slot Email SMTP)* [Gelombang 4]
- **Ketergantungan dari Perusahaan:** Pembuatan Bot Telegram resmi perusahaan melalui `@BotFather` untuk memperoleh `TELEGRAM_BOT_TOKEN`, serta pengumpulan `Chat ID` Telegram pribadi atasan atau grup eskalasi divisi/direksi.
- **Lingkup Teknis yang Perlu Dibangun:**
  1. **Database (`backend/prisma/schema.prisma`):** Tambahkan `TELEGRAM` pada enum `NotificationChannel` dan kolom opsional `telegramChatId` pada `User` (atau konfigurasi grup penerima per divisi di tabel pengaturan saluran). Simpan token di variabel lingkungan server `TELEGRAM_BOT_TOKEN` (jangan pernah ditulis di dalam kode).
  2. **Backend (`TelegramNotifierService`):** Kirim pesan via HTTP `POST https://api.telegram.org/bot<TOKEN>/sendMessage` (`parse_mode: 'HTML'`, *escape* karakter `<`, `>`, `&`, *timeout* 5 detik, *non-blocking* agar pembuatan tiket tetap cepat dan aman walau token belum diisi).
  3. **Format Pesan Standar Keputusan Atasan:** Memuat **Tingkat Urgensi**, **Masalah (Issue)**, **Dampak (Impact + jumlah tiket tertahan)**, **Rekomendasi Keputusan & PIC Saat Ini**, serta **tautan langsung membuka tiket di WorkPulse**.
  4. **3 Pemicu Otomatis:** (a) Blocker baru tingkat `CRITICAL` / `HIGH` (khususnya `Darurat 24/7`), (b) Eskalasi otomatis dari worker Gelombang 3 (`autoEscalationLevel >= 1`), dan (c) Laporan Evaluasi Sore berstatus akhir `RED`.
  5. **Frontend (`/admin/notifications` — `NotificationChannelSetupView.vue`):** Tambahkan kartu pengaturan `Chat ID` Telegram dan sambungkan tombol **Kirim Notifikasi Uji Coba** agar mengirim pesan uji nyata ke Telegram saat token aktif.

### Pekerjaan Lanjutan 2 — Pemasukan Data Asli Perusahaan, Divisi, Struktur Organisasi, & Karyawan Dutamedia [Gelombang 5]
- **Ketergantungan dari Perusahaan:** Daftar resmi seluruh karyawan aktif PT Dutamedia Mandiri Pratama dari HRGA (nama lengkap, email perusahaan, status tetap/kontrak/magang, nama jabatan, divisi, atasan langsung, daftar proyek aktif, serta siapa staf spesialis yang ditunjuk sebagai `Penanggung Jawab Kategori` untuk 16 kategori kendala).
- **Lingkup Teknis yang Perlu Dikerjakan:**
  1. Memperbarui data pengguna, penugasan struktur organisasi (`OrganizationalAssignment`), `BlockerCategoryOwner` (`DEC-017`), dan `ProjectAuthorityMapping` menggunakan data resmi perusahaan (atau memasukkannya melalui antarmuka Admin `/admin/users` & `/admin/organization` setelah pembersihan data contoh).
  2. Menjalankan uji skenario operasional nyata lintas divisi (IT/Engineering, Ops & Infra, Delivery, Finance, Sales/Commercial, dan HRGA/GA) untuk memastikan seluruh alur pengarahan tiket dan cakupan laporan Kepala Divisi sesuai 100% dengan struktur asli kantor.

### Pekerjaan Lanjutan 3 — Pembangunan Fitur Sistem Poin Performa (+ Modul AI Opsional) [Gelombang 6]
- **Ketergantungan dari Perusahaan:** Keputusan resmi pimpinan pada **Lembar Persetujuan Stakeholder (11 Poin Keputusan)** di **Halaman 10** `Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.pdf` — khususnya konfirmasi angka target/poin dan pilihan pada **Poin #10** antara:
  - **Opsi 1 *(Rekomendasi Awal)*:** Murni Aturan Pasti (**Tanpa AI**) + tabel 3–5 contoh nyata per divisi di samping formulir (`Rp 0` biaya bulanan, 100% data di server internal), atau
  - **Opsi 2 *(Opsional)*:** Tambah tombol bantu saran ukuran tugas berbasis AI (`Gemini 2.5 Flash` / setara, maks. 15 klik/hari, *cache* 24 jam, tanpa data pribadi).
- **Lingkup Teknis yang Sudah Disiapkan Penuh di Lampiran Teknis (Halaman 11 PDF v1.5):**
  1. **Skema Baru & Kolom Tambahan:** `PolicyCategory.POINT_SYSTEM`, `eodOnTimeCutoff = "18:00"`, kolom `complexityScale`, `priorityLevel` (otomatis `HIGH` untuk `OPERATIONAL_INCIDENT`), `originAdditionalWorkId`, `isOvertime` (`+5` poin tetap berdiri sendiri), `overtimeWorkDate`, `SupportContribution.reporterDecision`, serta 3 tabel baru: `point_ledger_entries` (*append-only* dengan `idempotencyKey` unik), `point_disputes`, dan `monthly_point_closings`.
  2. **4 Tahap Pengerjaan Kode yang Disarankan:**
     - *Tahap 6A:* Migrasi skema database & pengaturan `PolicyCategory.POINT_SYSTEM` (termasuk input 3–5 contoh nyata `S/M/L/XL` per divisi di `/admin/policies`).
     - *Tahap 6B:* Mesin hitung poin harian, Blocker, bantuan rekan, disiplin `+2`, lembur `+5`, 5 jenis pengurangan, penyesuaian target sesuai hari kerja aktif, serta cron harian `00:15 WIB` (otomatis sah 2 hari kerja, pencairan otomatis PIC `RESOLVED` & `ACCEPTED_RISK` 2 hari kerja, dan kunci tutup buku Hari Kerja ke-3).
     - *Tahap 6C:* Antrean pemeriksaan atasan (khusus tugas `Ringan` buatan sendiri ke-6+ atau ≥3 topik sama) + 5 tanda sorotan inti tanpa AI (+ endpoint terpisah `POST /points/ai-suggest-scale` **hanya jika** pimpinan memilih Opsi 2).
     - *Tahap 6D:* Layar Rapor Individu 3 Angka (`Poin Kinerja +`, `Pengurangan -`, `Skor Bersih & % Target`), alur klarifikasi/banding 2 hari kerja, serta **Tabel Rekap Tim & Komposisi Beban `S/M/L/XL`** (urut alfabetis/divisi tanpa peringkat adu skor `#1, #2, #3`).

### Urutan Pengerjaan Terbaik yang Direkomendasikan
1. **Langkah Pertama:** Kerjakan **Gelombang 4 (Telegram Bot)** sambil menyerahkan **Lembar Persetujuan 11 Poin PDF Sistem Poin v1.5** untuk ditandatangani pimpinan dan meminta daftar karyawan resmi ke HRGA.
2. **Langkah Kedua:** Bangun **Gelombang 6 (Sistem Poin Performa)** berdasarkan angka yang telah disetujui pimpinan.
3. **Langkah Ketiga:** Masukkan **Gelombang 5 (Data Asli Perusahaan & Karyawan Dutamedia)**, minta setiap Head Divisi mengisi 3–5 contoh tugas `S/M/L/XL` divisinya di menu `Kebijakan`, lalu mulai **Masa Uji Coba 1 Bulan**.

---

## 4. Panduan Teknis Pengembang (Arsitektur, Server, Perintah, & Aturan Wajib)

### A. Arsitektur Ringkas & Lokasi Layanan Produksi

| Komponen | Teknologi Utama | Lokasi Folder | Layanan Hosting Produksi |
|---|---|---|---|
| **Frontend Web** | Vue 3, TypeScript, Vite, Pinia, Vue Router | `frontend/` | **Vercel** (`https://dutamedia-workpulse.vercel.app`) — proxy `/api/*` diteruskan lewat `frontend/vercel.json` ke Render |
| **Backend API & Worker** | NestJS 11, TypeScript, Prisma 7 (`@prisma/adapter-pg`), Argon2id, Cron Schedule | `backend/` | **Render** (`https://dutamedia-workpulse-backend.onrender.com`) |
| **Basis Data Utama** | PostgreSQL 16 (13 migrasi Prisma + *trigger* SQL anti-backdating) | `backend/prisma/` | **Supabase PostgreSQL** (`aws-1-ap-southeast-1`) |
| **Pengujian Otomatis** | Vitest (Backend 39 suite · Frontend 41 suite) & Playwright E2E | `backend/test/`, `frontend/src/`, `e2e/` | Dijalankan lokal / CI sebelum *push* ke `main` |

### B. Variabel Lingkungan (*Environment Variables*)
- **Backend (`backend/.env` / Environment Render):**
  - Wajib aktif saat ini: `NODE_ENV`, `PORT`, `DATABASE_URL` (koneksi Supabase PostgreSQL dengan `sslmode=require`), `JWT_SECRET`, `SESSION_SECRET`, `ALLOWED_ORIGIN` (`https://dutamedia-workpulse.vercel.app`).
  - Tambahan untuk **Gelombang 4**: `TELEGRAM_BOT_TOKEN` *(wajib untuk Telegram)*, serta `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` *(opsional bila email diaktifkan)*.
  - Tambahan opsional untuk **Gelombang 6**: `GEMINI_API_KEY` *(hanya diperlukan apabila pimpinan memilih Opsi 2 Dengan AI)*.
- **Frontend (`frontend/.env`):** `VITE_API_BASE_URL="/api"`.

### C. Perintah Kerja Penting Sehari-hari

```powershell
# 1. Instal seluruh paket di root monorepo
npm install

# 2. Menjalankan server pengembangan lokal (Backend port 3000 + Frontend port 5173)
npm run dev:backend
npm run dev:frontend

# 3. Pemeriksaan kualitas wajib sebelum commit/push (harus 100% lulus & 0 error)
npm run test:backend
npm run build:backend
npm run test:frontend
npm run build:frontend

# 4. Menjalankan migrasi Prisma baru ke basis data
cd backend
npx prisma migrate deploy
npx prisma generate

# 5. Mengisi ulang data contoh standar atau data lengkap presentasi serah terima
cd backend
npm run db:seed         # Data dasar organisasi & contoh standar
npm run seed:takeover   # Data lengkap terpadu untuk peragaan seluruh fitur (Pres 1 + Pres 2 + G1-G3)
```

### D. Enam Aturan Inti Sistem yang Wajib Dijaga Pengembang Berikutnya
1. **Aturan Eskalasi Cuti Vertikal (`DEC-014`):** Saat penanggung jawab tiket sedang tercatat Cuti Resmi hari itu, sistem tidak boleh mengarahkan tiket kepadanya dan **dilarang keras** menurunkan otomatis ke rekan sejawat atau bawahan tanpa mandat — tiket wajib naik vertikal ke atasan langsungnya (`N+1 → Head → CEO`) atau `Reviewer Sementara` yang aktif.
2. **Penanggung Jawab Kategori (`DEC-017`):** Pengarahan otomatis 16 kategori kendala ke staf spesialis dikendalikan melalui tabel `blocker_category_owners` dan penanda sesi `isCategoryOwner`, tanpa mengubah struktur atasan langsung di bagan organisasi.
3. **Isolasi Hak Akses Peran & Divisi (`RBAC`):** Kepala Divisi (`HEAD`) terkunci hanya pada data divisinya sendiri di `Pulse Dashboard` maupun di ke-4 tab `Laporan Eksekutif`. Akun `CEO_MANAGEMENT`, `SYSTEM_ADMIN`, dan pemegang `Pengecualian Permanen` selalu dikecualikan dari kewajiban laporan harian serta daftar *Belum Submit*.
4. **Konsistensi Zona Waktu `Asia/Jakarta` (`WIB`):** Seluruh perhitungan tanggal kerja (`workDate`), penguncian jam *Cut-Off*, kalkulator jam operasional (`OperatingHoursCalculator`), dan pemeriksaan `CompanyHoliday` wajib menggunakan zona waktu `Asia/Jakarta` (`UTC+07:00`).
5. **Pemisahan Log Bantuan Tim vs Log Sistem:** Catatan otomatis sistem pada tabel kontribusi (yang diawali `[SLA_MODE_CHANGED]` atau `[TIKET_DIJEDA]`) wajib selalu disaring oleh `isSystemSupportEntry()` agar tidak pernah terhitung sebagai bantuan rekan di `Pulse Dashboard` maupun `Laporan Bantuan Lintas Tim`.
6. **Pemicu Anti-Backdating Basis Data (`trg_no_backdating`):** PostgreSQL memiliki *trigger* aktif yang menolak penyisipan mundur tanggal pada rekam akuntabilitas harian dan penugasan demi menjaga keutuhan riwayat audit.

---

## 5. Daftar Dokumen Penting di Dalam Repositori

| Dokumen | Lokasi File | Kegunaan Utama |
|---|---|---|
| **Proposal Sistem Poin (Final v1.5 — PDF & MD)** | `Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.pdf` (`.md`) | Acuan aturan bisnis, Lembar Persetujuan 11 Poin (Hal. 10), & Lampiran Teknis (Hal. 11) untuk Gelombang 6 |
| **Panduan Presentasi Sistem Poin (9 Tahap)** | `Dokumen-Sistem-Poin/Panduan-Presentasi-Sistem-Poin-WorkPulse.md` | Naskah layar & kalimat ucap penjelasan Sistem Poin v1.5 |
| **Panduan Presentasi & Demo Serah Terima** | `Panduan-Serah-Terima/Panduan-Presentasi-dan-Demo-Takeover-WorkPulse.md` | Panduan klik-demi-klik peragaan seluruh 23 menu aplikasi beserta gambar bukti di `Panduan-Serah-Terima/assets/` |
| **Rencana Master 6 Gelombang** | `Dokumen-Revisi-Presentasi-2/Rencana-Master-6-Gelombang-dan-Aturan-Pengerjaan.md` | Spesifikasi rinci Gelombang 1–6 beserta SOP kualitas & bukti pengujian Gelombang 1–3 |
| **Dokumen Perancangan Awal (PDD, PRD, SAD, ADR)** | `Design-Artifacts/01-PDD.md`, `02-PRD.md`, `05-SAD.md`, `08-ADR.md` | Arsitektur dasar, keputusan tata kelola (`DEC-001` s.d. `DEC-022`), dan spesifikasi awal sistem |
| **Buku Panduan Pengguna & Pimpinan** | `UAT/Buku-Panduan-Pengguna-Karyawan-dan-Magang.md` & `UAT/Buku-Panduan-Pimpinan-HRGA-dan-Admin.md` | Panduan pemakaian aplikasi sehari-hari untuk karyawan, HRGA, atasan, dan admin |
