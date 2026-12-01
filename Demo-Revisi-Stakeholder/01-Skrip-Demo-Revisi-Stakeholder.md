# Skrip Demo Revisi Stakeholder — Dutamedia WorkPulse (Gelombang 1, 2, & 3)

> **Tujuan Dokumen:** Menjadi naskah presentasi resmi dan peta cerita untuk memamerkan seluruh hasil perbaikan pasca-demo sebelumnya kepada jajaran pimpinan / stakeholder PT Dutamedia Mandiri Pratama.  
> **Durasi Ideal:** **15 menit** (6 Babak padat, *to the point*, tanpa bertele-tele).  
> **Cakupan:** Seluruh fitur **Gelombang 1 (Bahasa Ramah)**, **Gelombang 2 (Bukti *Before–After* & Master Kategori Dinamis)**, dan **Gelombang 3 (Dependensi Berjenjang, 3 Jenis Jeda, *Auto-Resume*, & Batas Waktu Adaptif)**. *(Catatan: Sistem Poin Performa / Gelombang 4 diposisikan sebagai Fase Lanjutan berikutnya.)*  
> **Dokumen Pendamping Operator:** Untuk panduan klik-demi-klik beserta teks salin-tempel yang bisa langsung dijalankan siapa saja, buka [02-Arahan-Pelaksanaan-Demo-Operator.md](./02-Arahan-Pelaksanaan-Demo-Operator.md).

---

## 1. Peta Masukan Stakeholder → Bukti Perbaikan Live

Tampilkan atau rujuk tabel ringkas ini di awal presentasi (1 menit) agar stakeholder langsung melihat bahwa seluruh poin kritikal dari rapat sebelumnya sudah dituntaskan:

| No | Masukan Stakeholder Kemarin | Solusi yang Kini Live di WorkPulse | Dibuktikan di |
|---|---|---|---|
| 1 | Istilah *Amber*, *Terima Risiko*, *Terima sebagai Penyelesaian*, *Bantuan Belum Membantu* terasa kaku & kurang akrab bagi karyawan non-IT | Diubah menjadi bahasa kantor sehari-hari: **`YELLOW` (Kuning)**, **`Lanjut dengan Mitigasi`**, **`Tutup Tiket`**, **`Kembalikan Tiket`**, dan **`Beri Bantuan`** | **Babak 1 & Babak 5** |
| 2 | Atasan ingin melihat bukti kerja nyata (*sebelum → sesudah*), bukan sekadar tulisan status | **Bukti Kerja *Before–After* (*Smart Mandatory*):** Pagi mendukung unggah gambar/PDF, tautan, atau centang *"Belum ada berkas/tautan awal"* untuk tugas baru dari nol; Sore (EOD) **wajib bukti *Sesudah*** untuk tugas Selesai/Sebagian | **Babak 1** |
| 3 | Kategori & dampak kendala akan terus berkembang — HRGA/Admin tidak boleh selalu bergantung pada developer | **Master Data Kategori & Dampak Blocker Dinamis (`/admin/blocker-taxonomy`):** HRGA/Admin bisa tambah, ubah, atau nonaktifkan kategori & dampak langsung dari aplikasi dan otomatis tampil di form karyawan | **Babak 2** |
| 4 | Di lapangan, satu kendala sering tertahan kendala lain (berjenjang lintas tim) | **Keterkaitan & Dependensi Berjenjang (`A → B → C`) + `Terkait Lintas Tim`:** Terlihat jelas arahnya (`Sedang Menunggu Kendala Lain` ↔ `Sedang Ditunggu oleh Kendala Lain`), lengkap dengan nama `Pelapor · Penanggung Jawab`, bisa dibuka dari **`Blocker Saya`**, dan **otomatis menolak saling menunggu (anti-siklus)** | **Babak 3** |
| 5 | Tidak adil bila jam batas waktu terus berjalan saat PIC menunggu vendor/klien atau tiket lain; namun jeda internal juga tidak boleh disalahgunakan | **3 Jenis Jeda Sejajar + SLA Adaptif + *Auto-Resume*:** `Menunggu Pihak Eksternal`, `Menunggu Blocker Lain` (**otomatis bangun saat prasyarat selesai!**), dan `Kondisi Internal` (**wajib alasan min. 20 karakter + `Langkah Sementara Selama Menunggu` + estimasi maks. 14 hari + otomatis lapor ke Atasan Langsung PIC**). Radar **`Penuaan & Eskalasi`** memisahkan tiket **`Dijeda Sementara`** & menandai **`ESTIMASI JEDA LEWAT`** | **Babak 4 & Babak 5** |

---

## 2. Alur Cerita Utama: *"Insiden Rilis Portal Pembayaran Klien (`PRJ-PORTAL`)"*

Agar demo mengalir logis seperti hari kerja sungguhan (bukan lompat-lompat fitur acak), seluruh babak dirangkai dalam **1 cerita terpadu**:

```mermaid
flowchart LR
  A["Tiket A: Halaman Checkout Klien Gagal Uji\n(DIBUAT LIVE saat Demo oleh Aditya | PIC: Bambang)\nDitautkan langsung saat melapor!"]
  B["Tiket B: API Pembayaran Staging Gagal Merespons\n(Latar Belakang Seed | PIC: Bambang)\nStatus: Dijeda (Menunggu Blocker Lain)"]
  C["Tiket C: Server Gateway Staging Error 502\n(Latar Belakang Seed | PIC: Reza Infra)\nStatus: Dijeda 65 mnt (Vendor Midtrans)"]
  D["Tiket D: Skenario Uji QA Portal\n(Latar Belakang Seed | PIC: Bambang)\nStatus: Menunggu Respons"]

  A -- "Menunggu Prasyarat (ditautkan LIVE)" --> B
  B -- "Menunggu Prasyarat" --> C
  A -. "Terkait Lintas Tim (ditautkan LIVE)" .- D
```

Seeder demo sengaja hanya menanam **5 tiket latar belakang** (`Tiket B`, `Tiket C`, `Tiket D`, `Tiket E`, dan `Tiket F`) yang membutuhkan konteks berjalan sebelumnya — sementara **Tiket A dibuat LIVE di depan stakeholder** agar audiens menyaksikan langsung pengalaman pelapor membuat blocker sekaligus menautkan keterkaitannya:
- **Tiket E (`Migrasi Indeks Laporan Transaksi Lambat`):** Tiket jeda `Kondisi Internal` yang estimasi lanjutnya **sudah lewat 1 jam** → membuktikan badge **`ESTIMASI JEDA LEWAT`** di radar atasan.
- **Tiket F (`Optimasi Memori Ekspor Laporan Excel`):** Tiket aktif milik Aditya → siap langsung untuk demo **`Beri Bantuan`** → **`Tutup Tiket` / `Kembalikan Tiket`** dan bukti kebersihan **`Feed Dukungan Lintas Fungsi`** di Pulse Dashboard.

---

## 3. Susunan 6 Babak Presentasi & Kalimat Kunci Presenter

### Babak 0 — Persiapan Awal (Sebelum Presentasi Dimulai, 1 Menit)
- Pastikan perintah `npm run demo:seed` sudah dijalankan (database bersih dari tiket uji coba lama & 5 tiket latar belakang aktif dengan waktu relatif terhadap jam saat ini; Tiket A siap dibuat LIVE di Babak 3).
- Jika presentasi dilakukan lewat pukul **09:30 WIB**, Direktur melonggarkan sementara jam cut-off pagi di `/admin/policies` agar demo Morning Commitment di Babak 1 bisa berjalan mulus (nanti dikembalikan ke `09:00 / 09:30` di Babak 6).

---

### Babak 1 — Akuntabilitas Harian, Istilah `YELLOW`, & Bukti Kerja *Before–After* (3 Menit)
- **Aktor:** Aditya Nugroho (`dev.frontend@dutamedia.com` — Frontend Developer).
- **Yang Ditunjukkan:**
  1. **Morning Commitment:** Mengisi 2 komitmen kerja:
     - Slot 1 *(perbaikan bug)*: status **`YELLOW`** (Kuning — menggantikan *Amber*), melampirkan gambar **`bukti-before-error-checkout.png`** (kondisi awal error 502).
     - Slot 2 *(tugas baru dari nol)*: status `GREEN`, mencentang **"Belum ada berkas/tautan awal"** → membuktikan aturan *Smart Mandatory* adil dan tidak mempersulit tugas yang memang baru dimulai.
  2. **Tugas Tambahan (*Additional Work*):** Mencatat 1 tugas mendadak dengan tautan referensi awal.
  3. **Evaluasi Sore (EOD):** Mencoba simpan status `Selesai` **tanpa bukti *Sesudah*** → **sistem otomatis menolak**; lalu mengunggah **`bukti-after-checkout-berhasil.png`** → simpan berhasil & gambar bisa langsung di-preview!
- **Kalimat Kunci Presenter:**
  > *"Sesuai masukan Bapak/Ibu kemarin, istilah 'Amber' kini diganti menjadi **YELLOW** yang langsung akrab seperti lampu lalu lintas. Untuk bukti kerja, kami terapkan prinsip **Wajib Cerdas**: pagi hari bisa unggah gambar/tautan atau centang belum ada kondisi awal untuk tugas baru, sedangkan sore hari saat melapor selesai **wajib ada bukti hasilnya** agar akuntabilitas benar-benar berbasis fakta."*

---

### Babak 2 — Master Data Kategori & Dampak Blocker Dinamis oleh HRGA (2 Menit)
- **Aktor:** Dewi Lestari (`hrga@dutamedia.com` — HRGA) → dicek langsung di layar Aditya.
- **Yang Ditunjukkan:**
  1. Dewi membuka **`Kategori & Dampak Blocker`** (`/admin/blocker-taxonomy`), memperlihatkan 16 kategori & 9 dampak bawaan yang kini tersimpan dinamis di database.
  2. Dewi menambah 1 kategori baru secara *live*: **`Keamanan Data & Privasi`** (kelompok *4. Pihak Luar, Uang & Hukum*) dan 1 dampak baru di tab **`Dampak Kendala`**: **`Reputasi & Publikasi Media`**.
  3. Pindah ke layar Aditya di **`Lapor Blocker`** → refresh → kategori **`Keamanan Data & Privasi`** dan kotak centang dampak **`Reputasi & Publikasi Media`** **langsung muncul** di formulir karyawan!
- **Kalimat Kunci Presenter:**
  > *"Ke depan, kalau divisi, jenis kendala, atau jenis dampak di Dutamedia bertambah, HRGA atau Admin cukup menambahkan langsung dari halaman ini dalam hitungan detik — langsung muncul di form karyawan tanpa perlu mengubah kode atau menunggu developer."*

---

### Babak 3 — Buat Blocker Berantai (`A → B → C`) Secara LIVE, Akses Pelapor, & Anti-Saling Menunggu (3 Menit)
- **Aktor:** Aditya (`dev.frontend`) → Bambang (`lead.tech`) → Reza (`network.infra`).
- **Yang Ditunjukkan:**
  1. **Pembuatan Blocker Baru + Tautan Keterkaitan LIVE (`/raise-blockers`):** Aditya membuat **Tiket A (`Halaman Checkout Klien Gagal Uji`)** secara langsung, memilih kategori `Teknis & Kode Program` (otomatis diarahkan ke `Bambang Pratama`), mencentang 2 dampak, lalu membuka panel **`Keterkaitan dengan Kendala Lain (Opsional)`** dan menautkannya ke **Tiket B (`Menunggu Prasyarat`)** dan **Tiket D (`Terkait Lintas Tim`)**.
  2. **Sudut Pandang Staf Biasa (`Blocker Saya`):** Setelah kirim, Aditya membuka **`Blocker Saya`** dan mengklik pil **`2 Keterkaitan Blocker ▾`** pada Tiket A yang barusan dibuat → rincian terbuka rapi di dalam kartu menampilkan **`Sedang Menunggu Kendala Lain`** (kuning) dan **`Terkait Lintas Tim`**, lengkap dengan nama **`Pelapor · Penanggung Jawab`**.
  3. **Penelusuran 3 Tingkat di `Antrean Blocker` (Bambang):**
     - Refresh antrean → terima **Tiket A** (`Terima & Tangani`) → klik **`API Pembayaran Staging Gagal Merespons`** → melompat ke **Tiket B** (terlihat dua arah sekaligus: *Sedang Menunggu* Tiket C & *Sedang Ditunggu oleh* Tiket A berwarna oranye prioritas!).
     - Tunjuk akar masalah **Tiket C** (`Server Gateway Staging Error 502`) di Reza Infra.
  4. **Bukti Anti-Saling Menunggu (2-Tingkat & 3-Tingkat):**
     - Di **Tiket B** (Bambang), coba tautkan menunggu **Tiket A** → sistem menolak dengan pesan bahasa Indonesia jelas menyebut judul asli kedua tiket (*"kedua kendala ini akan saling menunggu..."*).
     - Di **Tiket C** (Reza), coba tautkan menunggu **Tiket A** → sistem juga mendeteksi dan menolak **rantai memutar 3 tingkat (`C → A → B → C`)**!
- **Kalimat Kunci Presenter:**
  > *"Sekarang sistem memahami rantai masalah bertingkat lintas divisi. Staf maupun PIC langsung tahu kendala mana yang menahan kendala lain dan siapa penanggung jawabnya. Sistem juga otomatis mencegah tautan saling menunggu, bahkan untuk rantai 3 tingkat sekalipun, agar tidak pernah terjadi jalan buntu."*

---

### Babak 4 — 3 Jenis Jeda Sejajar, Pengaman Anti-Mangkrak, *Auto-Resume*, & Batas Waktu Adaptif (4 Menit)
- **Aktor:** Bambang (`lead.tech`) → Arif (`head.eng`) → Reza (`network.infra`) → Bambang (`lead.tech`).
- **Yang Ditunjukkan:**
  1. **Jeda `Kondisi Internal` (Strict & Transparan) di Tiket A (Bambang):**
     - Buka modal **`Jeda Tiket`**: perlihatkan **3 kartu penyebab yang sejajar** (`Menunggu Pihak Eksternal`, `Menunggu Blocker Lain`, `Kondisi Internal`), kotak **`Langkah Sementara Selama Menunggu`** di ketiganya, dan kotak info transparansi.
     - Pilih **`Kondisi Internal`** → uji tolak alasan < 20 karakter → isi lengkap + langkah sementara + estimasi lanjut → simpan.
     - Tunjukkan detail Tiket A yang bersih tanpa duplikasi: banner tipis 1 baris, info **`Waktu aktif · Total jeda (batas waktu disesuaikan)`** menyatu di kolom Target Batas Penanganan, dan riwayat jeda rapi baris per baris.
  2. **Radar Pengawasan Atasan di `Penuaan & Eskalasi` (`/blockers/aging`, Arif):**
     - Tunjukkan kartu KPI baru **`Dijeda Sementara`** (bisa diklik untuk memfilter).
     - Tunjukkan tiket jeda normal (aman, **tidak masuk `Lewat Batas Waktu`**) bersanding dengan **Tiket E (`Migrasi Indeks Laporan Transaksi Lambat`)** yang ditandai **`Estimasi Jeda Lewat`** → bukti pengawasan anti-mangkrak!
  3. **Puncak Demo — *Auto-Resume* & Pergeseran Batas Waktu Adaptif:**
     - **Reza** membuka **Tiket C** (dijeda 1 jam menunggu Vendor Midtrans) → klik **`Lanjutkan Penanganan`** *(tunjukkan target batas penanganan otomatis bertambah ~1 jam!)* → **`Terima & Tangani`** → **`Selesaikan`**.
     - Pindah ke layar **Bambang** → refresh **Tiket B (`API Pembayaran Staging Gagal Merespons`)**:
       - **Tiket B otomatis aktif kembali tanpa diklik manual!**
       - Target batas waktu Tiket B otomatis bergeser sesuai durasi jeda, dan riwayat mencatat **`Dilanjutkan Otomatis (Prasyarat Selesai)`** menyebut judul **`"Server Gateway Staging Error 502"`**!
- **Kalimat Kunci Presenter:**
  > *"Ini jawaban atas keadilan batas waktu: selama menunggu vendor atau tiket prasyarat, jam batas waktu dibekukan. Khusus jeda internal, PIC wajib menuliskan langkah sementara bagi pelapor dan sistem otomatis melaporkannya ke atasan langsung. Jika jeda melewati janji, radar atasan langsung memberi tanda **Estimasi Jeda Lewat**. Dan yang paling praktis, begitu kendala akar selesai, tiket yang menunggu di bawahnya **otomatis aktif kembali** dengan batas waktu yang disesuaikan secara adil."*

---

### Babak 5 — Bahasa Ramah (`Beri Bantuan`, `Tutup Tiket`, `Lanjut dengan Mitigasi`), Notifikasi & Dashboard Bersih (3 Menit)
- **Aktor:** Bambang (`lead.tech`) → Aditya (`dev.frontend`) → Arif (`head.eng`).
- **Yang Ditunjukkan:**
  1. **Bantuan Rekan → `Tutup Tiket` / `Kembalikan Tiket` (Tiket F):**
     - Bambang membuka **Tiket F (`Optimasi Memori Ekspor Laporan Excel`)** → klik **`Beri Bantuan`** → kirim saran solusi.
     - Di layar Aditya (**`Blocker Saya`**), tunjukkan 3 tombol ramah pengguna di bawah bantuan: **`Tutup Tiket`**, **`Terima Bantuan (Membantu Sebagian)`**, dan **`Kembalikan Tiket`** → klik **`Tutup Tiket`** untuk menutup tuntas!
  2. **`Lanjut dengan Mitigasi` (Pengganti "Terima Risiko"):**
     - Bambang melanjutkan **Tiket A** lalu klik **`Lanjut dengan Mitigasi`** → tunjukkan catatan mitigasi tampil rapi 1 kali di Riwayat (tidak lagi dobel atas-bawah).
  3. **Pengawasan Atasan — Notifikasi & Pulse Dashboard (Arif):**
     - Buka **`Notifikasi`** → klik notifikasi **`Jeda Tiket Kendala`** dari Babak 4A: judul menampilkan judul kendala asli (tanpa kode `#BLK-...`), mencantumkan **`Dijeda Oleh: Bambang Pratama`**, **`Pelapor: Aditya Nugroho`**, **`Langkah Sementara Selama Menunggu`**, dan tanggal **`WIB`**.
     - Buka **`Pulse Dashboard`** → gulir ke **`Feed Dukungan Lintas Fungsi`**: menampilkan bantuan nyata dari Bambang pada Tiket F, dan **bersih 100%** dari log teknis jeda/lanjut!
- **Kalimat Kunci Presenter:**
  > *"Seluruh istilah kini konsisten memakai bahasa sehari-hari, tampilan detail tiket jauh lebih bersih tanpa pengulangan informasi, notifikasi atasan langsung menyebut judul kendala dan siapa yang menjeda, serta dashboard hanya menampilkan kolaborasi bantuan nyata tim."*

---

### Babak 6 — Penutupan & Pemulihan Standar Kantor (1 Menit)
- **Dewi (HRGA):** Menonaktifkan kategori uji coba **`Keamanan Data & Privasi`** dan dampak uji coba **`Reputasi & Publikasi Media`** di `/admin/blocker-taxonomy` *(sekaligus membuktikan keduanya bisa diarsipkan tanpa merusak riwayat lama)*.
- **Hendra (Direktur):** Mengembalikan jam cut-off pagi ke jadwal standar kantor (`09:00 / 09:30`, `17:00 / 21:00`) bila sempat diubah di Babak 0.
- **Pesan Penutup Presenter:**
  > *"Seluruh masukan operasional dari demo sebelumnya sudah berjalan penuh dan teruji. Untuk tahap lanjutan berikutnya (Gelombang 4), kita tinggal menyepakati aturan rubrik Sistem Poin & Bobot Kerja agar selaras dengan kebijakan evaluasi performa Dutamedia."*

---

## 4. Cheat Sheet Tanya-Jawab Singkat (Antisipasi Pertanyaan Atasan)

| Pertanyaan Stakeholder | Jawaban Singkat & Tegas |
|---|---|
| *"Kalau karyawan menyalahgunakan tombol Jeda Internal biar tidak pernah kena telat gimana?"* | Ada 4 lapis pengaman: wajib alasan min. 20 karakter, wajib isi **Langkah Sementara Selama Menunggu**, batas estimasi maks. 14 hari, **otomatis mengirim notifikasi ke Atasan Langsung PIC**, dan jika lewat estimasi langsung muncul tanda **`ESTIMASI JEDA LEWAT`** di radar **`Penuaan & Eskalasi`**. |
| *"Bagaimana kalau satu tiket menunggu 2 prasyarat, lalu baru 1 yang selesai?"* | Sistem mengecek **semua** prasyarat. Jika baru 1 dari 2 selesai, tiket tetap dijeda dengan aman; tiket baru **otomatis bangun (*Auto-Resume*)** ketika prasyarat terakhir tuntas. |
| *"Kalau tugas pagi benar-benar baru mulai dari nol, masa tetap wajib upload bukti Sebelum?"* | Tidak memaksa — sistem memakai prinsip **Wajib Cerdas (*Smart Mandatory*)**: cukup centang **"Belum ada berkas/tautan awal"**. Baru pada sore hari (EOD) saat melapor selesai/sebagian, bukti hasil (*Sesudah*) diwajibkan. |
| *"Sistem poin performa dan AI estimator kapan masuk?"* | Sudah masuk peta kerja **Gelombang 4 (Fase Lanjutan)** setelah fitur inti harian & blocker ini disetujui, karena rubrik bobot poin dan target bulanan perlu disepakati dulu angkanya bersama manajemen. |
