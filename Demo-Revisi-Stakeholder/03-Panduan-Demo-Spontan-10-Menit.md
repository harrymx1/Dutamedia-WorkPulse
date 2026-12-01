# Panduan Demo Ringkas & Spontan (10 Menit) — Revisi WorkPulse

> **Konsep:** Ringkas & mengalir santai (**~10 menit**) — hal yang sudah jelas sekali lihat cukup ditunjukkan singkat (**3 menit**), sedangkan **seluruh inti *user journey* yang esensial dicoba LIVE dari awal sampai akhir (7 menit)**: bikin komitmen & uji wajib bukti *Before–After*, **membuat blocker baru secara LIVE sambil menautkan keterkaitannya**, uji anti-saling menunggu, jeda internal ketat, *auto-resume* lintas divisi, hingga pengawasan atasan.  
> **Tetap 100% Terpandu:** Setiap langkah mencantumkan **jendela mana, akun/email, menu sidebar, tombol yang diklik, dan teks siap salin–tempel (copy–paste)**.

---

## PETA CEPAT: MANA YANG DICOBA LIVE VS MANA YANG LATAR BELAKANG SEED

| Bagian | Dijalankan LIVE saat Demo | Disiapkan di Seed (Latar Belakang) | Alasan Logisnya |
|---|---|---|---|
| **Master Kategori HRGA** | Tunjuk layar *(tes tambah live tersedia di Cadangan #1)* | 16 Kategori & 9 Dampak resmi sudah aktif | CRUD admin langsung paham sekali lihat |
| **Harian (`YELLOW` + *Before–After*)** | **100% LIVE** — Aditya isi Morning (`YELLOW` + upload *Before* + centang tugas baru) & EOD (uji blokir + upload *After*) | Harian Aditya hari ini dikosongkan | Bukti wajib cerdas harus dilihat langsung saat sistem memblokir |
| **Buat Blocker + Tautkan Dependensi** | **100% LIVE** — Aditya membuat **Tiket A (`Halaman Checkout`)** baru & menautkannya ke **Tiket B** (`Menunggu Prasyarat`) + **Tiket D** (`Terkait Lintas Tim`) | **Tiket B** (`API Pembayaran`, dijeda 50 mnt menunggu C), **Tiket C** (`Server Gateway`, dijeda 65 mnt menunggu Vendor Midtrans), **Tiket D** (`QA`, aktif) | **Tiket A wajib dibuat live** agar atasan menyaksikan proses melapor & menautkan; **Tiket B & C** perlu sudah berjalan 1 jam lalu agar pergeseran SLA ±1 jam & *Auto-Resume* terbukti nyata tanpa menunggu 1 jam di ruang rapat |
| **Penelusuran, Anti-Siklus, Jeda & *Auto-Resume*** | **100% LIVE** — Bambang terima Tiket A, lompat `A → B`, tes tolak `B → A`, jeda Tiket A (`Kondisi Internal`), lalu Reza selesaikan Tiket C hingga **Tiket B otomatis bangun** | **Tiket E** (jeda internal lewat estimasi 1 jam) & **Tiket F** (cadangan `Beri Bantuan`) | Tiket E membuktikan radar **`Estimasi Jeda Lewat`** tanpa menunggu berjam-jam |

---

## PERSIAPAN (5 MENIT SEBELUM MASUK RUANGAN)

### 1. Data & File Gambar Siap Pakai
- **Reset data demo** *(jalankan 1x saja sebelum demo di terminal folder `backend/`)*:
  ```powershell
  npm run demo:seed
  ```
- **2 file gambar siap upload** di folder `Demo-Revisi-Stakeholder\assets\`:
  - Bukti Pagi (*Before*): `bukti-before-error-checkout.png`
  - Bukti Sore (*After*): `bukti-after-checkout-berhasil.png`

### 2. Buka & Login 5 Jendela Browser Sekaligus
Buka **`https://dutamedia-workpulse.vercel.app/login`** di 5 jendela/profil terpisah. **Semua kata sandi sama: `Password123!`**

| Jendela | Akun & Peran | Email Login | Kata Sandi | Menu Awal yang Langsung Dibuka |
|---|---|---|---|---|
| **Jendela 1** | **Hendra Wijaya** *(Direktur)* | `direktur@dutamedia.com` | `Password123!` | Administration → **`Kebijakan & Cut-off`** *(hanya jika demo lewat 09:30)* |
| **Jendela 2** | **Dewi Lestari** *(HRGA)* | `hrga@dutamedia.com` | `Password123!` | Administration → **`Kategori & Dampak Blocker`** (`/admin/blocker-taxonomy`) |
| **Jendela 3** | **Aditya Nugroho** *(Staf / Pelapor)* | `dev.frontend@dutamedia.com` | `Password123!` | Workspace → **`My Today`** (`/daily/morning`) |
| **Jendela 4** | **Bambang Pratama** *(Tech Lead / PIC)* | `lead.tech@dutamedia.com` | `Password123!` | Management → **`Antrean Blocker`** (`/blockers`) |
| **Jendela 5 (Incognito)** | **Reza Mahendra** *(Infra)* → nanti ganti 1x ke **Arif Budiman** *(Atasan)* | `network.infra@dutamedia.com` → lalu `head.eng@dutamedia.com` | `Password123!` | Management → **`Antrean Blocker`** (`/blockers`) |

---

## PRA-LANGKAH *(Lewati jika demo berlangsung sebelum jam 09:30 WIB)*

🪟 **Jendela Aktif:** Jendela 1 (`Hendra Wijaya — direktur@dutamedia.com`)  
📍 **Menu Sidebar:** Administration → **`Kebijakan & Cut-off`** (`/admin/policies`)

1. Klik **`+ Buat Versi Kebijakan Baru`**.
2. Pilih **Kategori Kebijakan *:** `Jam Kerja & Batas Pengiriman (Cut-Off)`.
3. Ubah **Batas Tepat Waktu Pagi *:** `16:00` · **Batas Kunci Pengisian Pagi (Cut-Off) *:** `16:30` *(pastikan selalu lebih awal daripada Batas Tepat Waktu Sore `17:00`)*.
4. Isi **Alasan Perubahan Kebijakan *:**
```text
Penyesuaian sementara jam cut-off pagi untuk keperluan demo revisi stakeholder
```
5. Klik **`Simpan & Terapkan Versi Baru`**.

---

## BAGIAN 1 — Master Kategori Dinamis & Bukti Kerja *Before–After* (3 Menit)

### Langkah 1 — Master Kategori & Dampak Dinamis HRGA *(45 detik — cukup tunjuk layar)*
🪟 **Jendela Aktif:** Jendela 2 (`Dewi Lestari — hrga@dutamedia.com`)  
📍 **Menu Sidebar:** Administration → **`Kategori & Dampak Blocker`** (`/admin/blocker-taxonomy`)

1. Tunjukkan daftar **16 Kategori** dan **9 Dampak** yang kini dikelola langsung dari web, lalu arahkan kursor ke tombol **`+ Tambah Kategori`**.
2. *(Tidak perlu isi form sekarang agar hemat waktu — kalau atasan minta tes langsung, lihat Aksi Cadangan #1 di bagian bawah.)*
- **💬 Ucapkan:** *"Sesuai masukan kemarin, kategori dan dampak kendala kini dinamis. Kalau suatu saat jenis kendala bertambah, HRGA tinggal klik Tambah Kategori di sini — langsung muncul di form seluruh karyawan tanpa perlu developer."*

---

### Langkah 2 — LIVE: Istilah `YELLOW` & Bukti Kerja *Before–After* Wajib Cerdas *(2 menit)*
🪟 **Jendela Aktif:** Jendela 3 (`Aditya Nugroho — dev.frontend@dutamedia.com`)  
📍 **Menu Sidebar:** Workspace → **`My Today`** (`/daily/morning`)

**A. Komitmen Pagi (Morning):**
1. **Komitmen #1 (tugas perbaikan bug — unggah bukti *Before* + pilih `YELLOW`):**
   - **Teks Komitmen Terukur *:**
```text
Menyelesaikan perbaikan tampilan dan integrasi halaman checkout portal klien PRJ-PORTAL
```
   - Di kotak **`SEBELUM`**, klik **`Unggah Gambar / File (0/3)`** → pilih **`bukti-before-error-checkout.png`** *(dari `Demo-Revisi-Stakeholder\assets\`)*.
   - Klik sebentar thumbnail gambarnya agar atasan melihat bukti error **`HTTP 502`**, lalu tutup preview.
   - Pada **Tingkat Risiko Tugas Hari Ini ***, klik kartu kuning **`YELLOW`** *(tunjuk bahwa istilah `AMBER` sudah berubah jadi `YELLOW`)*.
   - Isi kolom wajib **`Uraian Resiko atau Potensi Kendala *`** yang muncul di bawahnya:
```text
Menunggu kestabilan respons API pembayaran di server staging untuk uji checkout penuh
```
2. **Komitmen #2 (tugas baru dari nol — cukup centang tanpa berkas awal):**
   - Klik **`+ Tambah Slot Komitmen (1/3)`**, isi **Teks Komitmen Terukur *:**
```text
Menyusun dokumentasi panduan komponen formulir checkout baru
```
   - Di kotak **`SEBELUM`**, centang **`Belum ada berkas/tautan awal (tugas baru dari nol atau koordinasi lisan)`** → biarkan risiko **`GREEN`**.
3. Klik **`Kirim Morning Commitment`**.
- **✅ Yang Terlihat:** Badge **`YELLOW — Berisiko`** tampil rapi.

**B. Evaluasi Sore (EOD) — Uji Pemblokiran Wajib Bukti *Sesudah*:**
1. Di bilah langkah atas halaman `My Today`, klik tab **`3 EOD Outcome`** (`/daily/eod`).
2. Pilih hasil **`Selesai`** pada Komitmen #1 & Komitmen #2, pilih status akhir **`GREEN`**, lalu klik **`Kirim Evaluasi EOD`** **tanpa mengisi bukti Sesudah**.
   - **✅ Yang Terlihat:** Sistem **otomatis memblokir** dengan peringatan wajib melampirkan bukti penyelesaian!
3. Sekarang lengkapi bukti **`SESUDAH`**:
   - Komitmen #1: klik **`Unggah Gambar / File (0/3)`** → pilih **`bukti-after-checkout-berhasil.png`**.
   - Komitmen #2: tempel tautan di kotak URL lalu klik **`+ Tautan`**:
```text
https://docs.dutamedia.co.id/frontend/panduan-checkout-v1
```
4. Klik **`Kirim Evaluasi EOD`** → klik sebentar thumbnail **`bukti-after-checkout-berhasil.png`** (tunjuk bukti **`HTTP 200 OK`**).
- **💬 Ucapkan:** *"Pagi fleksibel — tugas baru boleh centang tanpa kondisi awal. Tapi sore saat melapor selesai, wajib melampirkan bukti hasilnya sebelum bisa dikirim."*

---

## BAGIAN 2 — Simulasi Insiden Nyata *End-to-End*: *"Rilis Pembayaran Klien Terhenti"* (7 Menit)

> **💬 Buka cerita (10 detik):** *"Sekarang kita masuk ke inti perbaikan terbesar: simulasi insiden nyata rilis portal pembayaran klien (`PRJ-PORTAL`). Sebagai latar belakang, 1 jam lalu tim Backend sudah melaporkan **API Pembayaran Staging gagal merespons** (dipegang Bambang) karena menunggu **Server Gateway Error 502** yang sedang ditangani Reza (Infra) sambil menunggu **Vendor Midtrans**. Sekarang, kita lihat dari awal bagaimana Aditya (Frontend) **melaporkan kendala baru sekaligus menautkan keterkaitannya secara langsung**."*

---

### Langkah 3 — LIVE: Buat Blocker Baru dengan Keterkaitan, Telusuri Rantai `A → B → C`, & Tes Anti-Siklus *(2,5 menit)*

**A. Aditya Membuat Blocker Baru (`Tiket A`) & Menautkan Keterkaitan Secara LIVE:**
🪟 **Jendela Aktif:** Jendela 3 (`Aditya Nugroho — dev.frontend@dutamedia.com`)  
📍 **Menu Sidebar:** Workspace → **`Lapor Blocker`** (`/raise-blockers`) *(otomatis terbuka di tab **`Buat Laporan Blocker`**)*

1. Isi **Bagian 1 dari 2 (`Detail Kendala, Taksonomi & Dampak`)**:
   - **Judul Kendala *:**
```text
Halaman Checkout Klien Gagal Uji
```
   - **Tautkan ke Komitmen / Tugas Hari Ini *(opsional)*:** pilih `[Komitmen #1] Menyelesaikan perbaikan tampilan dan integrasi halaman checkout portal klien PRJ-PORTAL`.
   - **Kategori Kendala *:** pilih **`Teknis & Kode Program`** *(kelompok `1. Teknis & Sistem`)*.
   - **Dampak Kendala (Pilih 1–3 Dampak) *:** centang 2 kotak: **`Target & Tenggat Waktu`** dan **`Kepuasan & Hubungan Klien`** *(counter berubah jadi `2 / 3 dipilih`)*.
   - **Tingkat Keparahan (Severity) *:** biarkan **`High`**.
   - **Deskripsi Kendala & Upaya Mandiri *:**
```text
Pengujian akhir halaman checkout portal klien PRJ-PORTAL gagal karena respons API pembayaran di server staging selalu error 502. Tampilan formulir di komputer lokal sudah berjalan normal.
```
   - **Bantuan Konkret yang Diharapkan *(opsional)*:**
```text
Koordinasi pengecekan jalur API pembayaran staging agar pengujian checkout klien dapat dilanjutkan
```
2. Di **Bagian 2 dari 2 (`Penanggung Jawab Awal & Jalur Kewenangan`)**:
   - Biarkan default **`Organizational Authority (Struktural)`** & **`Penanggung Jawab Khusus`** default (`Otomatis`).
   - Tunjuk sebentar kotak biru **`Jalur Penanganan Otomatis`**: sistem otomatis mengarahkan kategori `Teknis & Kode Program` ke **`Bambang Pratama (Technical Lead 1)`**!
3. **INTI ESENSI — Buka Panel 3: `Keterkaitan dengan Kendala Lain (Opsional)`:**
   - Klik tombol **`+ Tautkan Kendala (0)`** di pojok kanan panel.
   - **Tautan 1 *(Menunggu selesai dulu — `BLOCKS`)*:**
     - Dropdown kiri (`-- Pilih kendala yang ingin ditautkan --`): pilih **`API Pembayaran Staging Gagal Merespons (Dijeda Sementara)`**.
     - Dropdown kanan: biarkan **`Menunggu kendala tersebut selesai dulu`**.
     - Kotak catatan singkat:
```text
Halaman checkout baru bisa diuji setelah API pembayaran staging kembali normal
```
     - Klik tombol **`+ Tambahkan`**.
   - **Tautan 2 *(Saling terkait — `RELATED`)*:**
     - Dropdown kiri: pilih **`Skenario Uji Transaksi QA Portal Pembayaran (Menunggu Respons)`**.
     - Dropdown kanan: ubah ke **`Hanya saling terkait (tidak saling menahan)`**.
     - Klik tombol **`+ Tambahkan`**.
4. Klik tombol hijau **`Kirim Laporan Blocker`** → di layar sukses klik **`Lihat di Blocker Saya`**.
5. Pada kartu paling atas **`Halaman Checkout Klien Gagal Uji`**, klik pil hijau **`2 Keterkaitan Blocker ▾`**.
   - **✅ Yang Terlihat:** Keterkaitan yang baru dibuat Aditya langsung tampil rapi di dalam `Blocker Saya`:
     - **`Sedang Menunggu Kendala Lain (1)`** *(kuning)*: `API Pembayaran Staging Gagal Merespons` (`Dijeda Sementara`, `Pelapor: Siti Rahma · Penanggung Jawab: Bambang Pratama`).
     - **`Terkait Lintas Tim (1)`**: `Skenario Uji Transaksi QA Portal Pembayaran` (`Menunggu Respons`).
- **💬 Ucapkan:** *"Begitu staf melapor dan menautkan kendala terkait, di halaman Blocker Saya mereka langsung bisa memantau kendala mana yang menahan pekerjaannya dan siapa penanggung jawabnya."*

**B. Bambang Menerima Tiket Baru, Telusuri Rantai 3 Tingkat (`A → B → C`), & Uji Tolak Saling Menunggu:**
🪟 **Jendela Aktif:** Jendela 4 (`Bambang Pratama — lead.tech@dutamedia.com`)  
📍 **Menu Sidebar:** Management → **`Antrean Blocker`** (`/blockers`)

1. Tekan **`F5`** (refresh) → klik tiket paling atas yang baru masuk: **`Halaman Checkout Klien Gagal Uji`** (**Tiket A**).
2. Klik **`Terima & Tangani`** di kanan atas.
   - *(Tunjuk sebentar 5 detik ke deretan tombol bahasa kantor yang baru muncul di kanan atas: **`Beri Bantuan`** dan **`Lanjut dengan Mitigasi`** pengganti istilah lama `Terima Risiko`!)*
3. Gulir ke panel **`Keterkaitan & Dependensi Kendala`**, lalu **klik langsung kartu `API Pembayaran Staging Gagal Merespons`** → layar otomatis melompat ke **Tiket B**!
4. Di **Tiket B**, tunjuk ke atasan tampilan **2 arah sekaligus**:
   - **`Sedang Menunggu Kendala Lain (1)`** *(kuning)* → `Server Gateway Staging Error 502` (`Penanggung Jawab: Reza Mahendra`).
   - **`Sedang Ditunggu oleh Kendala Lain (1)`** *(oranye prioritas)* → `Halaman Checkout Klien Gagal Uji` (`Pelapor: Aditya Nugroho`) — tiket yang baru dibuat Aditya!
5. **Tes LIVE Anti-Saling Menunggu (15 detik):**
   - Masih di **Tiket B**, klik **`+ Tambah Keterkaitan`**.
   - Biarkan **`Menunggu kendala tersebut selesai dulu`** → pilih **`Halaman Checkout Klien Gagal Uji`** → klik **`Simpan Keterkaitan`**.
   - **✅ Yang Terlihat:** Sistem **otomatis menolak** dengan pesan jelas: *`Tidak bisa ditautkan sebagai "Menunggu Prasyarat" karena kedua kendala ini akan saling menunggu...`*
   - Klik **`Batal`**.

---

### Langkah 4 — LIVE: 3 Pilihan Jeda Sejajar & Uji Jeda `Kondisi Internal` yang Ketat *(1,5 menit)*
🪟 **Jendela Aktif:** Jendela 4 (`Bambang Pratama — lead.tech@dutamedia.com`)  
📍 **Menu Sidebar:** Management → **`Antrean Blocker`** (`/blockers`)

1. Di daftar kiri, klik kembali **Tiket A** (`Halaman Checkout Klien Gagal Uji`).
2. Di pojok kanan atas detail tiket, klik tombol **`Jeda Tiket`**.
3. Tunjuk sebentar **3 pilihan penyebab jeda yang sejajar**:
   - **`Menunggu Pihak Eksternal`** *(Menunggu respons di luar perusahaan: klien, vendor, bank)*
   - **`Menunggu Blocker Lain`** *(Tertahan tiket kendala lain di sistem — otomatis aktif lagi saat tiket itu selesai)*
   - **`Kondisi Internal`** *(Bukan tiket lain: menunggu jam maintenance, jadwal rapat, atau barang datang)*
4. Klik kartu ke-3: **`Kondisi Internal`**, lalu isi:
   - **Alasan Penundaan *:** *(minimal 20 karakter)*
```text
Pengujian akhir checkout dijadwalkan di jam maintenance malam agar demo klien siang ini tetap aman.
```
   - **Langkah Sementara Selama Menunggu *:**
```text
Validasi formulir dan tampilan tombol sudah diuji terpisah di lokal sehingga tinggal uji transaksi penuh.
```
   - **Estimasi Tanggal & Jam Dilanjutkan *:** pilih tanggal **besok jam `15:00`**.
   - Tunjuk kotak kuning **`Pengawasan Jeda Internal`** di bawah *(otomatis melapor ke Pelapor + Atasan Langsung PIC)*.
5. Klik **`Jeda Tiket & Bekukan SLA`**.
6. **✅ Yang Terlihat:** Banner atas tipis 1 baris, info **`Waktu aktif · Total jeda (batas waktu disesuaikan)`** menyatu di kolom `Target Batas Penanganan`, dan di **`Riwayat Penanganan & Kontribusi`** teks tampil rapi baris per baris (nol duplikasi!).

---

### Langkah 5 — LIVE (Momen Puncak): *Auto-Resume* Lintas Divisi & Batas Waktu Adaptif *(1,5 menit)*

**A. Tim Infrastruktur Menyelesaikan Akar Masalah (Tiket C):**
🪟 **Jendela Aktif:** Jendela 5 (`Reza Mahendra — network.infra@dutamedia.com`)  
📍 **Menu Sidebar:** Management → **`Antrean Blocker`** (`/blockers`)

1. Klik **Tiket C** (`Server Gateway Staging Error 502`) — tunjuk bahwa tiket ini sudah dijeda ±1 jam menunggu **Vendor Midtrans**.
2. Catat sekilas jam di **`Target Batas Penanganan`**, lalu klik tombol hijau **`Lanjutkan Penanganan`** di kanan atas.
   - **✅ Yang Terlihat:** Target batas waktu **otomatis bergeser maju ±1 jam** sesuai lama jeda!
3. Klik **`Terima & Tangani`**, lalu klik **`Selesaikan`**.
4. Isi **Catatan Resolusi / Tindakan Perbaikan *:**
```text
Vendor Midtrans telah mendaftarkan IP server staging dan pengujian gateway kembali normal 200 OK.
```
5. Klik **`Kirim Solusi`**.

**B. Saksikan Tiket B Otomatis Bangun di Tim Engineering!**
🪟 **Jendela Aktif:** Jendela 4 (`Bambang Pratama — lead.tech@dutamedia.com`)  
📍 **Menu Sidebar:** Management → **`Antrean Blocker`** (`/blockers`)

1. Tekan **`F5`** (refresh), lalu klik **Tiket B** (`API Pembayaran Staging Gagal Merespons`).
2. **✅ Yang Terlihat (Momen WOW!):**
   - **Tanpa diklik manual oleh Bambang**, status Tiket B **otomatis kembali aktif (`Sedang Ditangani`)**!
   - Target batas waktunya otomatis bertambah sesuai lama jeda.
   - Di **`Riwayat Penanganan & Kontribusi`**, muncul kartu hijau **`Tiket Dilanjutkan (SLA Disesuaikan)`** dengan keterangan **`Dilanjutkan Otomatis (Prasyarat Selesai)`** menyebut judul **`"Server Gateway Staging Error 502"`**!
- **💬 Ucapkan:** *"Begitu tim Infrastruktur menyelesaikan akar masalahnya, tiket di tim Engineering yang tadi dijeda langsung otomatis bangun dengan penyesuaian batas waktu yang adil."*

---

### Langkah 6 — LIVE: Pengawasan dari Kacamata Atasan *(1,5 menit)*
🪟 **Jendela Aktif:** Jendela 5 (Klik ikon **`Keluar dari Aplikasi`** di pojok kiri bawah dari akun Reza → Login **Arif Budiman — Head of Engineering**: Email `head.eng@dutamedia.com` / Kata Sandi `Password123!`)

**A. Radar Keterlambatan & Pengaman Jeda Molor:**
📍 **Menu Sidebar:** Management → **`Penuaan & Eskalasi`** (`/blockers/aging`)
1. Klik kartu KPI baru **`Dijeda Sementara`** untuk memfilter daftar.
2. **✅ Yang Terlihat:**
   - **Tiket A (`Halaman Checkout Klien Gagal Uji`)** berstatus **`Dijeda (Kondisi Internal)`** — **tidak dihitung `Terlewat`**.
   - **Tiket E (`Migrasi Indeks Laporan Transaksi Lambat`)** menampilkan badge kuning **`Estimasi Jeda Lewat`** → atasan langsung tahu jika ada jeda yang melewati jadwal janjinya!

**B. Notifikasi Pengawasan Jeda Internal:**
📍 **Menu Sidebar:** Workspace → **`Notifikasi`** (`/notifications`)
1. Klik notifikasi paling atas berlabel **`Jeda Tiket Kendala`**.
2. **✅ Yang Terlihat:**
   - Judul langsung menyebut kendalanya: **`Tiket Kendala Dijeda (Kondisi Internal): Halaman Checkout Klien Gagal Uji`** *(tidak pakai kode `#BLK-...`)*.
   - Isi lengkap & jelas: **`Pelapor: Aditya Nugroho`**, **`Dijeda Oleh: Bambang Pratama`**, **`Alasan`**, **`Langkah Sementara Selama Menunggu`**, dan **`Estimasi Lanjut`** format **`WIB`**.
3. Tutup popup.
- **💬 Penutup Singkat:** *"Seluruh masukan operasional dari demo pertama sudah berjalan utuh — bahasa ramah, bukti kerja before-after, kategori dinamis, sampai pembuatan blocker berantai, jeda yang adil, auto-resume lintas divisi, dan pengawasan atasan. Tahap berikutnya (Gelombang 4) tinggal menyepakati aturan Sistem Poin & Bobot Kerja bersama Bapak/Ibu."*

---

## PASCA-DEMO *(Jika tadi mengubah Cut-Off Pagi di Pra-Langkah)*
🪟 **Jendela Aktif:** Jendela 1 (`Hendra Wijaya — direktur@dutamedia.com`)  
📍 **Menu Sidebar:** Administration → **`Kebijakan & Cut-off`** (`/admin/policies`)

1. Klik **`+ Buat Versi Kebijakan Baru`** → kategori `Jam Kerja & Batas Pengiriman (Cut-Off)`.
2. Kembalikan ke standar kantor: **Batas Tepat Waktu Pagi `09:00`** / **Batas Kunci Pengisian Pagi `09:30`**, **Batas Tepat Waktu Sore `17:00`** / **Batas Kunci Pengisian Sore `21:00`**.
3. Isi **Alasan Perubahan Kebijakan *:**
```text
Kembalikan jam cut-off pagi ke jadwal normal kantor setelah demo selesai
```
4. Klik **`Simpan & Terapkan Versi Baru`**.

---

## 3 AKSI CADANGAN (JIKA ATASAN MINTA TES DADAKAN DI TEMPAT)

1. **Atasan minta bukti HRGA benar-benar bisa menambah kategori & dampak baru:**
   - 🪟 **Jendela 2 (`Dewi — hrga@dutamedia.com`)** → **`Kategori & Dampak Blocker`**:
     - Di tab **`Kategori Kendala`** → **`+ Tambah Kategori`** → Nama: `Keamanan Data & Privasi`, Kelompok: `4. Pihak Luar, Uang & Hukum`, Contoh: `Audit enkripsi data klien & izin akses data sensitif` → klik **`Tambah Kategori`**.
     - *(Opsional)* Di tab **`Dampak Kendala`** → **`+ Tambah Dampak`** → Nama: `Reputasi & Publikasi Media`, Artinya: `Berisiko memengaruhi citra publik atau kepercayaan calon klien`, Contoh: `Website publik bermasalah saat acara peluncuran resmi` → klik **`Tambah Dampak`**.
   - 🪟 **Jendela 3 (`Aditya`)** → **`Lapor Blocker`** → tekan **`F5`** → buka dropdown **`Kategori Kendala`** & gulir ke **`Dampak Kendala`** → langsung muncul! *(Setelah selesai, klik `Nonaktifkan` di Jendela 2.)*
2. **Atasan minta uji istilah baru `Beri Bantuan` → `Tutup Tiket` / `Kembalikan Tiket` & `Pulse Dashboard`:**
   - 🪟 **Jendela 4 (`Bambang`)** → **`Antrean Blocker`** → klik **Tiket F (`Optimasi Memori Ekspor Laporan Excel`)** → klik **`Beri Bantuan`** → isi **Aksi Bantuan yang Diberikan ***: `Ganti ekspor Excel ke mode streaming per 1000 baris` & **Hasil / Progres yang Dicapai ***: `Ekspor 20 ribu baris selesai 4 detik` → klik **`Simpan Kontribusi`**.
   - 🪟 **Jendela 3 (`Aditya`)** → **`Lapor Blocker` → `Blocker Saya`** → tekan **`F5`** → tunjuk 3 tombol baru di bawah bantuan (`Tutup Tiket`, `Terima Bantuan`, `Kembalikan Tiket`) → klik **`Tutup Tiket`**.
   - 🪟 **Jendela 5 (`Arif`)** → **`Pulse Dashboard`** → gulir ke **`Feed Dukungan Lintas Fungsi`** → bantuan Bambang tampil bersih tanpa kebocoran log jeda!
3. **Atasan minta lihat keputusan `Lanjut dengan Mitigasi` (pengganti *Terima Risiko*):**
   - 🪟 **Jendela 4 (`Bambang`)** → klik **Tiket A** → klik **`Lanjutkan Penanganan`** *(jika statusnya masih `Menunggu Respons`, klik **`Terima & Tangani`** dulu)* → klik tombol oranye **`Lanjut dengan Mitigasi`** → isi alasan & rencana mitigasi → simpan *(tunjuk hasil tampil 1 kali rapi di Riwayat tanpa kotak dobel)*.
