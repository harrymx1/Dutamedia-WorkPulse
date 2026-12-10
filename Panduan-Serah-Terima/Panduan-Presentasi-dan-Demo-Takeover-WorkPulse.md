# Panduan Lengkap Presentasi & Demo Serah Terima (*Take Over*) — Dutamedia WorkPulse

**Alamat Aplikasi Live:** `https://dutamedia-workpulse.vercel.app`  
**Kata Sandi Seluruh Akun:** `Password123!`  
**Folder Gambar Bukti Siap Unggah:** `Panduan-Serah-Terima/assets/`  
**Peserta Rapat:** Pimpinan / Atasan Non-Teknis & Penanggung Jawab Baru (Pengembang Teknis)  
**Cara Pakai Berdua:** Dirancang untuk **2 orang (Pembicara & Pengklik yang bisa bergantian)**. Di setiap langkah sudah dipisahkan jelas antara **`🗣️ Kalimat yang Diucapkan`** dan **`🖱️ Langkah Klik & Teks Salin-Tempel`**.

---

## PETA URUTAN RAPAT SERAH TERIMA (6 SESI MENGALIR DARI NOL)

| Sesi | Isi Utama yang Dibahas & Diperagakan | Dokumen / Layar yang Dibuka |
|---|---|---|
| **Sesi 1** | Pengenalan singkat WorkPulse dari nol (tujuan sistem & 4 peran pengguna) | Tanpa klik dulu *(±3–5 menit)* |
| **Sesi 2** | **Pengaturan Awal Perusahaan:** Undangan akun 72 jam, Struktur Organisasi, Reviewer Sementara, Cuti Resmi, Dispensasi & Pengecualian Permanen, Jam Kerja & Hari Libur Kantor, Saluran Notifikasi, serta Kategori & Dampak Blocker Dinamis 2 Tingkat | **Jendela 1, 2, & 5** |
| **Sesi 3** | **Siklus Kerja Harian Karyawan:** `Komitmen Pagi` (`Carry-Over` Hari ke-1 & Hari ke-3 + bukti gambar *Sebelum*), `0 Komitmen`, kondisi karyawan Cuti Resmi, `Pekerjaan Tambahan`, `Evaluasi Sore` (bukti gambar *Sesudah* + saran status sistem), `Riwayat Saya`, serta `Koreksi Laporan` (Minor otomatis vs Material persetujuan atasan) | **Jendela 3, 4, & 5** |
| **Sesi 4** | **Siklus Penanganan Kendala (`Blocker`) Lengkap:** Pengarahan otomatis, aturan naik ke atasan saat PIC cuti, hitungan `Jam Kerja (09:00–17:00 WIB)` vs `Darurat 24/7` + ubah mode waktu, rantai kendala 3 tingkat (`A → B → C`) + tolak saling menunggu, 3 jenis `Jeda Tiket` + aktif kembali otomatis (*Auto-Resume*), `Edit/Hapus Tiket`, `Beri Bantuan`, & `Lanjut dengan Mitigasi` | **Jendela 3, 4, & 5** |
| **Sesi 5** | **Pantauan & Keputusan Atasan, HRGA, dan Direktur:** `Pulse Dashboard` (filter periode, 4 peringatan otomatis termasuk `Indikasi Risiko Disembunyikan`, pratinjau foto *Before–After*, `Belum Submit`, `Carry-Over`, isolasi divisi), `Penuaan & Eskalasi` (`Dijeda Sementara`, `Estimasi Jeda Lewat`, eskalasi otomatis), `Radar Risiko Proyek`, `Antrean Kepatuhan`, `Catatan Coaching` (`Dibagikan` vs `Rahasia Manajemen`), & `Laporan Eksekutif` 4 Tab + unduh CSV/PDF | **Jendela 1, 2, 3, & 4** |
| **Sesi 6** | **Presentasi Sistem Poin Performa v1.5 (Tahap 1–9) & Serah Terima Resmi 3 Pekerjaan Lanjutan** | PDF Sistem Poin v1.5, Panduan Sistem Poin, & Dokumen Serah Terima |

---

## PERSIAPAN 5 MENIT SEBELUM RAPAT DIMULAI

### 0. Jalankan Reset Data Hari Rapat di Pagi Hari (±1 Menit — WAJIB)
Karena WorkPulse membaca tanggal kalender **Hari Ini (WIB)** secara langsung, jalankan perintah ini **pada pagi hari tanggal rapat** (sebelum membuka 5 jendela Chrome) agar seluruh data `Hari Ini`, cuti aktif `Gilang Ramadhan`, draf `Carry-Over` `Aditya Nugroho`, dan 4 peringatan `Pulse Dashboard` otomatis tersinkron ke tanggal hari rapat:
```powershell
cd "d:\PKL Duta Media\Dutamedia-WorkPulse\backend"
npm run seed:takeover
```
*(Perintah ini hanya untuk persiapan kamu sebelum rapat; tidak perlu dijalankan ulang atau ditampilkan ke audiens saat rapat berlangsung.)*

### 1. Buka 5 Jendela Chrome Sekaligus (4 Jendela Tetap = 0x Ganti Akun Sepanjang Rapat!)
Buka `https://dutamedia-workpulse.vercel.app/login` pada **4 profil Chrome biasa + 1 jendela Incognito/Tamu**.  
*(Catatan: Saat pertama kali membuka aplikasi, server kadang memerlukan 30–40 detik untuk bangun. Login ke-4 jendela ini sebelum rapat dimulai agar saat presentasi seluruh halaman langsung cepat.)*

| Jendela | Akun Login (`Password123!`) | Jabatan & Peran | Halaman Awal | Keterangan Selama Demo |
|---|---|---|---|---|
| **Jendela 1** | `direktur@dutamedia.com` | **Hendra Wijaya** *(Direktur / CEO)* | `/admin/policies` | **0x ganti akun** dari awal sampai selesai |
| **Jendela 2** | `hrga@dutamedia.com` | **Dewi Lestari** *(HRGA & Legal)* | `/admin/users` | **0x ganti akun** dari awal sampai selesai |
| **Jendela 3** | `head.eng@dutamedia.com` | **Arif Budiman** *(Head of Engineering)* | `/dashboard` | **0x ganti akun** dari awal sampai selesai |
| **Jendela 4** | `dev.frontend@dutamedia.com` | **Aditya Nugroho** *(Frontend Developer)* | `/daily/morning` | **0x ganti akun** dari awal sampai selesai |
| **Jendela 5 (Incognito)** | *Biarkan di `/login` dulu* | *Jendela akun pendukung per sesi* | `/login` | Masuk sebentar untuk `Budi` → `Rian` → `Intan` → `Raka` → `Gilang` → `Bambang` → `Reza`, lalu klik **Keluar** setiap selesai |

### 2. Siapkan Folder Gambar Bukti untuk Unggah Live
Pastikan kamu tahu letak 2 file gambar ini di komputer (di dalam folder `Panduan-Serah-Terima\assets\`):
1. `bukti-sebelum-tabel-tagihan.png` *(diunggah pagi hari pada Sesi 3.1 — menampilkan tabel ekspor tagihan sebelum diperbaiki: angka tanpa titik ribuan & kolom PPN `Rp NaN`)*
2. `bukti-sesudah-tabel-tagihan.png` *(diunggah sore hari pada Sesi 3.4 — menampilkan tabel ekspor tagihan sesudah diperbaiki: `Rp 12.500.000`, PPN 11% `Rp 1.375.000`, lulus uji CSV)*

### 3. Cek Bersih Sebelum Share Screen
- Di **Jendela 4 (`Aditya Nugroho` — `/daily/morning`)**, jika pernah latihan sebelumnya di browser yang sama dan masih ada ketikan draf lokal, klik **`Reset Draf`**.
- Nyalakan mode *Do Not Disturb* di laptop sebelum membagikan layar.

---

# SESI 1 — PENGENALAN SINGKAT WORKPULSE DARI NOL *(±3–5 Menit, Tanpa Klik Dulu)*

### 🗣️ Kalimat yang Diucapkan Pembuka Rapat
> *"Selamat pagi/siang Bapak/Ibu dan rekan penanggung jawab berikutnya. Karena hari ini sekaligus sesi serah terima proyek WorkPulse dan sebagian belum ikut pada presentasi pertama maupun kedua, kami mulai dari gambaran utuhnya lebih dulu agar semuanya jelas dari awal."*
>
> *"WorkPulse dibangun khusus untuk PT Dutamedia Mandiri Pratama dengan dua tujuan utama:*
> *1. Mencatat **rencana dan hasil kerja harian secara singkat (2–3 menit)** lengkap dengan bukti kerja sebelum dan sesudah, supaya laporan kerja tidak tercecer di chat dan atasan punya dasar fakta yang jelas.*
> *2. Mempercepat **penanganan kendala kerja (`Blocker`) lintas divisi** supaya setiap masalah langsung punya penanggung jawab, punya target waktu jam kerja yang adil, tidak macet diam-diam, dan kolaborasi bantuan antartim tercatat rapi."*
>
> *"Di aplikasi yang sudah berjalan live saat ini, ada **4 kelompok pengguna** yang akan langsung kita peragakan hari ini:*
> *- **HRGA & Admin** yang mengatur undangan akun, struktur organisasi, cuti/dispensasi, dan kategori kendala tanpa perlu mengubah kode program,*
> *- **Karyawan & Anak Magang** yang mengisi laporan kerja pagi–sore dan melapor kendala,*
> *- **Penanggung Jawab Kendala (PIC) & Kepala Divisi** yang menangani kendala teknis/operasional, memantau timnya, dan melakukan pembinaan,*
> *- serta **Direktur** yang melihat pantauan seluruh perusahaan, laporan beban kerja tim, dan mengatur kebijakan jam operasional."*
>
> *"Setelah demo seluruh fitur aplikasi yang sudah selesai ini, kami akan lanjutkan ke penjelasan rancangan **Sistem Poin Performa**, lalu ditutup dengan **serah terima 3 pekerjaan lanjutan** beserta dokumen teknisnya. Mari kita mulai langsung dari pengaturan awal perusahaan."*

---

# SESI 2 — PENGATURAN AWAL PERUSAHAAN (AKUN, ORGANISASI, CUTI/DISPENSASI, KEBIJAKAN JAM & LIBUR, SERTA KATEGORI KENDALA)

---

## 2.1 Undangan Akun Baru 72 Jam, Cabut Token, Tolak Login Sebelum Aktivasi, & Pengelolaan Pengguna

- **🪟 Jendela yang Dipakai:** **Jendela 2 (`Dewi Lestari` — HRGA)** & **Jendela 5 (Incognito)**

### 🗣️ Kalimat yang Diucapkan
> *"WorkPulse adalah sistem internal perusahaan, jadi sengaja tidak ada tombol daftar akun bebas dari luar, dan HRGA atau Admin juga tidak pernah membuatkan kata sandi karyawan. HRGA cukup menerbitkan undangan berupa kode token sekali pakai yang berlaku 72 jam. Kalau salah kirim, tokennya bisa langsung dicabut sehingga hangus dan diterbitkan ulang. Selama karyawan belum melakukan aktivasi mandiri, akun tersebut juga tidak bisa dipakai masuk."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Terbitkan Undangan Baru di `Jendela 2 — Dewi (HRGA)` (`Administration → Kelola Pengguna` `/admin/users`):**
   - Klik tombol **`Undang Pengguna Baru`** di kanan atas.
   - Isi formulir dari atas ke bawah:
     - **Nama Lengkap \*:**
       ```text
       Budi Santoso
       ```
     - **Alamat Email Perusahaan \*:**
       ```text
       budi.santoso@dutamedia.com
       ```
     - **Status Karyawan:** Pilih **`Karyawan Tetap`**
     - **Peran Awal (Role):** Pilih **`Karyawan`**
     - **Fungsi / Divisi:** Pilih **`Engineering`**
     - **Nama Jabatan (Job Title) \*:**
       ```text
       Backend Engineer
       ```
   - Klik **`Terbitkan Undangan (72 Jam)`** → klik **`Salin Token Aktivasi`** → klik **`Selesai`**.
2. **Buktikan Token Pertama Aktif di `Jendela 5 (Incognito)` (`/login` → tab `Aktivasi Akun` `/activate`):**
   - Tempel (*Paste*) token ke kolom **Token Aktivasi**.
   - **👀 Tunjukkan:** Muncul kartu **`Budi Santoso · Engineering`** dengan penanda hijau **`UNDANGAN AKTIF`**. *(Jangan klik aktifkan dulu!)*
3. **Cabut Token Pertama dari `Jendela 2 — Dewi (HRGA)` (`/admin/users`):**
   - Pada baris **`Budi Santoso`**, klik **`Cabut`** → klik **`Ya, Cabut Undangan`** *(status berubah merah **`Dicabut`**; boleh klik sekilas menu **`Undangan Karyawan`** `/admin/invitations` di kiri untuk melihat riwayat undangan, lalu kembali ke **`Kelola Pengguna`** `/admin/users`)*.
4. **Buktikan Token Pertama Sudah Hangus di `Jendela 5` (`/activate`):**
   - Tekan **`F5`**, lalu tempel kembali token pertama tadi.
   - **👀 Tunjukkan:** Sistem langsung menolak dengan kotak merah **`Undangan Tidak Berlaku`**.
5. **Terbitkan Ulang Token Baru di `Jendela 2 — Dewi (HRGA)` (`/admin/users`):**
   - Pada baris **`Budi Santoso`**, klik **`Kirim Ulang`** → klik **`Terbitkan Tautan Baru`** → klik **`Salin Token Aktivasi`** → klik **`Selesai`**.
6. **Uji Tolak Login Sebelum Aktivasi, Lalu Aktivasi Mandiri di `Jendela 5`:**
   - Di **Jendela 5**, klik tab **`Masuk Sistem`** (`/login`), isi email `budi.santoso@dutamedia.com` dan sandi `Password123!`, lalu klik **`Masuk ke Sistem`**.
   - **👀 Tunjukkan:** Ditolak merah (*akun belum diaktifkan*).
   - Pindah ke tab **`Aktivasi Akun`** (`/activate`), tempel **token baru** tadi (muncul **`UNDANGAN AKTIF`**), isi **Kata Sandi Baru** dan **Konfirmasi Kata Sandi Baru** dengan:
     ```text
     Password123!
     ```
   - Klik **`Aktifkan Akun Saya`** → klik **`Lanjut ke Halaman Masuk`** → login sebagai `budi.santoso@dutamedia.com` / `Password123!`.
   - Klik bulatan profil **`BS`** di pojok kanan atas (`/profile`) untuk menunjukkan kartu identitas, fitur ganti sandi + opsi putus sesi perangkat lain, lalu klik **`Keluar Sesi`** di **Jendela 5**.
7. **Uji Nonaktifkan & Aktifkan Kembali Akun di `Jendela 2 — Dewi (HRGA)` (`/admin/users`):**
   - Pada baris **`Budi Santoso`**, klik **`Nonaktifkan`** → **`Ya, Nonaktifkan Akun`** *(sesi langsung diputus)*, lalu klik **`Aktifkan Kembali`** → **`Ya, Aktifkan Kembali`**.
   - **👀 Tunjukkan juga:** Baris **`Dewi Lestari`** sendiri bertanda **`Akun Anda`** tanpa tombol nonaktifkan agar admin tidak bisa mengunci dirinya sendiri.

---

## 2.2 Struktur Organisasi, Kewenangan Proyek, & Delegasi Reviewer Sementara

- **🪟 Jendela yang Dipakai:** **Jendela 2 (`Dewi Lestari` — HRGA)** & **Jendela 5 (Incognito)**

### 🗣️ Kalimat yang Diucapkan
> *"Di menu Struktur Organisasi, sistem menjaga tiga aturan penting: perubahan jabatan hanya berlaku dari hari ini ke depan agar catatan masa lalu tidak berubah, sistem menolak garis atasan melingkar, dan di Kewenangan Proyek sistem menolak Project Manager merangkap pemeriksa eskalasi yang sama. Akun anak magang juga otomatis dikecualikan dari pilihan atasan atau PM sampai resmi diangkat menjadi karyawan tetap. Selain itu, kalau ada Kepala Divisi sedang dinas luar, HRGA bisa menunjuk pengganti resmi berbatas tanggal di menu Reviewer Sementara."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Uji Aturan Struktur Organisasi di `Jendela 2 — Dewi (HRGA)` (`Administration → Struktur Organisasi` `/admin/organization`):**
   - Klik tombol **`Atur Penugasan Baru`** di kanan atas.
   - Buka dropdown **`Atasan Langsung (Direct Manager)`** → **👀 tunjukkan** anak magang (**`Raka Pratama`** & **`Nisa Amelia`**) tidak muncul sebagai pilihan atasan.
   - **Uji tolak atasan melingkar:**
     - **Karyawan:** Pilih **`Arif Budiman (head.eng@dutamedia.com)`**
     - **Nama Jabatan \*:** `Head of Engineering` · **Status:** `Karyawan Tetap` · **Peran:** `Head / Kepala Divisi` · **Divisi:** `Engineering`
     - **Atasan Langsung:** Pilih **`Aditya Nugroho`** *(bawahannya sendiri!)*
     - **Alasan Penugasan \*:**
       ```text
       Uji penolakan garis pelaporan atasan melingkar
       ```
     - Klik **`Simpan Penugasan`** → **👀 tunjukkan ditolak merah** oleh sistem!
   - Ubah dropdown **Karyawan** ke **`Raka Pratama (intern.frontend@dutamedia.com)`** untuk menunjukkan opsi pengangkatan status `Intern` menjadi `Karyawan Tetap`, lalu klik **`Batal`**.
2. **Uji Pemisahan Wewenang Proyek di Tab `Kewenangan Proyek (Project Authority)`:**
   - Klik tab **`Kewenangan Proyek (Project Authority)`** → klik **`Tetapkan Wewenang Proyek`**.
   - Isi **Kode Proyek:** `WP-CORE` · **Nama Proyek:** `WorkPulse Platform Core 2026`.
   - Pilih **Project Manager \*:** **`Arif Budiman`** dan **Escalation Reviewer \*:** **`Arif Budiman`** *(orang yang sama)*, centang **`Engineering`**, isi alasan:
     ```text
     Uji penolakan Project Manager merangkap Escalation Reviewer yang sama
     ```
   - Klik **`Tetapkan Proyek`** → **👀 tunjukkan ditolak merah**! Klik **`Batal`**.
3. **Uji Delegasi `Reviewer Sementara` (`Administration → Reviewer Sementara` `/admin/temporary-reviewers`):**
   - Klik **`Delegasikan Reviewer Baru`**, lalu isi:
     - **1. Pejabat yang Berhalangan \*:** Pilih **`Gunawan Setiawan — Head of Operations & Infrastructure`**
     - **3. Pejabat Pengganti Sementara \*:** Pilih **`Rian Kurniawan — Operations Supervisor`** *(tunjukkan Admin & Intern tidak muncul)*
     - **Tanggal Efektif Mulai \*:** Hari ini · **Batas Tanggal Kedaluwarsa \*:** Besok
     - **Alasan Delegasi \*:**
       ```text
       Mewakili pemeriksaan koreksi dan antrean kendala selama Head Ops kunjungan pusat data
       ```
   - Klik **`Terbitkan Delegasi`**.
   - Di **`Jendela 5 (Incognito)`**, login sebagai **`lead.creative@dutamedia.com`** (`Rian Kurniawan` / `Password123!`) → **👀 tunjukkan** di sidebar kiri Rian langsung terbuka menu **`Review Koreksi`**, **`Antrean Blocker`**, dan **`Penuaan & Eskalasi`** → klik **`Keluar Sesi`**.
   - Kembali ke **`Jendela 2 — Dewi (HRGA)`**, klik **`Cabut`** pada baris `Rian Kurniawan`, isi alasan:
     ```text
     Head Ops sudah kembali bertugas aktif di kantor
     ```
     Lalu klik **`Cabut Wewenang Sekarang`**.

---

## 2.3 Pencatatan Cuti Resmi, Dispensasi Dinas Luar, & Pengecualian Permanen

- **🪟 Jendela yang Dipakai:** **Jendela 2 (`Dewi Lestari` — HRGA)** & **Jendela 5 (Incognito)**

### 🗣️ Kalimat yang Diucapkan
> *"Persetujuan cuti tetap mengikuti prosedur HR kantor supaya tidak kerja dua kali. Begitu sudah disetujui, HRGA cukup mencatatnya di WorkPulse: akun karyawan langsung dibebaskan otomatis dari laporan harian, dan sistem menolak cuti di akhir pekan, jadwal bentrok, maupun Cuti Tahunan bagi anak magang. Untuk penugasan khusus seperti Dinas Luar atau peran tertentu yang dibebaskan seterusnya dari komitmen harian, tersedia Manajemen Dispensasi dan Pengecualian Permanen yang menyembunyikan menu harian tetapi tetap membiarkan menu Lapor Blocker aktif."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Buka `Administration → Pencatatan Cuti Resmi` (`/admin/leaves`) di `Jendela 2 — Dewi (HRGA)`:**
   - **👀 Tunjukkan** di tabel kanan sudah tercatat **`Gilang Ramadhan` (`Cuti Tahunan` aktif hari ini)** dan **`Raka Pratama` (`Izin Resmi` anak magang pekan depan)**.
2. **Uji 3 Aturan Pengaman Cuti di Form Kiri:**
   - **Pengaman 1 (Tolak Sabtu–Minggu / 0 Hari Kerja):** Pilih **`Intan Permata`**, pilih tanggal **Sabtu s.d. Minggu pekan ini**, jenis **`Cuti Tahunan`**, keterangan `Tes pengajuan hari libur akhir pekan` → klik **`Daftarkan Cuti Resmi`** → **👀 ditolak merah (0 hari kerja)**.
   - **Pengaman 2 (Tolak Bentrok Jadwal Aktif):** Pilih **`Gilang Ramadhan`**, tanggal **hari ini s.d. hari ini**, jenis **`Cuti Tahunan`**, keterangan `Tes jadwal cuti bertabrakan` → klik **`Daftarkan Cuti Resmi`** → **👀 ditolak merah (bentrok cuti aktif)**.
   - **Pengaman 3 (Tolak Cuti Tahunan untuk Anak Magang):** Pilih **`Raka Pratama`**, tanggal **Senin depan**, jenis **`Cuti Tahunan`**, keterangan `Tes batas hak cuti anak magang` → klik **`Daftarkan Cuti Resmi`** → **👀 ditolak merah (Intern hanya boleh Sakit / Izin Resmi)**.
3. **Catat, Edit, & Hapus Cuti Sakit Hari Ini untuk `Intan Permata`:**
   - Pilih **`Intan Permata`**, tanggal **hari ini s.d. hari ini**, jenis **`Sakit`**, isi keterangan:
     ```text
     Surat istirahat dokter klinik rekanan, telah diketahui atasan Finance dan HRGA
     ```
   - Klik **`Daftarkan Cuti Resmi`**.
   - Di **`Jendela 5 (Incognito)`**, login sebagai **`staff.finance@dutamedia.com`** (`Intan Permata` / `Password123!`) → **👀 tunjukkan** halaman `/daily/morning` langsung terkunci hijau **`Masa Cuti Resmi (Cuti Sakit)`**.
   - Kembali ke **`Jendela 2 — Dewi`**, klik **`Edit`** pada baris `Intan Permata` → klik **`Simpan Perubahan Cuti`**, lalu klik **`Hapus`** → **`Ya, Hapus Catatan`**.
   - Di **`Jendela 5 — Intan`**, tekan **`F5`** → **👀 tunjukkan** formulir pagi Intan langsung terbuka normal kembali! *(Biarkan Intan tetap login untuk langkah 4).*
4. **Daftarkan `Dispensasi Dinas Luar` → Ubah ke `Pengecualian Permanen` → Pulihkan (`/exemptions`):**
   - Di **`Jendela 2 — Dewi`**, buka menu **`Administration → Manajemen Dispensasi`** (`/exemptions`).
   - Pilih **`Intan Permata`**, tanggal **hari ini s.d. hari ini**, kategori **`Dinas Luar (Penugasan Luar Kantor / Klien)`**, Nomor Surat Tugas `ST/HRGA/2026/XII/118`, alasan:
     ```text
     Mendampingi verifikasi faktur pajak tahunan di kantor klien korporasi Jakarta
     ```
   - Klik **`Daftarkan Dispensasi`** → di **`Jendela 5 — Intan`** tekan **`F5`** → **👀 muncul spanduk `Masa Dispensasi Resmi (Dinas Luar)`**.
   - Di **`Jendela 2 — Dewi`**, klik **`Edit`** pada baris `Intan Permata` → centang **`Berlaku Permanen (tanpa tanggal berakhir, sampai diubah/dihapus Admin)`** → ubah kategori ke **`Pengecualian Permanen (Bebas Komitmen Harian)`** → klik **`Simpan Perubahan Dispensasi`**.
   - Di **`Jendela 5 — Intan`**, tekan **`F5`** → **👀 tunjukkan** di sidebar kiri menu **`My Today`**, **`Koreksi Komitmen Pagi`**, dan **`Koreksi Evaluasi Sore`** otomatis disembunyikan, sedangkan **`Lapor Blocker`** tetap aktif!
   - Kembali ke **`Jendela 2 — Dewi`**, klik **`Hapus`** pada baris `Intan Permata` → **`Ya, Hapus Dispensasi`**. Di **`Jendela 5 — Intan`** tekan **`F5`** (menu harian pulih normal) → klik **`Keluar Sesi`** di **Jendela 5**.

---

## 2.4 Kebijakan Jam Laporan, Jam Operasional & Hari Libur Kantor, serta Saluran Notifikasi

- **🪟 Jendela yang Dipakai:** **Jendela 1 (`Hendra Wijaya` — Direktur)**, **Jendela 2 (`Dewi` — HRGA)**, & **Jendela 4 (`Aditya`)**

### 🗣️ Kalimat yang Diucapkan
> *"Seluruh jam batas pengisian laporan harian, jam kerja perhitungan batas waktu kendala (`09:00–17:00 WIB`), dan daftar Hari Libur Kantor diatur langsung dari menu Kebijakan tanpa perlu mengubah kode program, lengkap dengan catatan riwayat perubahannya. Jika rapat kita ini berlangsung lewat pukul `09:30 WIB`, formulir komitmen pagi karyawan otomatis terkunci — dan Direktur bisa melonggarkannya seketika dari layar ini."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Tunjukkan Penguncian Cut-Off & Buka Kunci Jam Laporan (`Jendela 4` & `Jendela 1 — Direktur` `/admin/policies`):**
   - *(Jika saat ini sudah lewat pukul `09:30 WIB`)*: Tunjuk sekilas **`Jendela 4 — Aditya`** (`/daily/morning`) yang menampilkan spanduk merah **`LOCKED (Pasca Cut-Off)`** (sementara tab `2. Additional Work` tetap terbuka dengan alasan `Komitmen Pagi Terlewat`).
   - Di **`Jendela 1 — Hendra (Direktur)`** (`Administration → Kebijakan & Cut-off` `/admin/policies`), klik **`+ Buat Versi Kebijakan Baru`**:
     - **Kategori Kebijakan \*:** `Jam Kerja & Batas Pengiriman (Cut-Off)` *(atau pilihan pertama)*
     - **Batas Tepat Waktu Pagi \*:** `23:30` · **Batas Kunci Pengisian Pagi (Cut-Off) \*:** `23:45`
     - **Batas Tepat Waktu Sore (EOD) \*:** `23:50` · **Batas Kunci Pengisian Sore (Cut-Off) \*:** `23:59`
     - **Alasan Perubahan Kebijakan \*:**
       ```text
       Penyesuaian sementara jam batas pengisian untuk peragaan langsung rapat serah terima WorkPulse
       ```
   - Klik **`Simpan & Terapkan Versi Baru`**.
   - Pindah sekilas ke **`Jendela 4 — Aditya`** (`/daily/morning`), tekan **`F5`** → **👀 formulir pagi langsung terbuka berstatus hijau `ON-TIME`!**
2. **Uji Pengaturan Jam Kerja Perhitungan Kendala (`09:00–17:00 WIB`) & Validasi Jam Terbalik (`Jendela 1`):**
   - Kembali ke **`Jendela 1 — Hendra`** (`/admin/policies`), tunjuk kartu **`Jam Kerja Perhitungan Waktu`** (`Senin–Jumat`, `09:00–17:00 WIB`).
   - Klik **`+ Buat Versi Kebijakan Baru`** → pilih kategori **`Target Waktu Penanganan Kendala`**.
   - **Uji tolak jam terbalik:** isi Jam Mulai `17:00` dan Jam Selesai `09:00`, alasan `Uji validasi penolakan jam operasional kantor terbalik` → klik **`Simpan & Terapkan Versi Baru`** → **👀 ditolak merah!** Klik **`Batal`**.
3. **Uji Tambah, Tolak Tanggal Ganda, & Hapus Hari Libur Kantor + Pemilik Kebijakan (`Jendela 1`):**
   - Gulir ke **`Daftar Hari Libur Kantor & Tanggal Merah`** (terisi 16 hari libur resmi 2026).
   - Pilih tanggal **`2026-12-26`**, ketik nama:
     ```text
     Cuti Bersama Akhir Tahun Kantor
     ```
     Klik **`Tambah Libur`** → **👀 berhasil masuk ke tabel**.
   - Masukkan lagi tanggal yang sama **`2026-12-26`** dengan nama `Tes Tanggal Ganda` → klik **`Tambah Libur`** → **👀 ditolak merah (tanggal sudah terdaftar)**.
   - Klik **`Hapus`** pada baris `26 Des 2026 — Cuti Bersama Akhir Tahun Kantor` agar daftar kembali bersih.
   - Tunjuk tabel **`Penugasan Pemilik Kebijakan`** di bawahnya (Direktur bisa mengelola pemilik kebijakan, sedangkan di **`Jendela 2 — Dewi HRGA`** tabel pemilik kebijakan terkunci *Hanya Lihat*).
4. **Cek Status Saluran Notifikasi & Uji Kirim (`Jendela 1` — `Administration → Saluran Notifikasi` `/admin/notifications`):**
   - Tunjuk 3 kartu status saluran secara transparan (`In-App: Aktif`, sedangkan saluran luar belum diklaim aktif sebelum kredensial perusahaan dipasang).
   - Pada panel **Uji Pengiriman**, pilih **`Pusat Notifikasi In-App`**, event **`BLOCKER_RAISED`**, target `dev.frontend@dutamedia.com` → klik **`Kirim Notifikasi Uji Coba`** → **👀 langsung tercatat di log pengiriman bawah**.

---

## 2.5 Kelola Kategori & Dampak Blocker Dinamis 2 Tingkat (Tanpa Kode Sistem Manual)

- **🪟 Jendela yang Dipakai:** **Jendela 2 (`Dewi Lestari` — HRGA)**

### 🗣️ Kalimat yang Diucapkan
> *"Jenis kendala dan dampak di perusahaan bisa terus bertambah. Di halaman Kategori & Dampak Blocker ini, HRGA bisa menambah kategori baru, membuat kelompok baru, menambah dampak baru tanpa perlu mengetik kode sistem teknis, serta mengatur urutan kelompok dan urutan kategorinya. Kelompok `5. Lainnya` selalu dikunci di paling bawah, dan perubahan urutan di sini langsung mengubah urutan pilihan di formulir karyawan maupun di filter laporan pimpinan."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 2 — Dewi (HRGA)`**, buka **`Administration → Kategori & Dampak Blocker`** (`/admin/blocker-taxonomy`).
2. **👀 Tunjukkan:** 16 kategori tersusun dalam 5 kelompok (`Kelompok #1`–`#4` punya tombol **`↑ Naik`** / **`↓ Turun`**, sedangkan **`5. Lainnya`** terkunci **`Posisi akhir baku`**).
3. **Tambah Kategori Baru Tanpa Kolom Kode Sistem:**
   - Klik **`+ Tambah Kategori`** *(tunjukkan tidak ada kolom input "Kode Sistem")*, lalu isi:
     - **Nama Kategori \*:**
       ```text
       Audit Akses & Keamanan Data Klien
       ```
     - **Kelompok Kategori \*:** Pilih **`4. Pihak Luar, Uang & Hukum`**
     - **Contoh Nyata Lintas Divisi \*:**
       ```text
       Permintaan pemeriksaan hak akses dokumen rahasia atau persetujuan penghapusan data klien
       ```
     - **Divisi Tujuan Cadangan:** Pilih **`HRGA & Legal`**
   - Klik **`Tambah Kategori`**.
   - Klik **`Edit`** pada kartu **`Audit Akses & Keamanan Data Klien`** yang baru muncul, ubah **Urutan di Dalam Kelompok** menjadi **`1`**, klik **`Simpan Perubahan`** *(langsung naik ke baris pertama di Kelompok 4)*.
4. **Tambah Kelompok Baru (Otomatis Masuk di Atas `5. Lainnya`):**
   - Klik **`+ Tambah Kategori`**, isi **Nama Kategori \*:** `Pengiriman Perangkat Demo Klien`, pilih **Kelompok Kategori \*:** **`+ Buat Kelompok Baru...`**, ketik:
     ```text
     6. Operasional Lapangan & Logistik
     ```
     Isi **Contoh Nyata \*:** `Kendala pengiriman perangkat presentasi atau surat izin masuk gedung lokasi klien` → klik **`Tambah Kategori`** → **👀 tunjukkan** kelompok baru muncul **di atas** `5. Lainnya`!
5. **Geser Urutan Kelompok & Tambah Dampak Baru:**
   - Pada blok **`2. Kantor & Perangkat`**, klik **`↑ Naik`** sehingga naik menjadi Kelompok #1 *(nanti langsung kita buktikan muncul paling atas di formulir `Lapor Blocker` Sesi 4.1!)*.
   - Klik tab **`Dampak Kendala`** → klik **`+ Tambah Dampak`**, isi:
     - **Nama Jenis Dampak \*:**
       ```text
       Reputasi & Kepercayaan Publik
       ```
     - **Artinya Apa? \*:**
       ```text
       Berisiko menurunkan kepercayaan publik atau calon klien saat acara resmi berlangsung.
       ```
     - **Contoh Nyata Sehari-hari \*:**
       ```text
       Halaman pendaftaran acara peluncuran produk mengalami gangguan saat siaran berlangsung.
       ```
   - Klik **`Tambah Dampak`**.

---

# SESI 3 — SIKLUS KERJA HARIAN KARYAWAN (PAGI S.D. SORE), BUKTI *BEFORE–AFTER*, `CARRY-OVER`, `0 KOMITMEN`, & KOREKSI LAPORAN

---

## 3.1 `Komitmen Pagi`, Penanda `Carry-Over` (Hari ke-1 vs Berulang Hari ke-3), & Bukti *Sebelum*

- **🪟 Jendela yang Dipakai:** **Jendela 4 (`Aditya Nugroho` — Frontend Developer, `/daily/morning`)**

### 🗣️ Kalimat yang Diucapkan
> *"Sekarang kita masuk ke layar kerja harian seorang Frontend Developer, Aditya Nugroho. Komitmen pagi dibatasi maksimal 3 fokus utama supaya pengisiannya cukup 2–3 menit. Di bagian atas langsung tampil pengingat Prioritas Kemarin Sore dan kotak Draf Tugas Berlanjut dari Kemarin. Perhatikan bedanya: tugas yang baru tertunda 1 hari ditandai `Carry-Over · Hari ke-1`, sedangkan tugas yang sudah berlanjut 2 hari lebih disorot jelas `Carry-Over Berulang · Hari ke-3` dan disarankan memilih status `YELLOW` agar atasan tahu sejak awal. Untuk bukti kondisi awal pagi hari, karyawan bisa mengunggah gambar/tautan, atau mencentang belum ada berkas awal khusus untuk tugas yang memang baru dimulai dari nol."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 4 — Aditya`** (`Workspace → My Today` `/daily/morning`), tekan **`F5`**.
2. **👀 Tunjukkan 2 Kotak di Bagian Atas Formulir:**
   - Kotak kuning **`Prioritas Kemarin Sore`** (*"Tuntaskan format titik ribuan Rupiah & hitungan PPN 11% di ekspor tagihan PRJ-PORTAL..."*).
   - Kotak **`Draf Tugas Berlanjut dari Kemarin`** berlabel **`2 Tersedia`** → klik **`Lihat Draf`**:
     - Tugas 1 (`Merapikan komponen tabel responsif halaman katalog layanan PRJ-PORTAL`) berlabel **`Carry-Over · Hari ke-1`**.
     - Tugas 2 (`Perbaikan format tampilan nominal ribuan dan ringkasan pajak pada halaman ekspor tagihan klien PRJ-PORTAL`) berlabel mencolok **`Carry-Over Berulang · Hari ke-3`** + saran **`YELLOW`**.
3. **Tarik Kedua Tugas ke Slot Hari Ini:**
   - Centang **kedua tugas** tersebut → klik **`Gunakan Item Terpilih ke Slot Hari Ini`**.
   - **👀 Tunjukkan:** Slot #2 (`Hari ke-3`) otomatis memiliki garis tepi sorotan khusus dan pengingat agar segera melapor Blocker bila ada hambatan.
4. **Tambah Slot Komitmen #3 & Uji 2 Validasi Penolakan Cepat:**
   - Klik tombol **`Tambah Slot Komitmen (2/3)`** *(tombol tambah slot hilang karena batas maksimal 3 komitmen/hari)*.
   - **Uji tolak teks < 3 huruf:** ketik `Ui` di Slot #3 → klik **`Kirim Morning Commitment`** → **👀 ditolak merah (minimal 3 karakter)**.
   - **Uji tolak `YELLOW` tanpa uraian kendala:** pilih kartu **`YELLOW`** di Slot #3, biarkan uraian kendala kosong → klik **`Kirim Morning Commitment`** → **👀 ditolak merah (wajib isi uraian potensi kendala)**.
5. **Lengkapi Ke-3 Slot Komitmen secara Logis (Sesuai Jabatan Frontend Developer):**
   - **Pada Slot #1** (`Merapikan komponen tabel responsif halaman katalog layanan PRJ-PORTAL`):
     - Bukti Kondisi Sebelum (*Before*): tempel tautan berikut lalu klik **`+ Tautan`**:
       ```text
       https://staging-portal.dutamedia.co.id/catalog/mobile-view
       ```
     - Tingkat Risiko: biarkan **`GREEN`**.
   - **Pada Slot #2** (`Perbaikan format tampilan nominal ribuan dan ringkasan pajak pada halaman ekspor tagihan klien PRJ-PORTAL`):
     - Bukti Kondisi Sebelum (*Before*): klik **`Unggah Gambar / File`** lalu pilih **`bukti-sebelum-tabel-tagihan.png`** dari folder `Panduan-Serah-Terima\assets\` *(gambar tabel dengan angka tanpa titik ribuan & `Rp NaN` — 100% sesuai judul tugas!)*.
     - Tingkat Risiko: pastikan **`YELLOW`** *(tunjuk keterangan di bawahnya bahwa untuk `YELLOW` tidak dipaksa membuat tiket Blocker agar karyawan berani jujur melapor potensi risiko sejak pagi)*.
     - **Uraian Risiko atau Potensi Kendala \*:**
       ```text
       Perlu memastikan fungsi pembulatan PPN 11 persen di tampilan tabel sama persis dengan angka di file unduhan CSV
       ```
   - **Pada Slot #3** *(tugas baru dari nol)*:
     - Kembalikan Tingkat Risiko ke **`GREEN`**.
     - **Teks Komitmen Terukur \*:**
       ```text
       Menyusun komponen lencana status pembayaran lunas pada halaman riwayat tagihan klien PRJ-PORTAL
       ```
     - **Proyek Terkait:** Pilih **`[PRJ-PORTAL] Dutamedia Client Portal v2.4`**
     - Bukti Kondisi Sebelum (*Before*): centang **`Belum ada berkas/tautan awal (tugas baru dari nol atau koordinasi lisan)`**.
6. **Uji `Simpan Draf` Lokal Lalu Kirim:**
   - Klik **`Simpan Draf`** → tekan **`F5`** *(buktikan ketikan aman tidak hilang)* → klik **`Kirim Morning Commitment`**.
   - **👀 Tunjukkan:** Status berubah menjadi **`SUBMITTED (Terkunci)`** lengkap dengan penanda `Carry-Over` dan gambar bukti *Sebelum* yang bisa diklik pratinjaunya.

---

## 3.2 Kondisi Khusus Harian: Laporan `0 Komitmen` & Karyawan Sedang Cuti Resmi

- **🪟 Jendela yang Dipakai:** **Jendela 5 (Incognito)** & **Jendela 3 (`Arif Budiman` — Head Engineering)**

### 🗣️ Kalimat yang Diucapkan
> *"Ada dua kondisi khusus di pagi hari. Pertama, bila seorang anggota tim seharian mengikuti pembekalan atau agenda non-tugas biasa sehingga tidak punya target komitmen harian, ia tidak perlu mengarang tugas palsu — cukup mencentang `0 Komitmen` disertai alasan, dan atasan langsungnya otomatis menerima notifikasi. Kedua, bagi karyawan yang sedang Cuti Resmi seperti Gilang Ramadhan hari ini, formulir hariannya otomatis terkunci hijau tanpa perlu membuka aplikasi."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Peragakan `0 Komitmen` oleh `Raka Pratama` di `Jendela 5 (Incognito)`:**
   - Login di `/login` sebagai **`intern.frontend@dutamedia.com`** (`Raka Pratama` / `Password123!`).
   - Di `/daily/morning`, centang **`Hari ini tidak ada komitmen harian khusus (0 Komitmen)`**.
   - Isi **Alasan Tidak Menetapkan Komitmen \*:**
     ```text
     Mengikuti sesi pembekalan standar keamanan aplikasi web internal seharian bersama tim Engineering
     ```
   - Klik **`Kirim Morning Commitment`** → **👀 muncul kartu hijau `Status 0 Komitmen`**, lalu klik **`Keluar Sesi`** di **Jendela 5**.
   - Pindah ke **`Jendela 3 — Arif Budiman`** (atasan langsung Raka), klik menu **`Workspace → Notifikasi`** (`/notifications`) → **👀 tunjukkan** notifikasi **`0 Komitmen Dilaporkan: Raka Pratama`** langsung masuk lengkap dengan alasannya!
2. **Tunjukkan Layar Karyawan Sedang Cuti Resmi (`Gilang Ramadhan`) di `Jendela 5`:**
   - Login di `/login` sebagai **`specialist.it@dutamedia.com`** (`Gilang Ramadhan` / `Password123!`).
   - **👀 Tunjukkan:** Halaman `/daily/morning`, `Additional Work`, dan `EOD Outcome` otomatis terkunci hijau **`Masa Cuti Resmi (Cuti Tahunan)`**. *(Ingat Gilang adalah Penanggung Jawab resmi kategori `Hosting, Cloud & Domain` — sebentar lagi di Sesi 4.1 kita buktikan efek cutinya saat ada kendala masuk!)*
   - Klik **`Keluar Sesi`** di **Jendela 5**.

---

## 3.3 `Pekerjaan Tambahan` Siang Hari (Filter Pemberi Tugas, Edit, & Hapus Wajib Alasan)

- **🪟 Jendela yang Dipakai:** **Jendela 4 (`Aditya Nugroho` — `/daily/additional-work`)**

### 🗣️ Kalimat yang Diucapkan
> *"Sering kali setelah komitmen pagi terkunci, siang harinya muncul penugasan mendadak dari atasan atau pergeseran prioritas. Agar rencana pagi tetap jujur tetapi kerja tambahan siang hari tetap tercatat adil, karyawan mencatatnya di tab Additional Work. Anak magang otomatis dikecualikan dari daftar pemberi tugas, dan setiap penghapusan wajib menyertakan alasan tertulis."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 4 — Aditya`**, klik tab **`2. Additional Work`** (`/daily/additional-work`).
2. **Tambah Pekerjaan Tambahan #1 (Tetap Disimpan):**
   - **Deskripsi Pekerjaan Tambahan \*:**
     ```text
     Menyesuaikan keterangan kolom PPN dibebaskan pada pratinjau faktur klien korporasi PRJ-PORTAL
     ```
   - **Alasan Pekerjaan Tambahan \*:** Pilih **`Penugasan Baru dari Atasan`**
   - **Ditugaskan Oleh \*:** Buka dropdown *(👀 tunjukkan nama anak magang `Raka` & `Nisa` tidak muncul)* → pilih **`Arif Budiman (Head of Engineering)`**.
   - **Proyek Terkait:** Pilih **`[PRJ-PORTAL] Dutamedia Client Portal v2.4`**
   - **Bukti Kondisi Sebelum (*Before*):** tempel tautan `https://docs.dutamedia.co.id/prj-portal/catatan-ppn-bebas` lalu klik **`+ Tautan`**.
   - Klik **`Tambahkan Pekerjaan`**.
3. **Tambah Pekerjaan Tambahan #2 Lalu Uji `Edit` & `Hapus`:**
   - Isi **Deskripsi \*:** `Merapikan catatan rilis tampilan tagihan mingguan`, alasan **`Tugas Terlewat Dicatat Pagi`**, centang **`Belum ada berkas/tautan awal`**, klik **`Tambahkan Pekerjaan`**.
   - Pada kartu Pekerjaan Tambahan #2 yang baru muncul, klik **`Edit`** → ubah teks menjadi `Merapikan catatan rilis dan daftar periksa tampilan tagihan mingguan` → klik **`Simpan Perubahan`**.
   - Klik **`Hapus`** pada Pekerjaan Tambahan #2, isi alasan penghapusan:
     ```text
     Catatan rilis tampilan sudah digabung langsung ke dokumen serah terima QA oleh Technical Lead
     ```
     Lalu klik **`Konfirmasi Hapus`**.

---

## 3.4 `Evaluasi Sore (EOD)` Berbukti *Sesudah*, Saran Status Sistem, & `Riwayat Saya`

- **🪟 Jendela yang Dipakai:** **Jendela 4 (`Aditya Nugroho` — `/daily/eod` & `/daily/history`)**

### 🗣️ Kalimat yang Diucapkan
> *"Sore harinya di Evaluasi Sore, karyawan melaporkan hasil tiap pekerjaan. Untuk tugas yang dinyatakan `Selesai` atau `Sebagian`, sistem mewajibkan bukti hasil sesudah (*After*) — kalau belum diisi, sistem otomatis menolak. Perhatikan juga saat tugas `Carry-Over Berulang · Hari ke-3` ditandai `Selesai`, peringatan kuningnya langsung berubah menjadi keterangan hijau tenang. Di bagian bawah, sistem juga memberi Saran Status Akhir Hari secara otomatis berdasarkan kondisi tugas dan tiket kendala aktif, namun tetap menghormati keputusan jujur karyawan."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 4 — Aditya`**, klik tab **`3. EOD Outcome`** (`/daily/eod`).
2. **Uji Tolak Simpan `Selesai` Tanpa Bukti *Sesudah*:**
   - Pilih **`Selesai`** pada ketiga komitmen dan pekerjaan tambahan *(tanpa mengisi bukti Sesudah dulu)*, pilih status akhir **`GREEN`**, lalu klik **`Kirim Evaluasi EOD`** → **👀 tunjukkan sistem menolak merah karena bukti penyelesaian (*After*) wajib dilampirkan!**
3. **Isi Hasil & Bukti *Sesudah* yang Logis:**
   - **Komitmen #1** (`Merapikan komponen tabel responsif...`): pilih **`Sebagian`** → biarkan **`Lanjutkan Besok`** → isi catatan kelanjutan `Tinggal pengujian akhir orientasi layar mendatar pada ponsel kecil` → tambahkan tautan bukti *After*: `https://staging-portal.dutamedia.co.id/catalog/mobile-v2` lalu klik **`+ Tautan`**.
   - **Komitmen #2** (`Perbaikan format tampilan nominal ribuan dan ringkasan pajak...` — **`Carry-Over Berulang · Hari ke-3`**): pilih **`Selesai`** *(👀 tunjuk catatan hijau tenang menggantikan peringatan carry-over)* → klik **`Unggah Gambar / File`** dan pilih **`bukti-sesudah-tabel-tagihan.png`** (`Rp 12.500.000`, PPN `Rp 1.375.000`). **Klik gambar thumbnail-nya** untuk memperlihatkan pratinjau gambar *Before–After* yang tajam di layar!
   - **Komitmen #3** (`Menyusun komponen lencana status pembayaran lunas...`): pilih **`Selesai`** → tambahkan tautan bukti *After*: `https://staging-portal.dutamedia.co.id/billing/status-badge-ok` lalu klik **`+ Tautan`**.
   - **Pekerjaan Tambahan #1** (`Menyesuaikan keterangan kolom PPN dibebaskan...`): pilih **`Selesai`** → tambahkan tautan bukti *After*: `https://staging-portal.dutamedia.co.id/billing/ppn-exempt-ok` lalu klik **`+ Tautan`**.
4. **Tunjukkan `Saran Status Sistem` & Kirim Evaluasi Sore:**
   - Gulir ke panel **`Refleksi Akhir & Prioritas Esok Hari`**:
     - **👀 Tunjukkan:** Karena Aditya masih memiliki tiket kendala aktif di akunnya, **`Saran Status Sistem`** menyarankan **`YELLOW`**.
     - Isi **Prioritas Esok Hari:**
       ```text
       Menuntaskan pengujian akhir tabel katalog ponsel dan memantau integrasi status pembayaran lunas
       ```
     - Pilih status **`GREEN`**, klik **`Kirim Evaluasi EOD`** → muncul kotak konfirmasi kuning **`Konfirmasi Pilihan Status Akhir Hari`** → klik **`Tetap Kirim sebagai GREEN`** *(membuktikan saran sistem membantu tetapi tidak memaksa)*.
   - Klik sekilas tab **`2. Additional Work`** untuk menunjukkan formulir tambahan hari ini ikut terkunci otomatis setelah EOD ditutup.
5. **Tinjau `Riwayat Saya` (`Workspace → Riwayat Saya` `/daily/history`):**
   - Klik tombol **`Detail`** pada baris **hari ini** dan **hari kerja kemarin** → **👀 tunjukkan** lencana **`Carry-Over Berulang · Hari ke-3`** serta lampiran bukti *Before–After* tersimpan utuh, lalu klik **`Unduh CSV`**.

---

## 3.5 `Koreksi Laporan` yang Sudah Terkunci (Minor Otomatis vs Material Persetujuan Atasan)

- **🪟 Jendela yang Dipakai:** **Jendela 4 (`Aditya Nugroho`)** & **Jendela 3 (`Arif Budiman` — Head Engineering)**

### 🗣️ Kalimat yang Diucapkan
> *"Setelah laporan pagi atau sore terkunci, karyawan tidak bisa mengubahnya diam-diam. Jika ada kesalahan ketik kecil atau penambahan tautan, karyawan mengajukan `Perubahan Minor` yang langsung diterapkan otomatis dan tercatat di riwayat audit. Tetapi jika mengubah isi target atau tingkat risiko (`Perubahan Material`), permohonannya wajib disetujui Kepala Divisi dulu — dan kalau ditolak, karyawan punya tombol revisi cepat tanpa mengetik ulang dari nol."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Perubahan Minor (Langsung Otomatis) di `Jendela 4 — Aditya` (`Workspace → Koreksi Komitmen Pagi` `/corrections/morning`):**
   - **Pilih Komitmen \*:** Pilih **`[Komitmen #3] Menyusun komponen lencana status pembayaran lunas...`**
   - **Klasifikasi Perubahan \*:** Klik **`Perubahan Minor`**
   - **Deskripsi Komitmen Baru \*:**
     ```text
     Menyusun komponen lencana status pembayaran lunas dan jatuh tempo pada halaman riwayat tagihan PRJ-PORTAL
     ```
   - **Alasan Resmi Permohonan Koreksi \*:**
     ```text
     Menambahkan keterangan lencana jatuh tempo sesuai dokumen desain terbaru
     ```
   - Klik **`Kirim Permohonan Koreksi`** → **👀 di panel kanan langsung berstatus hijau `Diterapkan Otomatis`!**
2. **Perubahan Material (Ditolak Dulu → Revisi Cepat → Disetujui):**
   - Masih di **`Jendela 4 — Aditya`**, pilih **`[Komitmen #1] Merapikan komponen tabel responsif...`**, klik **`Perubahan Material`**, ubah **Deskripsi Baru \*:** `Merapikan komponen tabel dan penyaring kategori halaman katalog layanan PRJ-PORTAL`, ubah **Tingkat Risiko Baru** ke **`YELLOW (Waspada)`**, isi uraian risiko `Lebar dropdown penyaring pada layar kecil perlu penyesuaian tambahan`, alasan `Menyesuaikan cakupan perapihan halaman katalog sesuai temuan uji ponsel` → klik **`Kirim Permohonan Koreksi`** *(status kuning `Menunggu Persetujuan`)*.
   - Pindah ke **`Jendela 3 — Arif Budiman`** (`Management → Review Koreksi` `/corrections/review`), tekan **`F5`** → tunjuk kotak perbandingan **`Sebelum` vs `Diajukan`** → klik **`Tolak`**, isi alasan:
     ```text
     Mohon cantumkan ukuran lebar layar ponsel yang ditargetkan agar jelas saat dicek QA
     ```
     Klik **`Konfirmasi Tolak`**.
   - Kembali ke **`Jendela 4 — Aditya`** (`/corrections/morning`), tekan **`F5`** → klik tombol **`Gunakan Draf Sebelumnya & Sesuaikan`** *(teks otomatis terisi kembali!)* → tambahkan `(lebar 360px s.d. 430px)` di ujung deskripsi baru, isi alasan `Sudah ditambahkan batas ukuran layar ponsel sesuai arahan Head Engineering` → klik **`Kirim Permohonan Koreksi`**.
   - Di **`Jendela 3 — Arif Budiman`** (`/corrections/review`), tekan **`F5`** → klik **`Setujui`**, isi catatan `Ukuran layar target sudah jelas, disetujui` → klik **`Konfirmasi Setujui`**.
   - *(Tunjuk juga sekilas menu **`Koreksi Evaluasi Sore`** `/corrections/eod` di Jendela 4 yang memiliki batas waktu pengajuan 48 jam kerja).*

---

# SESI 4 — SIKLUS PENANGANAN KENDALA (`BLOCKER`) LENGKAP & LOGIS

---

## 4.1 Bukti Urutan Kategori Baru, Batas 3 Dampak, & Aturan Cuti Vertikal (`Gilang` → `Gunawan`)

- **🪟 Jendela yang Dipakai:** **Jendela 4 (`Aditya Nugroho` — `Workspace → Lapor Blocker` `/raise-blockers`)**

### 🗣️ Kalimat yang Diucapkan
> *"Sekarang kita masuk ke penanganan kendala kerja (`Blocker`). Pertama kita lihat hasil pengaturan HRGA tadi: urutan kelompok dan dampak baru langsung muncul di formulir karyawan. Kedua, ingat tadi Gilang Ramadhan (Penanggung Jawab resmi kategori `Hosting, Cloud & Domain`) sedang Cuti Tahunan hari ini. Sesuai aturan WorkPulse, sistem tidak pernah melempar kendala ke orang yang sedang cuti dan tidak menurunkannya ke bawahan/rekan tanpa mandat — tiket otomatis naik ke atasan langsungnya yaitu Gunawan Setiawan (Head Ops & Infra), bahkan menolak jika Gilang dipilih manual."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 4 — Aditya`**, buka **`Workspace → Lapor Blocker`** (`/raise-blockers`), tekan **`F5`**.
2. **Cek Sinkronisasi Kategori & Dampak dari Sesi 2.5:**
   - Klik dropdown **`Kategori Kendala *`** → **👀 tunjukkan** `2. Kantor & Perangkat` kini berada paling atas, `Audit Akses & Keamanan Data Klien` berada di urutan pertama Kelompok 4, dan `6. Operasional Lapangan & Logistik` berada di atas `5. Lainnya`.
   - Gulir ke **`Dampak Kendala *`** → **👀 tunjukkan** `Reputasi & Kepercayaan Publik` muncul di daftar bawah, dan coba centang 3 dampak sekaligus untuk menunjukkan penghitung **`3 / 3 dipilih`** otomatis mengunci pilihan ke-4 dst.
3. **Buktikan Aturan Cuti Vertikal pada Kategori `Hosting, Cloud & Domain`:**
   - **Judul Kendala \*:** `Sertifikat SSL Subdomain Portal Demo Klien Kedaluwarsa`
   - **Kategori Kendala \*:** Pilih **`Hosting, Cloud & Domain`**
   - **Dampak Kendala \*:** Sisakan centang **`Target & Tenggat Waktu`** dan **`Kepuasan & Hubungan Klien`**
   - **Tingkat Keparahan \*:** Pilih **`High`**
   - **Deskripsi Kendala & Upaya Mandiri \*:**
     ```text
     Ketika membuka tautan subdomain portal demo klien muncul peringatan sertifikat keamanan HTTPS kedaluwarsa sehingga sesi pratinjau belum dapat dibuka.
     ```
   - Gulir ke **Bagian 2 (`Penanggung Jawab Awal & Jalur Kewenangan`)**, klik **`Organizational Authority (Struktural)`**:
     - **👀 Bukti 1 (Otomatis Naik ke Atasan):** Kotak pratinjau tujuan otomatis menunjuk **`Gunawan Setiawan` (`Head of Operations & Infrastructure`)** karena Gilang sedang cuti resmi!
     - **👀 Bukti 2 (Tolak Pilih Manual Orang Cuti):** Buka dropdown **`Penanggung Jawab Khusus (opsional)`**, pilih **`Gilang Ramadhan`**, klik **`Kirim Laporan Blocker`** → **ditolak merah oleh sistem!** Kembalikan dropdown ke **`— Ditentukan Otomatis... —`**. *(Jangan kirim tiket SSL ini dulu — kita langsung lanjut memperagakan Mode Jam Kerja vs Darurat 24/7 di formulir yang sama pada 4.2!)*

---

## 4.2 Mesin `Jam Kerja Adil (09:00–17:00 WIB)` vs `Darurat 24/7` & Tombol `Ubah Mode Waktu`

- **🪟 Jendela yang Dipakai:** **Jendela 4 (`Aditya`)** & **Jendela 3 (`Arif Budiman` — Head Engineering)**

### 🗣️ Kalimat yang Diucapkan
> *"Batas waktu penanganan kendala dihitung secara adil. Untuk tiket tingkat Low, Medium, High, maupun tiket Critical yang sifatnya pekerjaan internal kantor, sistem otomatis memakai `Mode Jam Kerja (09:00–17:00 WIB, Senin–Jumat)` yang berhenti saat malam, akhir pekan, dan Hari Libur Kantor. Tetapi begitu kendala tingkat `Critical` berdampak pada `Layanan Langsung Pengguna` yang sedang dipakai klien, sistem otomatis menyalakan `Mode Darurat 24/7` non-stop. Kepala Divisi juga berwenang mengubah mode waktu ini disertai alasan tertulis."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Buktikan Centang Otomatis `Darurat 24/7` di `Jendela 4 — Aditya` (`/raise-blockers`):**
   - Ubah **Tingkat Keparahan \*** ke **`Critical`** → muncul kotak centang **`Darurat 24/7 (Non-Stop)`**.
   - Lepas dampak lain lalu centang **`Layanan Langsung Pengguna`** → **👀 kotak `Darurat 24/7 (Non-Stop)` otomatis tercentang sendiri!**
   - Lepas **`Layanan Langsung Pengguna`** lalu centang **`Target & Tenggat Waktu`** → **👀 kotak `Darurat 24/7` otomatis lepas kembali (Mode Jam Kerja)!**
2. **Bandingkan 2 Tiket `Critical` Kontras & Uji `Ubah Mode Waktu` di `Jendela 3 — Arif Budiman` (`Management → Antrean Blocker` `/blockers`):**
   - Pindah ke **`Jendela 3 — Arif Budiman`** (`/blockers`), tekan **`F5`**.
   - Klik tiket **`Selisih Pembulatan Pajak PPN pada Modul Rekap Tagihan Bulanan`** (`Critical` internal non-produksi) → **👀 tunjukkan** lencana **`Jam Kerja (09:00–17:00 WIB)`** *(serta lencana `Jeda Luar Jam Kantor` bila rapat dilakukan di luar jam 09:00–17:00 WIB)*.
   - Bandingkan dengan klik tiket **`Layanan Callback Pembayaran Aplikasi Produksi Klien Mengalami Timeout`** (`Critical` dampak `Layanan Langsung Pengguna`) → **👀 berlencana merah `Darurat 24/7 (Non-Stop)`**!
   - Klik kembali tiket **`Selisih Pembulatan Pajak PPN pada Modul Rekap Tagihan Bulanan`** → klik tombol **`Ubah Mode Waktu`** di kanan atas:
     - Pilih **`Darurat 24/7 (Berjalan terus-menerus tanpa jeda jam kantor)`**.
     - Ketik alasan pendek `Cepat` (< 10 huruf) → klik **`Simpan Mode Waktu`** → **👀 ditolak merah (minimal 10 karakter)!**
     - Ganti alasan dengan:
       ```text
       Ditingkatkan ke Darurat 24/7 karena penutupan buku pajak bulanan wajib dikunci malam ini
       ```
     - Klik **`Simpan Mode Waktu`** → **👀 lencana berubah merah `Darurat 24/7 (Non-Stop)` dan jam `TARGET BATAS PENANGANAN` langsung dihitung ulang otomatis!**

---

## 4.3 Buat Blocker Berantai 3 Tingkat (`A → B → C`), Tampilan `Blocker Saya`, serta `Edit` & `Hapus Tiket`

- **🪟 Jendela yang Dipakai:** **Jendela 4 (`Aditya Nugroho` — `/raise-blockers`)**

### 🗣️ Kalimat yang Diucapkan
> *"Di pekerjaan nyata, satu kendala sering tertahan oleh kendala lain lintas tim. Sekarang Aditya melaporkan Tiket A pada tampilan konfirmasi pembayaran frontend yang belum bisa menampilkan status lunas karena menunggu Tiket B di backend (milik Bambang), sementara Tiket B sendiri sedang menunggu Tiket C di server sandbox infrastruktur (milik Reza). Seluruh judul, kategori, dampak, dan arah tunggunya dibuat jelas dalam bahasa sehari-hari."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 4 — Aditya`** (`/raise-blockers`), tekan **`F5`** agar formulir bersih, lalu isi:
   - **Judul Kendala \*:**
     ```text
     Halaman Konfirmasi Pembayaran Portal Klien Gagal Menampilkan Status Lunas
     ```
   - **Kategori Kendala \*:** Pilih **`Teknis & Kode Program`** *(otomatis mengarah ke `Bambang Pratama` — Technical Lead)*
   - **Dampak Kendala \*:** Centang **`Tugas Pribadi`** dan **`Target & Tenggat Waktu`**
   - **Tingkat Keparahan \*:** Pilih **`High`** *(Mode Jam Kerja)*
   - **Deskripsi Kendala & Upaya Mandiri \*:**
     ```text
     Komponen antarmuka konfirmasi pembayaran sudah selesai dibangun, namun pengujian status lunas selalu tertahan karena endpoint validasi status pembayaran di backend belum mengembalikan tanda tangan terverifikasi.
     ```
   - **Bantuan Konkret yang Diharapkan:**
     ```text
     Pemberitahuan segera setelah endpoint validasi status pembayaran backend selesai diverifikasi di staging
     ```
2. **Tautkan 2 Keterkaitan Kendala (Panel 3 — `Keterkaitan dengan Kendala Lain`):**
   - Klik **`+ Tautkan Kendala (0)`** → buka dropdown **Jenis Keterkaitan** *(👀 tunjukkan 2 kalimat jelas: **`Menunggu kendala tersebut selesai dulu`** dan **`Sekadar berkaitan`**)*.
   - **Tautan 1:** Pilih tiket **`Endpoint Validasi Status Pembayaran Backend Portal Belum Bisa Diverifikasi`** · jenis **`Menunggu kendala tersebut selesai dulu`** · catatan `Menunggu endpoint validasi backend siap diuji` → klik **`Tambahkan`**.
   - **Tautan 2:** Pilih tiket **`Pengujian Akhir Alur Pembayaran UAT Portal Klien Tertahan`** · jenis **`Sekadar berkaitan`** → klik **`Tambahkan`**.
   - Klik **`Kirim Laporan Blocker`** → klik **`Lihat di Blocker Saya`**.
3. **Tinjau Kartu Lengkap, `Edit Tiket` (Pindah Divisi Otomatis), & `Hapus Tiket` di `Blocker Saya`:**
   - Pada kartu paling atas (`Halaman Konfirmasi Pembayaran...`), klik **`2 Keterkaitan Blocker`** → **👀 tampil rapi arah menunggu & nama `Pelapor · Penanggung Jawab`**, serta kalimat penjelas kategori & dampak tampil utuh tanpa singkatan kode kaku.
   - **Peragakan `Edit Tiket` (PIC Pindah Otomatis):** Cari kartu **`Menunggu Konfirmasi Daftar Hak Akses Menu Tagihan Portal Klien`** (PIC saat ini: `Dharma Putra` — *Head of Delivery*) → klik **`Edit Tiket`** → ubah **Divisi yang Sedang Ditunggu \*** ke **`Operations & Infrastructure`** → klik **`Simpan Perubahan`** → **👀 PIC otomatis berpindah ke `Gunawan Setiawan`!**
   - **Peragakan `Hapus Tiket` (Wajib Alasan):** Cari kartu **`Adaptor Monitor Eksternal Meja Kerja Frontend Kadang Terputus`** → klik **`Hapus Tiket`** → pilih kartu alasan **`Sudah Teratasi Mandiri`** → klik **`Konfirmasi Hapus Tiket`**.

---

## 4.4 Tolak Saling Menunggu (2 & 3 Tingkat), 3 Jenis `Jeda Tiket`, & Aktif Kembali Otomatis (*Auto-Resume*)

- **🪟 Jendela yang Dipakai:** **Jendela 5 (Incognito — `Bambang` lalu `Reza`)** & **Jendela 3 (`Arif Budiman`)**

### 🗣️ Kalimat yang Diucapkan
> *"Sekarang kita lihat dari meja PIC di Antrean Blocker. Pertama, sistem mencegah dua tiket atau rantai tiga tiket saling menunggu memutar supaya tidak pernah terjadi jalan buntu. Kedua, ada 3 jenis Jeda Tiket: menunggu pihak luar, menunggu blocker lain, dan kondisi internal — khusus kondisi internal wajib mengisi alasan minimal 20 karakter, langkah sementara, batas estimasi, dan otomatis melapor ke atasan langsung PIC. Ketiga, begitu akar masalah di hulu diselesaikan tim Infrastruktur, tiket di bawahnya otomatis aktif kembali tanpa perlu diklik manual, lengkap dengan batas waktu yang digeser maju secara adil."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Login sebagai `Bambang Pratama` di `Jendela 5 (Incognito)` (`lead.tech@dutamedia.com` / `Password123!`) → buka `Management → Antrean Blocker` (`/blockers`):**
   - Klik tiket **`Halaman Konfirmasi Pembayaran Portal Klien Gagal Menampilkan Status Lunas`** (Tiket A) → klik **`Terima & Tangani`**.
   - **Peragakan `Jeda Tiket` (`Kondisi Internal` + Lapor Otomatis ke Atasan):**
     - Klik tombol **`Jeda Tiket`** di kanan atas → **👀 tunjukkan 3 kartu sejajar** (`Menunggu Pihak Eksternal`, `Menunggu Blocker Lain`, `Kondisi Internal`).
     - Pilih **`Kondisi Internal`** → coba ketik alasan pendek `Tunggu sebentar` → klik **`Jeda Tiket & Bekukan SLA`** → **👀 ditolak merah (minimal 20 karakter)!**
     - Isi lengkap:
       - **Alasan Penundaan \*:**
         ```text
         Menunggu jadwal penyegaran basis data staging selesai pada pergantian sesi pengujian siang ini
         ```
       - **Langkah Sementara Selama Menunggu \*:**
         ```text
         Pengujian tampilan konfirmasi lunas sementara menggunakan contoh respons JSON statis di browser
         ```
       - **Perkiraan Tanggal & Jam Dilanjutkan \*:** Pilih hari ini (+2 jam ke depan) atau besok pagi pukul `10:00`.
     - Klik **`Jeda Tiket & Bekukan SLA`**.
     - Pindah sekilas ke **`Jendela 3 — Arif Budiman`** (`Workspace → Notifikasi` `/notifications`), tekan **`F5`** → **👀 tunjukkan notifikasi `Jeda Tiket Kendala` langsung masuk ke Kepala Divisi** menyebut judul kendala asli, `Dijeda Oleh: Bambang Pratama`, `Pelapor: Aditya Nugroho`, dan langkah sementaranya!
   - **Uji Tolak Saling Menunggu 2 Tingkat (`B → A`):**
     - Kembali ke **`Jendela 5 — Bambang`** (`/blockers`), klik tiket **`Endpoint Validasi Status Pembayaran Backend Portal Belum Bisa Diverifikasi`** (Tiket B — pastikan judul di kanan atas sudah berpindah ke Tiket B!).
     - Di panel bawah **Keterkaitan & Dependensi Kendala**, klik **`+ Tambah Keterkaitan`** → biarkan di **`Menunggu kendala tersebut selesai dulu`** → pilih **`Halaman Konfirmasi Pembayaran Portal Klien Gagal Menampilkan Status Lunas`** → klik **`Simpan Keterkaitan`** → **👀 ditolak merah (saling menunggu 2 tingkat)!** Klik **`Batal`**, lalu klik **`Keluar Sesi`** di **Jendela 5**.
2. **Uji Tolak Saling Menunggu 3 Tingkat (`C → A → B → C`) & Selesaikan Akar Masalah oleh `Reza Mahendra` (`Jendela 5`):**
   - Di **`Jendela 5`**, login sebagai **`network.infra@dutamedia.com`** (`Reza Mahendra` / `Password123!`) → buka **`Management → Antrean Blocker`** (`/blockers`).
   - Klik tiket **`Server Sandbox Pembayaran Staging Gagal Terhubung ke Callback Gateway`** (Tiket C — berstatus *Dijeda Sementara* menunggu tim teknis Midtrans).
   - Klik **`+ Tambah Keterkaitan`** → biarkan di **`Menunggu kendala tersebut selesai dulu`** → pilih **`Halaman Konfirmasi Pembayaran Portal Klien Gagal Menampilkan Status Lunas`** → klik **`Simpan Keterkaitan`** → **👀 ditolak merah (mendeteksi rantai memutar 3 tingkat)!** Klik **`Batal`**.
   - **Perhatikan jam `TARGET BATAS PENANGANAN`**, lalu klik tombol hijau **`Lanjutkan Penanganan`** → **👀 jam target batas penanganan otomatis bergeser maju secara adil sesuai durasi jeda!**
   - Klik **`Terima & Tangani`** → klik **`Selesaikan`**, isi catatan resolusi:
     ```text
     Tim teknis Midtrans telah mengaktifkan izin IP publik baru server staging Dutamedia dan uji jalur callback kini merespons HTTP 200 OK stabil.
     ```
     Klik **`Kirim Solusi`**, lalu klik **`Keluar Sesi`** di **Jendela 5**.
3. **Buktikan Aktif Kembali Otomatis (*Auto-Resume*) pada Tiket B (`Jendela 3 — Arif` atau `Jendela 5 — Bambang`):**
   - Buka **`Jendela 3 — Arif Budiman`** → **`Management → Antrean Blocker`** (`/blockers`), tekan **`F5`**, lalu klik tiket **`Endpoint Validasi Status Pembayaran Backend Portal Belum Bisa Diverifikasi`** (Tiket B).
   - **👀 Tunjukkan Puncak Demo:** Tanpa diklik manual oleh Bambang, status Tiket B **otomatis berubah dari `Dijeda Sementara` menjadi `Sedang Ditangani`**, batas waktunya bergeser adil, dan di Riwayat Penanganan tercatat hijau **`Dilanjutkan Otomatis (Prasyarat Selesai)`** menyebut judul *Server Sandbox Pembayaran Staging...*!

---

## 4.5 Kolaborasi `Beri Bantuan`, Respons Pelapor (`Tutup Tiket` / `Membantu Sebagian` / `Kembalikan`), & `Lanjut dengan Mitigasi`

- **🪟 Jendela yang Dipakai:** **Jendela 4 (`Aditya`)** & **Jendela 3 (`Arif Budiman`)**

### 🗣️ Kalimat yang Diucapkan
> *"Siapa pun rekan atau atasan yang punya solusi bisa membantu lewat tombol `Beri Bantuan`, dan PIC tidak pernah bisa menutup tiket secara sepihak — pelapor sendirilah yang memutuskan apakah bantuan itu baru `Membantu Sebagian`, perlu `Kembalikan Tiket`, atau sudah beres lewat `Tutup Tiket`. Sedangkan jika kendala menunggu keputusan bisnis yang wajar ditunda tetapi ada jalan keluar sementaranya, tersedia `Lanjut dengan Mitigasi`."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Respons `Beri Bantuan` di `Jendela 4 — Aditya` (`Lapor Blocker → tab Blocker Saya`):**
   - Tekan **`F5`**, lalu cari kartu **`Penggunaan Memori Tinggi Saat Pratinjau Ekspor Excel Lebih dari 10 Ribu Baris`** (sudah ada kontribusi bantuan dari `Bambang Pratama`).
   - **👀 Tunjukkan 3 tombol jelas di bawah bantuan:** **`Tutup Tiket`**, **`Terima Bantuan (Membantu Sebagian)`**, dan **`Kembalikan Tiket`**.
   - Klik **`Tutup Tiket`** → klik **`Ya, Tutup Tiket Permanen`** → status resmi **`Selesai Ditutup`**.
2. **Peragakan `Lanjut dengan Mitigasi` di `Jendela 3 — Arif Budiman` (`/blockers`):**
   - Klik tiket **`Persetujuan Penyeragaman Format Kop PDF Faktur Versi Baru`** → klik tombol **`Lanjut dengan Mitigasi`**:
     - **Alasan Lanjut dengan Mitigasi \*:**
       ```text
       Keputusan desain kop surat grup versi baru baru diketok direksi pekan depan, sedangkan fungsi ekspor faktur harus rilis pekan ini
       ```
     - **Rencana Mitigasi / Solusi Sementara \*:**
       ```text
       Rilis pekan ini tetap memakai template kop resmi PT Dutamedia Mandiri Pratama yang berlaku saat ini dan pembaruan kop dipisahkan ke rilis minor berikutnya
       ```
   - Klik **`Simpan & Lanjut dengan Mitigasi`** → **👀 catatan mitigasi tampil rapi satu kali di kartu ringkasan dan linimasa tiket**.

---

# SESI 5 — LAYAR PANTAUAN & KEPUTUSAN ATASAN, HRGA, DAN DIREKTUR

---

## 5.1 `Pulse Dashboard`: 4 Peringatan Otomatis (`Indikasi Risiko Disembunyikan`), Foto *Before–After*, & Isolasi Divisi

- **🪟 Jendela yang Dipakai:** **Jendela 1 (`Hendra Wijaya` — Direktur)** & **Jendela 3 (`Arif Budiman` — Head Engineering)**

### 🗣️ Kalimat yang Diucapkan
> *"Sekarang kita lihat apa yang dipantau pimpinan setiap hari di `Pulse Dashboard`. Layar ini bisa disaring Hari Ini, Pekan Ini, atau 1 Bulan, dan langsung menyalakan 4 peringatan otomatis — termasuk `Indikasi Risiko Disembunyikan` bila ada tugas yang 2 hari berturut-turut dilaporkan Hijau lancar tanpa Blocker lalu mendadak gagal Merah di hari H. Atasan juga bisa membuka foto bukti Sebelum–Sesudah tiap anggota, melihat siapa yang belum mengisi laporan dengan mengecualikan yang sedang cuti resmi serta Direktur/Admin, dan datanya terkunci ketat per divisi untuk masing-masing Kepala Divisi."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 1 — Hendra (Direktur)`**, buka **`Management → Pulse Dashboard`** (`/dashboard`), tekan **`F5`**.
2. **Uji Filter Periode & 4 Peringatan Otomatis:**
   - Ganti dropdown periode **`Hari Ini`** → **`Pekan Ini (7 Hari)`** → **`1 Bulan Terakhir (30 Hari)`** → kembali ke **`Hari Ini`** *(0 error & 0 `NaN%`)*.
   - **👀 Tunjukkan 4 Peringatan di Panel Atas:**
     1. **`Indikasi Risiko Disembunyikan`** pada **`Siti Rahma`** (*"Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE"* — 2 hari `GREEN` tanpa Blocker, hari ini mendadak `Belum Selesai / RED`).
     2. **`Carry-Over Berulang Tanpa Blocker`** pada **`Siti Rahma`**.
     3. **`Blocker Kritis / Melewati Batas Waktu`**.
     4. **`Anggota Belum Lengkap Mengisi Laporan`** (*Bayu Santoso, Eko Prasetyo, Intan Permata*).
3. **Cek 3 Tab Pantauan & `Riwayat Bantuan Tim`:**
   - **Tab `Output Tim Lengkap`:** Klik **`Detail Output`** pada baris **`Siti Rahma`** → **klik foto thumbnail `Before` (`HTTP 500`) dan `After` (`HTTP 200 OK`)** untuk memperbesar! Buka juga **`Detail Output`** pada baris **`Aditya Nugroho`** → foto tabel tagihan yang baru diunggah live di Sesi 3 tadi langsung tampil!
   - **Tab `Belum Submit`:** **👀 Tunjukkan** `Hendra Wijaya` (CEO), `Sistem Administrator`, dan **`Gilang Ramadhan` (sedang Cuti Tahunan hari ini)** **TIDAK masuk** daftar mangkir!
   - **Tab `Carry-Over`:** **👀 Bandingkan** baris **`Nadia Kusuma`** (berpil hijau **`Tertahan Blocker Aktif`**) vs **`Siti Rahma`** (berpil merah **`Tanpa Blocker Sah`**).
   - **Panel `Riwayat Bantuan Tim`:** Hanya berisi bantuan kolaborasi nyata (**0% bocoran log teknis** seperti perubahan mode waktu atau jeda tiket!).
4. **Buktikan Isolasi Ketat Kepala Divisi di `Jendela 3 — Arif Budiman` (`/dashboard`):**
   - Pindah ke **`Jendela 3 — Arif`**, tekan **`F5`** → **👀 tunjukkan** cakupan terkunci di **`Divisi Saya` (`Engineering`)**: nama dari divisi lain (*Bayu, Nadia, Intan, Eko*) sama sekali tidak muncul!

---

## 5.2 `Penuaan & Eskalasi` (`Dijeda Sementara`, `Estimasi Jeda Lewat`, Eskalasi Otomatis) & `Radar Risiko Proyek`

- **🪟 Jendela yang Dipakai:** **Jendela 3 (`Arif Budiman`)** & **Jendela 1 (`Hendra Wijaya`)**

### 🗣️ Kalimat yang Diucapkan
> *"Di menu `Penuaan & Eskalasi`, tiket yang sedang dijeda sah dipisahkan di kartu `Dijeda Sementara` agar tidak salah dianggap terlambat. Namun bila jeda internal melewati waktu janji lanjutnya, sistem langsung menyalakan tanda merah `Estimasi Jeda Lewat` supaya tidak ada tiket yang sengaja diparkir. Selain itu, mesin latar belakang setiap 5 menit otomatis menaikkan level eskalasi tiket yang macet dan mengirim notifikasi ke Kepala Divisi hingga Direktur."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 3 — Arif Budiman`**, buka **`Management → Penuaan & Eskalasi`** (`/blockers/aging`), tekan **`F5`**.
2. **👀 Tunjukkan 3 Hal Penting di Tabel:**
   - Kartu KPI **`Dijeda Sementara`** & baris **`Penyesuaian Indeks Tabel Riwayat Transaksi Staging Melambat`** yang bertanda merah **`Estimasi Jeda Lewat`**.
   - Baris **`Sinkronisasi Replika Database Staging Tertinggal Empat Jam`** (`Jam Kerja` · **`Eskalasi Lv. 1`**).
   - Baris **`Layanan Callback Pembayaran Aplikasi Produksi Klien Mengalami Timeout`** (`Darurat 24/7` · naik otomatis ke **`Eskalasi Lv. 2`** dan mengirim notifikasi eskalasi ke `Notifikasi` Arif & Direktur Hendra!).
3. Buka **`Management → Radar Risiko Proyek`** (`/projects/risk`) di **`Jendela 3 — Arif`** → klik **`Rincian`** pada proyek **`PRJ-PORTAL`** atau **`PRJ-CORE`** untuk melihat indikator kesehatan proyek dan daftar blocker aktifnya.

---

## 5.3 `Antrean Kepatuhan` HRGA, `Catatan Coaching` Atasan, & Keamanan Privasi `Notifikasi`

- **🪟 Jendela yang Dipakai:** **Jendela 2 (`Dewi` — HRGA)**, **Jendela 3 (`Arif` — Head Eng)**, & **Jendela 4 (`Aditya`)**

### 🗣️ Kalimat yang Diucapkan
> *"Untuk pembinaan manusia, kewenangannya dipisah jelas: HRGA menindaklanjuti pola keterlambatan berulang di `Antrean Kepatuhan`, sedangkan atasan langsung mencatat pembinaan atau apresiasi 1-on-1 di `Catatan Coaching`. Catatan yang berstatus `Rahasia Manajemen` dijamin 100% tidak pernah bocor ke layar maupun notifikasi karyawan."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. **Tindak Lanjut Kepatuhan di `Jendela 2 — Dewi (HRGA)` (`Administration → Antrean Kepatuhan` `/compliance`):**
   - Pada baris **`Siti Rahma`** (`Pola Terlambat 3x`), klik **`Tindak Lanjut`**, isi catatan:
     ```text
     Telah dilakukan pengingat bersama Head of Engineering dan disepakati pengisian komitmen sebelum rapat harian pukul 08.45 WIB
     ```
     Klik **`Simpan Tindak Lanjut`**. *(Boleh juga klik **`Ubah Catatan`** pada baris `Nadia Kusuma` untuk menunjukkan pembaruan riwayat).*
2. **Catatan Coaching di `Jendela 3 — Arif Budiman` (`Management → Catatan Coaching` `/coaching`):**
   - Klik kartu **`Aditya Nugroho`** *(👀 tunjuk di kanan sudah ada contoh `Dibagikan ke Karyawan` dan `Rahasia Manajemen`)*.
   - Di form kiri, pilih **`Aditya Nugroho`**, jenis **`Bimbingan`**, visibilitas **`Dibagikan ke Karyawan`**, klik template cepat **`Bimbingan 1-on-1`**, lalu klik **`Simpan Catatan Pembinaan`**.
3. **Buktikan Privasi di `Jendela 4 — Aditya` (`Workspace → Notifikasi` `/notifications`):**
   - Tekan **`F5`** → **👀 tunjukkan:** (1) hanya catatan **`Dibagikan ke Karyawan`** yang masuk (catatan **`Rahasia Manajemen`** tidak pernah muncul!), dan (2) pada notifikasi **`Perubahan Kebijakan Operasional`**, tombol menuju `/admin/policies` otomatis disembunyikan bagi staf biasa agar tidak salah masuk halaman terlarang.

---

## 5.4 `Laporan Eksekutif` 4 Tab Lengkap + Unduh CSV/PDF & Pemulihan Pengaturan Standar

- **🪟 Jendela yang Dipakai:** **Jendela 1 (`Hendra Wijaya` — Direktur)**, **Jendela 3 (`Arif`)**, & **Jendela 2 (`Dewi`)**

### 🗣️ Kalimat yang Diucapkan
> *"Terakhir di sisi aplikasi aktif, menu `Laporan Eksekutif` merangkum seluruh data menjadi 4 tab keputusan manajemen yang semuanya bisa diunduh ke CSV atau dicetak PDF: Kepatuhan per Divisi, Bantuan Lintas Tim, Analisis Kategori Kendala Berulang, dan Peta Beban Kerja Tim untuk melihat divisi mana yang sedang Tinggi/Padat, Normal/Seimbang, atau Rendah/Longgar."*

### 🖱️ Langkah Klik & Teks Salin-Tempel
1. Di **`Jendela 1 — Hendra (Direktur)`**, buka **`Management → Laporan Eksekutif`** (`/reports`), tekan **`F5`**:
   - **Tab 1 (`Kepatuhan & Kendala Unit Kerja`):** Uji periode `Hari Ini` / `Pekan Ini` / `Bulan Ini`, uji filter `Kontrak` *(pesan kosong rapi)* lalu kembali ke `Semua`, klik **`Unduh Laporan (CSV)`** & tunjuk tombol **`Cetak / PDF`**.
   - **Tab 2 (`Bantuan Lintas Tim`):** Pilih **`Bulan Ini`** → **👀 tunjukkan** Matriks Bantuan Antar Divisi (*Ops & Infra → Engineering*, *Ops & Infra → Commercial*, *Engineering → Delivery*), Rekap Penolong, dan Log Rinci yang **100% bersih dari catatan teknis sistem** → klik **`Unduh Laporan (CSV)`**.
   - **Tab 3 (`Kategori & Eskalasi`):** Pilih **`Bulan Ini`** → **👀 tunjukkan** daftar kasus siap eskalasi di atas, penanda kuning **`Pola Berulang`** pada tabel bawah, serta uji saring 1 kategori **`Server & Rilis Sistem`** → klik **`Unduh Laporan (CSV)`**.
   - **Tab 4 (`Beban Kerja Tim`):** Pilih **`Pekan Ini`** → **👀 tunjukkan 3 tingkat beban kerja tampil jelas berdampingan:**
     - **`Engineering`** → **`Tinggi / Padat`** *(klik barisnya untuk membuka rincian beban per anggota!)*
     - **`Delivery`** → **`Normal / Seimbang`**
     - **`Finance`** → **`Rendah / Longgar`**
     - Uji juga periode **`Hari Ini`** pada `Operations & Infrastructure` *(menampilkan `Gilang Ramadhan = Cuti / Dispensasi`)* dan filter **`Intern (Magang)`** → klik **`Unduh Laporan (CSV)`**.
2. **Buktikan Isolasi 4 Tab Laporan pada Kepala Divisi (`Jendela 3 — Arif` `/reports`):**
   - Buka **`Management → Laporan Eksekutif`** di **`Jendela 3 — Arif`** → **👀 tunjukkan** muncul lencana terkunci **`Divisi: Engineering`** dan seluruh data internal divisi lain (seperti tiket `Commercial` milik Bayu atau beban kerja `Finance`) tidak pernah tampil.
3. **Pemulihan Cepat Standar Kantor (1 Menit Penutup Demo Live):**
   - Di **`Jendela 2 — Dewi`** (`/admin/blocker-taxonomy`): kembalikan **`2. Kantor & Perangkat`** klik **`↓ Turun`**, lalu nonaktifkan kategori/dampak contoh yang tadi ditambahkan live *(membuktikan penonaktifan aman tanpa merusak tiket lama)*.
   - Di **`Jendela 1 — Hendra`** (`/admin/policies`): klik **`+ Buat Versi Kebijakan Baru`** → kembalikan jam batas Pagi ke **`09:00` / `09:30`** dan Sore ke **`17:00` / `21:00`**, alasan `Mengembalikan jam batas laporan ke jadwal standar kantor pasca peragaan` → klik **`Simpan & Terapkan Versi Baru`**.

---

# SESI 6 — TRANSISI KE PRESENTASI SISTEM POIN v1.5 & SERAH TERIMA PROYEK

### 🗣️ Kalimat Transisi Setelah Demo Aplikasi Selesai
> *"Bapak/Ibu dan rekan penanggung jawab baru, itulah seluruh fitur WorkPulse yang **sudah 100% selesai, teruji, dan berjalan live hari ini** — mulai dari tata kelola akun dan organisasi, siklus komitmen harian berbukti Before–After, penanganan Blocker lintas divisi dengan jam kerja adil dan rantai prasyarat otomatis, sampai 4 laporan beban kerja manajemen."*
>
> *"Nah, seluruh data nyata dari fitur-fitur yang barusan Bapak/Ibu lihat inilah yang menjadi sumber perhitungan otomatis untuk **Sistem Poin Performa**. Sekarang kita masuk ke penjelasan rancangan metode dan aturan **Sistem Poin Performa v1.5**, disusul rincian **3 pekerjaan lanjutan yang siap diserahterimakan**."*

### Langkah Pelaksanaan Sesi 6
1. **Bagian 6A — Presentasi Sistem Poin Performa v1.5 (Tahap 1 s.d. Tahap 9):**
   - Tampilkan di layar: **[Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.pdf](../Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.pdf)** *(Halaman 1–10 untuk pembahasan aturan & Lembar Persetujuan 11 Poin bersama Pimpinan; Halaman 11 Lampiran Teknis khusus untuk Penanggung Jawab Baru / Pengembang)*.
   - Bacakan panduan ucap per tahap dari: **[Panduan-Presentasi-Sistem-Poin-WorkPulse.md](../Dokumen-Sistem-Poin/Panduan-Presentasi-Sistem-Poin-WorkPulse.md)**.
2. **Bagian 6B — Serah Terima Resmi Proyek (*Take Over*):**
   - Tampilkan di layar dan serahkan file: **[Dokumen-Serah-Terima-Proyek-WorkPulse.pdf](./Dokumen-Serah-Terima-Proyek-WorkPulse.pdf)** *(versi Markdown lengkap juga tersedia di [Dokumen-Serah-Terima-Proyek-WorkPulse.md](./Dokumen-Serah-Terima-Proyek-WorkPulse.md))*.
   - Bahas 3 pekerjaan tersisa secara berurutan:
     1. **Notifikasi Status Kritis ke Atasan via Telegram Bot (+ slot Email SMTP)** *(Gelombang 4)*,
     2. **Pemasukan Data Asli Perusahaan, Divisi, Struktur Organisasi, & Karyawan Dutamedia + Skenario Nyata** *(Gelombang 5)*,
     3. **Pembangunan Kode Sistem Poin Performa** setelah **Lembar Persetujuan 11 Poin** pada Halaman 10 PDF Sistem Poin v1.5 ditandatangani pimpinan *(Gelombang 6)*.

---

## LAMPIRAN A — PERTOLONGAN CEPAT BILA SALAH KLIK SAAT DEMO

| Kejadian di Layar | Cara Mengatasi dalam 10 Detik |
|---|---|
| Lupa menyalin **Token Aktivasi** `Budi Santoso` di Sesi 2.1 | Di `Jendela 2 (Dewi — /admin/users)` baris Budi, klik **`Kirim Ulang`** → **`Terbitkan Tautan Baru`** → **`Salin Token Aktivasi`**. |
| Lupa menghapus **Pengecualian Permanen** `Intan Permata` di Sesi 2.3 | Di `Jendela 2 (Dewi — /exemptions)`, klik **`Hapus`** pada baris Intan → **`Ya, Hapus Dispensasi`** (menu harian Intan langsung pulih). |
| Lupa mencabut **Reviewer Sementara** `Rian Kurniawan` di Sesi 2.2 | Di `Jendela 2 (Dewi — /admin/temporary-reviewers)`, klik **`Cabut`** pada baris Rian → **`Cabut Wewenang Sekarang`**. |
| Saat uji tolak saling menunggu di Sesi 4.4, dropdown tiket tidak menampilkan Tiket A | Pastikan di panel kanan atas kamu sudah mengklik dan membuka **Tiket B (`Endpoint Validasi Status Pembayaran...`)** atau **Tiket C (`Server Sandbox...`)**, bukan masih berada di dalam Tiket A sendiri. |
| Ingin latihan penuh malam ini atau menyinkronkan tanggal data ke pagi hari rapat | Jalankan 1 perintah ini di terminal folder `backend`: `npm run seed:takeover` *(wajib dijalankan 1x pada pagi hari tanggal rapat sebelum login, tidak perlu dijalankan saat rapat berlangsung)*. |

---

## LAMPIRAN B — RINGKASAN JAWABAN CEPAT PERTANYAAN PESERTA BARU

- **Mengapa persetujuan cuti tidak dibuat berjenjang di dalam WorkPulse?**  
  Supaya karyawan, atasan, dan HRGA tidak menginput dua kali dengan prosedur izin/cuti HR kantor yang sudah berjalan. Begitu cuti sudah disetujui di kantor, HRGA cukup mencatatnya satu pintu di WorkPulse dan sistem otomatis membebaskan laporan harian serta mengalihkan kendala secara vertikal ke atasan.
- **Mengapa komitmen pagi `RED` wajib menautkan tiket Blocker, sedangkan `YELLOW` tidak wajib?**  
  `RED` berarti pekerjaan hari ini sudah benar-benar terhambat sehingga wajib punya tiket Blocker ber-PIC dan bertarget waktu agar segera ditangani. Sedangkan `YELLOW` adalah sinyal waspada dini — jika setiap sinyal waspada dipaksa buka tiket, antrean atasan akan penuh dan karyawan justru enggan jujur memilih `YELLOW`.
- **Bagaimana jika karyawan menyalahgunakan `Jeda Kondisi Internal` agar batas waktunya berhenti terus?**  
  Dijaga 4 aturan pengaman sekaligus: wajib isi alasan minimal 20 karakter, wajib isi `Langkah Sementara Selama Menunggu`, dibatasi maksimal 14 hari, **otomatis mengirim notifikasi langsung ke atasan PIC**, dan begitu melewati jam perkiraan lanjut langsung muncul tanda merah **`Estimasi Jeda Lewat`** di layar `Penuaan & Eskalasi` atasan.
- **Mengapa Direktur (`CEO`) dan `System Admin` tidak punya menu `My Today` di sidebar kiri?**  
  Karena Direktur dan System Admin bukan peserta wajib lapor komitmen harian — dipisahkan agar angka kepatuhan laporan 100% murni mencerminkan tim operasional, sementara notifikasi untuk Direktur tetap masuk melalui ikon lonceng di pojok kanan atas.
