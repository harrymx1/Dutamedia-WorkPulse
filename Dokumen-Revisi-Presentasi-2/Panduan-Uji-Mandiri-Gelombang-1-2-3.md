# Panduan Uji Mandiri Lengkap — Hasil Gelombang 1, 2A, 2B, & 3 (Termasuk Efek Lintas Modul)

> **Tujuan:** Memandu Harry menguji secara langsung dan menyeluruh seluruh hasil pengerjaan **Gelombang 1, 2A, 2B, dan 3** beserta seluruh modul yang ikut terdampak — tanpa satu pun fitur, validasi, tombol, filter, RBAC, atau kasus tepi yang terlewat.  
> **Aplikasi Live:** `https://dutamedia-workpulse.vercel.app`  
> **Data Seed Khusus:** Sudah disiapkan melalui skrip idempoten `npm run seed:test-g1-g3` (`backend/prisma/seed-uat-g1-g3.ts`) — aman dijalankan ulang kapan saja bila ingin mengulang uji dari awal.

---

## PERSIAPAN — Reset Seed & Buka 5 Jendela Browser (Semua Sandi: `Password123!`)

### 1. (Opsional jika ingin mengulang dari nol) Jalankan Seed Uji Gelombang 1–3
Data seed **sudah dijalankan ke database Supabase**. Jika nanti ingin mengulang pengujian dari awal dengan kondisi bersih, jalankan di PowerShell:
```powershell
cd "d:\PKL Duta Media\Dutamedia-WorkPulse\backend"
npm run seed:test-g1-g3
```
**✅ Pastikan muncul:** `✅ Seluruh data seed Pengujian Mandiri Gelombang 1–3 berhasil disiapkan!`

### 2. Buka & Login 5 Jendela Browser Sekaligus
Buka **`https://dutamedia-workpulse.vercel.app/login`** di 5 profil/jendela terpisah, lalu tekan `F5` sekali sebelum mulai agar server Render sudah hangat. **Semua sandi sama: `Password123!`**

| Jendela | Akun | Peran & Fokus Pengujian | Email |
|---|---|---|---|
| **Jendela 1** | **Hendra Wijaya** | Direktur — Kebijakan, Hari Libur, Pulse seluruh divisi, 4 Tab Laporan + 4 CSV, Evaluasi Eskalasi | `direktur@dutamedia.com` |
| **Jendela 2** | **Aditya Nugroho** | Frontend Dev — Carry-Over Hari ke-1 & Hari ke-3, Morning/EOD/History, Lapor & Edit Blocker (`Jam Kerja` vs `Darurat 24/7`) | `dev.frontend@dutamedia.com` |
| **Jendela 3** | **Dewi Lestari** | HRGA — Master Kategori 2 Tingkat (tanpa Kode Sistem, geser kelompok), Dampak Baru, Hari Libur | `hrga@dutamedia.com` |
| **Jendela 4** | **Bambang Pratama** | Technical Lead / PIC — Antrean Blocker, Keterkaitan, Anti-Siklus, Jeda/Lanjut Adil | `lead.tech@dutamedia.com` |
| **Jendela 5 (Incognito)** | **Arif Budiman** *(nanti 1x pindah ke Reza Mahendra)* | Head of Engineering — Isolasi RBAC ketat (`/dashboard` & `/reports`), `Ubah Mode Waktu`, `/blockers/aging`, Notifikasi Eskalasi | `head.eng@dutamedia.com` → *(1x)* `network.infra@dutamedia.com` |

📁 **2 file bukti siap upload** di folder `Demo-Revisi-Stakeholder\assets\`:
`bukti-before-error-checkout.png` & `bukti-after-checkout-berhasil.png`

---

## BABAK 0 — Cek Jam Saat Ini & Longgarkan Cut-Off Pagi *(Lewati jika sekarang sebelum 09:30 WIB)*

🪟 **Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 **Administration → Kebijakan & Cut-off** (`/admin/policies`)

*(Jika Anda menguji sebelum pukul 09:30 WIB, lewati Babak 0 dan langsung ke Babak 1. Jika sudah lewat 09:30 WIB, longgarkan sementara agar Babak 2 Morning Commitment Aditya bisa diisi.)*
1. Klik **`+ Buat Versi Kebijakan Baru`**.
2. Isi:
   - **Kategori Kebijakan *:** `Jam Kerja & Batas Pengiriman (Cut-Off)`
   - **Batas Tepat Waktu Pagi *:** `16:00` · **Batas Kunci Pengisian Pagi (Cut-Off) *:** `16:30`
   - **Batas Tepat Waktu Sore (EOD) *:** `17:00` · **Batas Kunci Pengisian Sore (Cut-Off) *:** `21:00`
   - **Tanggal Mulai Berlaku *:** *(biarkan hari ini)* · **Tanggal Berakhir:** *(kosongkan)*
   - **Alasan Perubahan Kebijakan *:**
```text
Penyesuaian sementara jam cut-off pagi untuk pengujian mandiri menyeluruh Gelombang 1 sampai 3
```
3. Klik **`Simpan & Terapkan Versi Baru`** (✅ cek toast hijau muncul).

---

## BABAK 1 — Gelombang 1A: Master Kategori 2 Tingkat, Tanpa "Kode Sistem", & Sinkron Lintas Halaman

### 1A — Uji Hapus Kolom `"Kode Sistem"`, Auto-Generate Anti-Bentrok, & Kelompok Baru
🪟 **Jendela 3 (Dewi Lestari — `hrga@dutamedia.com`)**  
📍 **Administration → Kategori & Dampak Blocker** (`/admin/blocker-taxonomy`)

1. Cek 5 seksi kelompok tampil rapi berurutan (`Kelompok #1` s.d. `Kelompok #5`) dengan tombol **`↑ Naik`** dan **`↓ Turun`** di header Kelompok #1–#4, sementara **`5. Lainnya`** menampilkan **`Posisi akhir baku`** (tanpa tombol geser).
2. **Uji Tambah Kategori Tanpa Kode Sistem:** klik **`+ Tambah Kategori`**.
   - **✅ Cek:** Kolom input **`Kode Sistem`** sudah **TIDAK ADA**. Yang ada hanya `Nama Kategori *`, `Kelompok Kategori *`, `Contoh Nyata Lintas Divisi *`, `Divisi Tujuan Cadangan (Opsional)`, dan `Urutan di Dalam Kelompok`.
   - Isi:
     - **Nama Kategori *:**
```text
Audit Akses & Keamanan Data
```
     - **Kelompok Kategori *:** pilih `4. Pihak Luar, Uang & Hukum`
     - **Contoh Nyata Lintas Divisi *:**
```text
Permintaan audit izin akses folder sensitif atau penghapusan data pribadi klien
```
     - **Divisi Tujuan Cadangan (Opsional):** `HRGA & Legal`
     - **Urutan di Dalam Kelompok:** *(biarkan angka otomatis kelanjutan kelompok 4)*
   - Klik **`Tambah Kategori`** → **✅ Cek:** Kode dibuat otomatis (`AUDIT_AKSES_KEAMANAN_DATA`), kartu masuk rapi di dalam **Kelompok 4** (sebelum `5. Lainnya`).
3. **Uji Anti-Bentrok Kode Otomatis + Buat Kelompok Baru:** klik **`+ Tambah Kategori`** lagi, isi:
   - **Nama Kategori *:**
```text
Audit Akses & Keamanan Data Uji
```
   - **Kelompok Kategori *:** pilih **`+ Buat Kelompok Baru...`** → ketik:
```text
6. Operasional Lapangan Uji
```
   - **Contoh Nyata Lintas Divisi *:**
```text
Kendala pengiriman perangkat demo ke lokasi klien atau akses gedung proyek lapangan
```
   - Klik **`Tambah Kategori`** → **✅ Cek:**
     - Tidak gagal *unique constraint* (kode dibangkitkan unik otomatis).
     - Kelompok baru `6. Operasional Lapangan Uji` otomatis ditempatkan **SEBELUM `5. Lainnya`** (`5. Lainnya` tetap terkunci di posisi paling bawah!).
4. **Uji Tambah Dampak Tanpa Kode Sistem:** klik tab **`Dampak Kendala`** → klik **`+ Tambah Dampak`**.
   - **✅ Cek:** Kolom input **`Kode Sistem`** sudah **TIDAK ADA**.
   - Isi:
     - **Nama Jenis Dampak *:**
```text
Reputasi & Publikasi Media Uji
```
     - **Artinya Apa?:**
```text
Berisiko memengaruhi citra publik atau kepercayaan calon klien terhadap perusahaan.
```
     - **Contoh Nyata Sehari-hari *:**
```text
Website publik bermasalah saat acara peluncuran produk resmi berlangsung.
```
   - Klik **`Tambah Dampak`** → **✅ Cek:** Masuk rapi dengan kode otomatis.

### 1B — Uji Geser Urutan 2 Tingkat (`Kelompok` & `Individu`) → Cek Sinkron ke `/raise-blockers` & `/reports`
🪟 **Tetap di Jendela 3 (Dewi Lestari — tab `Kategori Kendala`)**
1. Pada header **`2. Kantor & Perangkat`**, klik **`↑ Naik`** → **✅ Cek:** Toast sukses muncul dan `2. Kantor & Perangkat` langsung naik menjadi **Kelompok #1** di atas `1. Teknis & Sistem`!
2. Pada kategori **`Audit Akses & Keamanan Data`** di Kelompok 4, klik **`Ubah`** → ganti **`Urutan di Dalam Kelompok`** menjadi `1` → klik **`Simpan Perubahan`** → **✅ Cek:** Kartu langsung naik ke urutan pertama **hanya di dalam Kelompok 4** tanpa merusak urutan kelompok lain.
3. **Cek Efek Riak #1 — Form Karyawan (`/raise-blockers`):**
   - Pindah ke 🪟 **Jendela 2 (Aditya Nugroho)** → 📍 **Workspace → Lapor Blocker** → tekan **`F5`**.
   - Buka dropdown **`Kategori Kendala *`** → **✅ Cek 4 hal sekaligus:**
     1. Kelompok paling atas sekarang adalah **`2. Kantor & Perangkat`** (sinkron dengan geseran HRGA!).
     2. Di dalam Kelompok 4, **`Audit Akses & Keamanan Data`** ada di urutan pertama.
     3. Kelompok **`6. Operasional Lapangan Uji`** tampil sebelum **`5. Lainnya`**, dan **`5. Lainnya`** tetap di paling bawah.
     4. Gulir ke kotak centang **Dampak Kendala** → **`Reputasi & Publikasi Media Uji`** langsung muncul!
4. **Cek Efek Riak #2 — Dropdown Filter Laporan (`/reports`):**
   - Pindah ke 🪟 **Jendela 1 (Hendra Wijaya)** → 📍 **Management → Laporan Manajemen** (`/reports`) → klik tab **`Kategori & Eskalasi`** → buka dropdown **`Filter Kategori`**.
   - **✅ Cek:** Urutan kategori & kategori baru mengikuti pengurutan 2 tingkat dari Master Kategori!
5. **Kembalikan urutan kelompok normal:** balik ke 🪟 **Jendela 3 (Dewi)** → pada **`2. Kantor & Perangkat`**, klik **`↓ Turun`** agar `1. Teknis & Sistem` kembali ke Kelompok #1 (✅ cek toast sukses).

---

## BABAK 2 — Gelombang 1B: Sorotan Carry-Over Hari ke-1 vs Berulang Hari ke-3 di 3 Layar Harian

🪟 **Jendela 2 (Aditya Nugroho — `dev.frontend@dutamedia.com`)**  
📍 **Workspace → My Today** (`/daily/morning`) → tekan **`F5`**

### 2A — Copy-Forward & Morning Commitment
1. **✅ Cek Panel Copy-Forward (`Tugas Berlanjut dari Hari Kerja Sebelumnya`):** klik buka panelnya → tersedia **2 draf carry-over** hasil seed H-1:
   - `Merapikan komponen tabel responsif halaman katalog produk PRJ-PORTAL` → badge netral **`Carry-Over · Hari ke-1`**.
   - `Integrasi filter ekspor laporan CSV klien PRJ-PORTAL` → badge sorotan mencolok **`Carry-Over Berulang · Hari ke-3`**!
2. Centang **keduanya** → klik **`Terapkan yang Dipilih`** → **✅ Cek di 2 slot formulir:**
   - **Slot #1 (`Hari ke-1`):** tampil badge netral-hangat **`Carry-Over · Hari ke-1`**, tanpa banner peringatan merah/oranye.
   - **Slot #2 (`Hari ke-3`):** kartu punya **tepi aksen sorotan khusus**, badge mencolok **`Carry-Over Berulang · Hari ke-3`**, saran risiko otomatis ke **`YELLOW`**, dan tampil kotak pengingat lembut: *"Tugas ini sudah tertunda 3 hari berturut-turut — jika ada hambatan, segera lapor Blocker agar cepat dibantu."*
3. Lengkapi bukti *Before* & uraian risiko untuk kedua slot:
   - **Slot #1:** centang **`Belum ada berkas/tautan awal (tugas baru dari nol atau koordinasi lisan)`** (biarkan risiko `GREEN`).
   - **Slot #2:** unggah **`bukti-before-error-checkout.png`** (bisa klik, *drag & drop*, atau `Ctrl+V`), pastikan risiko **`YELLOW`**, isi **Uraian Risiko**:
```text
Menunggu verifikasi format angka ribuan ekspor CSV lintas browser bersama tim QA
```
4. Klik **`Kirim Morning Commitment`** → **✅ Cek kartu ringkasan sesudah kirim:** badge **`Carry-Over · Hari ke-1`** dan **`Carry-Over Berulang · Hari ke-3`** tetap tampil jelas pada ringkasan!

### 2B — Additional Work & EOD Outcome (Cek Sorotan Carry-Over di Layar Sore)
1. Klik tab **`2 Additional Work`**:
   - **Deskripsi:**
```text
Menyesuaikan label tombol ekspor laporan CSV sesuai revisi tim produk
```
   - **Alasan:** `Pengalihan Prioritas Kerja` · **Proyek:** `[PRJ-PORTAL] Dutamedia Client Portal v2.4`
   - **Bukti Before (Tautan):** tempel lalu klik `+ Tautan`:
```text
https://docs.dutamedia.co.id/prj-portal/revisi-label-csv
```
   - Klik **`+ Tambahkan Pekerjaan`**.
2. Klik tab **`3 EOD Outcome`**:
   - **✅ Cek Efek Riak di Layar EOD:** kartu Komitmen #2 ikut menampilkan badge sorotan mencolok **`Carry-Over Berulang · Hari ke-3`** beserta tepi aksen & pengingat lembutnya!
   - Pilih radio **`Selesai`** pada Komitmen #1, Komitmen #2, & Pekerjaan Tambahan #1.
   - Lengkapi bukti *After*:
     - Komitmen #1: tempel tautan `https://staging-portal.dutamedia.co.id/katalog-mobile` → klik `+ Tautan`.
     - Komitmen #2: unggah **`bukti-after-checkout-berhasil.png`**.
     - Pekerjaan Tambahan #1: tempel tautan `https://staging-portal.dutamedia.co.id/csv-export-ok` → klik `+ Tautan`.
   - Pilih status akhir hari **`GREEN`** → klik **`Kirim Evaluasi EOD`** (✅ cek ringkasan baca-saja EOD tampil lengkap dengan preview gambar Before–After).

### 2C — Cek Efek Riak di Riwayat Harian (`/history`)
1. 📍 **Workspace → Riwayat Saya** (`/history`) → tekan **`F5`**.
2. **✅ Cek:** Pada catatan hari ini dan H-1, komitmen berulang milik Aditya menampilkan badge **`Carry-Over Berulang · Hari ke-3`** dan **`Carry-Over Berulang · Hari ke-2`** secara konsisten!

---

## BABAK 3 — Gelombang 1C + Regresi Dependensi: Bahasa Baru Keterkaitan, Anti-Siklus, & Auto-Resume Jam Kerja

### 3A — Cek Bahasa Dropdown Keterkaitan di Form Lapor Blocker
🪟 **Jendela 2 (Aditya Nugroho)**  
📍 **Workspace → Lapor Blocker** (`/raise-blockers`) → tekan **`F5`**

1. Isi tiket baru untuk menguji keterkaitan + bahasa dropdown baru:
   - **Judul Kendala *:**
```text
[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi
```
   - **Kategori Kendala *:** `Teknis & Kode Program`
   - **Dampak Kendala *:** centang `Target & Tenggat Waktu` & `Kepuasan & Hubungan Klien`
   - **Tingkat Keparahan *:** `High` *(✅ cek sekaligus: kotak `Darurat 24/7` TIDAK muncul untuk `High`!)*
   - **Deskripsi Kendala & Upaya Mandiri *:**
```text
Pengujian akhir halaman checkout portal klien gagal karena respons API pembayaran staging selalu mengembalikan error 502. Validasi lokal berjalan normal.
```
   - **Bantuan Konkret yang Diharapkan:**
```text
Sinkronisasi pemulihan jalur API pembayaran staging agar pengujian checkout dapat diselesaikan
```
2. Buka Panel 3 (**Keterkaitan dengan Kendala Lain**) → klik **`+ Tautkan Kendala (0)`**:
   - **✅ Cek Bahasa Baru Gelombang 1:** Buka dropdown jenis keterkaitan → pastikan **PERSIS hanya 2 pilihan**:
     1. **`Menunggu kendala tersebut selesai dulu`**
     2. **`Sekadar berkaitan`** *(tidak lagi berbunyi "Hanya saling terkait (tidak saling menahan)")*
   - **Tautan 1:** pilih `API Pembayaran Staging Gagal Merespons` · jenis **`Menunggu kendala tersebut selesai dulu`** · catatan `Menunggu API staging normal` → klik **`+ Tambahkan`**.
   - **Tautan 2:** pilih `Skenario Uji Transaksi QA Portal Pembayaran` · jenis **`Sekadar berkaitan`** → klik **`+ Tambahkan`**.
   - **✅ Cek chip pratinjau:** bertuliskan **`Menunggu selesai dulu`** dan **`Sekadar berkaitan`**.
3. Klik **`Kirim Laporan Blocker`** → klik **`Lihat di Blocker Saya`**.
4. Pada kartu `[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi`, klik pil **`2 Keterkaitan Blocker ▾`** → **✅ Cek:** tampil rapi *Sedang Menunggu Kendala Lain* & *Sekadar Berkaitan / Terkait Lintas Tim*.

### 3B — Cek Bahasa di Panel Detail `/blockers`, Anti-Siklus 2 & 3 Tingkat, & Auto-Resume dengan Jam Kerja Adil
1. 🪟 **Jendela 4 (Bambang Pratama — `lead.tech@dutamedia.com`)** → 📍 **Management → Antrean Blocker** (`/blockers`) → tekan **`F5`**:
   - Klik tiket `[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi` → klik **`Terima & Tangani`**.
   - Klik kartu tautan **`API Pembayaran Staging Gagal Merespons`** → melompat ke Tiket B (`PAUSED`).
   - Klik **`+ Tambah Keterkaitan`** → **✅ Cek dropdown bahasa baru** (`Menunggu kendala tersebut selesai dulu` & `Sekadar berkaitan`) → pilih `[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi` dengan `Menunggu kendala tersebut selesai dulu` → klik **`Simpan Keterkaitan`** → **✅ Cek:** ditolak anti-siklus 2 tingkat! Klik **`Batal`**.
2. 🪟 **Jendela 5 (Sementara Login Reza Mahendra — `network.infra@dutamedia.com`)** → 📍 **Management → Antrean Blocker**:
   - Klik **`Server Gateway Staging Error 502`** (status `PAUSED` menunggu Vendor Midtrans).
   - Uji anti-siklus 3 tingkat: klik **`+ Tambah Keterkaitan`** → pilih `[UJI-G13] Halaman Checkout Klien Gagal Uji Integrasi` (`Menunggu kendala tersebut selesai dulu`) → **✅ Cek:** ditolak sebagai rantai saling menunggu 3 tingkat! Klik **`Batal`**.
   - **Uji Efek Riak Gelombang 3 × Jeda/Lanjut Adil:** Catat jam **`TARGET BATAS PENANGANAN`** saat ini → klik **`Lanjutkan Penanganan`** → **✅ Cek:** target waktu bergeser maju secara adil sesuai **Mode Jam Kerja (`09:00–17:00 WIB`)**!
   - Klik **`Terima & Tangani`** → klik **`Selesaikan`** → isi resolusi:
```text
IP server staging telah didaftarkan oleh Vendor Midtrans dan jalur API gateway kembali merespons 200 OK.
```
   - Klik **`Kirim Solusi`**.
3. Balik ke 🪟 **Jendela 4 (Bambang Pratama)** → tekan **`F5`** → klik **`API Pembayaran Staging Gagal Merespons`**:
   - **✅ Cek Auto-Resume + Target Jam Kerja Adil:** status otomatis kembali **`Sedang Ditangani`** (tanpa diklik manual!), target waktu otomatis dihitung ulang sesuai jam kerja operasional, dan muncul kartu hijau **`Dilanjutkan Otomatis (Prasyarat Selesai)`**!
4. 🪟 **Jendela 5:** Logout dari Reza → **Login sebagai Arif Budiman (`head.eng@dutamedia.com` / `Password123!`)** untuk seluruh babak berikutnya.

---

## BABAK 4 — Gelombang 2A: Daily Team Pulse Lengkap, 4 Warning, Bukti Before–After, & Isolasi RBAC

### 4A — Tampilan Menyeluruh Direktur (`/dashboard`)
🪟 **Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 **Management → Pulse Dashboard** (`/dashboard`) → tekan **`F5`**

1. **Uji 3 Filter Periode:** klik bergantian **`Hari Ini`** → **`Pekan Ini (7 Hari)`** → **`1 Bulan Terakhir (30 Hari)`** → lalu kembali ke **`Hari Ini`**.
   - **✅ Cek:** Angka KPI (**Rasio Penyelesaian Output Tim %**, **Carry-Over Berulang (≥ 2 Hari)**, **Peringatan Otomatis**) ikut berubah responsif tanpa error & tidak pernah tampil `NaN%`.
2. **Uji Panel `Peringatan Otomatis & Risiko Keterbukaan` (PASTIKAN KE-4 JENIS WARNING TAMPIL!):**
   - ✅ **Warning 1 (`HIDDEN_RISK_SUSPECTED` — Merah):** **`Indikasi Risiko Disembunyikan (Perlu Verifikasi Atasan)`** milik **Siti Rahma** (*"Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE"* sebelumnya dilaporkan `GREEN` tanpa kendala lalu berakhir `Belum Selesai`!).
   - ✅ **Warning 2 (`RECURRING_CARRY_OVER_NO_BLOCKER` — Kuning):** **`Carry-Over Berulang (Hari ke-2) Tanpa Blocker`** milik **Siti Rahma** (dan **Aditya Nugroho Hari ke-3** jika belum ditautkan ke blocker!).
   - ✅ **Warning 3 (`SLA_CRITICAL_OR_BREACHED` — Merah):** **`Blocker Melewati Batas Waktu`** / **`Blocker Kritis Aktif`** dari tiket kritis/lewat batas waktu hasil seed.
   - ✅ **Warning 4 (`MISSING_SUBMISSIONS` — Kuning):** **`N Anggota Belum Lengkap Mengisi Laporan`** (menyebutkan **Bayu Santoso**, **Eko Prasetyo**, dkk.) → klik tombol **`Lihat Daftar`** → langsung melompat ke tab **`Belum Submit`**.
3. **Uji 3 Tab Operasional Daily Team Pulse:**
   - **Tab `Output Tim Lengkap`:**
     - Cek baris **Siti Rahma** & **Aditya Nugroho** → klik tombol **`Detail Output (N)`** pada **Siti Rahma**.
     - **✅ Cek Modal Detail Output:** menampilkan daftar komitmen (termasuk carry-over Hari ke-2 & status `Belum Selesai`) + 2 tugas tambahan + **thumbnail bukti gambar `Before` (`HTTP 502`) & `After` (`HTTP 200 OK`)** yang bisa diklik preview langsung! Tutup modal.
     - Cek juga **`Detail Output`** milik **Aditya Nugroho** → menampilkan hasil EOD & gambar Before–After yang baru Anda submit di Babak 2!
   - **Tab `Belum Submit`:**
     - **✅ Cek 2 Pengecualian Kritis:**
       1. **Hendra Wijaya (CEO)** & **Sistem Administrator** **TIDAK** muncul di daftar Belum Submit.
       2. **Raka Pratama (`intern.frontend`)** yang hari ini **Cuti Resmi Disetujui** **TIDAK** muncul di daftar Belum Submit!
       3. **Bayu Santoso** & **Eko Prasetyo** (yang memang belum lapor hari ini) **MUNCUL** dengan status `Belum Morning & EOD`.
   - **Tab `Carry-Over`:**
     - **✅ Cek urutan & status blocker:** diurutkan dari hari carry-over tertinggi lebih dulu; perhatikan kontras **Nadia Kusuma (Hari ke-3 — terhubung Blocker aktif)** vs **Siti Rahma (Hari ke-2 — Tanpa Blocker Aktif)**.
4. **Cek Efek Riak Gelombang 3 — Kebersihan `Riwayat Bantuan Tim`:**
   - Gulir ke kolom kanan **`Riwayat Bantuan Tim`**.
   - **✅ Cek:** Menampilkan 4 bantuan nyata (*Reza Mahendra*, *Bambang Pratama*, *Gilang Ramadhan*) — **100% BERSIH tanpa bocoran** catatan sistem `[SLA_MODE_CHANGED]` maupun `[TIKET_DIJEDA]`!

### 4B — Uji Isolasi RBAC Ketat Head Divisi (`/dashboard`)
🪟 **Jendela 5 (Arif Budiman — `head.eng@dutamedia.com`)**  
📍 **Management → Pulse Dashboard** (`/dashboard`) → tekan **`F5`**

1. **✅ Cek RBAC Ketat:**
   - Di tab **`Output Tim Lengkap`**, HANYA anggota **Divisi Engineering** (*Arif Budiman, Bambang Pratama, Aditya Nugroho, Siti Rahma, Raka Pratama*) — **TIDAK ADA** anggota Delivery (*Nadia/Dimas*), Finance (*Ratna/Intan*), atau Sales (*Bayu*).
   - Di tab **`Belum Submit`**, **Bayu Santoso** & **Eko Prasetyo** TIDAK bocor masuk; **Raka Pratama** (sedang Cuti) TIDAK masuk Belum Submit!
   - Di panel **Peringatan Otomatis**, Arif tetap langsung melihat warning merah **`Indikasi Risiko Disembunyikan`** milik **Siti Rahma** (anggota divisinya) & bisa membuka **`Detail Output`** + preview foto Before–After milik Siti & Aditya!

---

## BABAK 5 — Gelombang 2B: 4 Tab Laporan Manajemen, 4 Ekspor CSV, & Isolasi RBAC (`/reports`)

### 5A — Pengujian Penuh Ke-4 Tab sebagai Direktur
🪟 **Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 **Management → Laporan Manajemen** (`/reports`) → tekan **`F5`**

1. **Tab 1 — `Kepatuhan & Kendala Unit Kerja`:**
   - Uji filter periode **`Hari Ini`** vs **`Pekan Ini`** vs **`Bulan Ini`**, filter **Divisi**, dan filter **Status Karyawan** (`Tetap / Kontrak / Magang`).
   - Klik **`Unduh CSV`** → **✅ Cek:** file `workpulse-report-*.csv` terunduh rapi tanpa error.
2. **Tab 2 — `Bantuan Lintas Tim` (`Cross-Team Support`):**
   - Pastikan periode di **`Bulan Ini`**.
   - **✅ Cek KPI & 3 Tabel:**
     - **Matriks Bantuan per Divisi:** tampil bantuan lintas divisi (*Operations & Infrastructure → Engineering*, *Engineering → Delivery*, *Operations & Infrastructure → Commercial*) dan sesama divisi (*Engineering → Engineering*).
     - **Rekap Karyawan Penolong:** *Bambang Pratama*, *Reza Mahendra*, *Gilang Ramadhan*.
     - **Log Rinci Bantuan:** tampil tepat 4 bantuan nyata — **PASTIKAN catatan sistem `[SLA_MODE_CHANGED]` dan `[TIKET_DIJEDA]` TIDAK ADA di sini!**
   - Klik **`Unduh CSV`** → **✅ Cek:** file `workpulse-bantuan-lintas-tim-*.csv` terunduh & saat dibuka datanya rapi.
3. **Tab 3 — `Kategori & Eskalasi`:**
   - Pastikan periode di **`Bulan Ini`**.
   - **✅ Cek Ringkasan per Kategori:**
     - **`Server & Rilis Sistem` (`INFRA`)**, **`Teknis & Kode Program` (`TECHNICAL`)**, dan **`Klien & Calon Klien` (`CLIENT`)** menyala penanda **`Berulang (≥ 2x)`**!
     - **`Daftar Kasus Berulang & Siap Eskalasi`:** menampilkan tiket lewat batas waktu (`Sinkronisasi Replika Database Staging Tertunda` — **Eskalasi Otomatis Lv. 1**), tiket kritis `Layanan Callback Pembayaran Produksi Timeout`, dan tiket `CLIENT` terbuka > 24 jam (*Calon Klien Belum Kirim Revisi...*).
   - **Uji Filter Kategori Spesifik:** pilih **`Server & Rilis Sistem`** di dropdown kategori → **✅ Cek:** KPI & tabel menyaring khusus kategori `INFRA`, lalu kembalikan ke `Semua Kategori`.
   - Klik **`Unduh CSV`** → **✅ Cek:** file `workpulse-analisis-kategori-*.csv` terunduh rapi.
4. **Tab 4 — `Beban Kerja Tim` (`Team Workload`):**
   - Pilih periode **`Pekan Ini`** (lalu coba juga **`Hari Ini`**).
   - **✅ Cek KE-3 Tingkat Beban Kerja Tampil Bersanding:**
     - **Engineering** → badge merah/oranye **`Tinggi / Padat`** (karena 3 komitmen/hari + tugas tambahan + PIC blocker aktif + carry-over).
     - **Delivery** → badge biru/hijau **`Normal / Seimbang`** (2 komitmen/hari).
     - **Finance** → badge lembut **`Rendah / Longgar`** (1 komitmen/hari, 0 PIC blocker — tampil keterangan *berkapasitas membantu tim lain bila dibutuhkan*!).
   - **Uji Ekspansi Baris Anggota:** klik baris **`Engineering`** → **✅ Cek rincian per anggota** muncul (*Bambang Pratama*, *Siti Rahma*, *Aditya Nugroho*, *Arif Budiman*, serta **Raka Pratama** pada periode `Hari Ini` bertanda **`Cuti / Dikecualikan`**).
   - Uji filter **Status Karyawan** → pilih **`Magang`** → **✅ Cek:** menyaring hanya karyawan magang (*Raka Pratama*, *Nisa Amelia*) tanpa `NaN`, lalu kembalikan ke `Semua Status`.
   - Klik **`Unduh CSV`** → **✅ Cek:** file `workpulse-beban-kerja-*.csv` terunduh rapi.

### 5B — Uji Isolasi RBAC Ketat Head Divisi (`/reports`)
🪟 **Jendela 5 (Arif Budiman — `head.eng@dutamedia.com`)**  
📍 **Management → Laporan Manajemen** (`/reports`) → tekan **`F5`**

1. **✅ Cek di seluruh 4 Tab:**
   - Filter Divisi **terkunci ke `Engineering`** (tidak ada dropdown pilihan divisi lain).
   - **Tab 2 (`Bantuan Lintas Tim`):** hanya menampilkan bantuan yang melibatkan Engineering (penolong atau pelapor) — bantuan *Gilang (Ops) → Bayu (Commercial)* **TIDAK muncul**.
   - **Tab 3 (`Kategori & Eskalasi`):** kategori `CLIENT` milik Commercial (*Bayu Santoso*) **TIDAK muncul**.
   - **Tab 4 (`Beban Kerja Tim`):** HANYA menampilkan baris **`Engineering`** (tidak bisa mengintip detail anggota Delivery atau Finance).

---

## BABAK 6 — Gelombang 3A: Pengaturan Jam Kerja Operasional & CRUD Hari Libur Kantor (`/admin/policies`)

🪟 **Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)** *(juga bisa diuji dari Jendela 3 Dewi HRGA)*  
📍 **Administration → Kebijakan & Cut-off** (`/admin/policies`) → tekan **`F5`**

1. **Cek Kartu Jam Kerja & Bahasa Bersih Tanpa Jargon `"SLA"`:**
   - Gulir ke seksi **2. Target Waktu Respon & Eskalasi Berjenjang Kendala**.
   - **✅ Cek:** Tampil kartu **`Jam Kerja Perhitungan Waktu`**: `Senin–Jumat`, `09:00–17:00 WIB`, dan seluruh teks halaman memakai bahasa kantor sehari-hari tanpa kata `"SLA"`.
2. **Uji Validasi & Edit Jam Kerja Operasional:**
   - Klik **`+ Buat Versi Kebijakan Baru`** → pilih kategori **`Target Waktu Respon & Eskalasi Kendala`**.
   - Coba ubah `Jam Mulai` = `17:00`, `Jam Selesai` = `09:00` → klik simpan → **✅ Cek:** sistem menolak karena jam selesai harus lebih besar dari jam mulai!
   - Ubah jadi `Jam Mulai` = `08:30`, `Jam Selesai` = `17:30`, alasan:
```text
Uji penyesuaian jam kerja operasional Gelombang 3 sementara
```
   - Simpan → **✅ Cek:** kartu `Jam Kerja Perhitungan Waktu` langsung berubah menjadi **`08:30–17:30 WIB`**!
   - Langsung kembalikan lagi ke **`09:00–17:00`** (alasan: `Kembalikan jam kerja operasional standar kantor 09:00 sampai 17:00 WIB`).
3. **Uji CRUD Panel `Daftar Hari Libur Kantor & Tanggal Merah`:**
   - Gulir ke panel **`Daftar Hari Libur Kantor & Tanggal Merah`** (16 libur nasional 2026 tampil rapi).
   - **Tambah Hari Libur:** isi tanggal **`2026-12-26`**, nama:
```text
Cuti Bersama Akhir Tahun Uji G3
```
     → klik **`Tambah`** → **✅ Cek:** Toast sukses muncul & `26 Des 2026 — Cuti Bersama Akhir Tahun Uji G3` masuk ke tabel!
   - **Uji Tolak Duplikat Tanggal:** masukkan lagi tanggal **`2026-12-26`** dengan nama lain → klik **`Tambah`** → **✅ Cek:** ditolak dengan pesan ramah bahwa tanggal tersebut sudah terdaftar!
   - **Hapus Hari Libur Uji:** klik tombol **Hapus** pada baris `2026-12-26` → **✅ Cek:** hilang bersih dari daftar (dan tercatat di Audit Trail!).

---

## BABAK 7 — Gelombang 3B: Mode `Jam Kerja` vs `Darurat 24/7`, Override Mode, Eskalasi Otomatis, & Radar Penuaan

### 7A — Auto-Toggle & Pembuatan 2 Tiket Kontras + Uji Modal Edit di `Blocker Saya`
🪟 **Jendela 2 (Aditya Nugroho — `dev.frontend@dutamedia.com`)**  
📍 **Workspace → Lapor Blocker** (`/raise-blockers`) → tekan **`F5`**

1. **Uji Perilaku Toggle Cerdas `Darurat 24/7`:**
   - Pilih Tingkat Keparahan **`Critical`** → **✅ Cek:** kotak centang **`Darurat 24/7 (Non-Stop) — Harus segera ditangani walau di luar jam kantor / hari libur`** muncul (default: **TIDAK tercentang** = Mode Jam Kerja).
   - Centang dampak **`Layanan Langsung Pengguna`** (`PRODUCTION`) → **✅ Cek:** kotak `Darurat 24/7` **otomatis tercentang**!
   - Lepas centang **`Layanan Langsung Pengguna`**, lalu centang **`Target & Tenggat Waktu`** → **✅ Cek:** kotak `Darurat 24/7` **otomatis kembali tidak tercentang**!
2. **Buat Tiket Uji Kontras 1 (`Kritis Jam Kerja`):**
   - **Judul *:**
```text
[UJI-G13] Kritis Jam Kerja — Revisi Laporan Audit Internal
```
   - **Kategori *:** `Teknis & Kode Program` · **Tingkat *:** `Critical` · **Dampak *:** `Target & Tenggat Waktu` · **Kotak `Darurat 24/7`: TIDAK dicentang**.
   - **Deskripsi *:**
```text
Pengolahan data laporan audit internal perlu perbaikan segera pada jam kerja kantor namun tidak berdampak ke layanan publik malam hari.
```
   - Klik **`Kirim Laporan Blocker`**.
3. **Buat Tiket Uji Kontras 2 (`Kritis Darurat 24/7`):**
   - **Judul *:**
```text
[UJI-G13] Kritis Darurat 24/7 — Aplikasi Utama Klien Down
```
   - **Kategori *:** `Teknis & Kode Program` · **Tingkat *:** `Critical` · **Dampak *:** `Layanan Langsung Pengguna` *(✅ pastikan kotak `Darurat 24/7` otomatis tercentang!)*.
   - **Deskripsi *:**
```text
Halaman transaksi utama aplikasi produksi tidak dapat diakses pelanggan saat ini dan harus segera ditangani non-stop tanpa menunggu jam kantor.
```
   - Klik **`Kirim Laporan Blocker`** → klik **`Lihat di Blocker Saya`**.
4. **Cek Tab `Blocker Saya` (`/raise-blockers?tab=mine`) & Uji Modal Edit:**
   - **✅ Cek Kontras Badge & Waktu:** `[UJI-G13] Kritis Jam Kerja` menampilkan badge **`Jam Kerja`**, sedangkan `[UJI-G13] Kritis Darurat 24/7` menampilkan badge merah **`Darurat 24/7`**. *(Jika Anda menguji di luar 09:00–17:00 WIB atau mendekati 17:00 WIB, perbedaan sisa waktu keduanya langsung tampak kontras karena `Jam Kerja` melompati malam/akhir pekan!)*
   - **Uji Modal Edit Tiket:** klik **`Ubah`** pada `[UJI-G13] Kritis Jam Kerja` → centang **`Darurat 24/7 (Non-Stop)`** di dalam modal Edit → simpan → **✅ Cek:** badge berubah ke **`Darurat 24/7`**. Klik **`Ubah`** lagi → lepas centang → simpan agar kembali ke **`Jam Kerja`**.

### 7B — Antrean Blocker, Badge `Jeda Luar Jam Kantor`, & Override `Ubah Mode Waktu` + Anti-Bocor Laporan
🪟 **Jendela 5 (Arif Budiman — `head.eng@dutamedia.com`)**  
📍 **Management → Antrean Blocker** (`/blockers`) → tekan **`F5`**

1. Bandingkan 2 tiket `[UJI-G13]` yang baru dibuat (serta tiket seed `Validasi Skema Laporan Tutup Buku Bulanan Gagal` vs `Layanan Callback Pembayaran Produksi Timeout`):
   - **✅ Cek pada panel detail kanan:**
     - Tiket Jam Kerja tampil badge **`Jam Kerja (09:00–17:00 WIB)`** *(plus badge **`Jeda Luar Jam Kantor`** bila Anda sedang menguji sebelum 09:00 WIB, sesudah 17:00 WIB, atau di akhir pekan/tanggal merah!)*.
     - Tiket Darurat tampil badge merah **`Darurat 24/7 (Non-Stop)`**.
     - Bandingkan **`TARGET BATAS PENANGANAN`** keduanya!
2. **Uji Tombol `Ubah Mode Waktu` + Validasi Alasan + Hitung Ulang Tenggat:**
   - Klik tiket **`[UJI-G13] Kritis Jam Kerja — Revisi Laporan Audit Internal`** → catat **`TARGET BATAS PENANGANAN`** awalnya.
   - Klik tombol **`Ubah Mode Waktu`** di kanan atas.
   - **Uji tolak < 10 karakter:** pilih `Darurat 24/7`, ketik alasan singkat `Darurat` → klik simpan → **✅ Cek:** ditolak minimal 10 karakter!
   - Isi alasan lengkap:
```text
Ditingkatkan ke Darurat 24/7 karena laporan audit wajib disetor malam ini atas permintaan klien
```
   - Klik simpan → **✅ Cek 4 hal sekaligus:**
     1. Toast sukses muncul.
     2. Badge langsung berubah menjadi **`Darurat 24/7 (Non-Stop)`**.
     3. Di detail tiket tampil **`Catatan penyesuaian mode: Ditingkatkan ke Darurat 24/7...`** dan di Riwayat tampil entri **`[SLA_MODE_CHANGED]`**.
     4. **`TARGET BATAS PENANGANAN`** otomatis terhitung ulang menggunakan perhitungan 24/7!
3. **Cek Efek Riak Anti-Bocor Setelah Override Mode:**
   - Buka 📍 **Management → Pulse Dashboard** (`/dashboard`) → cek **`Riwayat Bantuan Tim`**, DAN buka 📍 **Management → Laporan Manajemen** (`/reports` → tab **`Bantuan Lintas Tim`**).
   - **✅ Cek:** Entri sistem `[SLA_MODE_CHANGED]` yang baru saja dibuat **100% TIDAK bocor** masuk ke statistik maupun log bantuan!

### 7C — Uji Radar Penuaan (`/blockers/aging`), Notifikasi Eskalasi, & Background Escalation Worker (Acknowledge-and-Stall)
1. 🪟 **Tetap di Jendela 5 (Arif Budiman)** → 📍 **Management → Penuaan & Eskalasi** (`/blockers/aging`) → tekan **`F5`**:
   - **✅ Cek:**
     - Tiket **`Sinkronisasi Replika Database Staging Tertunda`** tampil dengan badge **`Jam Kerja`** + **`Eskalasi Otomatis Lv. 1`** + status **`Lewat Batas Waktu`**.
     - Tiket **`Layanan Callback Pembayaran Produksi Timeout`** (*Acknowledge-and-Stall*) tampil dengan badge merah **`Darurat 24/7`** + **`Lewat Batas Waktu`**!
     - *(Jika cron 5 menitan Render sudah berjalan sejak seed ditanam — atau tunggu maksimal 5 menit lalu klik **`Segarkan Data`** — perhatikan tiket **`Layanan Callback Pembayaran Produksi Timeout`** otomatis naik menjadi **`Eskalasi Otomatis Lv. 2`** bahkan jika sedang di luar jam kantor!)*
     - Tidak ada `NaN` di seluruh tabel, dan kartu KPI **`Dijeda Sementara`** tetap terpisah rapi (tiket `PAUSED` tidak ikut tereskalasi).
2. **Cek Notifikasi Eskalasi:** klik 📍 **Workspace → Notifikasi** (`/notifications`) di Jendela 5 (Arif Budiman) → **✅ Cek:** tampil notifikasi **`Eskalasi Otomatis Level 1: Sinkronisasi Replika Database Staging Tertunda`** (plus notifikasi **Level 2** begitu worker selesai menaikkan tiket `Layanan Callback Pembayaran Produksi Timeout`!).
3. *(Opsional — Pemicu Instan Worker + Uji Idempoten oleh Direktur tanpa menunggu 5 menit)*:
   - Di 🪟 **Jendela 1 (Hendra Wijaya — sudah login)**, buka DevTools Console (`F12` → tab *Console*) lalu jalankan perintah satu baris ini **2 kali berturut-turut** (ambil CSRF token dari cookie otomatis):
```javascript
fetch('/api/blockers/escalation/evaluate', { method: 'POST', credentials: 'include', headers: { 'x-csrf-token': document.cookie.match(/workpulse_csrf=([^;]+)/)?.[1] || '' } }).then(r => r.json()).then(console.log);
```
   - **✅ Cek Bukti Idempoten:**
     - Panggilan **ke-1:** `escalatedCount >= 1` (tiket `Layanan Callback Pembayaran Produksi Timeout` naik ke **Lv. 2**; jika sedang di luar jam kantor, `skippedOutsideHoursCount` > 0 membuktikan tiket `Jam Kerja` tidak disentuh di luar jam kantor!).
     - Panggilan **ke-2 (langsung setelahnya):** `escalatedCount: 0` → membuktikan worker **100% idempoten** dan tidak pernah mengirim notifikasi eskalasi ganda!

---

## BABAK 8 — Penutupan & Pembersihan Data Uji

Pilih salah satu cara cepat berikut setelah selesai menguji:
- **Cara Tercepat (1 Perintah — Direkomendasikan):** jalankan kembali `npm run seed:test-g1-g3` di folder `backend/` (otomatis membersihkan seluruh kategori/dampak/tiket/libur uji tambahan & mereset ulang ke kondisi bersih), lalu jika tadi sempat melonggarkan jam cut-off di Babak 0, kembalikan `CHECKIN_TIMING` ke `09:00 / 09:30` & `17:00 / 21:00` di `/admin/policies`.
- **Atau secara manual dari UI:**
  1. 🪟 **Jendela 3 (Dewi):** di `/admin/blocker-taxonomy` nonaktifkan `Audit Akses & Keamanan Data`, `Audit Akses & Keamanan Data Uji`, dan `Reputasi & Publikasi Media Uji`.
  2. 🪟 **Jendela 2 (Aditya):** di `/raise-blockers?tab=mine` hapus tiket `[UJI-G13]` yang dibuat saat uji.
  3. 🪟 **Jendela 1 (Hendra):** jika Babak 0 dijalankan, kembalikan jam cut-off pagi ke `09:00 / 09:30` di `/admin/policies`.

---

## LAMPIRAN — Checklist Ringkas "Pastikan 0 Terlewat" (18 Area Uji Gelombang 1–3)

| No | Gelombang | Area & Efek Lintas Modul yang Diuji | Babak | Status |
|---|---|---|---|---|
| 1 | **G1** | Modal `+ Tambah Kategori` & `+ Tambah Dampak` tanpa kolom `Kode Sistem` + kode otomatis anti-bentrok | 1A | [ ] |
| 2 | **G1** | Tambah kelompok baru selalu sebelum `5. Lainnya` (`Posisi akhir baku`) | 1A | [ ] |
| 3 | **G1** | Geser urutan 2 tingkat (`↑ Naik` / `↓ Turun` kelompok & urutan dalam kelompok) sinkron ke `/raise-blockers` & `/reports` | 1B | [ ] |
| 4 | **G1** | Sorotan `Carry-Over · Hari ke-1` vs `Carry-Over Berulang · Hari ke-3` di Morning, EOD, dan My History | 2A–2C | [ ] |
| 5 | **G1 + Regresi** | Dropdown keterkaitan tepat 2 opsi (`Menunggu kendala tersebut selesai dulu` & `Sekadar berkaitan`) di form baru & panel detail + anti-siklus 2 & 3 tingkat | 3A–3B | [ ] |
| 6 | **G2A** | Daily Team Pulse 3 filter periode (`Hari Ini`, `7 Hari`, `1 Bulan`) tanpa `NaN%` | 4A | [ ] |
| 7 | **G2A** | Panel Warning menampilkan ke-4 jenis (termasuk `Indikasi Risiko Disembunyikan` Siti Rahma) | 4A | [ ] |
| 8 | **G2A** | Modal `Detail Output` menampilkan rincian komitmen, tugas tambahan, & preview foto `Before–After` | 4A | [ ] |
| 9 | **G2A** | Tab `Belum Submit` mengecualikan CEO, System Admin, & Raka Pratama (Cuti Resmi Disetujui) | 4A | [ ] |
| 10 | **G2A + G2B** | Isolasi RBAC ketat Head Engineering di `/dashboard` dan seluruh 4 tab `/reports` | 4B & 5B | [ ] |
| 11 | **G2B** | Tab `Bantuan Lintas Tim` (matriks divisi, rekap penolong, log 4 bantuan nyata, ekspor CSV) | 5A | [ ] |
| 12 | **G2B** | Tab `Kategori & Eskalasi` (pola berulang ≥ 2x, daftar siap eskalasi, filter kategori, ekspor CSV) | 5A | [ ] |
| 13 | **G2B** | Tab `Beban Kerja Tim` 3 tingkat (`Padat` Engineering, `Normal` Delivery, `Longgar` Finance) + ekspansi anggota + filter Magang + ekspor CSV | 5A | [ ] |
| 14 | **G3** | `/admin/policies`: jam kerja operasional dinamis (`09:00–17:00 WIB`), validasi jam, 0 jargon `"SLA"` | 6 | [ ] |
| 15 | **G3** | `/admin/policies`: CRUD `Daftar Hari Libur Kantor` + tolak duplikat tanggal + Audit Trail | 6 | [ ] |
| 16 | **G3** | `/raise-blockers`: auto-toggle `Darurat 24/7` pada `Critical + PRODUCTION`, kontras target waktu vs `Jam Kerja`, & ubah mode di modal Edit `Blocker Saya` | 7A | [ ] |
| 17 | **G3 + Efek Riak** | `/blockers`: badge `Jeda Luar Jam Kantor`, tombol `Ubah Mode Waktu` (validasi ≥ 10 karakter + hitung ulang tenggat), Jeda/Lanjut adil, & `[SLA_MODE_CHANGED]` **tidak bocor** ke Dashboard/Laporan | 3B & 7B | [ ] |
| 18 | **G3** | `/blockers/aging` & `/notifications`: tampilan `Eskalasi Otomatis Lv. 1/Lv. 2`, worker `Acknowledge-and-Stall` 24/7, & bukti idempoten tanpa alert ganda | 7C | [ ] |
