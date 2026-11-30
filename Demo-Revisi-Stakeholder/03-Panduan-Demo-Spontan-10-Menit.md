# Panduan Demo Ringkas & Spontan (10 Menit) — Revisi WorkPulse

> **Konsep:** Alurnya dibuat **ringkas & mengalir santai (10 menit)** — hanya **3 menit** tunjukkan cepat hal-hal yang sudah jelas sekali lihat, lalu **7 menit fokus penuh** pada simulasi insiden nyata berantai yang paling ditunggu atasan.  
> **Tetap 100% Terpandu:** Setiap langkah tetap mencantumkan **jendela mana, akun/email, menu sidebar, tombol yang diklik, dan teks siap copy–paste** supaya siapapun pelaksananya bisa menjalankan dengan lancar tanpa menebak-nebak.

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
2. Pilih **Kategori Kebijakan *:** `1. Jam Kerja & Batas Waktu Check-In (Check-In Timing)`.
3. Ubah **Batas Tepat Waktu Pagi *:** `16:30` · **Batas Kunci Pagi (Cut-Off) *:** `17:00` *(atau 2 jam di atas jam demo sekarang)*.
4. Isi **Alasan Perubahan Kebijakan *:**
```text
Penyesuaian sementara jam cut-off pagi untuk keperluan demo revisi stakeholder
```
5. Klik **`Simpan & Terapkan Versi Baru`**.

---

## BAGIAN 1 — Tunjukkan Cepat Hal yang Sudah Jelas Sekali Lihat (3 Menit)

### Langkah 1 — Master Kategori & Dampak Dinamis HRGA *(45 detik — cukup tunjuk layar!)*
🪟 **Jendela Aktif:** Jendela 2 (`Dewi Lestari — hrga@dutamedia.com`)  
📍 **Menu Sidebar:** Administration → **`Kategori & Dampak Blocker`** (`/admin/blocker-taxonomy`)

1. Tunjukkan daftar **16 Kategori** dan **9 Dampak** yang sudah dikelola langsung dari web, lalu arahkan kursor ke tombol **`+ Tambah Kategori`**.
2. *(Tidak perlu ketik form sekarang — cukup tunjukkan saja, kecuali atasan minta dicoba langsung.)*
- **💬 Ucapkan:** *"Sesuai masukan kemarin, daftar kategori dan dampak kendala sekarang sudah dinamis. Kalau suatu saat divisi atau jenis kendala bertambah, HRGA tinggal klik Tambah Kategori di sini — langsung muncul di form karyawan tanpa perlu developer."*

---

### Langkah 2 — Istilah `YELLOW` & Bukti Kerja *Before–After* Wajib Cerdas *(2 menit)*
🪟 **Jendela Aktif:** Jendela 3 (`Aditya Nugroho — dev.frontend@dutamedia.com`)  
📍 **Menu Sidebar:** Workspace → **`My Today`** (`/daily/morning`)

**A. Komitmen Pagi (Morning):**
1. **Slot #1 (tugas perbaikan bug — pakai foto *Before* + status `YELLOW`):**
   - **Deskripsi Komitmen:**
```text
Menyelesaikan perbaikan tampilan dan integrasi halaman checkout portal klien PRJ-PORTAL
```
   - Di kotak **`SEBELUM`**, klik **`Unggah Gambar / File (0/3)`** → pilih **`bukti-before-error-checkout.png`** *(dari `Demo-Revisi-Stakeholder\assets\`)*.
   - Klik sebentar thumbnail gambarnya agar atasan melihat screenshot error **`HTTP 502`**, lalu tutup preview.
   - Klik kartu kuning **`YELLOW`** *(tunjuk bahwa istilah `AMBER` sudah berubah jadi `YELLOW`)*.
2. **Slot #2 (tugas baru dari nol — cukup centang tanpa berkas awal):**
   - Klik **`+ Tambah Komitmen`**, isi deskripsi:
```text
Menyusun dokumentasi panduan komponen formulir checkout baru
```
   - Di kotak **`SEBELUM`**, centang **`Belum ada berkas/tautan awal (tugas baru dari nol)`** → biarkan risiko **`GREEN`**.
3. Klik **`Kirim Komitmen Pagi`**.
- **✅ Yang Terlihat:** Badge **`YELLOW — Berisiko`** tampil rapi.

**B. Langsung Lompat ke Evaluasi Sore (EOD):**
1. Klik tab **`Evaluasi Sore (EOD)`** (`/daily/eod`) di bagian atas halaman `My Today`.
2. Pilih hasil **`Selesai (Completed)`** pada Slot #1 & Slot #2, pilih status akhir **`GREEN`**, lalu klik **`Kirim Evaluasi Sore`** **tanpa mengisi bukti Sesudah**.
   - **✅ Yang Terlihat:** Sistem **otomatis memblokir** dengan peringatan wajib melampirkan bukti penyelesaian!
3. Sekarang lampirkan bukti **`SESUDAH`**:
   - Slot #1: klik **`Unggah Gambar / File`** → pilih **`bukti-after-checkout-berhasil.png`**.
   - Slot #2: tempel tautan di kotak URL lalu klik **`+ Tautan`**:
```text
https://docs.dutamedia.co.id/frontend/panduan-checkout-v1
```
4. Klik **`Kirim Evaluasi Sore`** → klik sebentar thumbnail **`bukti-after-checkout-berhasil.png`** (tunjuk layar **`HTTP 200 OK`**).
- **💬 Ucapkan:** *"Pagi fleksibel — tugas baru boleh centang tanpa kondisi awal. Tapi sore saat melapor selesai, wajib ada bukti hasilnya sebelum bisa dikirim."*

---

## BAGIAN 2 — Simulasi Insiden Nyata: *"Rilis Pembayaran Klien Terhenti"* (7 Menit)

> **💬 Buka cerita (10 detik):** *"Sekarang kita masuk ke inti perbaikan terbesar: simulasi insiden nyata rilis halaman pembayaran klien (`PRJ-PORTAL`). Kendalanya tersangkut berantai 3 tingkat: **Halaman Checkout** (Aditya) menunggu **API Pembayaran** (Bambang), dan API menunggu **Server Gateway** yang ditangani **Reza (Infra)** sambil menunggu **Vendor Midtrans**."*

---

### Langkah 3 — Peta Rantai 3 Tingkat (`A → B → C`) & Tes Anti-Saling Menunggu *(2 menit)*

**A. Dari Sisi Staf Biasa (Pelapor):**
🪟 **Jendela Aktif:** Jendela 3 (`Aditya Nugroho — dev.frontend@dutamedia.com`)  
📍 **Menu Sidebar:** Workspace → **`Lapor Blocker`** (`/raise-blockers`) → klik tab **`Blocker Saya`**

1. Pada kartu **`Halaman Checkout Klien Gagal Uji`**, klik pil hijau **`2 Keterkaitan Blocker ▾`**.
2. **✅ Yang Terlihat:** Rincian terbuka rapi di dalam kartu:
   - **`Sedang Menunggu Kendala Lain (1)`** *(kuning)*: `API Pembayaran Staging Gagal Merespons` (`Dijeda Sementara`, `Pelapor: Siti Rahma · Penanggung Jawab: Bambang Pratama`).
   - **`Terkait Lintas Tim (1)`**: `Skenario Uji Transaksi QA Portal Pembayaran`.
- **💬 Ucapkan:** *"Staf biasa tidak bisa buka antrean manajemen, tapi lewat tombol ini mereka tetap tahu kendalanya sedang tertahan di tiket mana dan siapa penanggung jawabnya."*

**B. Penelusuran & Uji Tolak Saling Menunggu (PIC Teknis):**
🪟 **Jendela Aktif:** Jendela 4 (`Bambang Pratama — lead.tech@dutamedia.com`)  
📍 **Menu Sidebar:** Management → **`Antrean Blocker`** (`/blockers`)

1. Di daftar kiri, klik tiket **`Halaman Checkout Klien Gagal Uji`** (**Tiket A**).
2. Di panel kanan bagian **`Keterkaitan & Dependensi Kendala`**, **klik langsung kartu `API Pembayaran Staging Gagal Merespons`** → layar otomatis melompat ke **Tiket B**!
3. Di **Tiket B**, tunjuk ke atasan tampilan **2 arah sekaligus**:
   - **`Sedang Menunggu Kendala Lain (1)`** *(kuning)* → `Server Gateway Staging Error 502` (`Penanggung Jawab: Reza Mahendra`).
   - **`Sedang Ditunggu oleh Kendala Lain (1)`** *(oranye prioritas)* → `Halaman Checkout Klien Gagal Uji` (`Pelapor: Aditya Nugroho`).
4. **Tes spontan anti-saling menunggu (15 detik):**
   - Masih di **Tiket B**, klik **`+ Tambah Keterkaitan`**.
   - Biarkan **`Menunggu Prasyarat (Tergantung pada)`** → pilih **`Halaman Checkout Klien Gagal Uji`** → klik **`Simpan Keterkaitan`**.
   - **✅ Yang Terlihat:** Sistem **otomatis menolak** dengan pesan jelas: *`Tidak bisa ditautkan sebagai "Menunggu Prasyarat" karena kedua kendala ini akan saling menunggu...`*
   - Klik **`Batal`**.

---

### Langkah 4 — 3 Pilihan Jeda & Uji Jeda `Kondisi Internal` yang Ketat *(1,5 menit)*
🪟 **Jendela Aktif:** Jendela 4 (`Bambang Pratama — lead.tech@dutamedia.com`)  
📍 **Menu Sidebar:** Management → **`Antrean Blocker`** (`/blockers`)

1. Di daftar kiri, klik kembali **Tiket A** (`Halaman Checkout Klien Gagal Uji`).
2. Di pojok kanan atas detail tiket, klik tombol **`Jeda Tiket`**.
3. Tunjuk sebentar **3 pilihan penyebab jeda yang sejajar**:
   - **`Menunggu Pihak Eksternal`** *(Klien, vendor, bank, atau pihak luar)*
   - **`Menunggu Blocker Lain`** *(otomatis aktif lagi saat prasyarat selesai)*
   - **`Kondisi Internal`** *(Jadwal perbaikan, stok barang, atau persetujuan atasan)*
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

### Langkah 5 — Momen Puncak: *Auto-Resume* Lintas Divisi & Batas Waktu Adaptif *(2 menit)*

**A. Tim Infrastruktur Menyelesaikan Akar Masalah (Tiket C):**
🪟 **Jendela Aktif:** Jendela 5 (`Reza Mahendra — network.infra@dutamedia.com`)  
📍 **Menu Sidebar:** Management → **`Antrean Blocker`** (`/blockers`)

1. Klik **Tiket C** (`Server Gateway Staging Error 502`) — tunjuk bahwa tiket ini sudah dijeda ±1 jam menunggu **Vendor Midtrans**.
2. Catat sekilas jam di **`Target Batas Penanganan`**, lalu klik tombol hijau **`Lanjutkan Penanganan`** di kanan atas.
   - **✅ Yang Terlihat:** Target batas waktu **otomatis bergeser maju ±1 jam** sesuai lama jeda!
3. Klik **`Terima & Tangani`**, lalu klik **`Selesaikan`**.
4. Isi **Catatan Solusi / Penyelesaian *:**
```text
Vendor Midtrans telah mendaftarkan IP server staging dan pengujian gateway kembali normal 200 OK.
```
5. Klik **`Selesaikan Kendala`**.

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

### Langkah 6 — Pengawasan dari Kacamata Atasan *(1,5 menit)*
🪟 **Jendela Aktif:** Jendela 5 (Klik **`Keluar`** di pojok kiri bawah dari akun Reza → Login **Arif Budiman — Head of Engineering**: Email `head.eng@dutamedia.com` / Kata Sandi `Password123!`)

**A. Radar Keterlambatan & Pengaman Jeda Molor:**
📍 **Menu Sidebar:** Management → **`Penuaan & Eskalasi`** (`/blockers/aging`)
1. Klik kartu KPI baru **`Dijeda Sementara`** untuk memfilter daftar.
2. **✅ Yang Terlihat:**
   - **Tiket A (`Halaman Checkout`)** berstatus **`Dijeda (Kondisi Internal)`** — **tidak dihitung `Terlewat`**.
   - **Tiket E (`Migrasi Indeks Laporan Transaksi Lambat`)** menampilkan badge kuning **`Estimasi Jeda Lewat`** → atasan langsung tahu jika ada jeda yang melewati jadwal janjinya!

**B. Notifikasi Pengawasan Jeda Internal:**
📍 **Menu Sidebar:** Workspace → **`Notifikasi`** (`/notifications`)
1. Klik notifikasi paling atas berlabel **`Jeda Tiket Kendala`**.
2. **✅ Yang Terlihat:**
   - Judul langsung menyebut kendalanya: **`Tiket Kendala Dijeda (Kondisi Internal): Halaman Checkout Klien Gagal Uji`** *(tidak pakai kode `#BLK-...`)*.
   - Isi lengkap & jelas: **`Pelapor: Aditya Nugroho`**, **`Dijeda Oleh: Bambang Pratama`**, **`Alasan`**, **`Langkah Sementara Selama Menunggu`**, dan **`Estimasi Lanjut`** format **`WIB`**.
3. Tutup popup.
- **💬 Penutup Singkat:** *"Seluruh masukan operasional dari demo pertama sudah berjalan utuh — bahasa ramah, bukti kerja before-after, kategori dinamis, sampai rantai dependensi & jeda yang adil sekaligus tetap diawasi atasan. Tahap berikutnya (Gelombang 4) tinggal menyepakati aturan Sistem Poin & Bobot Kerja bersama Bapak/Ibu."*

---

## PASCA-DEMO *(Jika tadi mengubah Cut-Off Pagi di Pra-Langkah)*
🪟 **Jendela Aktif:** Jendela 1 (`Hendra Wijaya — direktur@dutamedia.com`)  
📍 **Menu Sidebar:** Administration → **`Kebijakan & Cut-off`** (`/admin/policies`)

1. Klik **`+ Buat Versi Kebijakan Baru`** → kategori `1. Jam Kerja & Batas Waktu Check-In`.
2. Kembalikan ke standar kantor: **Pagi `09:00` / `09:30`**, **Sore `17:00` / `21:00`**.
3. Isi **Alasan Perubahan Kebijakan *:**
```text
Kembalikan jam cut-off pagi ke jadwal normal kantor setelah demo selesai
```
4. Klik **`Simpan & Terapkan Versi Baru`**.

---

## 3 AKSI CADANGAN (JIKA ATASAN MINTA TES DADAKAN DI TEMPAT)

1. **Atasan minta bukti HRGA benar-benar bisa menambah kategori baru:**
   - 🪟 **Jendela 2 (`Dewi — hrga@dutamedia.com`)** → **`Kategori & Dampak Blocker`** → klik **`+ Tambah Kategori`** → Nama: `Keamanan Data & Privasi`, Kelompok: `4. Pihak Luar, Uang & Hukum`, Contoh: `Audit enkripsi data klien & izin akses data sensitif` → klik **`Tambah Kategori`**.
   - 🪟 **Jendela 3 (`Aditya`)** → **`Lapor Blocker`** → tekan **`F5`** → buka dropdown **`Kategori Kendala`** → langsung muncul! *(Setelah selesai, klik `Nonaktifkan` di Jendela 2.)*
2. **Atasan minta uji istilah baru `Beri Bantuan` → `Tutup Tiket` / `Kembalikan Tiket` & `Pulse Dashboard`:**
   - 🪟 **Jendela 4 (`Bambang`)** → **`Antrean Blocker`** → klik **Tiket F (`Optimasi Memori Ekspor Laporan Excel`)** → klik **`Beri Bantuan`** → isi tindakan `Ganti ekspor Excel ke mode streaming per 1000 baris` & hasil `Ekspor 20 ribu baris selesai 4 detik` → simpan.
   - 🪟 **Jendela 3 (`Aditya`)** → **`Lapor Blocker` → `Blocker Saya`** → tekan **`F5`** → tunjuk 3 tombol baru di bawah bantuan (`Tutup Tiket`, `Terima Bantuan`, `Kembalikan Tiket`) → klik **`Tutup Tiket`**.
   - 🪟 **Jendela 5 (`Arif`)** → **`Pulse Dashboard`** → gulir ke **`Feed Dukungan Lintas Fungsi`** → bantuan Bambang tampil bersih tanpa kebocoran log jeda!
3. **Atasan minta lihat keputusan `Lanjut dengan Mitigasi` (pengganti *Terima Risiko*):**
   - 🪟 **Jendela 4 (`Bambang`)** → klik **Tiket A** → **`Lanjutkan Penanganan`** → klik tombol oranye **`Lanjut dengan Mitigasi`** → isi alasan & solusi sementara → simpan *(tunjuk hasil tampil 1 kali rapi di Riwayat tanpa kotak dobel)*.
