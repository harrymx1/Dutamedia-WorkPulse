# Arahan Pelaksanaan Demo (Operator Runbook) — Revisi Stakeholder WorkPulse

> **Untuk siapa dokumen ini?** Untuk **siapa saja** yang ditugaskan mengoperasikan laptop/layar saat demo revisi WorkPulse di depan atasan/stakeholder.  
> **Cara pakai:** Ikuti dari atas ke bawah secara berurutan. Setiap kotak `text` tinggal **salin–tempel (copy–paste)**. Tidak perlu improvisasi atau menebak tombol mana yang harus diklik.

---

## PERSIAPAN H-10 MENIT (WAJIB SEBELUM DEMO DIMULAI)

### 1. Jalankan Reset Data Demo (1 Perintah)
Buka terminal (PowerShell) di folder proyek `d:\PKL Duta Media\Dutamedia-WorkPulse\backend`, lalu jalankan:
```powershell
npm run demo:seed
```
**✅ Pastikan muncul tulisan:** `✅ Data Demo Stakeholder berhasil disiapkan!`  
*(Perintah ini aman dijalankan ulang berkali-kali — setiap dijalankan, tiket sampah lama dihapus, harian Aditya hari ini dikosongkan, dan 5 tiket latar belakang demo dirakit ulang dengan jam terbaru, sementara Tiket A sengaja tidak ditanam agar dibuat LIVE oleh Aditya di Babak 3A.)*

### 2. Siapkan 2 File Gambar Bukti (Sudah Tersedia di Folder Ini)
Pastikan kamu tahu letak 2 file gambar ini untuk Babak 1 (upload bukti *Before–After*):
- **Bukti Sebelum (Morning):** `Demo-Revisi-Stakeholder\assets\bukti-before-error-checkout.png`
- **Bukti Sesudah (EOD):** `Demo-Revisi-Stakeholder\assets\bukti-after-checkout-berhasil.png`

### 3. Buka 5 Jendela Browser Sekaligus (Supaya Tidak Bolak-Balik Login–Logout!)
Buka **`https://dutamedia-workpulse.vercel.app/login`** pada 5 profil/jendela browser terpisah (atau 4 Chrome Profile + 1 Incognito). **Semua kata sandi sama: `Password123!`**

| Jendela | Peran Demo | Email Login | Kata Sandi |
|---|---|---|---|
| **Jendela 1** | Hendra Wijaya *(Direktur)* | `direktur@dutamedia.com` | `Password123!` |
| **Jendela 2** | Aditya Nugroho *(Frontend Dev / Pelapor)* | `dev.frontend@dutamedia.com` | `Password123!` |
| **Jendela 3** | Dewi Lestari *(HRGA)* | `hrga@dutamedia.com` | `Password123!` |
| **Jendela 4** | Bambang Pratama *(Technical Lead / PIC)* | `lead.tech@dutamedia.com` | `Password123!` |
| **Jendela 5 (Incognito)** | Reza Mahendra *(Infra — Babak 3C & 4B)* lalu ganti 1x ke Arif Budiman *(Head Eng — Babak 4C & 5C)* | `network.infra@dutamedia.com` → lalu `head.eng@dutamedia.com` | `Password123!` |

*(Catatan: Login pertama mungkin butuh 30–50 detik jika server Render baru bangun — lakukan login di semua jendela 5 menit sebelum presentasi dimulai agar saat demo semuanya instan!)*

---

## BABAK 0 — Penyesuaian Jam Cut-Off Pagi *(Lewati jika demo sebelum jam 09:30 WIB)*

### 0A — Longgarkan Cut-Off Pagi Sementara agar Demo Morning Commitment Terbuka
🪟 **Jendela Aktif:** Jendela 1 (`Hendra Wijaya — Direktur`)
1. Di sidebar kiri bagian **Administration**, klik **`Kebijakan & Cut-off`** (`/admin/policies`).
2. Klik tombol **`+ Buat Versi Kebijakan Baru`**.
3. Isi formulir:
   - **Kategori Kebijakan *:** `Jam Kerja & Batas Pengiriman (Cut-Off)`
   - **Batas Tepat Waktu Pagi *:** `16:00` · **Batas Kunci Pengisian Pagi (Cut-Off) *:** `16:30` *(harus lebih awal daripada Batas Tepat Waktu Sore)*
   - **Batas Tepat Waktu Sore (EOD) *:** `17:00` · **Batas Kunci Pengisian Sore (Cut-Off) *:** `21:00`
   - **Tanggal Mulai Berlaku *:** *(biarkan tanggal hari ini)* · **Tanggal Berakhir (Opsional):** *(kosongkan)*
   - **Alasan Perubahan Kebijakan *:**
```text
Penyesuaian sementara batas waktu pagi untuk pelaksanaan demo revisi stakeholder
```
4. Klik **`Simpan & Terapkan Versi Baru`**.
5. **✅ Cek Hasil:** Toast hijau sukses muncul dan versi kebijakan baru aktif di tabel.

---

## BABAK 1 — Akuntabilitas Harian, Istilah `YELLOW`, & Bukti *Before–After* (3 Menit)

### 1A — Komitmen Pagi: Status `YELLOW`, Upload Bukti *Before*, & Opsi Tugas Baru Tanpa Kondisi Awal
🪟 **Jendela Aktif:** Jendela 2 (`Aditya Nugroho — Frontend Dev`)
1. Di sidebar kiri, klik **`My Today`** (`/daily/morning`).
2. Pada **Komitmen #1**, isi komitmen perbaikan bug (memakai upload gambar *Before* + status **`YELLOW`**):
   - **Teks Komitmen Terukur *:**
```text
Menyelesaikan perbaikan tampilan dan integrasi halaman checkout portal klien PRJ-PORTAL
```
   - **Proyek Terkait (Opsional):** pilih `[PRJ-PORTAL] Dutamedia Client Portal v2.4`.
   - Pada kotak **`SEBELUM`**, klik tombol **`Unggah Gambar / File (0/3)`** → pilih file **`bukti-before-error-checkout.png`** dari folder `Demo-Revisi-Stakeholder\assets\`.
   - **✅ Cek Hasil:** Thumbnail gambar muncul dan badge kanan atas berubah hijau **`Terpenuhi`**. Klik sebentar thumbnail gambarnya agar audiens melihat preview *Before (HTTP 502 Error)*, lalu tutup preview.
   - Pada **Tingkat Risiko Tugas Hari Ini ***, klik kartu kuning **`YELLOW`** *(tunjukkan ke audiens istilahnya sudah bukan `AMBER`)*.
   - Karena memilih `YELLOW`, muncul kolom wajib **`Uraian Resiko atau Potensi Kendala *`** — isi dengan:
```text
Menunggu kestabilan respons API pembayaran di server staging untuk uji checkout penuh
```
3. Klik **`+ Tambah Slot Komitmen (1/3)`** untuk mengisi **Komitmen #2** (tugas baru dari nol — membuktikan *Smart Mandatory* tidak menyulitkan):
   - **Teks Komitmen Terukur *:**
```text
Menyusun dokumentasi panduan komponen formulir checkout baru untuk tim frontend
```
   - Pada kotak **`SEBELUM`**, **jangan upload file**, cukup centang kotak **`Belum ada berkas/tautan awal (tugas baru dari nol atau koordinasi lisan)`**.
   - **✅ Cek Hasil:** Badge langsung berubah hijau **`Terpenuhi`**.
   - Biarkan **Tingkat Risiko Tugas Hari Ini *** di **`GREEN`**.
4. Klik tombol hijau **`Kirim Morning Commitment`**.
5. **✅ Cek Hasil:** Status komitmen hari ini tersimpan dan menampilkan badge **`YELLOW — Berisiko`**.
- **💬 Kalimat Singkat ke Audiens:** *"Sekarang istilahnya sudah pakai YELLOW (Kuning), dan bukti pagi memakai Wajib Cerdas: tugas perbaikan melampirkan screenshot error awal, sementara tugas baru dari nol cukup centang pernyataan."*

### 1B — Tugas Tambahan (*Additional Work*) dengan Bukti Tautan Awal
🪟 **Jendela Aktif:** Jendela 2 (`Aditya Nugroho`)
1. Di bilah langkah bagian atas halaman `My Today`, klik tab **`2 Additional Work`** (`/daily/additional-work`).
2. Isi formulir tugas mendadak:
   - **Deskripsi Pekerjaan Tambahan *:**
```text
Menyesuaikan label tombol pembayaran sesuai revisi mendadak tim produk untuk demo klien
```
   - **Alasan Pekerjaan Tambahan *:** pilih **`Pengalihan Prioritas Kerja`** *(atau jika pilih **`Penugasan Baru dari Atasan`**, pilih atasan yang menugaskan di kolom bawahnya)*.
   - Pada kotak **`SEBELUM`**, tempel tautan di kotak URL lalu klik **`+ Tautan`**:
```text
https://docs.dutamedia.co.id/prj-portal/revisi-label-checkout
```
3. Klik **`+ Tambahkan Pekerjaan`**.
4. **✅ Cek Hasil:** Tugas tambahan muncul di daftar dengan tautan bukti awal terlampir.

### 1C — Evaluasi Sore (EOD): Uji Pemblokiran Wajib Bukti *Sesudah* & Upload Hasil
🪟 **Jendela Aktif:** Jendela 2 (`Aditya Nugroho`)
1. Di bilah langkah bagian atas halaman `My Today`, klik tab **`3 EOD Outcome`** (`/daily/eod`).
2. **Uji Pemblokiran Otomatis (Smart Mandatory):**
   - Pada **Komitmen #1** (`checkout portal klien`), pilih hasil **`Selesai`**, biarkan bukti **`SESUDAH`** kosong.
   - Pada **Komitmen #2** & **Tugas Tambahan**, pilih **`Selesai`** (biarkan bukti **`SESUDAH`** kosong dulu).
   - Pilih status akhir hari **`GREEN`**, lalu klik **`Kirim Evaluasi EOD`**.
   - **✅ Cek Hasil:** Sistem **menolak pengiriman** dengan peringatan merah wajib melampirkan minimal 1 bukti penyelesaian pada tahap Sesudah.
3. **Sekarang lengkapi bukti *Sesudah* lalu kirim:**
   - Pada **Komitmen #1**, klik **`Unggah Gambar / File (0/3)`** di kotak **`SESUDAH`** → pilih **`bukti-after-checkout-berhasil.png`**.
   - Pada **Komitmen #2**, tempel tautan lalu klik **`+ Tautan`**:
```text
https://docs.dutamedia.co.id/frontend/panduan-checkout-v1
```
   - Pada **Tugas Tambahan**, tempel tautan lalu klik **`+ Tautan`**:
```text
https://staging-portal.dutamedia.co.id/checkout/preview
```
   - Klik **`Kirim Evaluasi EOD`**.
4. **✅ Cek Hasil:** Evaluasi sore berhasil disimpan! Klik thumbnail **`bukti-after-checkout-berhasil.png`** sebentar agar audiens melihat bukti hasil **`HTTP 200 OK`** bersanding dengan bukti *Before* tadi.
- **💬 Kalimat Singkat ke Audiens:** *"Di sore hari, karyawan tidak bisa sekadar klik Selesai tanpa bukti — sistem otomatis menahan sampai bukti hasil dilampirkan."*

---

## BABAK 2 — Master Data Kategori & Dampak Blocker Dinamis (2 Menit)

### 2A — HRGA Menambah Kategori & Jenis Dampak Baru Tanpa Developer
🪟 **Jendela Aktif:** Jendela 3 (`Dewi Lestari — HRGA`)
1. Di sidebar kiri bagian **Administration**, klik **`Kategori & Dampak Blocker`** (`/admin/blocker-taxonomy`).
2. Tunjukkan sebentar bahwa **16 kategori** (tersusun rapi per 5 seksi kelompok bernomor `#1`–`#16`) & **9 dampak** resmi kini dikelola langsung dari halaman ini.
3. **Tambah 1 Kategori Baru *(pastikan di tab `Kategori Kendala (16)`)*:**
   - Klik tombol hijau **`+ Tambah Kategori`** di pojok kanan atas, lalu isi:
     - **Nama Kategori *:**
```text
Keamanan Data & Privasi
```
     - **Kode Sistem (Opsional...):** *(biarkan kosong agar otomatis dibuat dari nama)*
     - **Kelompok Kategori *:** buka dropdown → pilih **`4. Pihak Luar, Uang & Hukum`** *(tunjukkan sekilas di paling bawah juga tersedia **`+ Buat Kelompok Baru...`**)*
     - **Contoh Nyata Lintas Divisi *:**
```text
Permintaan penghapusan data pribadi klien, audit enkripsi berkas rahasia, atau verifikasi izin akses data sensitif
```
     - **Divisi Tujuan Cadangan (Opsional):** pilih **`HRGA & Legal`**
     - **Urutan Tampil:** *(otomatis terisi **`160`**, tepat setelah `150` — biarkan saja)*
   - Klik **`Tambah Kategori`**.
   - **✅ Cek Hasil:** Kategori **`Keamanan Data & Privasi`** langsung masuk rapi di dalam seksi **`4. Pihak Luar, Uang & Hukum`** sebagai **`#16`** *(sebelum seksi `5. Lainnya`)*.
4. **Tambah 1 Jenis Dampak Baru:**
   - Klik tab **`Dampak Kendala (9)`** → klik tombol kanan atas **`+ Tambah Dampak`**, lalu isi:
     - **Nama Jenis Dampak *:**
```text
Reputasi & Publikasi Media
```
     - **Kode Sistem (Opsional...):** *(biarkan kosong agar otomatis dibuat dari nama)*
     - **Artinya Apa? (Bahasa Sehari-hari) *:**
```text
Berisiko memengaruhi citra publik, pemberitaan media, atau kepercayaan calon klien terhadap perusahaan.
```
     - **Contoh Nyata Sehari-hari *:**
```text
Halaman website publik bermasalah saat acara peluncuran produk atau promo resmi sedang berlangsung.
```
     - **Urutan Tampil:** *(otomatis terisi **`100`** — biarkan saja)*
   - Klik **`Tambah Dampak`**.
   - **✅ Cek Hasil:** Dampak **`Reputasi & Publikasi Media`** muncul sebagai **`#10`** di daftar aktif.

### 2B — Buktikan Kategori & Dampak Baru Langsung Muncul di Formulir Karyawan
🪟 **Jendela Aktif:** Jendela 2 (`Aditya Nugroho`)
1. Di sidebar kiri, klik **`Lapor Blocker`** (`/raise-blockers`), lalu tekan **`F5`** (refresh) satu kali.
2. Buka dropdown **`Kategori Kendala *`** → gulir ke kelompok **`4. Pihak Luar, Uang & Hukum`**.
   - **✅ Cek Hasil 1:** Pilihan **`Keamanan Data & Privasi`** langsung muncul di bawah `Hukum, Kontrak & Perizinan`!
3. Gulir ke bagian **`Dampak Kendala (Pilih 1–3 Dampak) *`** paling bawah.
   - **✅ Cek Hasil 2:** Kotak centang **`Reputasi & Publikasi Media`** lengkap dengan penjelasan bahasa sehari-harinya langsung muncul!
- **💬 Kalimat Singkat ke Audiens:** *"HRGA cukup menambahkan kategori maupun dampak baru dari dashboard admin, dan detik itu juga keduanya langsung muncul rapi di formulir seluruh karyawan tanpa perlu bantuan developer."*

---

## BABAK 3 — Buat Blocker Berantai (`A → B → C`) Secara LIVE & Uji Anti-Saling Menunggu (3 Menit)

### 3A — LIVE: Aditya Membuat Tiket A (`Halaman Checkout`) & Menautkan Keterkaitan ke Tiket B & D
🪟 **Jendela Aktif:** Jendela 2 (`Aditya Nugroho — masih di halaman Lapor Blocker dari Babak 2B`)
1. Pastikan kamu berada di tab **`Buat Laporan Blocker`** (`/raise-blockers`), lalu isi **Bagian 1 dari 2**:
   - **Judul Kendala *:**
```text
Halaman Checkout Klien Gagal Uji
```
   - **Tautkan ke Komitmen / Tugas Hari Ini *(opsional)*:** pilih `[Komitmen #1] Menyelesaikan perbaikan tampilan dan integrasi halaman checkout portal klien PRJ-PORTAL`.
   - **Kategori Kendala *:** pilih **`Teknis & Kode Program`** *(kelompok `1. Teknis & Sistem`)*.
   - **Dampak Kendala (Pilih 1–3 Dampak) *:** centang 2 kotak: **`Target & Tenggat Waktu`** dan **`Kepuasan & Hubungan Klien`** *(counter jadi `2 / 3 dipilih`)*.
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
   - Biarkan default **`Organizational Authority (Struktural)`** & **`Penanggung Jawab Khusus`** pada opsi default (`Otomatis`).
   - **✅ Cek Hasil:** Kotak biru **`Jalur Penanganan Otomatis`** langsung menampilkan **`Bambang Pratama (Technical Lead 1)`** sebagai Penanggung Jawab Kategori `Teknis & Kode Program`.
3. **Panel 3 (`Keterkaitan dengan Kendala Lain (Opsional)`) — ESENSI UTAMA:**
   - Klik tombol **`+ Tautkan Kendala (0)`** di pojok kanan panel.
   - **Tautan 1 *(Menunggu selesai dulu — `BLOCKS`)*:**
     - Dropdown kiri: pilih **`API Pembayaran Staging Gagal Merespons (Dijeda Sementara)`**.
     - Dropdown kanan: biarkan **`Menunggu kendala tersebut selesai dulu`**.
     - Kotak catatan singkat:
```text
Halaman checkout baru bisa diuji setelah API pembayaran staging kembali normal
```
     - Klik tombol **`+ Tambahkan`**.
   - **Tautan 2 *(Saling terkait — `RELATED`)*:**
     - Dropdown kiri: pilih **`Skenario Uji Transaksi QA Portal Pembayaran (Menunggu Respons)`**.
     - Dropdown kanan: ganti ke **`Hanya saling terkait (tidak saling menahan)`**.
     - Klik tombol **`+ Tambahkan`**.
4. Klik tombol hijau **`Kirim Laporan Blocker`**, lalu pada kartu sukses klik **`Lihat di Blocker Saya`**.
5. Pada kartu paling atas **`Halaman Checkout Klien Gagal Uji`**, klik pil hijau **`2 Keterkaitan Blocker ▾`**.
6. **✅ Cek Hasil:** Panel rincian terbuka rapi di dalam kartu menampilkan keterkaitan yang baru saja dibuat:
   - **`Sedang Menunggu Kendala Lain (1)`** *(kuning)*: `API Pembayaran Staging Gagal Merespons` (`Dijeda Sementara`) — `Pelapor: Siti Rahma · Penanggung Jawab: Bambang Pratama`.
   - **`Terkait Lintas Tim (1)`**: `Skenario Uji Transaksi QA Portal Pembayaran` (`Menunggu Respons`).
7. Klik lagi pil **`2 Keterkaitan Blocker ▴`** untuk menutupnya (tunjukkan tampilan tetap ringkas).

### 3B — Bambang Menerima Tiket Baru & Menelusuri Rantai 3 Tingkat (`A → B → C`) Secara Klik-Langsung
🪟 **Jendela Aktif:** Jendela 4 (`Bambang Pratama — Technical Lead`)
1. Di sidebar kiri bagian **Management**, klik **`Antrean Blocker`** (`/blockers`), lalu tekan **`F5`** (refresh) agar **Tiket A** yang baru dibuat Aditya muncul di paling atas!
2. Klik tiket paling atas **`Halaman Checkout Klien Gagal Uji`** (**Tiket A**), lalu klik **`Terima & Tangani`** di kanan atas *(status berubah menjadi `Sedang Ditangani`)*.
3. Di panel **`Keterkaitan & Dependensi Kendala`**, tunjukkan **`Sedang Menunggu Kendala Lain (1)`** (`API Pembayaran Staging Gagal Merespons`) & **`Terkait Lintas Tim (1)`**, lalu **klik langsung kartu `API Pembayaran Staging Gagal Merespons`** → layar otomatis melompat ke **Tiket B**!
4. Di **Tiket B (`API Pembayaran Staging Gagal Merespons`)**:
   - **✅ Cek Hasil:** Terlihat **2 arah sekaligus**:
     - **`Sedang Menunggu Kendala Lain (1)`** *(kuning)*: `Server Gateway Staging Error 502` (`Dijeda Sementara`, `Penanggung Jawab: Reza Mahendra`).
     - **`Sedang Ditunggu oleh Kendala Lain (1)`** *(oranye prioritas)*: `Halaman Checkout Klien Gagal Uji` (`Pelapor: Aditya Nugroho · Penanggung Jawab: Bambang Pratama`) — tiket yang barusan dibuat Aditya!
   - **Klik langsung `Server Gateway Staging Error 502`** *(jika muncul toast di luar cakupan antrean karena milik divisi Ops/Infra, jelaskan ke audiens bahwa tiket itu dikelola oleh Reza Mahendra di Jendela 5!)*.

### 3C — Uji Penolakan Saling Menunggu (Anti-Siklus 2 Tingkat & 3 Tingkat)
🪟 **Jendela Aktif:** Jendela 4 (`Bambang`) lalu Jendela 5 (`Reza — network.infra@dutamedia.com`)
1. **Uji Anti-Siklus 2 Tingkat (`B → A`) di Jendela 4 (Bambang):**
   - Masih pada **Tiket B** (`API Pembayaran Staging Gagal Merespons`), klik tombol **`+ Tambah Keterkaitan`**.
   - Biarkan pilihan **`Menunggu kendala tersebut selesai dulu`**.
   - Di dropdown, pilih **`Halaman Checkout Klien Gagal Uji`** → klik **`Simpan Keterkaitan`**.
   - **✅ Cek Hasil:** Muncul peringatan merah dalam bahasa manusiawi: *`Tidak bisa ditautkan sebagai "Menunggu Prasyarat" karena kedua kendala ini akan saling menunggu: "Halaman Checkout Klien Gagal Uji" sudah menunggu "API Pembayaran Staging Gagal Merespons"...`*
   - Klik **`Batal`**.
2. **Uji Anti-Siklus 3 Tingkat (`C → A`) di Jendela 5 (Reza — `network.infra@dutamedia.com`):**
   - Di Jendela 5 (sudah login `network.infra@dutamedia.com`), buka **`Antrean Blocker`** → klik **Tiket C** (`Server Gateway Staging Error 502`).
   - Klik **`+ Tambah Keterkaitan`** → biarkan **`Menunggu kendala tersebut selesai dulu`** → pilih **`Halaman Checkout Klien Gagal Uji`** → klik **`Simpan Keterkaitan`**.
   - **✅ Cek Hasil:** Sistem menolak dengan pesan **rantai saling menunggu 3 tingkat** (`Server Gateway → Halaman Checkout → API Pembayaran → Server Gateway`)!
   - Klik **`Batal`**.
- **💬 Kalimat Singkat ke Audiens:** *"Sistem membaca seluruh rantai secara menyeluruh — baik putaran langsung 2 tiket maupun memutar 3 tiket lintas divisi langsung dicegah otomatis."*

---

## BABAK 4 — 3 Jenis Jeda Sejajar, Pengawasan Anti-Mangkrak, & *Auto-Resume* (4 Menit)

### 4A — Jeda `Kondisi Internal` (Validasi 20 Karakter, Langkah Sementara, & Notifikasi Atasan)
🪟 **Jendela Aktif:** Jendela 4 (`Bambang Pratama`)
1. Klik **Tiket A** (`Halaman Checkout Klien Gagal Uji`), lalu di kanan atas klik **`Jeda Tiket`**.
2. Tunjukkan ke audiens **3 kartu penyebab jeda yang sejajar** (`Menunggu Pihak Eksternal`, `Menunggu Blocker Lain`, `Kondisi Internal`) dengan warna hijau khas WorkPulse.
3. Klik kartu ke-3: **`Kondisi Internal`** *(Bukan tiket lain: menunggu jam maintenance, jadwal rapat, atau barang datang)*.
4. **Uji cepat validasi 20 karakter:**
   - Ketik singkat di **Alasan Penundaan *:** `Tunggu malam dulu` *(17 karakter)*
   - Isi **Langkah Sementara Selama Menunggu *:** `Uji lokal berjalan`
   - Pilih **Estimasi Tanggal & Jam Dilanjutkan *:** tanggal **besok jam `15:00`**.
   - Klik **`Jeda Tiket & Bekukan SLA`** → **✅ Cek Hasil:** Ditolak dengan pesan **`minimal 20 karakter`**.
5. **Sekarang lengkapi dengan benar:**
   - Ganti **Alasan Penundaan *:**
```text
Pengujian akhir checkout dijadwalkan di jam maintenance malam agar demo klien siang ini tidak terganggu.
```
   - Ganti **Langkah Sementara Selama Menunggu *:**
```text
Validasi formulir dan tampilan tombol sudah diuji terpisah di komputer lokal sehingga tinggal uji transaksi penuh.
```
   - Tunjukkan kotak kuning **`Pengawasan Jeda Internal`** di bawah *(otomatis lapor ke Pelapor & Atasan Langsung PIC)*.
   - Klik **`Jeda Tiket & Bekukan SLA`**.
6. **✅ Cek Hasil di Detail Tiket A:**
   - Banner atas **tipis 1 baris** (`Dijeda Sementara (Kondisi Internal) · Estimasi lanjut: ... WIB`).
   - Kolom **`Target Batas Penanganan`** langsung menampilkan **`Waktu aktif · Total jeda (batas waktu disesuaikan)`**.
   - Di **`Riwayat Penanganan & Kontribusi`**, rincian jeda tampil **rapi baris per baris** tanpa teks dobel.

### 4B — Puncak Demo: Reza Selesaikan Tiket C → Tiket B Otomatis Aktif Kembali (*Auto-Resume*)!
🪟 **Jendela Aktif:** Jendela 5 (`Reza Mahendra — network.infra@dutamedia.com`, masih login dari 3C) → lalu Jendela 4 (`Bambang Pratama`)
1. **Di Jendela 5 (Reza — Tiket C `Server Gateway Staging Error 502`):**
   - Perlihatkan dulu target batas penanganan Tiket C saat ini (sudah dijeda ~1 jam menunggu Vendor Midtrans).
   - Klik tombol hijau **`Lanjutkan Penanganan`** di kanan atas.
   - **✅ Cek Hasil:** Status kembali aktif dan **`Target Batas Penanganan`** otomatis **bergeser maju ±1 jam** (`batas waktu disesuaikan`).
   - Klik **`Terima & Tangani`**, lalu klik **`Selesaikan`**.
   - Isi **Catatan Resolusi / Tindakan Perbaikan *:**
```text
Vendor Midtrans telah mengonfirmasi pendaftaran IP server staging dan pengujian jalur gateway kini merespons 200 OK normal.
```
   - Klik **`Kirim Solusi`**.
2. **Sekarang pindah ke Jendela 4 (Bambang) → tekan `F5` (refresh) → klik Tiket B (`API Pembayaran Staging Gagal Merespons`):**
   - **✅ Cek Hasil (MOMEN WOW DEMO!):**
     - **Tanpa Bambang menekan tombol apa pun**, status Tiket B **sudah bukan `Dijeda Sementara` lagi** — otomatis kembali **`Sedang Ditangani`**!
     - Target batas waktu Tiket B otomatis diperpanjang ±50 menit sesuai lama jedanya.
     - Di **`Riwayat Penanganan & Kontribusi`**, muncul kartu hijau **`Tiket Dilanjutkan (SLA Disesuaikan)`** dengan status **`Dilanjutkan Otomatis (Prasyarat Selesai)`** menyebut judul **`"Server Gateway Staging Error 502"`**!
- **💬 Kalimat Singkat ke Audiens:** *"Lihat — begitu tim Infrastruktur menyelesaikan akar masalahnya, tiket di tim Engineering yang tadi dijeda menunggu prasyarat langsung bangkit otomatis, batas waktunya disesuaikan persis sesuai lama jeda, dan notifikasinya langsung terkirim."*

### 4C — Cek Radar `Penuaan & Eskalasi` (Kartu `Dijeda Sementara` & Pengaman `Estimasi Jeda Lewat`)
🪟 **Jendela Aktif:** Jendela 5 (Klik ikon **`Keluar dari Aplikasi`** di pojok kiri bawah dari akun Reza → Login **Arif Budiman — Head of Engineering**: `head.eng@dutamedia.com` / `Password123!`)
1. Di sidebar kiri bagian **Management**, klik **`Penuaan & Eskalasi`** (`/blockers/aging`).
2. Tunjukkan **kartu KPI baru `Dijeda Sementara`** (menampilkan `2` tiket dijeda: **Tiket A** & **Tiket E**) — klik kartunya untuk memfilter daftar.
3. **✅ Cek Hasil (2 hal penting di tabel):**
   - **Tiket A (`Halaman Checkout Klien Gagal Uji`)** tampil dengan status **`Dijeda (Kondisi Internal)`** dan **TIDAK dihitung `Terlewat`**.
   - **Tiket E (`Migrasi Indeks Laporan Transaksi Lambat`)** menampilkan badge kuning **`Estimasi Jeda Lewat`** → membuktikan atasan langsung tahu bila ada tiket jeda yang molor melewati janji!
4. *(Biarkan Jendela 5 tetap login Arif — akan langsung dipakai di Babak 5C tanpa login ulang!)*

---

## BABAK 5 — Istilah Ramah (`Beri Bantuan`, `Tutup Tiket`, `Lanjut dengan Mitigasi`), Notifikasi & Dashboard (3 Menit)

### 5A — Bantuan Rekan (`Beri Bantuan`) & Pilihan Ramah Pelapor (`Tutup Tiket` / `Kembalikan Tiket`)
🪟 **Jendela Aktif:** Jendela 4 (`Bambang`) → lalu Jendela 2 (`Aditya`)
1. **Di Jendela 4 (Bambang):**
   - Klik **Tiket F** (`Optimasi Memori Ekspor Laporan Excel`).
   - Klik tombol **`Beri Bantuan`**, isi:
     - **Aksi Bantuan yang Diberikan *:**
```text
Mengubah mekanisme ekspor Excel dari pemuatan penuh di memori menjadi mode streaming per seribu baris
```
     - **Hasil / Progres yang Dicapai *:**
```text
Uji coba ekspor dua puluh ribu baris selesai dalam 4 detik dengan penggunaan memori stabil di bawah 150 MB
```
   - Klik **`Simpan Kontribusi`**.
2. **Di Jendela 2 (Aditya — `Lapor Blocker` → tab `Blocker Saya`):**
   - Tekan **`F5`** (refresh) → buka kartu **`Optimasi Memori Ekspor Laporan Excel`**.
   - Tunjukkan ke audiens **3 tombol bahasa manusiawi** tepat di bawah catatan bantuan Bambang: **`Tutup Tiket`**, **`Terima Bantuan (Membantu Sebagian)`**, dan **`Kembalikan Tiket`**.
   - Klik **`Tutup Tiket`** (bantuan menyelesaikan kendala).
   - **✅ Cek Hasil:** Tiket F berubah menjadi **`Selesai Ditutup`** permanen — tampilan bersih tanpa kotak solusi duplikat!

### 5B — Keputusan `Lanjut dengan Mitigasi` (Pengganti "Terima Risiko")
🪟 **Jendela Aktif:** Jendela 4 (`Bambang`)
1. Klik **Tiket A** (`Halaman Checkout Klien Gagal Uji`) → klik **`Lanjutkan Penanganan`** *(jika statusnya masih `Menunggu Respons`, klik **`Terima & Tangani`** dulu)*.
2. Klik tombol oranye **`Lanjut dengan Mitigasi`**, lalu isi:
   - **Alasan Lanjut dengan Mitigasi *:**
```text
Uji pembayaran penuh dijadwalkan ulang malam ini sementara demo tampilan checkout siang ini harus tetap berjalan sesuai jadwal klien.
```
   - **Rencana Mitigasi / Solusi Sementara *:**
```text
Demo siang memakai akun sandbox cadangan yang sudah terverifikasi normal dan tim QA mendampingi langsung saat presentasi.
```
3. Klik **`Simpan & Lanjut dengan Mitigasi`**.
4. **✅ Cek Hasil:** Status Tiket A menjadi **`Lanjut dengan Mitigasi`**; di detail tiket cukup muncul 1 banner kuning menunggu konfirmasi pelapor + 1 kartu lengkap di **`Riwayat Penanganan & Kontribusi`** (nol duplikasi!).

### 5C — Verifikasi Pengawasan Atasan: Notifikasi Judul Asli & Pulse Dashboard Bersih
🪟 **Jendela Aktif:** Jendela 5 (`Arif Budiman — Head of Engineering`, masih login dari 4C)
1. **Cek Notifikasi Pengawasan Jeda Internal:**
   - Di sidebar kiri, klik **`Notifikasi`** (`/notifications`).
   - Klik notifikasi paling atas berlabel **`Jeda Tiket Kendala`**.
   - **✅ Cek Hasil:**
     - Judul sudah menyebut judul kendala asli: **`Tiket Kendala Dijeda (Kondisi Internal): Halaman Checkout Klien Gagal Uji`** *(tidak ada lagi kode `#BLK-...`)*.
     - Isi mencantumkan **`Judul Kendala`**, **`Pelapor: Aditya Nugroho`**, **`Dijeda Oleh: Bambang Pratama`**, **`Penyebab Jeda: Kondisi Internal`**, **`Langkah Sementara Selama Menunggu`**, dan **`Estimasi Lanjut`** berformat **`WIB`**.
   - Tutup popup notifikasi.
2. **Cek `Pulse Dashboard` Bersih:**
   - Klik **`Pulse Dashboard`** (`/dashboard`) → gulir ke **`Feed Dukungan Lintas Fungsi`**.
   - **✅ Cek Hasil:** Menampilkan bantuan nyata dari **Bambang Pratama** pada **`Optimasi Memori Ekspor Laporan Excel`**, dan **100% bersih** tanpa bocoran tag teknis `[TICKET_PAUSED]` / `[TICKET_RESUMED]`!

---

## BABAK 6 — Penutupan: Arsip Kategori Uji & Kembalikan Cut-Off Standar (1 Menit)

### 6A — HRGA Menonaktifkan Kategori & Dampak Uji Coba (Bukti Arsip Aman)
🪟 **Jendela Aktif:** Jendela 3 (`Dewi Lestari — HRGA — /admin/blocker-taxonomy`)
1. Di tab **`Kategori Kendala`**, pada baris **`Keamanan Data & Privasi`** yang dibuat di Babak 2A, klik **`Nonaktifkan`**.
2. Pindah ke tab **`Dampak Kendala`**, pada baris **`Reputasi & Publikasi Media`**, klik **`Nonaktifkan`**.
3. **✅ Cek Hasil:** Keduanya berubah menjadi nonaktif/arsip sehingga tidak muncul lagi pada laporan baru, namun riwayat tiket lama tetap terjaga.

### 6B — Kembalikan Jam Cut-Off ke Jadwal Standar Kantor *(Jika tadi diubah di Babak 0)*
🪟 **Jendela Aktif:** Jendela 1 (`Hendra Wijaya — Direktur — /admin/policies`)
1. Klik **`Kebijakan & Cut-off`** → klik **`+ Buat Versi Kebijakan Baru`**.
2. Isi kembali standar kantor:
   - **Kategori Kebijakan *:** `Jam Kerja & Batas Pengiriman (Cut-Off)`
   - **Batas Tepat Waktu Pagi *:** `09:00` · **Batas Kunci Pengisian Pagi (Cut-Off) *:** `09:30`
   - **Batas Tepat Waktu Sore (EOD) *:** `17:00` · **Batas Kunci Pengisian Sore (Cut-Off) *:** `21:00`
   - **Tanggal Mulai Berlaku *:** *(biarkan tanggal hari ini)* · **Tanggal Berakhir (Opsional):** *(kosongkan)*
   - **Alasan Perubahan Kebijakan *:**
```text
Kembalikan jam cut-off pagi ke jadwal normal kantor setelah demo revisi stakeholder selesai
```
3. Klik **`Simpan & Terapkan Versi Baru`**.
4. **✅ Cek Hasil:** Jadwal kantor kembali normal dan tercatat di tabel **Jejak Audit Perubahan Kebijakan**.

---

## Catatan Reset Setelah Demo / Gladi Resik
Kapan pun ingin mengulang dari awal lagi dengan kondisi bersih 100%, cukup jalankan ulang:
```powershell
cd "d:\PKL Duta Media\Dutamedia-WorkPulse\backend"
npm run demo:seed
```
