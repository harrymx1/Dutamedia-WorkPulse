# Kartu Pegangan Demo Spontan (10 Menit) — Revisi WorkPulse

> **Prinsip Demo Ini:** **3 menit tunjukkan cepat** hal-hal yang sudah jelas sekali lihat, lalu **7 menit fokus penuh simulasi insiden nyata** dari mata Staf → PIC Teknis → PIC Infra → Atasan. Santai, langsung ke inti, tidak bertele-tele.

---

## Persiapan 1 Menit Sebelum Masuk Ruangan
- Pastikan data sudah fresh (`npm run demo:seed` di `backend/` — cukup 1x sebelum mulai).
- Buka **`https://dutamedia-workpulse.vercel.app`** di **4 jendela** *(password semua sama: `Password123!`)*:
  1. **Aditya** (`dev.frontend@dutamedia.com`) — *Staf / Pelapor*
  2. **Bambang** (`lead.tech@dutamedia.com`) — *PIC Teknis (Engineering)*
  3. **Reza** (`network.infra@dutamedia.com`) — *PIC Akar Masalah (Ops & Infra)* → nanti ganti 1x ke **Arif** (`head.eng@dutamedia.com` — *Atasan*)
  4. **Dewi** (`hrga@dutamedia.com`) — *HRGA (cukup 30 detik tunjuk layar)*
- *(Jika demo di atas jam 09:30 WIB, Direktur `direktur@dutamedia.com` longgarkan dulu cut-off pagi di `Kebijakan & Cut-off`, nanti kembalikan di akhir.)*

---

## BAGIAN 1 — Tunjukkan Cepat (3 Menit)

### 1. Bahasa Ramah & Master Kategori Dinamis *(1 menit — cukup tunjuk layar!)*
- **Layar Dewi (`/admin/blocker-taxonomy`):** Tunjuk 16 kategori + 9 dampak + tombol `+ Tambah Kategori`.
  - **Ucapkan:** *"Sekarang HRGA/Admin bisa tambah atau ubah kategori & dampak kendala langsung dari sini tanpa perlu developer — otomatis muncul di form karyawan."*
  - *(Hanya klik tambah kalau atasan minta dicoba langsung.)*
- **Sambil jalan nanti:** Cukup tunjuk bahwa istilah *Amber* sudah jadi **`YELLOW`**, *Terima Risiko* jadi **`Lanjut dengan Mitigasi`**, dan *Terima/Tolak Bantuan* jadi **`Tutup Tiket`** / **`Kembalikan Tiket`**.

### 2. Bukti Kerja *Before–After* Wajib Cerdas *(2 menit — 1 aksi singkat)*
- **Layar Aditya (`My Today` → Morning):**
  1. Slot #1: isi singkat (`Perbaikan halaman checkout PRJ-PORTAL`) → pilih **`YELLOW`** → unggah **`bukti-before-error-checkout.png`** *(klik thumbnail sebentar tunjuk layar 502)*.
  2. Slot #2: isi singkat (`Dokumentasi komponen checkout baru`) → centang **`Belum ada berkas/tautan awal`** → kirim!
- **Lompat langsung ke tab `Evaluasi Sore (EOD)`:**
  1. Pilih **`Selesai`** di kedua slot → klik **Kirim tanpa bukti Sesudah** → **tunjuk sistem langsung menolak!**
  2. Unggah **`bukti-after-checkout-berhasil.png`** di Slot #1 + tempel link `https://docs.dutamedia.co.id/checkout` di Slot #2 → **Kirim (berhasil!)**.
- **Ucapkan:** *"Pagi fleksibel (tugas baru boleh centang tanpa kondisi awal), tapi sore saat lapor selesai wajib ada bukti hasilnya."*

---

## BAGIAN 2 — Simulasi Insiden Nyata: *"Rilis Pembayaran Klien Terhenti"* (7 Menit)

> **Buka cerita 10 detik:** *"Bayangkan hari ini rilis halaman pembayaran klien (`PRJ-PORTAL`) tersangkut berantai di 3 level: Halaman Checkout (Aditya) menunggu API Pembayaran (Bambang), dan API menunggu Server Gateway yang ditangani Reza (Infra) sambil menunggu Vendor Midtrans."*

### 3. Peta Rantai 3 Tingkat & Anti-Saling Menunggu *(2 menit)*
- **Layar Aditya (`Lapor Blocker` → `Blocker Saya`):**
  - Klik pil **`2 Keterkaitan Blocker ▾`** pada **`Halaman Checkout Klien Gagal Uji`**.
  - **Ucapkan:** *"Staf biasa yang tidak punya akses antrean pun sekarang bisa tahu kendalanya sedang tertahan di tiket mana dan siapa penanggung jawabnya."*
- **Layar Bambang (`Antrean Blocker`):**
  - Klik **`Halaman Checkout`** (Tiket A) → klik langsung **`API Pembayaran`** di kotak keterkaitan → otomatis melompat ke **Tiket B**!
  - Tunjuk 2 arah di Tiket B: **`Sedang Menunggu Kendala Lain`** *(kuning → ke Reza Infra)* & **`Sedang Ditunggu oleh Kendala Lain`** *(oranye prioritas → ditunggu Aditya)*.
  - **Tes spontan 15 detik:** Di Tiket B klik **`+ Tambah Keterkaitan`** → coba tautkan balik menunggu **`Halaman Checkout`** → **ditolak otomatis dengan pesan bahasa sehari-hari!** Klik `Batal`.

### 4. Jeda `Kondisi Internal` yang Ketat & Transparan *(1,5 menit)*
- **Layar Bambang (Tiket A — `Halaman Checkout`):**
  - Klik **`Jeda Tiket`** → tunjuk **3 pilihan sejajar** (`Menunggu Pihak Eksternal`, `Menunggu Blocker Lain`, `Kondisi Internal`).
  - Pilih **`Kondisi Internal`** → isi cepat:
    - Alasan *(min. 20 karakter)*: `Uji checkout dijadwalkan di jam maintenance malam agar demo klien aman.`
    - **`Langkah Sementara Selama Menunggu`:** `Validasi tampilan sudah dites lokal, tinggal uji transaksi penuh.`
    - Estimasi lanjut: besok jam `15:00` → simpan!
  - Tunjuk hasilnya: banner tipis 1 baris, waktu aktif + jeda menyatu rapi di kolom target waktu, dan riwayat tersusun rapi baris per baris (tidak ada info dobel).
  - **Ucapkan:** *"Jeda internal tidak bisa asal-asalan: wajib ada langkah sementara untuk pelapor, dan otomatis melapor ke atasan langsung."*

### 5. Momen Puncak: *Auto-Resume* & Batas Waktu Adaptif *(2 menit)*
- **Layar Reza (`network.infra` — `Antrean Blocker` → Tiket C `Server Gateway Staging Error 502`):**
  - Tunjuk Tiket C yang sudah dijeda ±1 jam menunggu **Vendor Midtrans**.
  - Klik **`Lanjutkan Penanganan`** *(tunjuk Target Batas Penanganan otomatis bergeser +1 jam!)* → **`Terima & Tangani`** → **`Selesaikan`** *(isi: `IP staging sudah dibuka Vendor Midtrans, gateway kembali normal 200 OK.`)*.
- **Langsung pindah ke Layar Bambang → tekan `F5` → klik Tiket B (`API Pembayaran Staging Gagal Merespons`):**
  - **Tunjuk ke atasan:** **Tiket B otomatis aktif kembali tanpa diklik manual**, target batas waktunya otomatis bertambah sesuai lama jedanya, dan riwayat mencatat **`Dilanjutkan Otomatis (Prasyarat Selesai)`**!

### 6. Tutup dari Kacamata Atasan *(1,5 menit — Layar Arif `head.eng@dutamedia.com`)*
- **Menu `Penuaan & Eskalasi`:** Klik kartu **`Dijeda Sementara`** → tunjuk 2 hal:
  1. Tiket jeda wajar (**Tiket A**) aman — **tidak masuk `Lewat Batas Waktu`**.
  2. Tiket jeda molor (**Tiket E**) langsung diberi tanda **`Estimasi Jeda Lewat`** → atasan bisa langsung tegur jika ada jeda yang mangkrak.
- **Menu `Notifikasi`:** Klik notifikasi **`Jeda Tiket Kendala`** dari Bambang → langsung terbaca jelas judul kendala asli (tanpa kode aneh), siapa yang menjeda, langkah sementara, dan jam WIB!
- **Penutup 10 detik:** *"Seluruh masukan operasional kemarin sudah berjalan utuh. Langkah selanjutnya (Gelombang 4) tinggal menyepakati aturan Sistem Poin & Bobot Kerja bersama Bapak/Ibu."*

---

## Jika Atasan Minta Tes Dadakan (Siap Jawab Langsung!)
- **"Coba beneran tambah kategori baru di HRGA!"** → Di layar Dewi klik `+ Tambah Kategori` → refresh `/raise-blockers` di layar Aditya (15 detik).
- **"Gimana kalau 3 tiket dibikin muter?"** → Di layar Reza (sebelum selesaikan Tiket C), klik `+ Tambah Keterkaitan` → pilih Tiket A → langsung ditolak rantai 3 tingkat.
- **"Coba lihat `Beri Bantuan` → `Tutup Tiket`!"** → Pakai **Tiket F (`Optimasi Memori Ekspor Laporan Excel`)** di layar Bambang → klik `Beri Bantuan` → lihat tombol **`Tutup Tiket` / `Kembalikan Tiket`** di layar Aditya & lihat masuk rapi ke **`Pulse Dashboard` → `Feed Dukungan Lintas Fungsi`**.
