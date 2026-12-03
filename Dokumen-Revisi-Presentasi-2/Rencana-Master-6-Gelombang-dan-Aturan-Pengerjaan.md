# Rencana Master 6 Gelombang & Aturan Baku Pengerjaan — Revisi Presentasi #2 Dutamedia WorkPulse

**Disusun untuk:** Panduan Resmi & Pengendali Mutu Pengerjaan Revisi Presentasi #2  
**Tanggal Disusun:** 3 Desember 2026  
**Acuan Sumber:** Catatan Presentasi #2 (01/12/2026), Sisa Catatan Presentasi #1, Backlog UAT (`IMP-065`), serta Keputusan Kerja Bersama Harry (03/12/2026)  
**Status Dokumen:** AKTIF — PANDUAN WAJIB DIIKUTI TANPA MELENCENG

---

## 1. Dasbor Pelacakan Kemajuan 6 Gelombang

| Gelombang | Fokus Utama | Cakupan Item | Status | Commit & Bukti Uji |
|---|---|---|---|---|
| **Gelombang 1** | Perapihan Cepat UI, Master Kategori 2 Tingkat, & Sorotan Carry-Over Dasar | Pres #2: `#1`, `#2`, `#3`, `#10` (dasar) | `SELESAI & TERUJI` | `b985fed` + `43fe1aa` · Migrasi `20261203000000` diterapkan; backend 37/37 & frontend 41/41 lulus; Smoke test Chrome live **LULUS 100%** (HTTP 200 reorder + sinkron instan ke `/raise-blockers`, 0 error) |
| **Gelombang 2A** | Daily Team Pulse & Ringkasan Output Tim Lengkap + Deteksi Risiko Disembunyikan | Pres #2: `#4`, `#10` (penuh), `#11` (non-poin) | `SELESAI & TERUJI` | `76ad925` · Backend 37/37 & frontend 41/41 lulus; Smoke test Chrome live **LULUS 100%** (Head Eng & Direktur, filter `month` HTTP 200, modal Detail Output + 3 gambar bukti Before–After HTTP 200, RBAC & pengecualian CEO/Admin terverifikasi, 0 error) |
| **Gelombang 2B** | Laporan Bantuan Lintas Tim + Laporan Kategori Kendala & Beban Kerja Tim | Pres #2: `#5`, `#6` | `SELESAI & TERUJI` | `54e1082` + `45326fc` · Backend 37/37 (325 passed) & Frontend 41/41 (288 passed) lulus; Smoke test Chrome live **LULUS 100%** (4 tab `/reports` HTTP 200, 3 ekspor CSV HTTP 200, filter 5 grup / 17 kategori, rincian beban kerja Padat/Normal/Longgar + ekspansi anggota, isolasi `HEAD` Engineering ketat, 0 `NaN`, 0 error, 0 overflow) |
| **Gelombang 3** | Mesin Waktu Kerja Adil (`Jam Kerja` vs `Darurat 24/7`) & Eskalasi Otomatis Tiket Macet | `IMP-065` + penyesuaian Darurat 24/7 | `SELESAI & TERUJI` | `714943e` · Migrasi `20261203100000` sinkron Supabase; Backend 39/39 (336 passed) & Frontend 41/41 (291 passed) lulus; Smoke test Chrome live **LULUS 100%** (CRUD Hari Libur HTTP 201/200, auto-toggle `Darurat 24/7` vs `Jam Kerja` HTTP 201, target adil `4 Des 10:27` vs `3 Des 18:27 WIB`, override mode HTTP 201, `/blockers/aging` HTTP 200, 0 error, 0 overflow, data uji bersih) |
| **Gelombang 4** | Notifikasi Status Kritis Nyata ke Atasan via Telegram Bot *(+ Slot Email SMTP)* | Pres #2: `#8` | `BELUM DIMULAI` | — |
| **Gelombang 5** | Data Karyawan & Divisi Asli Dutamedia + Skenario Nyata Lintas Tim | Pres #2: `#12`, `#7` | `BELUM DIMULAI` | — |
| **Gelombang 6** | Implementasi Sistem Poin Performa & AI Estimator *(Gemini 2.5 Flash)* | Pres #1 `#14–18`, Pres #2 `#9`, `#11` (poin), `#13` | `DIKUNCI (Menunggu Persetujuan PDF)` | Proposal PDF dikirim 03/12/2026 (`1282165`) |

---

## 2. Matriks Pelacakan Penuh (*Zero-Gap Traceability*)

Tabel ini memastikan **seluruh 13 poin catatan Presentasi #2** dan **seluruh sisa item backlog UAT** sudah tertangani dengan kejelasan 100% — tidak ada satu pun yang terlewat atau mengambang:

| Sumber | Ringkasan Catatan | Masuk ke | Keterangan |
|---|---|---|---|
| Pres #2 — `#1` | Hapus kolom `"Kode Sistem"` pada modal tambah kategori (dan dampak) baru | **Gelombang 1** | Kode dibuat otomatis & unik oleh backend |
| Pres #2 — `#2` | Urutan (`sort-by`) Kelola Kategori: **Kelompok dulu, baru Individu** | **Gelombang 1** | Sinkron di DB, Admin UI, & dropdown `/raise-blockers` |
| Pres #2 — `#3` | Perbaiki bahasa dropdown `"saling terkait"` di Keterkaitan Kendala | **Gelombang 1** | Dikunci Harry: `'Menunggu kendala tersebut selesai dulu'` & `'Sekadar berkaitan'` |
| Pres #2 — `#4` | Daily Team Pulse & Output Tim Lengkap per Head/Atasan (belum submit, support, carry-over, warning, completion ratio, filter hari ini / 1 bulan) | **Gelombang 2A** | Berlaku untuk semua atasan divisi, HRGA, & Direktur sesuai cakupan RBAC |
| Pres #2 — `#5` | Cross-Team Support Report | **Gelombang 2B** | Rekap bantuan lintas tim + ekspor CSV |
| Pres #2 — `#6` | Report per kategori kendala (kasus berulang & belum selesai untuk eskalasi) + pemetaan tim workload rendah vs tinggi | **Gelombang 2B** | Dilengkapi indikator beban kerja objektif + siap terhubung bobot `S/M/L/XL` di Gelombang 6 |
| Pres #2 — `#7` | Banyak skenario berbeda & realistis untuk tiap tim (insiden mendadak, rekonsiliasi, blocker, dll.) | **Gelombang 5** | Seed & panduan demo lintas divisi |
| Pres #2 — `#8` | Notifikasi status kritis nyata ke atasan (fokus utama **Telegram Bot**, + slot Email) berisi **Issue, Impact, Decision-Making** | **Gelombang 4** | Terhubung ke pemicu kritis & eskalasi otomatis Gelombang 3 |
| Pres #2 — `#9` | Poin utama dinilai: kecepatan respons/penyelesaian blocker + output harian | **Gelombang 6** | Sudah dituangkan di Proposal PDF; tunggu ACC stakeholder |
| Pres #2 — `#10` | Highlight *carry-over* yang berulang | **Gelombang 1 & 2A** | Badge sorotan di layar harian (G1) + panel sorotan & filter di laporan atasan (G2A) |
| Pres #2 — `#11` | Risiko wajib terbuka, tidak boleh menyembunyikan blocker di `GREEN` lalu gagal di hari H | **Gelombang 2A & 6** | Deteksi & Warning otomatis (G2A); Penalti Integritas poin `-25/-50` (G6) |
| Pres #2 — `#12` | Ganti nama placeholder menjadi nama asli karyawan & divisi Dutamedia | **Gelombang 5** | Menggunakan daftar nama resmi yang sudah disiapkan Harry |
| Pres #2 — `#13` | Implementasi Sistem Poin penuh | **Gelombang 6** | Dikunci sampai Lembar Persetujuan PDF disepakati |
| Backlog `IMP-065` | Hitungan waktu kerja kantor (`09.00–17.00` + hari libur) vs Darurat 24/7 + eskalasi otomatis tiket macet | **Gelombang 3** | Disisipkan tepat sebelum Telegram (G4) agar eskalasi & alert sinkron |
| Backlog `IMP-045` | Ringkasan baca-saja EOD setelah submit | **SELESAI** | Sudah terimplementasi sebelumnya (tidak perlu dikerjakan ulang) |
| Backlog `IMP-070` | Persetujuan cuti berjenjang 3 tahap di dalam aplikasi | **DICORET** | Keputusan Harry (03/12/2026): proses ACC cuti dilakukan di luar sistem; HRGA hanya menginput data yang sudah final |

---

## 3. Metode, Langkah Kerja, & Aturan Baku Pengerjaan

Bagian ini bersifat **WAJIB DIPATUHI** pada setiap gelombang agar seluruh pengerjaan akurat, efektif, efisien, bebas regresi, dan tepat sasaran.

### A. Lima Cara Berpikir Wajib Sebelum Menulis Kode
1. **Pahami Konteks Sistem Lebih Dulu (*Context-First*):**  
   Sebelum menyentuh 1 baris kode pun di suatu gelombang, wajib membaca langsung skema database (`backend/prisma/schema.prisma`), service & controller backend terkait, komponen Vue terkait, aturan RBAC/tata kelola (`DEC-014`, `DEC-017`), serta unit test eksisting. **Dilarang keras menebak nama kolom, endpoint, atau perilaku fitur.**
2. **Berpikir Komputasional & Teliti pada Kasus Tepi (*Edge Cases*):**  
   Selalu periksa kondisi batas sejak perancangan: data kosong (`0` baris), pembagian dengan nol (`0/0` pada rasio), zona waktu **WIB (`Asia/Jakarta`)**, hari libur kantor (`CompanyHoliday`), perubahan data lama (*backward compatibility*), dan migrasi SQL yang aman bagi data eksisting.
3. **Berpikir Kritis (*Self-Audit* Sebelum Selesai):**  
   Uji sendiri hasil rancangan & kode dengan 4 pertanyaan:
   - *Apakah celah manipulasi sudah tertutup?*
   - *Apakah hak akses (RBAC) sudah ketat — Head A tidak bisa mengintip divisi B?*
   - *Apakah perubahan ini berisiko merusak fitur lama yang sudah lulus UAT?*
   - *Apakah kinerjanya tetap cepat saat data bertambah ratusan/ribuan baris?*
4. **Berpikir Empatis (*User-Friendly* & Fokus Keputusan Manajemen):**  
   - Gunakan bahasa Indonesia kantor sehari-hari yang jelas, singkat, dan langsung dipahami karyawan non-IT (tidak menampilkan kode enum mentah seperti `NOT_COMPLETED` atau `BUSINESS_HOURS` di layar user).
   - Setiap laporan/notifikasi harus langsung menjawab pertanyaan praktis atasan: *"Apa masalahnya? Siapa terdampak? Apa yang harus saya putuskan sekarang?"*
   - Pastikan tampilan rapi, selaras dengan Design System WorkPulse (`#00674D`, `#F7FAF9`, tipografi & kontras bersih), dan tidak rusak di layar desktop maupun mobile.
5. **Efektif & Efisien (*Strict Scope Control*):**  
   Kerjakan tepat sesuai spesifikasi gelombang yang sedang berjalan. Dilarang membongkar modul sehat yang tidak terkait atau mencuri start gelombang berikutnya.

### B. Tujuh Langkah Wajib di Setiap Gelombang (*SOP Eksekusi*)
Setiap gelombang **harus** melewati 7 langkah berurutan berikut:
1. **Langkah 1 — Audit Konteks & Validasi Rencana Mikro:**  
   Baca seluruh file terdampak, pastikan detail teknis/UX sesuai dokumen ini. Jika ditemukan keputusan bisnis yang belum dikunci, **tanyakan dulu ke Harry secara singkat & langsung** sebelum mulai mengedit kode.
2. **Langkah 2 — Pembaruan Skema & Migrasi Database *(bila diperlukan)*:**  
   Buat migrasi Prisma yang bersih dan non-destruktif (lengkapi *backfill* untuk data eksisting), jalankan `prisma migrate deploy` & `prisma generate`, lalu verifikasi langsung struktur tabel di database.
3. **Langkah 3 — Implementasi Backend + Unit Test:**  
   Bangun DTO validasi, logika service, RBAC guard, pencatatan `AuditLog`, serta unit test Jest yang menguji jalur normal maupun kasus tepi (*edge cases*).
4. **Langkah 4 — Implementasi Frontend + Unit Test:**  
   Bangun/perbarui halaman Vue, tangani seluruh keadaan layar (*loading*, kosong, error ramah pengguna, responsif), serta tambahkan/perbarui unit test Vitest.
5. **Langkah 5 — Gerbang Mutu Otomatis (*Quality Gate* — Wajib 100% Lulus):**  
   Jalankan seluruh pemeriksaan tanpa ada yang dilewati:
   - `backend`: `npm test` (seluruh suite lulus 100%) + `npm run build` (0 error TypeScript).
   - `frontend`: `npm test` (seluruh suite lulus 100%) + `npm run build` (0 error TypeScript/Vite).
6. **Langkah 6 — Commit Terarah & Push ke `origin/main`:**  
   Stage file secara eksplisit (`git add -- <daftar file>`), tulis pesan commit yang jelas per gelombang, push ke `main`, dan pastikan build/deploy Vercel & Render berjalan bersih.
7. **Langkah 7 — Uji Langsung Independen (*Live Chrome Smoke Test*) & Tutup Gelombang:**  
   Jalankan verifikasi nyata pada aplikasi live (`https://dutamedia-workpulse.vercel.app`) sesuai skenario uji gelombang tersebut, bersihkan data uji sementara, perbaiki bila ada temuan sekecil apa pun, lalu **perbarui tabel status di Bagian 1 dokumen ini** menjadi `SELESAI & TERUJI` sebelum meminta persetujuan Harry masuk ke gelombang berikutnya.

### C. Lima Pagar Pengaman Permanen (*Hard Rules*)
1. **Dilarang keras menyentuh, memodifikasi, men-stage, atau meng-commit 4 file UAT yang dilindungi:**
   - `UAT-Manual-Test-Cases.md`
   - `UAT/UAT-Execution-Checklist.md`
   - `UAT/UAT-Execution-Log.csv`
   - `UAT/UAT-Manual-Test-Cases.md`
2. **Dilarang melompati gelombang atau mencampur pengerjaan 2 gelombang sekaligus.**
3. **Dilarang menulis kode Sistem Poin (Gelombang 6)** sebelum stakeholder mengembalikan keputusan resmi atas Proposal PDF.
4. **Wajib menjaga kepatuhan aturan inti WorkPulse:** `DEC-014` (aturan eskalasi ke atas, tidak menunjuk bawahan/rekan tanpa mandat), `DEC-017` (Penanggung Jawab Kategori), RBAC ketat per peran/divisi, dan kalender/jam kerja `Asia/Jakarta` (WIB).
5. **Jujur & objektif dalam verifikasi:** Jangan pernah melaporkan "selesai" bila ada tes gagal, migrasi belum diterapkan ke DB target, atau tampilan belum dicek nyata.

---

## 4. Rincian Teknis & Kriteria Selesai per Gelombang

---

### GELOMBANG 1 — Perapihan Cepat UI, Master Kategori 2 Tingkat, & Sorotan Carry-Over Dasar

**Cakupan:** Pres #2 `#1`, `#2`, `#3`, `#10` (dasar)  
**Tujuan:** Membereskan seluruh perbaikan cepat pada form kategori/dampak, pengurutan 2 tingkat, bahasa keterkaitan kendala, dan sorotan awal tugas *carry-over* berulang.

#### Rincian Perubahan
1. **Hapus Kolom `"Kode Sistem"` pada Tambah Kategori & Dampak (`#1`):**
   - **Frontend (`frontend/src/views/admin/BlockerTaxonomyAdminView.vue`):** Hapus input `Kode Sistem` dari modal Tambah Kategori (baris ~786–789) dan modal Tambah Dampak (baris ~868–871), serta hapus pengiriman `code` dari payload pembuatan baru.
   - **Backend (`backend/src/daily/` — taxonomy service & DTO):** Pastikan `code` selalu dibangkitkan otomatis dari `name` (normalisasi huruf kapital + underscore + proteksi anti-bentrok sufiks angka jika nama mirip sudah pernah ada).
2. **Pengurutan 2 Tingkat (`sort-by`): Kelompok Dulu, Baru Individu (`#2`):**
   - **Database (`BlockerCategory`):** Tambahkan kolom `groupOrder Int @default(100) @map("group_order")` lewat migrasi SQL aman + *backfill* otomatis urutan baku kelompok:
     - `1. Teknis & Sistem` → `10`
     - `2. Kantor & Perangkat` → `20`
     - `3. Orang & Keputusan` → `30`
     - `4. Pihak Luar, Uang & Hukum` → `40`
     - `5. Lainnya` → `999` (selalu paling bawah; kode `OTHER` memiliki `groupOrder = 999, sortOrder = 999`).
   - **Backend:** Seluruh query daftar kategori (baik untuk `/admin/blocker-taxonomy` maupun `/raise-blockers`) wajib mengurutkan dengan `ORDER BY groupOrder ASC, sortOrder ASC, name ASC`. Saat menambah kategori pada kelompok yang sudah ada, `groupOrder` otomatis mewarisi urutan kelompok tersebut dan `sortOrder` otomatis melanjutkan urutan tertinggi di dalam kelompok itu (bukan mencampur urutan seluruh kelompok). Saat membuat kelompok baru, `groupOrder` otomatis ditempatkan sebelum `5. Lainnya (999)`.
   - **Frontend (`BlockerTaxonomyAdminView.vue`):**
     - Di kartu/header tiap kelompok, tampilkan **Urutan Kelompok** beserta kontrol geser cepat (Naik / Turun urutan kelompok, kecuali `Lainnya` yang tetap di bawah) atau ubah angka urutan kelompok.
     - Di modal Tambah/Edit Kategori, pisahkan jelas antara pilihan Kelompok dan **Urutan di dalam Kelompok** (otomatis terisi angka berikutnya dalam kelompok tersebut).
     - Pastikan dropdown `<optgroup>` di `RaiseBlockerView.vue` mengikuti persis urutan **Kelompok → Kategori** dari API.
3. **Bahasa Dropdown Keterkaitan Kendala (`#3`):**
   - **Frontend (`RaiseBlockerView.vue` & `BlockerDependencyPanel.vue`):** Seragamkan persis dua pilihan jenis keterkaitan:
     - `BLOCKS` → **`Menunggu kendala tersebut selesai dulu`**
     - `RELATED` → **`Sekadar berkaitan`**
   - Seragamkan juga label chip/badge keterkaitan di daftar tertaut (`Menunggu selesai dulu` vs `Sekadar berkaitan`).
4. **Sorotan (*Highlight*) Carry-Over Berulang di Layar Harian (`#10` — dasar):**
   - **Frontend (`MorningCommitmentView.vue` & `EodOutcomeView.vue`):**
     - Jika komitmen memiliki `isCarryOver = true` dan `carryOverDaysCount >= 2`: tampilkan **badge sorotan mencolok berwarna kuning/oranye-merah** bertuliskan **`Carry-Over Berulang · Hari ke-N`** disertai tepi aksen kiri pada kartu komitmen dan pesan pengingat lembut (*"Tugas ini sudah tertunda N hari — bila ada hambatan, segera lapor Blocker agar cepat dibantu"*).
     - Jika `carryOverDaysCount === 1`: tampilkan badge netral-hangat **`Carry-Over · Hari ke-1`**.

#### Kasus Tepi & Pengaman
- Menambah kategori baru dengan nama yang mirip kategori lama tidak boleh gagal `unique constraint` pada `code`.
- Kategori `OTHER` (*Kendala Lainnya*) dan kelompok `5. Lainnya` tidak boleh terselip di tengah saat admin menggeser urutan kelompok lain.
- Komitmen lama yang bukan *carry-over* tidak berubah tampilannya.

#### Kriteria Selesai & Uji Live
- Unit test backend & frontend + build lulus 100%.
- Smoke test live di Chrome:
  1. Buka `/admin/blocker-taxonomy` → klik `+ Tambah Kategori` & `+ Tambah Dampak` → pastikan kolom `Kode Sistem` sudah tidak ada, buat 1 kategori uji → cek kode ter-generate otomatis & posisi urutan berada rapi di dalam kelompoknya → hapus/nonaktifkan kembali data uji.
  2. Geser urutan kelompok → cek urutan di `/admin/blocker-taxonomy` & dropdown `/raise-blockers` sinkron persis.
  3. Buka `/raise-blockers` & `/blockers` → pastikan opsi keterkaitan tampil persis `'Menunggu kendala tersebut selesai dulu'` & `'Sekadar berkaitan'`.
  4. Cek tampilan komitmen *carry-over* berulang di halaman harian menampilkan badge sorotan jelas.

---

### GELOMBANG 2 — Paket Lengkap Output Laporan & Insight Manajemen *(2A & 2B)*

**Cakupan:** Pres #2 `#4`, `#5`, `#6`, `#10` (penuh), `#11` (bagian peringatan non-poin)  
**Tujuan:** Menjawab inti terbesar masukan Presentasi #2 — memberi Head Divisi, Supervisor, PM, HRGA, dan Direktur statistik lengkap, akurat, dan *actionable* untuk memantau output, bantuan, beban kerja, serta risiko tim.

---

#### Sub-Gelombang 2A — Daily Team Pulse, Output Tim Lengkap, & Deteksi Risiko Disembunyikan (`#4`, `#10`, `#11` non-poin)

##### Rincian Perubahan
1. **Perluasan API Dashboard (`backend/src/dashboard/services/dashboard.service.ts` & controller):**
   - Mendukung filter periode jelas: **`TODAY` (Hari Ini)**, **`LAST_7_DAYS` (7 Hari)**, dan **`LAST_30_DAYS` (1 Bulan ke Belakang)**, plus filter `division` & `projectCode` sesuai batasan RBAC (Supervisor = bawahannya; Head = seluruh anggota divisinya; PM = anggota proyeknya; HRGA & Direktur = seluruh divisi).
   - Mengembalikan paket data terstruktur untuk 1 layar Daily Team Pulse:
     - **Ringkasan KPI & *Completion Ratio*:** total anggota wajib lapor *(otomatis mengecualikan Cuti Resmi, Dispensasi aktif, & peran non-wajib seperti CEO/Admin)*, jumlah sudah submit Morning/EOD, total komitmen, rincian `Selesai / Sebagian / Belum Selesai / Dibatalkan`, dan **Rasio Penyelesaian (`completionRatioPct`)** tim.
     - **Daftar Belum Submit (`notSubmittedList`):** nama, jabatan, divisi, status yang belum diisi (`Belum Morning`, `Belum EOD`, atau `Keduanya`), serta jumlah hari telat/absen pada periode berjalan.
     - **Daftar Support yang Dibutuhkan (`supportNeededList`):** gabungan anggota yang menulis `supportNeeded` di Morning/EOD, berstatus risiko `YELLOW`/`RED`, atau memiliki Blocker aktif.
     - **Daftar Carry-Over & Sorotan Berulang (`carryOverList`):** seluruh komitmen *carry-over* pada periode terpilih, **diurutkan dari `carryOverDaysCount` tertinggi lebih dulu**, disertai bendera `isRecurringCarryOver` (`>= 2 hari`), status apakah tertahan Blocker aktif atau **tanpa Blocker sah**, serta nama anggota & divisi.
     - **Daftar Output Tim Lengkap per Anggota (`teamOutputs`):** per anggota menampilkan `submittedDays`, `totalCommitments`, `completed`, `partial`, `notCompleted`, `additionalWorksCount`, `completionRatioPct`, status risiko terbaru, serta **daftar rinci item komitmen & tugas tambahan** (beserta link/jumlah bukti *Before–After* yang bisa dibuka atasan!).
     - **Panel Warning Otomatis (`warnings`):** mengumpulkan peringatan prioritas:
       1. **Indikasi Risiko Disembunyikan (`HIDDEN_RISK_SUSPECTED` — `#11` non-poin):** terdeteksi otomatis apabila sebuah komitmen berantai (`originCommitmentId` / carry-over) dilaporkan **`GREEN` berturut-turut (≥ 2 hari)** tanpa catatan kendala/Blocker aktif, lalu tiba-tiba berakhir **`Belum Selesai` (`NOT_COMPLETED`) / status akhir `RED`** atau memunculkan Blocker `HIGH`/`CRITICAL` di hari terakhir. *(Ditandai jelas sebagai "Perlu Verifikasi Atasan", bukan tuduhan otomatis.)*
       2. **Carry-Over Berulang Tanpa Blocker Sah** (`carryOverDaysCount >= 2` tanpa blocker aktif).
       3. **Blocker Aktif Mendekati / Lewat SLA**.
       4. **Belum Submit Berulang**.
2. **Pembaruan UI (`frontend/src/views/dashboard/PulseDashboardView.vue`):**
   - Selector periode menonjol di header: **`Hari Ini`** | **`7 Hari`** | **`1 Bulan Terakhir`**.
   - Tata letak rapi & mudah dipindai dalam 1 layar (menggunakan tab/panel ringkas yang tidak sesak):
     - Baris 1: **Kartu KPI Utama** (Rasio Penyelesaian Tim `%`, Kepatuhan Submit, Butuh Bantuan, Carry-Over Berulang, & Jumlah Warning).
     - Baris 2: **Panel Warning Prioritas** (termasuk sorotan merah-oranye untuk *Carry-Over Berulang* dan *Indikasi Risiko Disembunyikan*).
     - Baris 3: **3 Panel Operasional Cepat** (*Siapa Belum Submit*, *Support Dibutuhkan*, *Carry-Over Hari Ini / Periode*).
     - Baris 4: **Tabel Output Lengkap Tim per Anggota** (kolom: Nama & Jabatan, Status Submit, Selesai/Total, **Rasio Penyelesaian `%`**, Tugas Tambahan, Carry-Over, Risiko, & tombol **Lihat Detail Output + Bukti** yang membuka panel/laci rincian tugas & bukti *Before–After*).
   - Pastikan seluruh **Head Divisi, Supervisor, PM, HRGA, dan Direktur** bisa mengakses halaman ini dengan cakupan tim masing-masing secara otomatis.

---

#### Sub-Gelombang 2B — Cross-Team Support Report + Category & Workload Report (`#5`, `#6`)

##### Rincian Perubahan
1. **API Laporan Baru (`backend/src/reports/services/reports.service.ts` & controller):**
   - **Endpoint 1 — Cross-Team Support Report (`GET /reports/cross-team-support` + CSV export):**
     - Menghitung seluruh kontribusi bantuan (`SupportContribution` + tiket `BlockerTicket` yang dibantu/diselesaikan oleh rekan dari divisi/unit berbeda maupun di luar PIC utama).
     - Mengembalikan:
       - Ringkasan KPI (total aksi bantuan, jumlah tiket tuntas berkat bantuan lintas tim, divisi paling aktif membantu, divisi paling banyak terbantu).
       - **Matriks / Rekap per Divisi** (`Divisi Penolong`, `Divisi Terbantu`, `Jumlah Bantuan`, `Tuntas Ditutup`, `Membantu Sebagian`).
       - **Rekap per Karyawan Penolong** (Nama, Divisi, Total Bantuan, Tuntas, Sebagian).
       - **Log Rinci Bantuan** (Tanggal, Penolong, Pelapor/Divisi, Judul Kendala, Tingkat, Tindakan & Hasil).
   - **Endpoint 2 — Category & Escalation Report (`GET /reports/category-analysis` + CSV export):**
     - Parameter filter: `categoryCode` (spesifik 1 kategori dari 16+ master kategori, atau semua), `period` (`30d` / `90d` / custom `startDate`–`endDate`), `division`.
     - Mengembalikan:
       - Ringkasan per kategori (total kasus, masih terbuka/belum tuntas, lewat SLA, rata-rata waktu selesai).
       - **Daftar Kasus Berulang & Belum Tuntas (Siap Eskalasi):** mengelompokkan kasus dalam kategori terpilih yang muncul berulang kali (mis. dalam divisi/kategori sama ≥ 2 kali pada periode tersebut) dan/atau masih terbuka/macet melewati batas wajar, lengkap dengan PIC saat ini, lama terbuka, dan alasan rekomendasi eskalasi.
   - **Endpoint 3 — Team Workload Report (`GET /reports/workload` + CSV export):**
     - Parameter filter: `period` (`TODAY` / `7d` / `30d` / custom).
     - Menghitung metrik beban kerja objektif per divisi/tim (dan rincian per anggota aktif, mengecualikan hari cuti/dispensasi):
       - Jumlah anggota aktif
       - Rata-rata komitmen aktif per orang per hari kerja
       - Total tugas tambahan (`Additional Work`)
       - Jumlah tiket Blocker aktif yang sedang ditanggung sebagai PIC
       - Jumlah & rasio *carry-over*
       - **Indikator Beban Kerja Transparan:** `Tinggi / Padat`, `Normal / Seimbang`, atau `Rendah / Longgar` (berdasarkan perbandingan terhadap rata-rata & ambang beban tim, disertai penjelasan angka di tooltip/keterangan — dan disiapkan struktur field untuk otomatis menyerap komposisi `S/M/L/XL` saat Gelombang 6 aktif!).
2. **Pembaruan UI (`frontend/src/views/reports/ExecutiveReportsView.vue`):**
   - Mengatur halaman `/reports` menjadi **4 Tab Laporan Manajemen yang bersih**:
     1. **Kepatuhan & Kendala Unit Kerja** *(eksisting — dipertahankan utuh)*
     2. **Bantuan Lintas Tim (*Cross-Team Support*)** (`#5`)
     3. **Analisis Kategori & Eskalasi Kasus Berulang** (`#6A`)
     4. **Pemetaan Beban Kerja Tim (*Workload*)** (`#6B`)
   - Setiap tab dilengkapi filter periode, filter divisi/kategori sesuai hak akses (Head Divisi tetap bisa melihat laporan divisinya + bantuan lintas tim divisinya; HRGA & Direktur melihat keseluruhan), dan tombol **Unduh CSV**.

#### Kasus Tepi & Pengaman (Gelombang 2A & 2B)
- Karyawan sedang Cuti Resmi / Dispensasi aktif / Hari Libur Kantor **tidak boleh** masuk daftar *"Belum Submit"* dan tidak merusak rata-rata rasio penyelesaian atau beban kerja.
- Divisi dengan `0` komitmen pada periode terpilih menampilkan `0%` / `Belum ada data` (tidak pernah `NaN%`).
- `HEAD` Divisi A dilarang keras melihat detail output mentah anggota Divisi B (RBAC ditegakkan di backend, bukan hanya disembunyikan di frontend).

#### Kriteria Selesai & Uji Live
- Unit test backend & frontend + build lulus 100%.
- Smoke test live di Chrome dengan minimal 2 peran (**Head Divisi** & **Direktur/HRGA**): uji filter `Hari Ini` vs `1 Bulan Terakhir`, uji klik detail output + bukti, uji tab `Bantuan Lintas Tim`, uji filter kategori spesifik di `Analisis Kategori`, uji tampilan `Beban Kerja`, dan uji tombol unduh CSV.

---

### GELOMBANG 3 — Mesin Waktu Kerja Adil (`Mode Jam Kerja` vs `Mode Darurat 24/7`) & Eskalasi Otomatis Tiket Macet

**Cakupan:** `IMP-065` + penyesuaian krusial dari Harry (`Kritis Jam Kerja` vs `Darurat 24/7`)  
**Tujuan:** Menjamin hitungan batas waktu SLA tiket kendala **adil terhadap jam kantor & hari libur**, namun tetap **sigap non-stop 24/7 untuk insiden produksi/darurat**, serta otomatis menaikkan eskalasi jika tiket dibiarkan macet.

#### Rincian Perubahan
1. **Skema Database (`backend/prisma/schema.prisma` + migrasi aman):**
   - Tambah enum `SlaClockMode`:
     - `BUSINESS_HOURS` *(Mode Jam Kerja — default untuk semua tiket normal, High, & Critical operasional kantor)*
     - `EMERGENCY_24_7` *(Mode Darurat 24/7 — terus berjalan di malam hari, akhir pekan, & tanggal merah)*
   - Tambah pada `BlockerTicket`:
     - `slaClockMode SlaClockMode @default(BUSINESS_HOURS) @map("sla_clock_mode")`
     - `slaClockModeNote String? @map("sla_clock_mode_note") @db.Text` *(catatan bila diubah atasan/PIC berwenang)*
   - Tambah pada `Policy` (`BLOCKER_SLA` JSON config, *backward-compatible* dengan nilai default):
     - `operatingHoursStart`: `"09:00"` (WIB)
     - `operatingHoursEnd`: `"17:00"` (WIB)
     - `operatingDays`: `[1, 2, 3, 4, 5]` (Senin–Jumat)
     - `autoEmergencyImpacts`: `["PRODUCTION"]` *(dampak yang otomatis mengaktifkan Mode Darurat 24/7 bila severity = `CRITICAL`)*
2. **Aturan Cerdas Penentuan Mode SLA & Pengaman Anti-Penyalahgunaan:**
   - **Mode Jam Kerja (`BUSINESS_HOURS`):** Default untuk seluruh tiket `LOW`, `MEDIUM`, `HIGH`, serta tiket `CRITICAL` yang sifatnya operasional jam kantor (bisa dilanjutkan hari kerja berikutnya saat kantor tutup/libur).
   - **Mode Darurat 24/7 (`EMERGENCY_24_7`):** Aktif jika `severity === CRITICAL` **DAN** memenuhi salah satu:
     - Dampak mencakup `PRODUCTION` (*Layanan Langsung Pengguna* sedang gangguan/mati), **ATAU**
     - Pelapor secara sadar mencentang opsi **"Darurat 24/7 — Harus segera ditangani walau di luar jam kantor / hari libur"** *(checkbox hanya muncul saat tingkat `CRITICAL`, dilengkapi keterangan contoh konkret agar tidak asal dicentang)*.
   - **Kontrol Koreksi oleh Atasan / PIC Berwenang:** Head Divisi / Direktur / PIC berwenang dapat mengubah mode (`Darurat 24/7 ↔ Jam Kerja`) dengan alasan tertulis wajib (min. 10 karakter) → tercatat di `AuditLog`, dan `targetResolutionAt` otomatis dihitung ulang secara presisi.
3. **Kalkulator Jam Kerja Operasional (`OperatingHoursCalculator`):**
   - Layanan murni (pure service) berzona waktu **`Asia/Jakarta` (WIB)** yang membaca daftar `CompanyHoliday` dan `Policy` jam kerja:
     - `calculateTargetTime(startAt, durationMinutes, mode, holidays, policy)` → menghitung tenggat akurat (untuk `BUSINESS_HOURS` melompati malam `17.00–09.00`, Sabtu–Minggu, & tanggal merah; untuk `EMERGENCY_24_7` menghitung lurus 24 jam).
     - `calculateActiveElapsedSeconds(startAt, endAt, mode, pauseLogs, holidays, policy)` → menghitung waktu kerja efektif secara presisi **tanpa dobel memotong waktu** jika ada jeda manual (`BlockerPauseLog`) yang tumpang tindih dengan jam tutup kantor.
4. **Mesin Eskalasi Otomatis di Belakang Layar (*Background Escalation Worker*):**
   - Scheduler berkala aman (mis. tiap 5 menit, dilengkapi *lock* anti-jalan ganda) yang memeriksa seluruh tiket aktif (`OPEN`, `ACKNOWLEDGED`, `IN_PROGRESS`) yang **tidak sedang dijeda (`isPaused = false`)**:
     - Jika tiket masih `OPEN` dan waktu efektifnya melewati `autoEscalateAfterHours` → naikkan `autoEscalationLevel`, beri notifikasi & eskalasi ke atasan jenjang berikutnya (`N+1 → Head → CEO_MANAGEMENT`, patuh `DEC-014`).
     - Jika tiket sudah `ACKNOWLEDGED` / `IN_PROGRESS` (*Acknowledge-and-Stall*) dan waktu efektifnya melewati `level1Hours` / `level2Hours` tanpa penyelesaian → naikkan `autoEscalationLevel`, eskalasikan ke atasan jenjang berikutnya, catat `lastEscalatedAt` & `AuditLog`, dan pancarkan event kritis (yang akan langsung ditangkap Telegram di Gelombang 4!).
   - Di luar jam kantor / hari libur, worker **tidak pernah** menaikkan eskalasi tiket berstatus `BUSINESS_HOURS` — namun **tetap aktif mengeskalasi** tiket `EMERGENCY_24_7`!
5. **Tampilan UI Jelas:**
   - **`RaiseBlockerView.vue`:** Saat memilih tingkat `Critical`, tampilkan kotak pilihan jelas untuk mode waktu (otomatis tercentang bila dampak `Layanan Langsung Pengguna` dipilih, tetap bisa disesuaikan sesuai kondisi nyata).
   - **`BlockerQueueView.vue` & `BlockerAgingView.vue`:** Tampilkan badge mode waktu yang jelas:
     - `Jam Kerja (09.00–17.00)` *(dengan keterangan `"Jeda Luar Jam Kantor"` bila sedang malam/libur)*
     - `Darurat 24/7 (Non-Stop)` *(badge merah mencolok)*
     - Tombol ubah mode SLA (khusus Head/Direktur/PIC berwenang) lengkap dengan modal alasan.
   - **`PolicySettingsView.vue`:** Tampilkan pengaturan Jam Kerja Operasional (`09:00–17:00 WIB`) & daftar Hari Libur Kantor (`CompanyHoliday`) agar HRGA/Admin dapat mengelolanya langsung tanpa developer.

#### Kasus Tepi & Pengaman
- Tiket `High` masuk Jumat `16.30 WIB` (`BUSINESS_HOURS`, SLA 4 jam) → terhitung 30 menit di hari Jumat, berhenti selama Jumat malam + Sabtu + Minggu + jika Senin tanggal merah, lalu lanjut di hari kerja berikutnya `09.00 WIB` → tenggat jatuh pukul `12.30 WIB`.
- Tiket `Critical` + dampak `PRODUCTION` masuk Jumat `16.30 WIB` (`EMERGENCY_24_7`, SLA 2 jam) → tetap berjalan menembus `17.00 WIB` → tenggat tetap Jumat `18.30 WIB`.
- Tiket `BUSINESS_HOURS` yang dijeda manual oleh PIC selama jam kerja maupun melewati jam malam tidak boleh menghasilkan waktu aktif negatif (`Math.max(0, ...)`).
- Background worker bersifat *idempotent*: jika dijalankan dua kali di menit yang sama, tidak pernah mengirim notifikasi eskalasi ganda untuk level yang sama.

#### Kriteria Selesai & Uji Live
- Unit test menyeluruh pada `OperatingHoursCalculator` (lintas malam, akhir pekan, tanggal merah, tumpang tindih jeda, & Mode 24/7) + unit test escalation worker + frontend test & build lulus 100%.
- Smoke test live di Chrome: buat tiket `Critical` biasa (`Jam Kerja`) vs `Critical` dampak produksi (`Darurat 24/7`), cek perbedaan badge & target waktu, uji ubah mode oleh Head, dan cek tampilan pengaturan jam kerja & hari libur di `/admin/policies`.

---

### GELOMBANG 4 — Notifikasi Status Kritis Nyata ke Atasan via Telegram Bot *(+ Slot Email SMTP)*

**Cakupan:** Pres #2 `#8`  
**Tujuan:** Memastikan atasan langsung menerima peringatan status kritis secara nyata di HP (**Telegram Bot** sebagai jalur utama sesuai arahan pimpinan, plus slot **Email SMTP** opsional) dengan informasi lengkap yang siap dipakai mengambil keputusan.

#### Rincian Perubahan
1. **Skema & Konfigurasi Kanal (`schema.prisma` + migrasi aman):**
   - Tambahkan `TELEGRAM` pada enum `NotificationChannel`.
   - Tambahkan kolom opsional `telegramChatId String? @map("telegram_chat_id") @db.VarChar(64)` pada `User` (atau pemetaan penerima/grup Telegram per divisi & pimpinan di pengaturan kanal notifikasi) agar pesan kritis bisa masuk ke chat pribadi atasan maupun grup eskalasi divisi/pimpinan.
   - Kredensial bot disimpan aman melalui environment variable server (`TELEGRAM_BOT_TOKEN`, plus `SMTP_HOST/PORT/USER/PASS/FROM` opsional) — **tidak pernah di-hardcode di kode atau repository**.
2. **Layanan Pengiriman Nyata (`TelegramNotifierService` + `EmailNotifierService` opsional):**
   - Menggunakan Telegram Bot API (`sendMessage` dengan `parse_mode: 'HTML'`, timeout aman 5 detik, 1x retry ringan, dan *non-blocking* agar tidak pernah memperlambat atau menggagalkan proses pembuatan tiket).
   - **Format Pesan Kritis Standar (*Actionable Decision Alert*):**
     - **Judul & Status Urgensi:** mis. `🚨 STATUS KRITIS · DARURAT 24/7` atau `⚠️ ESKALASI SLA LEVEL 1` atau `🔴 RISIKO HARIAN MERAH (RED)`
     - **Issue (Masalah):** judul kendala/risiko, kategori, pelapor, divisi, proyek terkait
     - **Impact (Dampak):** daftar dampak nyata (mis. *Layanan Langsung Pengguna, Kepuasan & Hubungan Klien*) + jumlah tiket/pekerjaan lain yang ikut tertahan
     - **Decision-Making (Rekomendasi Keputusan & Eskalasi):** rekomendasi langkah praktis otomatis berdasarkan konteks tiket (mis. *Tugaskan bantuan lintas tim / konfirmasi mitigasi ke klien / ambil alih eskalasi ke Head Ops & Infra*), siapa PIC & divisi tujuan, sisa/keterlambatan SLA, serta tautan langsung membuka tiket di WorkPulse.
   - **Pemicu Otomatis Pengiriman Telegram:**
     1. Blocker baru berstatus `CRITICAL` atau `HIGH` (terutama `Darurat 24/7`).
     2. Eskalasi otomatis SLA dari mesin Gelombang 3 (`autoEscalationLevel >= 1`).
     3. Karyawan melaporkan status harian akhir `RED` (risiko tinggi tidak terkendali).
3. **Pembaruan UI Pengaturan Kanal (`/admin/notifications` — `NotificationChannelSetupView.vue`):**
   - Tambahkan kartu konfigurasi **Telegram Bot** yang ramah pengguna (menampilkan status koneksi token server `Aktif / Belum Diatur`, input ID Chat / Grup Esakalasi default & per divisi, matriks pemicu kritis, dan panduan singkat 3 langkah membuat Bot di `@BotFather` & mendapatkan `Chat ID`).
   - Tingkatkan fitur **Uji Pengiriman (*Test Delivery*)**: mengirim pesan uji berformat lengkap (*Issue / Impact / Decision-Making*) **secara nyata ke Telegram** bila token & Chat ID sudah diisi, atau menampilkan status diagnostik jelas bila kredensial belum dipasang.
   - Mencatat setiap pengiriman (`SENT` / `FAILED` + waktu & detail respons) di tabel `notifications` & log riwayat pengiriman.

#### Kasus Tepi & Pengaman
- Jika `TELEGRAM_BOT_TOKEN` belum diisi (saat lingkungan belum punya kredensial dari pimpinan), sistem tetap berjalan 100% stabil: notifikasi In-App tetap terkirim normal, dan log Telegram mencatat status informatif tanpa error crash.
- Karakter khusus HTML (`<`, `>`, `&`) di deskripsi tiket wajib di-escape sebelum dikirim ke Telegram API agar pesan tidak pernah gagal *parse*.
- Anti-spam: tidak mengirim pesan duplikat untuk event dan level eskalasi yang sama dalam jendela waktu singkat.

#### Kriteria Selesai & Uji Live
- Unit test backend (mock Telegram API + formatter Issue/Impact/Decision-Making + HTML escaping + fallback saat token kosong) & frontend + build lulus 100%.
- Uji kirim nyata ke akun/grup Telegram uji (begitu token uji tersedia dari Harry/pimpinan) + smoke test live `/admin/notifications` dan pemicu tiket `CRITICAL` di Chrome.

---

### GELOMBANG 5 — Data Karyawan Asli Dutamedia & Skenario Nyata Lintas Tim

**Cakupan:** Pres #2 `#12` (nama asli & divisi) & `#7` (banyak skenario realistis lintas tim)  
**Tujuan:** Mengubah aplikasi dari tampilan data contoh fiktif menjadi cerminan nyata struktur organisasi dan dinamika kerja sehari-hari di PT Dutamedia Mandiri Pratama.

#### Rincian Perubahan
1. **Penggantian Data Placeholder → Nama & Divisi Asli (`#12`):**
   - Menggunakan daftar resmi nama karyawan, jabatan, struktur pelaporan atasan, dan divisi PT Dutamedia Mandiri Pratama yang disiapkan Harry.
   - Memperbarui `backend/prisma/seed.ts` dan `backend/prisma/seed-demo-stakeholder.ts` secara rapi, menjaga agar:
     - Seluruh peran RBAC (`EMPLOYEE`, `SUPERVISOR`, `HEAD`, `PROJECT_MANAGER`, `HRGA`, `CEO_MANAGEMENT`, `SYSTEM_ADMIN`) terwakili akurat.
     - Pemetaan **Penanggung Jawab Kategori (`DEC-017`)** pada 16 kategori kendala terhubung ke personil asli yang tepat.
     - Email login & kata sandi uji demo tetap jelas terdokumentasi untuk sesi presentasi.
     - **4 file UAT yang dilindungi tetap tidak disentuh.**
2. **Skenario Operasional Nyata Lintas Divisi (`#7`):**
   - Menyiapkan minimal **5 skenario nyata berbeda** lintas divisi (termasuk data histori 1 bulan ke belakang agar Daily Team Pulse, Cross-Team Support Report, Category & Workload Report, Highlight Carry-Over Berulang, dan Deteksi Risiko Disembunyikan langsung menampilkan data hidup yang kaya & masuk akal!):
     1. **IT / Engineering & Ops Infra — Insiden Produksi Mendadak (`Darurat 24/7`):** gangguan server/API produksi, keterkaitan 2 blocker (`Menunggu kendala tersebut selesai dulu` & `Sekadar berkaitan`), jeda eksternal vendor, dan bantuan lintas tim.
     2. **Finance — Rekonsiliasi & Tutup Buku Bulanan:** tugas *carry-over* sah karena menunggu data/faktur divisi lain (terhubung ke blocker aktif, tidak kena warning palsu).
     3. **Delivery & Legal — Risiko Tersembunyi & Kontrak Klien:** contoh nyata komitmen yang 3 hari dilaporkan `GREEN` tanpa kendala lalu mendadak `Belum Selesai` di hari H (langsung memicu panel **Warning Indikasi Risiko Disembunyikan** untuk didemokan ke manajemen!).
     4. **HRGA & GA — Perangkat Kerja & Fasilitas Kantor + Cuti Fix:** penanganan kendala perangkat/fasilitas + catatan cuti resmi yang diinput HRGA (terkecuali dari daftar Belum Submit).
     5. **Sales / Business Development — Penawaran Klien & Eskalasi Berulang:** contoh kasus kategori kendala yang muncul berulang untuk mendemokan **Laporan Kategori & Eskalasi** serta perbedaan tim dengan beban kerja padat vs longgar.
3. **Pembaruan Panduan Demo:**
   - Menyusun panduan demo terbaru di folder `Demo-Revisi-Stakeholder/` yang 100% sinkron dengan nama karyawan asli dan ke-5 skenario nyata tersebut.

#### Kriteria Selesai & Uji Live
- Seed ulang berjalan bersih tanpa error di database target.
- Smoke test live di Chrome melintasi seluruh 5 skenario & seluruh menu baru (Gelombang 1–4) memastikan 0 nama placeholder tersisa dan seluruh statistik laporan akurat 100%.

---

### GELOMBANG 6 — Implementasi Sistem Poin Performa & AI Estimator *(DIKUNCI)*

**Cakupan:** Pres #1 `#14–18` & Pres #2 `#9`, `#11` (penalti poin), `#13`  
**Status:** **MENUNGGU PERSETUJUAN STAKEHOLDER** atas [Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.pdf](file:///d:/PKL%20Duta%20Media/Dutamedia-WorkPulse/Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.pdf).

Begitu Lembar Persetujuan (10 poin) dikembalikan oleh stakeholder, seluruh angka final akan dikunci lalu dikerjakan dalam 4 sub-tahap terukur:
- **6A — Fondasi Database & Buku Besar Poin (*Point Ledger*):** tabel transaksi poin *append-only*, konfigurasi bobot/target di menu Kebijakan, serta kolom skala `S/M/L/XL`, prioritas, dan status persetujuan pada tugas.
- **6B — Mesin Hitung Poin, Penalti, Pro-Rata, & Tutup Buku H+3:** poin output dasar, bonus prioritas, pagu tunggal `Sebagian` angka bulat, poin Blocker & anti-dobel, disiplin `ON-TIME`, lembur/urgen, penalti (`No Submission`, *Carry-Over*, *SLA Breach*, Penalti Integritas `-25/-50`), *pro-rata* cuti/dispensasi (`0 Komitmen` tidak memotong target), dan tutup buku H+3 sesuai tanggal kerja.
- **6C — AI Estimator (`Gemini 2.5 Flash`) & Alur *Default-Approve* 2 Hari Kerja:** tombol `Sarankan Bobot (AI)` (privacy-safe + fallback manual), persetujuan otomatis 2 hari kerja untuk semua skala, dan 4 *flag* sorotan atasan.
- **6D — Wewenang Koreksi, Banding 2 Hari Kerja, Rapor Individu, & Tabel Rekap Tim + Beban Kerja `S/M/L/XL`:** plafon `N+1/Head ±30`, `PM ±20`, `Direktur penuh`, `HRGA audit/penengah`, alur klarifikasi 2 hari kerja, rapor 3 komponen (`Poin Kinerja +`, `Pengurangan -`, `Skor Bersih & %`), dan tabel rekap tim beserta ekspor.

---

## 5. Riwayat Pembaruan Dokumen

| Tanggal | Versi | Ringkasan Perubahan |
|---|---|---|
| 03/12/2026 | v1.0 | Penyusunan awal Rencana Master 6 Gelombang, Matriks Pelacakan Penuh, Penyesuaian `Jam Kerja` vs `Darurat 24/7` (Gelombang 3), Penghapusan `IMP-070`, serta SOP & 5 Pagar Pengaman Pengerjaan. |
| 03/12/2026 | v1.1 | Penutupan Gelombang 1 (`b985fed`, `43fe1aa`) dan Gelombang 2A (`76ad925`, `af4e5ae`) setelah teruji live 100%, serta penyelesaian kode & uji unit Gelombang 2B (`SIAP UJI LIVE`). |
| 03/12/2026 | v1.2 | Penutupan Gelombang 2B (`54e1082`, `45326fc`) sebagai `SELESAI & TERUJI` setelah uji live Chrome lulus 100% di seluruh 4 tab laporan & 3 ekspor CSV untuk Direktur dan Head Divisi. |
| 03/12/2026 | v1.3 | Penyelesaian kode, migrasi DB (`20261203100000`), kalkulator Jam Kerja vs Darurat 24/7, worker eskalasi otomatis, manajemen Hari Libur Kantor, & uji unit/build Gelombang 3 (`SIAP UJI LIVE`). |
| 03/12/2026 | v1.4 | Penutupan Gelombang 3 (`714943e`) sebagai `SELESAI & TERUJI` setelah uji live Chrome lulus 100% di `/admin/policies`, `/raise-blockers`, `/blockers`, dan `/blockers/aging` (termasuk CRUD Hari Libur, toggle & hitungan target `Jam Kerja` vs `Darurat 24/7`, serta pembersihan data uji). |
