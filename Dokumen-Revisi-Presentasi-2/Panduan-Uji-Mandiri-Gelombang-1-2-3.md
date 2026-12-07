# Panduan Uji Coba Lengkap — Dutamedia WorkPulse (Gelombang 1, 2, & 3)

> **Siapa yang bisa memakai panduan ini?** Siapa saja — tidak perlu latar belakang IT. Cukup ikuti urutan langkah dari atas ke bawah, klik tombol sesuai nama yang tertulis, lalu beri tanda **LULUS** atau **PERLU PERBAIKAN** pada setiap poin.  
> **Alamat Aplikasi:** `https://dutamedia-workpulse.vercel.app`  
> **Perkiraan Durasi Uji Penuh:** ± 30–45 menit (16 Skenario Uji, `UJI-01` s.d. `UJI-16`).

---

## CARA MENGGUNAKAN PANDUAN INI

1. **Kerjakan berurutan** dari **Persiapan → UJI-01 → UJI-16** karena data hasil klik di langkah awal akan dipakai ulang di langkah berikutnya.
2. **Setiap skenario memiliki 4 bagian tetap:**
   - **🎯 Apa yang Diuji:** penjelasan singkat tujuan pengetesan.
   - **📋 Langkah-Langkah:** instruksi klik satu per satu sesuai teks tombol asli di layar, lengkap dengan teks siap salin–tempel (*copy–paste*).
   - **✅ Nyatakan LULUS jika:** syarat konkret yang wajib terlihat di layar.
   - **❌ Nyatakan PERLU PERBAIKAN jika:** tanda-tanda ada bug/kesalahan. Bila terjadi, **ambil screenshot** dan tulis catatannya di **Lembar Rekap Hasil Uji** paling bawah.
3. **Catatan loading pertama:** Saat pertama kali login, server kadang butuh 30–50 detik untuk bangun. Tunggu saja sampai masuk — setelah itu semua halaman akan cepat.

---

## PERSIAPAN AWAL (WAJIB SEBELUM MULAI)

### 1. Buka 5 Jendela Browser & Login Sekaligus (Supaya Tidak Bolak-Balik Keluar-Masuk)
Buka **`https://dutamedia-workpulse.vercel.app/login`** di **5 profil Chrome / jendela terpisah** (atau 4 Chrome Profile + 1 jendela Incognito/Tamu).  
**Kata sandi semua akun sama persis:** `Password123!`

| Jendela | Nama & Jabatan | Email Login | Dipakai di Skenario |
|---|---|---|---|
| **Jendela 1** | **Hendra Wijaya** *(Direktur)* | `direktur@dutamedia.com` | UJI-00, 02, 05, 06, 08, 09, 10, 12, 16 |
| **Jendela 2** | **Aditya Nugroho** *(Frontend Developer)* | `dev.frontend@dutamedia.com` | UJI-02, 03, 04, 13 |
| **Jendela 3** | **Dewi Lestari** *(HRGA)* | `hrga@dutamedia.com` | UJI-01, 02 |
| **Jendela 4** | **Bambang Pratama** *(Technical Lead / PIC)* | `lead.tech@dutamedia.com` | UJI-04 |
| **Jendela 5 (Incognito)** | Awal: **Reza Mahendra** *(Infra)* → nanti di akhir UJI-04 keluar 1x lalu masuk sebagai **Arif Budiman** *(Head of Engineering)* | Awal: `network.infra@dutamedia.com` → lalu `head.eng@dutamedia.com` | UJI-04 (Reza), lalu UJI-07, 11, 14, 15, 16 (Arif) |

### 2. Siapkan 2 File Gambar Bukti (Sudah Tersedia di Komputer)
Buka folder `Demo-Revisi-Stakeholder\assets\` dan pastikan Anda tahu letak 2 gambar ini (akan diunggah di **UJI-03**):
- `bukti-before-error-checkout.png` *(contoh bukti kondisi sebelum)*
- `bukti-after-checkout-berhasil.png` *(contoh bukti kondisi sesudah)*

---

## UJI-00 — Penyesuaian Sementara Batas Jam Pagi *(KHUSUS JIKA SEKARANG LEWAT PUKUL 09:30 WIB)*

> **Lewati bagian ini** jika Anda sedang menguji **sebelum pukul 09:30 WIB**, lalu langsung lompat ke **UJI-01**.  
> Jika sekarang sudah lewat 09:30 WIB, formulir komitmen pagi otomatis terkunci. Longgarkan sementara supaya **UJI-03** bisa dijalankan.

🪟 **Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 Menu kiri: **Administration → Kebijakan & Cut-off**

1. Di pojok kanan atas halaman, klik tombol **`+ Buat Versi Kebijakan Baru`**.
2. Pada popup yang muncul, isi kolom berikut satu per satu:
   - **Kategori Kebijakan *:** pilih **`Jam Kerja & Batas Pengiriman (Cut-Off)`**.
   - **Batas Tepat Waktu Pagi *:** ubah menjadi **`16:00`**.
   - **Batas Kunci Pengisian Pagi (Cut-Off) *:** ubah menjadi **`16:30`**.
   - **Batas Tepat Waktu Sore (EOD) *:** pastikan **`17:00`**.
   - **Batas Kunci Pengisian Sore (Cut-Off) *:** pastikan **`21:00`**.
   - **Tanggal Mulai Berlaku *:** biarkan tanggal hari ini. **Tanggal Berakhir:** kosongkan.
   - **Alasan Perubahan Kebijakan *:** salin–tempel teks berikut:
```text
Penyesuaian sementara batas waktu pagi untuk pelaksanaan uji coba lengkap Gelombang 1 sampai 3
```
3. Klik tombol **`Simpan & Terapkan Versi Baru`** di kanan bawah popup.
4. **✅ Cek:** Muncul notifikasi hijau sukses dan jam batas pagi berubah menjadi `16:00 / 16:30`.

---

# BAGIAN A — UJI GELOMBANG 1 (Kategori 2 Tingkat, Sorotan Tugas Berlanjut, & Bahasa Keterkaitan)

---

## UJI-01 — Tambah Kategori & Dampak Baru Tanpa Kolom "Kode Sistem" + Kelompok Baru

🎯 **Apa yang Diuji:** Memastikan HRGA dapat menambah kategori kendala, kelompok baru, dan dampak baru **tanpa harus mengetik "Kode Sistem"**, sistem membuatkan kode otomatis tanpa bentrok, dan kelompok `5. Lainnya` selalu terkunci di paling bawah.

🪟 **Jendela 3 (Dewi Lestari — `hrga@dutamedia.com`)**  
📍 Menu kiri: **Administration → Kategori & Dampak Blocker**

### 📋 Langkah-Langkah
1. Perhatikan daftar kategori yang tampil. Lihat bahwa seluruh kategori dikelompokkan dalam 5 blok berurutan (`Kelompok #1` sampai `Kelompok #5`).
2. Perhatikan bagian kanan atas setiap blok kelompok:
   - Kelompok #1 sampai #4 memiliki tombol **`↑ Naik`** dan **`↓ Turun`**.
   - Kelompok paling bawah (**`5. Lainnya`**) **tidak** memiliki tombol Naik/Turun, melainkan tulisan **`Posisi akhir baku`**.
3. **Tes 1 — Tambah Kategori di Kelompok yang Sudah Ada:**
   - Di kanan atas halaman, klik tombol **`+ Tambah Kategori`**.
   - Periksa seluruh kolom di dalam popup: **pastikan kolom input "Kode Sistem" sudah tidak ada**.
   - Isi formulir dengan data berikut:
     - **Nama Kategori *:**
```text
Audit Akses & Keamanan Data
```
     - **Kelompok Kategori *:** pilih **`4. Pihak Luar, Uang & Hukum`**.
     - **Contoh Nyata Lintas Divisi *:**
```text
Permintaan audit izin akses folder sensitif atau penghapusan data pribadi klien
```
     - **Divisi Tujuan Cadangan (Opsional):** pilih **`HRGA & Legal`**.
     - **Urutan di Dalam Kelompok:** biarkan angka yang sudah terisi otomatis.
   - Klik tombol **`Tambah Kategori`**.
4. **Tes 2 — Tambah Kategori Kedua dengan Nama Mirip & Buat Kelompok Baru:**
   - Klik lagi tombol **`+ Tambah Kategori`**.
   - Isi formulir:
     - **Nama Kategori *:**
```text
Audit Akses & Keamanan Data Uji
```
     - **Kelompok Kategori *:** pilih **`+ Buat Kelompok Baru...`** (pilihan paling bawah di dropdown).
     - Pada kotak teks baru yang muncul di bawahnya, ketik:
```text
6. Operasional Lapangan Uji
```
     - **Contoh Nyata Lintas Divisi *:**
```text
Kendala pengiriman perangkat demo ke lokasi klien atau izin akses gedung proyek lapangan
```
     - **Divisi Tujuan Cadangan (Opsional):** biarkan default.
   - Klik tombol **`Tambah Kategori`**.
5. **Tes 3 — Tambah Dampak Baru Tanpa "Kode Sistem":**
   - Klik tab **`Dampak Kendala`** (di sebelah kanan tab `Kategori Kendala`).
   - Klik tombol **`+ Tambah Dampak`**.
   - Periksa isi popup: **pastikan kolom input "Kode Sistem" sudah tidak ada**.
   - Isi formulir:
     - **Nama Jenis Dampak *:**
```text
Reputasi & Publikasi Media Uji
```
     - **Artinya Apa? (Bahasa Sehari-hari) *:**
```text
Berisiko memengaruhi citra publik atau kepercayaan calon klien terhadap perusahaan.
```
     - **Contoh Nyata Sehari-hari *:**
```text
Website publik mengalami gangguan saat acara peluncuran produk resmi sedang berlangsung.
```
   - Klik tombol **`Tambah Dampak`**.

### ✅ Nyatakan LULUS jika:
- Di popup Tambah Kategori dan Tambah Dampak, kolom input `"Kode Sistem"` **sudah hilang**.
- Kedua kategori baru tersimpan tanpa error bentrok dan masing-masing mendapat kode otomatis (tampil di kotak kecil di samping nama kategori).
- Kelompok baru **`6. Operasional Lapangan Uji`** muncul **DI ATAS** `5. Lainnya` (bukan di bawahnya). `5. Lainnya` tetap paling bawah dengan keterangan **`Posisi akhir baku`**.
- Dampak **`Reputasi & Publikasi Media Uji`** berhasil tersimpan dan muncul di daftar tab Dampak Kendala.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Kolom `"Kode Sistem"` masih muncul, muncul pesan error saat menyimpan nama mirip, atau kelompok baru muncul di bawah `5. Lainnya`.

---

## UJI-02 — Ubah Urutan 2 Tingkat (`Kelompok` & `Kategori`) dan Cek Pengaruhnya di Halaman Lain

🎯 **Apa yang Diuji:** Memastikan saat HRGA menggeser urutan kelompok atau urutan kategori di dalam kelompok, perubahannya langsung terlihat persis sama di halaman **Lapor Blocker** (karyawan) dan **Laporan Eksekutif** (pimpinan).

🪟 **Mulai dari Jendela 3 (Dewi Lestari — `hrga@dutamedia.com`)**  
📍 Tetap di **Administration → Kategori & Dampak Blocker**

### 📋 Langkah-Langkah
1. Klik kembali tab **`Kategori Kendala`**.
2. Cari blok **`2. Kantor & Perangkat`** (Kelompok #2), lalu klik tombol **`↑ Naik`** di pojok kanan atas blok tersebut.
   - Tunggu muncul notifikasi hijau *"Urutan kelompok ... berhasil diperbarui"*.
   - Lihat bahwa **`2. Kantor & Perangkat`** kini naik menjadi **Kelompok #1**, di atas `1. Teknis & Sistem`.
3. Gulir ke blok **`4. Pihak Luar, Uang & Hukum`**, cari kartu **`Audit Akses & Keamanan Data`**, lalu klik tombol **`Edit`** pada kartu tersebut.
4. Di dalam popup, ubah kolom **`Urutan di Dalam Kelompok`** menjadi angka **`1`**, lalu klik **`Simpan Perubahan`**.
   - Lihat bahwa **`Audit Akses & Keamanan Data`** langsung naik ke urutan pertama **khusus di dalam Kelompok 4** saja (tidak mengganggu kelompok lain).
5. **Cek Dampaknya di Halaman Karyawan (`Lapor Blocker`):**
   - Pindah ke 🪟 **Jendela 2 (Aditya Nugroho)**.
   - Klik menu kiri: **Workspace → Lapor Blocker**, lalu tekan **`F5`** (muat ulang halaman).
   - Klik dropdown **`Kategori Kendala *`** dan periksa urutannya dari atas ke bawah.
   - Tutup dropdown, lalu gulir ke bawah ke bagian kotak centang **`Dampak Kendala *`** dan lihat pilihan paling bawah.
6. **Cek Dampaknya di Halaman Pimpinan (`Laporan Eksekutif`):**
   - Pindah ke 🪟 **Jendela 1 (Hendra Wijaya)**.
   - Klik menu kiri: **Management → Laporan Eksekutif**, lalu tekan **`F5`**.
   - Klik tab ke-3: **`Kategori & Eskalasi`**.
   - Klik dropdown **`Semua Kategori Kendala`** (di kanan baris filter) dan periksa urutan kelompok dan kategorinya.
7. **Kembalikan urutan kelompok ke posisi awal:**
   - Pindah kembali ke 🪟 **Jendela 3 (Dewi Lestari)**.
   - Pada blok **`2. Kantor & Perangkat`** (yang sekarang di posisi #1), klik tombol **`↓ Turun`** agar **`1. Teknis & Sistem`** kembali menjadi Kelompok #1.

### ✅ Nyatakan LULUS jika:
- Di **Jendela 2 (`Lapor Blocker`)**:
  - Kelompok paling atas di dropdown adalah **`2. Kantor & Perangkat`** (mengikuti geseran HRGA).
  - Di dalam Kelompok 4, **`Audit Akses & Keamanan Data`** berada di baris pertama.
  - Kelompok **`6. Operasional Lapangan Uji`** berada sebelum `5. Lainnya`.
  - Kotak centang **`Reputasi & Publikasi Media Uji`** muncul di daftar Dampak Kendala.
- Di **Jendela 1 (`Laporan Eksekutif → tab Kategori & Eskalasi`)**: urutan dropdown kategori juga ikut berubah persis sama.
- Saat tombol **`↓ Turun`** diklik kembali oleh Dewi, `1. Teknis & Sistem` kembali ke posisi paling atas tanpa error.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Urutan di `Lapor Blocker` atau `Laporan Eksekutif` tidak berubah setelah tekan `F5`, atau `5. Lainnya` berpindah ke tengah daftar.

---

## UJI-03 — Sorotan Tugas Berlanjut (`Carry-Over`) di 3 Halaman Harian (`Pagi`, `Sore`, & `Riwayat`)

🎯 **Apa yang Diuji:** Memastikan tugas yang tertunda **1 hari** dan tugas yang tertunda **berulang (≥ 2 hari)** dibedakan tampilannya secara jelas di halaman **Komitmen Pagi**, **Evaluasi Sore (EOD)**, dan **Riwayat Saya**.

🪟 **Jendela 2 (Aditya Nugroho — `dev.frontend@dutamedia.com`)**  
📍 Menu kiri: **Workspace → My Today** (tekan **`F5`** dulu supaya data & jam terbaru terbaca)

### 📋 Langkah-Langkah
1. **Cek Panel Tugas Berlanjut dari Kemarin:**
   - Di bagian atas formulir Komitmen Pagi, lihat kotak berjudul **`Draf Tugas Berlanjut dari Kemarin`** dengan lencana **`2 Tersedia`**.
   - Klik tombol **`Lihat Draf`** di kanan kotak tersebut untuk membukanya.
   - Amati perbedaan 2 kartu tugas yang muncul:
     - Tugas 1: `Merapikan komponen tabel responsif halaman katalog produk PRJ-PORTAL` → memiliki lencana warna netral/kuning lembut **`Carry-Over · Hari ke-1`**.
     - Tugas 2: `Integrasi filter ekspor laporan CSV klien PRJ-PORTAL` → memiliki lencana mencolok **`Carry-Over Berulang · Hari ke-3`** beserta tulisan **`Tugas berlanjut 2+ hari berturut-turut — Disarankan YELLOW (Waspada)`**.
2. **Salin Kedua Tugas ke Slot Hari Ini:**
   - Centang kotak centang di sebelah kiri **kedua** tugas tersebut.
   - Klik tombol **`Gunakan Item Terpilih ke Slot Hari Ini`**.
   - Gulir ke bawah melihat Slot #1 dan Slot #2 yang otomatis terisi:
     - Perhatikan **Slot #2 (`Hari ke-3`)**: kartunya memiliki **garis tepi sorotan khusus**, lencana **`Carry-Over Berulang · Hari ke-3`**, dan kotak pengingat: *"Tugas ini sudah tertunda 3 hari berturut-turut — jika ada hambatan, segera lapor Blocker agar cepat dibantu."*
3. **Lengkapi dan Kirim Komitmen Pagi:**
   - Pada **Slot #1** (`Merapikan komponen tabel responsif...`):
     - Di kotak **Bukti Kondisi Sebelum (Before)**, centang **`Belum ada berkas/tautan awal (tugas baru dari nol atau koordinasi lisan)`**.
     - Biarkan tingkat risiko di **`GREEN`**.
   - Pada **Slot #2** (`Integrasi filter ekspor laporan CSV...`):
     - Di kotak **Bukti Kondisi Sebelum (Before)**, unggah file **`bukti-before-error-checkout.png`** (klik tombol unggah atau seret file).
     - Pastikan tingkat risiko berada di **`YELLOW`**.
     - Di kolom wajib **Uraian Risiko atau Potensi Kendala**, salin–tempel:
```text
Menunggu verifikasi format angka ribuan ekspor CSV lintas browser bersama tim QA
```
   - Klik tombol **`Kirim Morning Commitment`** di paling bawah.
   - Periksa kartu ringkasan Komitmen Pagi setelah terkirim: pastikan kedua lencana (`Hari ke-1` dan `Berulang · Hari ke-3`) tetap tampil jelas.
4. **Tambah 1 Tugas Tambahan (`Additional Work`):**
   - Di tab bagian atas halaman `My Today`, klik tab **`2 Additional Work`**.
   - Isi formulir:
     - **Deskripsi Pekerjaan Tambahan *:**
```text
Menyesuaikan label tombol ekspor laporan CSV sesuai revisi mendadak tim produk
```
     - **Alasan Pekerjaan Tambahan *:** pilih **`Pengalihan Prioritas Kerja`**.
     - **Proyek Terkait (Opsional):** pilih **`[PRJ-PORTAL] Dutamedia Client Portal v2.4`**.
     - **Bukti Kondisi Sebelum (Before):** tempel tautan berikut di kotak tautan lalu klik **`+ Tautan`**:
```text
https://docs.dutamedia.co.id/prj-portal/revisi-label-csv
```
   - Klik tombol **`Tambahkan Pekerjaan`**.
5. **Cek Tampilan di Evaluasi Sore (`EOD Outcome`) dan Kirim:**
   - Di tab bagian atas halaman `My Today`, klik tab **`3 EOD Outcome`**.
   - **Perhatikan kartu tugas `Carry-Over Berulang · Hari ke-3`** (`Integrasi filter ekspor laporan CSV klien PRJ-PORTAL`) di layar Evaluasi Sore: pastikan lencana **`Carry-Over Berulang · Hari ke-3`** ikut tampil!
   - Pilih radio **`Selesai`** untuk kedua Komitmen dan Pekerjaan Tambahan #1.
     - **Cek pintar Carry-Over:** Saat tugas `Hari ke-3` dipilih **`Selesai`**, kotak peringatan oranye hilang dan berganti menjadi catatan hijau tenang: **`Tugas berlanjut Hari ke-3 ini ditandai selesai hari ini — pastikan bukti hasil penyelesaian (After) sudah dilampirkan.`**
     - *(Opsional uji kontras: coba klik **`Sebagian`** sebentar pada tugas `Hari ke-3` → peringatan oranye carry-over muncul dan kotak `Saran Status Sistem` di bawah menyebut alasan carry-over berulang → lalu klik kembali **`Selesai`** → peringatan carry-over hilang kembali.)*
   - Lengkapi **Bukti Hasil Penyelesaian (After)** untuk ketiganya:
     - Tugas `Merapikan komponen tabel responsif...`: tempel tautan `https://staging-portal.dutamedia.co.id/katalog-mobile` → klik **`+ Tautan`**.
     - Tugas `Integrasi filter ekspor laporan CSV...`: unggah file **`bukti-after-checkout-berhasil.png`**.
     - Pekerjaan Tambahan #1: tempel tautan `https://staging-portal.dutamedia.co.id/csv-export-ok` → klik **`+ Tautan`**.
   - **Periksa kotak `Saran Status Sistem` & Kirim:**
     - Jika pelapor masih memiliki **tiket Blocker aktif** yang belum ditutup, `Saran Status Sistem` akan menampilkan **`YELLOW`** dengan alasan **`Terdapat blocker aktif...`** *(bukan lagi karena carry-over — ini memang perilaku benar sistem)*.
     - Pilih status refleksi akhir hari **`GREEN`**, lalu klik **`Kirim Evaluasi EOD`**.
     - Jika muncul kotak kuning **`Konfirmasi Pilihan Status Akhir Hari`** (karena masih ada tiket Blocker aktif), klik tombol hijau **`Tetap Kirim sebagai GREEN`** → EOD berhasil tersimpan dengan status **`GREEN`** (hak otonom karyawan tetap dihormati).
6. **Cek Dampaknya di Halaman `Riwayat Saya`:**
   - Klik menu kiri: **Workspace → Riwayat Saya**, lalu tekan **`F5`**.
   - Pada tabel **Log Harian & Evaluasi Detail**, klik tombol **`Detail`** (di kolom paling kanan) pada baris **hari ini** dan baris **hari kerja sebelumnya** untuk membuka rinciannya.
   - Pastikan lencana **`Carry-Over Berulang · Hari ke-3`** (hari ini) dan **`Carry-Over Berulang · Hari ke-2`** (hari kerja sebelumnya) muncul rapi!

### ✅ Nyatakan LULUS jika:
- Di panel draf kemarin, formulir Komitmen Pagi, ringkasan Komitmen Pagi, halaman Evaluasi Sore (EOD), dan halaman **Riwayat Saya**, tugas berulang **Hari ke-3** selalu tersorot mencolok (`Carry-Over Berulang · Hari ke-3`) dan berbeda jelas dari tugas **Hari ke-1**.
- Seluruh pengiriman (Morning, Additional Work, EOD) berhasil tanpa error.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Panel draf kemarin tidak muncul, lencana Hari ke-1 & Hari ke-3 terlihat sama saja, kotak pengingat tidak muncul di Hari ke-3, atau lencana hilang saat masuk ke EOD / Riwayat Saya.

---

## UJI-04 — Bahasa Baru Keterkaitan Kendala, Tolak Saling Menunggu, & Lanjut Otomatis (*Auto-Resume*)

🎯 **Apa yang Diuji:** Memastikan pilihan jenis keterkaitan sudah seragam memakai bahasa baru (**`Menunggu kendala tersebut selesai dulu`** dan **`Sekadar berkaitan`**), sistem tetap menolak kendala saling menunggu (2 & 3 tingkat), dan kendala yang menunggu otomatis aktif kembali saat prasyaratnya selesai.

### Langkah Bagian 4A — Buat Tiket dengan Bahasa Keterkaitan Baru
🪟 **Jendela 2 (Aditya Nugroho — `dev.frontend@dutamedia.com`)**  
📍 Menu kiri: **Workspace → Lapor Blocker** (tekan **`F5`**)

1. Isi **Bagian 1 dari 2**:
   - **Judul Kendala *:**
```text
Halaman Checkout Klien Gagal Uji Integrasi
```
   - **Kategori Kendala *:** pilih **`Teknis & Kode Program`**.
   - **Dampak Kendala *:** centang **`Target & Tenggat Waktu`** dan **`Kepuasan & Hubungan Klien`**.
   - **Tingkat Keparahan *:** pilih **`High`** *(cek sekilas: kotak pilihan `Darurat 24/7` **TIDAK BOLEH** muncul pada tingkat `High`!)*.
   - **Deskripsi Kendala & Upaya Mandiri *:**
```text
Pengujian akhir halaman checkout portal klien gagal karena respons API pembayaran di server staging selalu mengembalikan error 502. Tampilan lokal sudah berjalan normal.
```
   - **Bantuan Konkret yang Diharapkan:**
```text
Koordinasi pemulihan jalur API pembayaran staging agar pengujian checkout dapat dilanjutkan
```
2. Gulir ke **Panel 3 (`Keterkaitan dengan Kendala Lain (Opsional)`)**, klik tombol **`+ Tautkan Kendala (0)`**.
3. Buka dropdown **Jenis Keterkaitan** dan periksa isi pilihannya:
   - Pastikan isinya **PERSIS 2 pilihan berikut**:
     1. **`Menunggu kendala tersebut selesai dulu`**
     2. **`Sekadar berkaitan`** *(tidak boleh lagi bertuliskan "Hanya saling terkait")*.
4. Tambahkan 2 tautan berikut:
   - **Tautan 1:** pilih tiket **`API Pembayaran Staging Gagal Merespons`** · jenis **`Menunggu kendala tersebut selesai dulu`** · catatan `Menunggu API staging normal` → klik tombol **`Tambahkan`**.
   - **Tautan 2:** pilih tiket **`Skenario Uji Transaksi QA Portal Pembayaran`** · jenis **`Sekadar berkaitan`** → klik tombol **`Tambahkan`**.
   - Periksa label pil di daftar pratinjau tautan: bertuliskan **`Menunggu selesai dulu`** dan **`Sekadar berkaitan`**.
5. Klik **`Kirim Laporan Blocker`**, lalu pada layar sukses klik **`Lihat di Blocker Saya`**.
6. Pada kartu paling atas (`Halaman Checkout Klien Gagal Uji Integrasi`), klik tombol **`2 Keterkaitan Blocker`** dan pastikan kedua tautan tampil rapi dengan kategori masing-masing.

### Langkah Bagian 4B — Cek Bahasa di `Antrean Blocker`, Tes Tolak Saling Menunggu (2 & 3 Tingkat), & Lanjut Otomatis
1. Pindah ke 🪟 **Jendela 4 (Bambang Pratama — `lead.tech@dutamedia.com`)** · 📍 **Management → Antrean Blocker** → tekan **`F5`**.
2. Di daftar sebelah kiri, klik tiket **`Halaman Checkout Klien Gagal Uji Integrasi`**, lalu di kanan atas klik **`Terima & Tangani`**. *(Jika statusnya sudah `Sedang Ditangani`, langsung lanjut ke langkah 3.)*
3. **Berpindah ke Tiket Prasyarat (`API Pembayaran Staging Gagal Merespons`):**
   - Gulir ke panel **Keterkaitan & Dependensi Kendala** di bagian bawah detail tiket, lalu klik langsung kartu **`API Pembayaran Staging Gagal Merespons`** (atau langsung klik tiket **`API Pembayaran Staging Gagal Merespons`** di daftar sebelah kiri).
   - ⚠️ **Cek Wajib Sebelum Lanjut:** Lihat bagian atas panel detail sebelah kanan. Pastikan judul yang terbuka sekarang adalah **`API Pembayaran Staging Gagal Merespons`** (status **`Dijeda Sementara`**) — **BUKAN** `Halaman Checkout Klien Gagal Uji Integrasi`!
4. **Tes Tolak Saling Menunggu (2 Tingkat):**
   - Di panel **Keterkaitan & Dependensi Kendala** milik tiket **`API Pembayaran Staging Gagal Merespons`**, klik tombol **`+ Tambah Keterkaitan`**.
   - Periksa kotak form yang terbuka:
     - Di atasnya tampil keterangan **`Menautkan dari tiket aktif: API Pembayaran Staging Gagal Merespons`**.
     - Di bawahnya tampil **2 tombol pilihan (radio)** yang berbunyi persis **`Menunggu kendala tersebut selesai dulu`** dan **`Sekadar berkaitan`**.
   - Biarkan pilihan aktif di **`Menunggu kendala tersebut selesai dulu`**, buka dropdown **`-- Pilih Tiket Kendala --`**, pilih **`Halaman Checkout Klien Gagal Uji Integrasi`**, lalu klik **`Simpan Keterkaitan`**.
   - Pastikan sistem **MENOLAK** dengan kotak peringatan merah yang menjelaskan bahwa kedua tiket akan saling menunggu. Klik **`Batal`**.
5. **Tes Tolak Saling Menunggu (3 Tingkat) & Selesaikan Akar Masalah:**
   - Pindah ke 🪟 **Jendela 5 (Reza Mahendra — `network.infra@dutamedia.com`)** · 📍 **Management → Antrean Blocker** → tekan **`F5`**.
   - Di daftar kiri, klik tiket **`Server Gateway Staging Error 502`** (pastikan judul di kanan atas adalah **`Server Gateway Staging Error 502`**, berstatus *Dijeda Sementara* menunggu Vendor Midtrans).
   - Klik **`+ Tambah Keterkaitan`** → pastikan tertulis **`Menautkan dari tiket aktif: Server Gateway Staging Error 502`** → biarkan di **`Menunggu kendala tersebut selesai dulu`** → buka dropdown **`-- Pilih Tiket Kendala --`** → pilih **`Halaman Checkout Klien Gagal Uji Integrasi`** → klik **`Simpan Keterkaitan`** → pastikan **DITOLAK** (rantai 3 tingkat saling menunggu). Klik **`Batal`**.
   - **Catat jam pada tulisan `TARGET BATAS PENANGANAN`** saat ini, lalu klik tombol hijau **`Lanjutkan Penanganan`** (lihat jam target waktu otomatis bergeser maju secara adil sesuai jam kerja kantor `09:00–17:00 WIB`).
   - Klik **`Terima & Tangani`**, lalu klik **`Selesaikan`**.
   - Isi **Catatan Resolusi / Tindakan Perbaikan *:**
```text
Vendor Midtrans sudah memasukkan IP server staging ke daftar izin dan pengujian jalur gateway kini merespons 200 OK normal.
```
   - Klik **`Kirim Solusi`**.
6. **Cek Lanjut Otomatis (*Auto-Resume*):**
   - Pindah kembali ke 🪟 **Jendela 4 (Bambang Pratama)**, tekan **`F5`**, lalu klik **`API Pembayaran Staging Gagal Merespons`**.
   - Pastikan status tiket tersebut **otomatis berubah menjadi `Sedang Ditangani`** tanpa perlu diklik manual oleh Bambang, dan di Riwayat Penanganan muncul catatan hijau **`Dilanjutkan Otomatis (Prasyarat Selesai)`**.
7. **Ganti Akun Jendela 5 (hanya 1 kali ini saja):**
   - Di 🪟 **Jendela 5 (Reza Mahendra)**, klik tombol **Keluar** di pojok kiri bawah sidebar.
   - Login sebagai **Arif Budiman** (`head.eng@dutamedia.com` / `Password123!`). *(Jendela 5 akan terus memakai akun Arif hingga selesai!)*

### ✅ Nyatakan LULUS jika:
- Pilihan keterkaitan di `Lapor Blocker` dan `Antrean Blocker` persis berbunyi **`Menunggu kendala tersebut selesai dulu`** & **`Sekadar berkaitan`**.
- Saling menunggu 2 tingkat dan 3 tingkat sama-sama ditolak dengan pesan yang jelas.
- Setelah Reza menyelesaikan `Server Gateway Staging Error 502`, tiket `API Pembayaran Staging Gagal Merespons` di layar Bambang otomatis aktif kembali dan jam targetnya bergeser maju dengan rapi.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Masih ada kalimat lama *"Hanya saling terkait"*, sistem memperbolehkan saling menunggu, atau tiket Bambang tetap *Dijeda Sementara* setelah prasyaratnya selesai.

---

# BAGIAN B — UJI GELOMBANG 2A (Pantauan Tim Harian / `Pulse Dashboard` & Peringatan Otomatis)

---

## UJI-05 — Filter Periode & 4 Jenis Peringatan Otomatis (Termasuk Indikasi Risiko Disembunyikan)

🎯 **Apa yang Diuji:** Memastikan Direktur dapat memantau kesehatan tim berdasarkan 3 periode waktu (`Hari Ini`, `7 Hari`, `1 Bulan`) tanpa error/angka aneh (`NaN`), dan ke-4 jenis peringatan otomatis menyala akurat.

🪟 **Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 Menu kiri: **Management → Pulse Dashboard** (tekan **`F5`**)

### 📋 Langkah-Langkah
1. **Uji 3 Filter Periode:**
   - Di bagian atas halaman, cari dropdown pemilih periode waktu.
   - Ganti secara bergantian: **`Hari Ini`** → **`Pekan Ini (7 Hari)`** → **`1 Bulan Terakhir (30 Hari)`** → lalu kembalikan ke **`Hari Ini`**.
   - Pada setiap perpindahan periode, perhatikan 3 kartu angka utama: **Rasio Penyelesaian Output Tim (%)**, **Carry-Over Berulang (≥ 2 Hari)**, dan **Peringatan Otomatis (Warnings)**. Pastikan angkanya masuk akal dan **tidak pernah muncul tulisan `NaN%`**.
2. **Periksa Kotak Merah-Kuning `Peringatan Otomatis & Risiko Keterbukaan`:**
   - Gulir sedikit ke kotak panel peringatan tersebut dan pastikan **KE-4 jenis peringatan berikut muncul nyata**:
     1. **Peringatan Merah — `Indikasi Risiko Disembunyikan (Perlu Verifikasi Atasan)`:** menyebut nama **Siti Rahma** dan tugas `"Optimasi query laporan rekonsiliasi transaksi harian PRJ-CORE"` *(karena 2 hari sebelumnya dilaporkan Hijau mulus tanpa kendala, lalu hari ini mendadak Belum Selesai / Merah)*.
     2. **Peringatan Kuning — `Carry-Over Berulang (Hari ke-2) Tanpa Blocker`:** menyebut nama **Siti Rahma** *(tugas berlanjut tanpa tiket kendala aktif)*.
     3. **Peringatan Merah — `Blocker Melewati Batas Waktu` / `Blocker Kritis Aktif`:** menyebut tiket kritis/lewat batas waktu yang sedang aktif.
     4. **Peringatan Kuning — `... Anggota Belum Lengkap Mengisi Laporan`:** menyebut nama anggota yang belum isi hari ini (seperti **Bayu Santoso**, **Eko Prasetyo**, dkk.).
3. Klik tombol **`Lihat Daftar`** pada peringatan ke-4 (*Anggota Belum Lengkap Mengisi Laporan*) → pastikan layar otomatis melompat/membuka tab **`Belum Submit`**.

### ✅ Nyatakan LULUS jika:
- Ketiga pilihan periode berjalan mulus tanpa error dan tanpa `NaN%`.
- Ke-4 jenis peringatan otomatis tampil lengkap, terutama kartu merah **`Indikasi Risiko Disembunyikan`** untuk **Siti Rahma**.
- Tombol **`Lihat Daftar`** langsung membawa ke daftar anggota yang belum melapor.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Salah satu dari 4 jenis peringatan tidak muncul, muncul angka `NaN%`, atau mengganti periode menyebabkan layar error/kosong terus-menerus.

---

## UJI-06 — 3 Tab Pantauan Tim, Preview Foto Bukti Kerja, & Pengecualian Cuti / Pimpinan

🎯 **Apa yang Diuji:** Memastikan atasan bisa membuka detail tugas & bukti foto Sebelum–Sesudah setiap anggota, daftar *Belum Submit* mengecualikan karyawan yang sedang cuti resmi serta CEO/Admin, dan daftar *Carry-Over* diurutkan dari yang terlama.

🪟 **Tetap di Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 Tetap di **Management → Pulse Dashboard** (pastikan periode di **`Hari Ini`**)

### 📋 Langkah-Langkah
1. **Tab 1 — `Output Tim Lengkap` & Modal `Detail Output`:**
   - Klik tab **`Output Tim Lengkap`**.
   - Cari baris **Siti Rahma**, lalu klik tombol **`Detail Output (...)`** di kolom paling kanan.
   - Di dalam popup yang terbuka, periksa:
     - Tampil daftar 3 komitmen Siti (termasuk yang berstatus *Belum Selesai* & *Carry-Over Hari ke-2*) dan 2 tugas tambahan.
     - Pada komitmen *"Perbaikan format respons API checkout portal klien PRJ-PORTAL"*, tampil thumbnail gambar **Before** dan **After**. **Klik kedua gambar tersebut** untuk memastikan gambar terbuka jelas (`HTTP 502` vs `HTTP 200 OK`). Tutup preview dan tutup popup.
   - Cari baris **Aditya Nugroho**, klik **`Detail Output (...)`** → pastikan tugas pagi, tugas tambahan, hasil EOD, serta 2 foto bukti yang baru Anda kirim di **UJI-03** langsung tampil di sini! Tutup popup.
2. **Tab 2 — `Belum Submit` (Cek 2 Pengecualian Penting):**
   - Klik tab **`Belum Submit`**.
   - Periksa seluruh nama yang ada di daftar tersebut:
     - **Pastikan TIDAK ADA** nama **Hendra Wijaya** *(Direktur/CEO)* dan **Sistem Administrator**.
     - **Pastikan TIDAK ADA** nama **Raka Pratama** *(karyawan magang Engineering yang hari ini sedang Cuti Resmi Disetujui HRGA)*.
     - **Pastikan ADA** nama **Bayu Santoso** dan **Eko Prasetyo** *(yang memang belum mengisi laporan hari ini)*.
3. **Tab 3 — `Carry-Over`:**
   - Klik tab **`Carry-Over`**.
   - Perhatikan urutan daftar: tugas dengan jumlah hari tertunda terbanyak (**Hari ke-3**) tampil di bagian atas.
   - Bandingkan 3 status pil yang tampil jelas berbeda:
     - **Nadia Kusuma** *(Hari ke-3 — terhubung ke tiket kendala)* → pil hijau **`Tertahan Blocker Aktif`** (disertai tombol **`Lihat Tiket Blocker`**).
     - **Aditya Nugroho** *(Hari ke-3 — yang baru Anda selesaikan di UJI-03)* → pil hijau **`Selesai Hari Ini`** *(tidak ditandai merah!)*.
     - **Siti Rahma** *(Hari ke-2 — belum selesai & tanpa tiket kendala)* → pil merah **`Tanpa Blocker Sah`**.
4. **Cek Kolom Kanan (`Riwayat Bantuan Tim`):**
   - Gulir ke panel **`Riwayat Bantuan Tim`** di bagian bawah/kanan halaman.
   - Periksa entri-entri yang tampil: hanya berisi aksi bantuan nyata dari rekan/PIC (*Reza Mahendra*, *Bambang Pratama*, *Gilang Ramadhan*). **Pastikan TIDAK ADA tulisan teknis berkode `[SLA_MODE_CHANGED]` atau `[TIKET_DIJEDA]` di daftar ini!**

### ✅ Nyatakan LULUS jika:
- Modal `Detail Output` Siti Rahma & Aditya Nugroho terbuka rapi dan foto bukti Before–After bisa diklik perbesar.
- CEO, System Admin, dan **Raka Pratama (sedang cuti)** tidak masuk daftar *Belum Submit*, sedangkan Bayu & Eko masuk.
- Tab `Carry-Over` rapi dari hari terbanyak & membedakan tugas yang punya Blocker aktif vs tanpa Blocker.
- `Riwayat Bantuan Tim` bersih dari catatan teknis sistem (`[SLA_MODE_CHANGED]` / `[TIKET_DIJEDA]`).

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Gambar bukti gagal dimuat/rusak, Raka Pratama atau CEO muncul di *Belum Submit*, atau catatan `[SLA_MODE_CHANGED]` bocor muncul di `Riwayat Bantuan Tim`.

---

## UJI-07 — Uji Pembatasan Akses Kepala Divisi di `Pulse Dashboard`

🎯 **Apa yang Diuji:** Memastikan seorang Kepala Divisi (**Head of Engineering**) **HANYA** bisa melihat data anggota divisinya sendiri dan tidak bisa mengintip laporan/output anggota divisi lain.

🪟 **Jendela 5 (Arif Budiman — `head.eng@dutamedia.com`)**  
📍 Menu kiri: **Management → Pulse Dashboard** (tekan **`F5`**)

### 📋 Langkah-Langkah
1. Di tab **`Output Tim Lengkap`**, periksa satu per satu nama yang tampil.
   - Hanya boleh tampil anggota **Divisi Engineering** *(seperti Arif Budiman, Bambang Pratama, Aditya Nugroho, Siti Rahma, Raka Pratama, Budi Santoso)*.
   - **Tidak boleh ada** nama dari divisi lain (*Nadia Kusuma, Dimas Prakoso, Ratna Sari, Intan Permata, Bayu Santoso, Eko Prasetyo*).
2. Klik tab **`Belum Submit`**:
   - Pastikan **Bayu Santoso** & **Eko Prasetyo** (divisi lain) **tidak muncul**.
   - Pastikan **Raka Pratama** (anggota Engineering yang sedang Cuti Resmi hari ini) **juga tidak muncul**.
3. Periksa kotak **Peringatan Otomatis** di bagian atas:
   - Pastikan Arif tetap melihat peringatan merah **`Indikasi Risiko Disembunyikan`** milik **Siti Rahma** (anggota divisinya sendiri).
4. Klik **`Detail Output`** pada baris **Siti Rahma** untuk memastikan Arif bisa membuka bukti foto kerja anggota divisinya.

### ✅ Nyatakan LULUS jika:
- Seluruh angka, peringatan, daftar *Output Tim*, dan daftar *Belum Submit* di layar Arif **100% hanya berisi Divisi Engineering** tanpa kebocoran data divisi lain.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Ada satu saja nama dari divisi Delivery, Finance, Commercial, atau HRGA yang muncul di layar Arif.

---

# BAGIAN C — UJI GELOMBANG 2B (4 Tab `Laporan Eksekutif`, Filter, Unduh CSV, & Batas Akses)

---

## UJI-08 — Laporan Tab 1 (`Kepatuhan`) & Tab 2 (`Bantuan Lintas Tim`) + Unduh CSV

🎯 **Apa yang Diuji:** Memastikan laporan Kepatuhan tetap berjalan baik, tab baru **Bantuan Lintas Tim** menghitung bantuan nyata lintas divisi secara akurat tanpa bocoran log sistem, dan tombol ekspor CSV berhasil mengunduh berkas rapi.

🪟 **Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 Menu kiri: **Management → Laporan Eksekutif** (tekan **`F5`**)

### 📋 Langkah-Langkah
1. **Cek Tab 1 (`Kepatuhan & Kendala Unit Kerja`):**
   - Coba klik tombol periode **`Hari Ini`** → **`Pekan Ini`** → **`Bulan Ini`**.
   - Coba pilih filter **`Semua Divisi`** → ganti ke **`Engineering`**, lalu kembalikan ke **`Semua Divisi`**.
   - Klik tombol **`Unduh Laporan (CSV)`** di pojok kanan atas → pastikan 1 berkas CSV (`workpulse-report-...csv`) terunduh.
2. **Cek Tab 2 (`Bantuan Lintas Tim`):**
   - Klik tab ke-2: **`Bantuan Lintas Tim`**.
   - Pastikan tombol periode aktif di **`Bulan Ini`**.
   - Periksa **3 bagian laporan** dari atas ke bawah:
     1. **`Matriks Bantuan Antar Divisi`:** menampilkan alur bantuan lintas divisi (*Operations & Infrastructure → Engineering*, *Engineering → Delivery*, *Operations & Infrastructure → Commercial*) dan sesama divisi (*Engineering → Engineering*).
     2. **`Rekap Karyawan Penolong`:** menampilkan nama *Bambang Pratama*, *Reza Mahendra*, dan *Gilang Ramadhan* beserta jumlah bantuannya.
     3. **`Log Rinci Kontribusi Bantuan`:** menampilkan daftar bantuan nyata. **Periksa teliti:** pastikan **TIDAK ADA** baris bertuliskan `[SLA_MODE_CHANGED]` atau `[TIKET_DIJEDA]` di log ini!
3. Klik tombol **`Unduh Laporan (CSV)`** di pojok kanan atas.
4. Buka berkas CSV yang baru terunduh (`workpulse-bantuan-lintas-tim-...csv`) dengan Excel atau Notepad → pastikan kolom judul dan isinya rapi terbaca.

### ✅ Nyatakan LULUS jika:
- Kedua tab menampilkan data lengkap tanpa `NaN`, matriks & log bantuan hanya berisi bantuan nyata (0 log sistem teknis), dan kedua file CSV berhasil terunduh serta terbaca rapi.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Log bantuan menampilkan catatan sistem `[SLA_MODE_CHANGED]`/`[TIKET_DIJEDA]`, tabel kosong padahal data bantuan sudah ada, atau tombol **`Unduh Laporan (CSV)`** gagal/error.

---

## UJI-09 — Laporan Tab 3 (`Kategori & Eskalasi`) — Kasus Berulang, Filter Kategori, & CSV

🎯 **Apa yang Diuji:** Memastikan manajemen bisa melihat kategori kendala mana yang sering berulang, melihat daftar tiket macet yang perlu segera dieskalasi, menyaring 1 kategori spesifik, dan mengunduh CSV-nya.

🪟 **Tetap di Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 Tetap di **Management → Laporan Eksekutif**

### 📋 Langkah-Langkah
1. Klik tab ke-3: **`Kategori & Eskalasi`**.
2. Pastikan tombol periode aktif di **`Bulan Ini`**.
3. Periksa bagian atas **`Daftar Kasus Berulang & Belum Tuntas (Siap Eskalasi)`**:
   - Pastikan tiket-tiket bermasalah langsung terdeteksi, antara lain:
     - `Sinkronisasi Replika Database Staging Tertunda` (disertai alasan melewati batas waktu & **Eskalasi otomatis Level 1**).
     - `Layanan Callback Pembayaran Produksi Timeout` (kritis / melewati batas waktu).
     - `Calon Klien Belum Kirim Revisi Dokumen Ruang Lingkup` (terbuka > 24 jam & kategori berulang).
4. Gulir ke bawah ke tabel **`Ringkasan per Kategori Kendala`**:
   - Perhatikan kolom **`Pola Berulang`**: kategori yang muncul ≥ 2 kali pada divisi yang sama (seperti **`Teknis & Kode Program`**, **`Server & Rilis Sistem`**, dan **`Klien & Calon Klien`**) menampilkan lencana kuning seperti **`Engineering (3x)`** atau **`Commercial (2x)`** *(atau tulisan **`Lintas divisi (≥ 2x)`** bila tersebar lintas divisi)*, dan kartu KPI atas **`Kategori Berulang`** menghitung jumlahnya.
5. **Uji Filter 1 Kategori Spesifik:**
   - Di kanan baris filter atas, buka dropdown **`Semua Kategori Kendala`**, lalu pilih **`Server & Rilis Sistem`**.
   - Periksa bahwa kartu KPI dan tabel langsung menyaring **khusus** kategori `Server & Rilis Sistem` saja.
   - Klik tombol **`Tampilkan Semua`** (atau kembalikan ke `Semua Kategori Kendala`).
6. Klik tombol **`Unduh Laporan (CSV)`** → pastikan berkas `workpulse-analisis-kategori-...csv` terunduh rapi.

### ✅ Nyatakan LULUS jika:
- Kategori yang punya ≥ 2 tiket ditandai **Berulang**, daftar kasus siap eskalasi tampil lengkap dengan alasan jelas, filter 1 kategori bekerja akurat, dan CSV terunduh bersih.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Filter kategori tidak menyaring data, tiket berulang tidak ditandai, muncul `NaN`, atau CSV gagal diunduh.

---

## UJI-10 — Laporan Tab 4 (`Beban Kerja Tim`) — 3 Tingkat Beban, Rincian Anggota, & CSV

🎯 **Apa yang Diuji:** Memastikan manajemen bisa membedakan tim yang bebannya **Tinggi / Padat**, **Normal / Seimbang**, dan **Rendah / Longgar**, melihat rincian tiap anggota (termasuk yang sedang cuti), menyaring status karyawan, dan mengunduh CSV.

🪟 **Tetap di Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 Tetap di **Management → Laporan Eksekutif**

### 📋 Langkah-Langkah
1. Klik tab ke-4: **`Beban Kerja Tim`**.
2. Klik tombol periode **`Pekan Ini`** dan periksa tabel per divisi:
   - **Engineering** → tampil lencana **`Tinggi / Padat`** *(karena rata-rata 3 komitmen/hari + tugas tambahan + banyak tanggungan PIC blocker + carry-over)*.
   - **Delivery** → tampil lencana **`Normal / Seimbang`** *(rata-rata 2 komitmen/hari)*.
   - **Finance** → tampil lencana **`Rendah / Longgar`** *(rata-rata 1 komitmen/hari, 0 tanggungan PIC blocker — disertai keterangan berkapasitas membantu tim lain bila dibutuhkan)*.
3. **Buka Rincian Anggota per Divisi:**
   - Pada baris **`Engineering`**, klik tombol **`Rincian (...)`** di kolom paling kanan *(atau klik langsung baris **`Engineering`**)* → pastikan tampil daftar anggota (*Bambang Pratama, Siti Rahma, Aditya Nugroho, Arif Budiman, Raka Pratama*) lengkap dengan angka komitmen/hari, tugas tambahan, PIC blocker, dan alasan indeks bebannya.
4. **Cek Status Cuti Hari Ini pada Periode `Hari Ini`:**
   - Klik tombol periode **`Hari Ini`**, lalu buka kembali **`Rincian (...)`** pada baris **`Engineering`** → pastikan **Raka Pratama** menampilkan lencana **`Cuti / Dispensasi`** (tidak merusak rata-rata tim).
   - Kembalikan periode ke **`Pekan Ini`**.
5. **Uji Filter Status Karyawan:**
   - Buka dropdown **`Semua Status Karyawan`** (di sebelah filter divisi), lalu pilih **`Intern (Magang)`**.
   - Pastikan tabel menyaring hanya karyawan berstatus magang (*Raka Pratama* di Engineering & *Nisa Amelia* di Finance) tanpa muncul `NaN`.
   - Kembalikan dropdown ke **`Semua Status Karyawan`**.
6. Klik tombol **`Unduh Laporan (CSV)`** → pastikan berkas `workpulse-beban-kerja-...csv` terunduh rapi.

### ✅ Nyatakan LULUS jika:
- Ketiga tingkat beban (**Tinggi / Padat**, **Normal / Seimbang**, **Rendah / Longgar**) tampil jelas bersanding.
- Klik baris divisi membuka rincian anggota dengan angka masuk akal (0 `NaN`), Raka tampil dikecualikan pada periode `Hari Ini`, filter `Magang` akurat, dan CSV berhasil terunduh.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Semua divisi tampil sama rata tanpa alasan, baris divisi tidak bisa dibuka rinciannya, filter `Magang` error/kosong, atau muncul `NaN`.

---

## UJI-11 — Uji Pembatasan Akses Kepala Divisi di Seluruh 4 Tab `Laporan Eksekutif`

🎯 **Apa yang Diuji:** Memastikan Kepala Divisi (**Head of Engineering**) terkunci pada divisinya sendiri di semua 4 tab laporan dan tidak bisa melihat data internal divisi lain.

🪟 **Jendela 5 (Arif Budiman — `head.eng@dutamedia.com`)**  
📍 Menu kiri: **Management → Laporan Eksekutif** (tekan **`F5`**)

### 📋 Langkah-Langkah
1. Periksa bagian baris filter atas: pastikan **tidak ada dropdown pilihan divisi lain**, melainkan lencana terkunci bertuliskan **`Divisi: Engineering`**.
2. Buka satu per satu ke-4 tab dengan periode **`Bulan Ini`**:
   - **Tab 1 (`Kepatuhan & Kendala Unit Kerja`):** hanya muncul baris **Engineering**.
   - **Tab 2 (`Bantuan Lintas Tim`):** hanya muncul bantuan di mana penolong atau pelapor berasal dari Engineering. **Pastikan bantuan Gilang Ramadhan (Ops) → Bayu Santoso (Commercial) TIDAK muncul.**
   - **Tab 3 (`Kategori & Eskalasi`):** **pastikan tiket `Klien & Calon Klien` milik Bayu Santoso (Commercial) TIDAK muncul.**
   - **Tab 4 (`Beban Kerja Tim`):** hanya muncul baris **Engineering** — **tidak ada baris Delivery maupun Finance**.

### ✅ Nyatakan LULUS jika:
- Di seluruh 4 tab, tampil lencana **`Divisi: Engineering`** dan tidak ada satu pun data internal divisi lain yang bocor.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Arif bisa mengganti dropdown ke divisi lain atau melihat baris/tiket internal milik divisi Commercial, Delivery, atau Finance.

---

# BAGIAN D — UJI GELOMBANG 3 (Jam Kerja Adil vs Darurat 24/7, Hari Libur, & Eskalasi Otomatis)

---

## UJI-12 — Atur Jam Kerja Operasional & Tambah/Hapus Hari Libur Kantor (`/admin/policies`)

🎯 **Apa yang Diuji:** Memastikan Direktur/HRGA bisa mengatur jam operasional perhitungan waktu kerja (`09:00–17:00 WIB`), sistem menolak input jam terbalik, teks halaman bebas jargon `"SLA"`, serta daftar Hari Libur Kantor bisa ditambah, menolak tanggal ganda, dan dihapus.

🪟 **Jendela 1 (Hendra Wijaya — `direktur@dutamedia.com`)**  
📍 Menu kiri: **Administration → Kebijakan & Cut-off** (tekan **`F5`**)

### 📋 Langkah-Langkah
1. **Cek Kartu Jam Kerja & Bahasa Bebas Jargon `"SLA"`:**
   - Gulir ke bagian **2. Target Waktu Respon & Eskalasi Berjenjang Kendala**.
   - Pastikan tampil kartu **`Jam Kerja Perhitungan Waktu`** bertuliskan `Senin–Jumat`, **`09:00–17:00 WIB`**.
   - Periksa sekilas teks halaman ini (boleh pakai `Ctrl+F` ketik `SLA`): **harus 0 hasil** (seluruh halaman menggunakan bahasa Indonesia kantor yang ramah).
2. **Uji Validasi Jam Salah & Ubah Jam Operasional:**
   - Gulir ke atas, klik tombol **`+ Buat Versi Kebijakan Baru`**.
   - Pada dropdown **Kategori Kebijakan ***, pilih **`Target Waktu Penanganan Kendala — [Wewenang Anda Aktif]`**.
   - **Tes tolak jam terbalik:** ubah **`Jam Mulai Operasional (WIB) *`** menjadi **`17:00`** dan **`Jam Selesai Operasional (WIB) *`** menjadi **`09:00`**, lalu isi **Alasan Perubahan Kebijakan *** (minimal 15 karakter), misalnya:
```text
Uji penolakan jam operasional kantor yang terbalik
```
     Lalu klik **`Simpan & Terapkan Versi Baru`**.
     - Pastikan **DITOLAK** dengan pesan merah *"Jam Selesai Operasional harus lebih lambat daripada Jam Mulai Operasional."*
   - **Tes ubah jam yang benar:** ubah **`Jam Mulai Operasional (WIB) *`** menjadi **`08:30`** dan **`Jam Selesai Operasional (WIB) *`** menjadi **`17:30`**, isi alasan:
```text
Uji perubahan sementara jam operasional kantor untuk pengecekan Gelombang 3
```
   - Klik **`Simpan & Terapkan Versi Baru`** → pastikan kartu **`Jam Kerja Perhitungan Waktu`** langsung berubah menjadi **`08:30–17:30 WIB`**.
   - **Kembalikan ke jam standar kantor:** klik **`+ Buat Versi Kebijakan Baru`** → pilih **`Target Waktu Penanganan Kendala`** → ubah kembali ke **`09:00`** dan **`17:00`** → alasan `Kembalikan jam kerja operasional standar kantor 09:00 sampai 17:00 WIB` → klik **`Simpan & Terapkan Versi Baru`**.
3. **Uji Tambah, Tolak Duplikat, & Hapus Hari Libur Kantor:**
   - Gulir ke bawah hingga menemukan kotak **`Daftar Hari Libur Kantor & Tanggal Merah`** (sudah terisi 16 hari libur nasional 2026).
   - **Tambah 1 hari libur uji:**
     - Kolom tanggal: pilih **`2026-12-26`** (26 Desember 2026).
     - Kolom nama hari libur: ketik:
```text
Cuti Bersama Akhir Tahun Uji G3
```
     - Klik tombol **`Tambah Libur`**.
     - Pastikan muncul notifikasi hijau sukses dan baris **`26 Des 2026 — Cuti Bersama Akhir Tahun Uji G3`** tampil di tabel.
   - **Tes tolak tanggal ganda:**
     - Masukkan kembali tanggal yang sama (**`2026-12-26`**), ketik nama `Tes Tanggal Kembar`, lalu klik **`Tambah Libur`**.
     - Pastikan **DITOLAK** dengan pesan error bahwa tanggal tersebut sudah terdaftar.
   - **Hapus hari libur uji:**
     - Cari baris **`26 Des 2026 — Cuti Bersama Akhir Tahun Uji G3`**, klik tombol **`Hapus`** di sebelah kanannya → pastikan baris tersebut langsung hilang dari tabel.

### ✅ Nyatakan LULUS jika:
- Tidak ada istilah `"SLA"` di halaman `/admin/policies`.
- Jam operasional terbalik ditolak, perubahan `08:30–17:30` langsung terlihat, dan bisa dikembalikan ke `09:00–17:00`.
- Hari libur berhasil ditambah, menolak duplikat tanggal yang sama, dan berhasil dihapus bersih.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Jam `17:00–09:00` lolos disimpan, tanggal libur kembar berhasil masuk dua kali, atau tombol `Hapus` tidak menghapus data.

---

## UJI-13 — Buat 2 Tiket Kritis Berbeda (`Jam Kerja` vs `Darurat 24/7`) & Uji Ubah di `Edit Tiket`

🎯 **Apa yang Diuji:** Memastikan pada kendala tingkat `Critical`, sistem membedakan **Kritis Jam Kerja** (melompati malam/libur) vs **Darurat 24/7** (non-stop), otomatis mencentang `Darurat 24/7` bila dampak `Layanan Langsung Pengguna` dipilih, dan pelapor bisa mengubahnya lewat `Edit Tiket`.

🪟 **Jendela 2 (Aditya Nugroho — `dev.frontend@dutamedia.com`)**  
📍 Menu kiri: **Workspace → Lapor Blocker** (tekan **`F5`**)

### 📋 Langkah-Langkah
1. **Tes Centang Otomatis `Darurat 24/7`:**
   - Pada kolom **Tingkat Keparahan ***, pilih **`Critical`**.
   - Pastikan langsung muncul kotak centang bertuliskan **`Darurat 24/7 (Non-Stop) — Harus segera ditangani walau di luar jam kantor / hari libur`** dalam kondisi **belum tercentang** (default = Jam Kerja).
   - Pada daftar **Dampak Kendala ***, centang **`Layanan Langsung Pengguna`** → perhatikan kotak **`Darurat 24/7 (Non-Stop)`** langsung **otomatis tercentang sendiri**!
   - Lepas centang **`Layanan Langsung Pengguna`**, lalu centang **`Target & Tenggat Waktu`** → perhatikan kotak **`Darurat 24/7 (Non-Stop)`** **otomatis kembali tidak tercentang**!
2. **Buat Tiket Kritis #1 (Mode Jam Kerja):**
   - **Judul Kendala *:**
```text
Kritis Jam Kerja — Revisi Laporan Audit Internal
```
   - **Kategori Kendala *:** pilih **`Teknis & Kode Program`**.
   - **Dampak Kendala *:** biarkan hanya **`Target & Tenggat Waktu`** yang tercentang.
   - **Tingkat Keparahan *:** **`Critical`** · pastikan kotak **`Darurat 24/7 (Non-Stop)` TIDAK dicentang**.
   - **Deskripsi Kendala & Upaya Mandiri *:**
```text
Pengolahan data laporan audit internal perlu perbaikan segera pada jam kerja kantor namun tidak mengganggu layanan langsung pengguna malam hari.
```
   - Klik **`Kirim Laporan Blocker`**, lalu pada layar sukses klik tombol **`Laporkan Kendala Lain`**.
3. **Buat Tiket Kritis #2 (Mode Darurat 24/7):**
   - **Judul Kendala *:**
```text
Kritis Darurat 24/7 — Aplikasi Utama Klien Down
```
   - **Kategori Kendala *:** pilih **`Teknis & Kode Program`**.
   - **Tingkat Keparahan *:** pilih **`Critical`**.
   - **Dampak Kendala *:** centang **`Layanan Langsung Pengguna`** *(pastikan kotak **`Darurat 24/7 (Non-Stop)` otomatis tercentang**!)*.
   - **Deskripsi Kendala & Upaya Mandiri *:**
```text
Halaman transaksi utama aplikasi produksi tidak dapat diakses pelanggan saat ini dan harus segera ditangani non-stop tanpa menunggu jam kantor.
```
   - Klik **`Kirim Laporan Blocker`**, lalu klik **`Lihat di Blocker Saya`**.
4. **Bandingkan Kedua Tiket di `Blocker Saya` & Uji Modal `Edit Tiket`:**
   - Perhatikan kedua kartu paling atas:
     - `Kritis Jam Kerja...` menampilkan lencana **`Jam Kerja`**.
     - `Kritis Darurat 24/7...` menampilkan lencana merah **`Darurat 24/7`**.
     - *(Jika Anda menguji sebelum jam 09:00 WIB atau mendekati/lewat jam 17:00 WIB, sisa waktu keduanya langsung berbeda mencolok karena `Jam Kerja` menghitung mulai jam masuk kerja, sedangkan `Darurat 24/7` langsung jalan 2 jam dari detik ini!)*
   - Pada kartu `Kritis Jam Kerja...`, klik tombol **`Edit Tiket`**.
   - Di dalam popup, centang kotak **`Darurat 24/7 (Non-Stop)`**, lalu klik **`Simpan Perubahan`** → pastikan lencana kartu berubah menjadi merah **`Darurat 24/7`**.
   - Klik **`Edit Tiket`** sekali lagi, **lepas** centang **`Darurat 24/7 (Non-Stop)`**, lalu klik **`Simpan Perubahan`** → pastikan kembali ke lencana **`Jam Kerja`**.

### ✅ Nyatakan LULUS jika:
- Kotak `Darurat 24/7` otomatis tercentang saat `Layanan Langsung Pengguna` dipilih dan otomatis lepas saat diganti dampak lain.
- Kedua tiket Kritis tampil dengan lencana berbeda (`Jam Kerja` vs `Darurat 24/7`).
- Perubahan mode melalui modal **`Edit Tiket`** berhasil mengubah lencana secara langsung.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Kotak `Darurat 24/7` tidak otomatis mengikuti pilihan dampak `Layanan Langsung Pengguna`, atau perubahan di `Edit Tiket` tidak tersimpan.

---

## UJI-14 — Bandingkan Target Waktu & Uji Tombol `Ubah Mode Waktu` oleh Atasan (`/blockers`)

🎯 **Apa yang Diuji:** Memastikan atasan/Head dapat melihat jelas perbedaan target waktu `Jam Kerja` vs `Darurat 24/7`, melihat penanda `Jeda Luar Jam Kantor` saat di luar 09:00–17:00 WIB, serta bisa mengubah mode waktu dengan alasan wajib min. 10 huruf sehingga target waktu langsung terhitung ulang.

🪟 **Jendela 5 (Arif Budiman — `head.eng@dutamedia.com`)**  
📍 Menu kiri: **Management → Antrean Blocker** (tekan **`F5`**)

### 📋 Langkah-Langkah
1. Di daftar sebelah kiri, klik secara bergantian:
   - **`Kritis Jam Kerja — Revisi Laporan Audit Internal`** → di panel kanan atas lihat lencana **`Jam Kerja (09:00–17:00 WIB)`** *(jika saat ini sebelum 09:00 WIB atau sesudah 17:00 WIB, tampil pula lencana **`Jeda Luar Jam Kantor`**)* dan catat jam **`TARGET BATAS PENANGANAN`**-nya.
   - **`Kritis Darurat 24/7 — Aplikasi Utama Klien Down`** → lihat lencana merah **`Darurat 24/7 (Non-Stop)`** dan bandingkan **`TARGET BATAS PENANGANAN`**-nya.
   - *(Anda juga bisa membandingkan tiket contoh yang sudah tersedia: `Validasi Skema Laporan Tutup Buku Bulanan Gagal` [Jam Kerja] vs `Layanan Callback Pembayaran Produksi Timeout` [Darurat 24/7].)*
2. **Uji Tombol `Ubah Mode Waktu` + Validasi Alasan < 10 Huruf:**
   - Klik kembali tiket **`Kritis Jam Kerja — Revisi Laporan Audit Internal`**.
   - Di kanan atas detail tiket, klik tombol **`Ubah Mode Waktu`**.
   - Pada popup **`Ubah Mode Waktu SLA`**:
     - Dropdown **`Mode Waktu Baru`**: pilih **`Darurat 24/7 (Berjalan terus-menerus tanpa jeda jam kantor)`**.
     - Kotak **`Alasan Perubahan Mode *`**: ketik teks pendek kurang dari 10 huruf, misal **`Darurat`**, lalu klik **`Simpan Mode Waktu`**.
     - Pastikan sistem **MENOLAK** dengan peringatan minimal 10 karakter!
3. **Ubah Mode Waktu dengan Alasan Lengkap:**
   - Ganti isi **`Alasan Perubahan Mode *`** dengan teks berikut:
```text
Ditingkatkan ke Darurat 24/7 karena laporan audit wajib disetor malam ini atas permintaan klien
```
   - Klik **`Simpan Mode Waktu`**.
   - Periksa 4 perubahan langsung di layar detail tiket:
     1. Muncul notifikasi hijau sukses.
     2. Lencana berubah menjadi merah **`Darurat 24/7 (Non-Stop)`**.
     3. Di bawah lencana muncul keterangan: **`Catatan penyesuaian mode: Ditingkatkan ke Darurat 24/7...`**, dan di bagian **Riwayat Penanganan** di bawah muncul entri perubahan mode tersebut.
     4. Jam **`TARGET BATAS PENANGANAN`** terhitung ulang otomatis (jika saat ini di luar jam kerja atau menjelang 17:00 WIB, target langsung maju menjadi +2 jam dari waktu laporan!).

### ✅ Nyatakan LULUS jika:
- Alasan < 10 karakter ditolak dengan pesan jelas.
- Perubahan mode berhasil, lencana berubah ke `Darurat 24/7 (Non-Stop)`, catatan alasan tampil di detail & riwayat tiket, dan target batas penanganan ikut terhitung ulang.

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Alasan pendek berhasil disimpan, lencana tidak berubah, catatan alasan tidak tampil, atau jam target waktu tidak dihitung ulang.

---

## UJI-15 — Cek Dampak Setelah Mengubah Mode Waktu (Catatan Sistem TIDAK Boleh Bocor ke Laporan)

🎯 **Apa yang Diuji:** Memastikan tindakan `Ubah Mode Waktu` yang baru saja Anda lakukan di **UJI-14** **TIDAK** ikut tercatat seolah-olah sebagai "Bantuan Lintas Tim" di `Pulse Dashboard` maupun `Laporan Eksekutif`.

🪟 **Tetap di Jendela 5 (Arif Budiman — `head.eng@dutamedia.com`)** *(boleh juga dicek di Jendela 1 Hendra)*

### 📋 Langkah-Langkah
1. Klik menu kiri: **Management → Pulse Dashboard**, tekan **`F5`**, lalu gulir ke panel **`Riwayat Bantuan Tim`** di sebelah kanan/bawah.
   - Pastikan **TIDAK ADA** entri bertuliskan `[SLA_MODE_CHANGED]` atau judul `Kritis Jam Kerja — Revisi Laporan Audit Internal` di sana.
2. Klik menu kiri: **Management → Laporan Eksekutif**, klik tab **`Bantuan Lintas Tim`**, pilih periode **`Hari Ini`** dan **`Bulan Ini`**.
   - Periksa tabel **`Log Rinci Kontribusi Bantuan`**: pastikan **TIDAK ADA** catatan perubahan mode waktu dari UJI-14 yang masuk ke statistik atau log bantuan!

### ✅ Nyatakan LULUS jika:
- Baik di `Riwayat Bantuan Tim` (`Pulse Dashboard`) maupun `Bantuan Lintas Tim` (`Laporan Eksekutif`), catatan sistem perubahan mode **0% bocor** (tidak muncul sama sekali).

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Perubahan mode waktu di UJI-14 muncul di `Riwayat Bantuan Tim` atau menambah angka total bantuan di `Laporan Eksekutif`.

---

## UJI-16 — Radar `Penuaan & Eskalasi`, Notifikasi Eskalasi, & Eskalasi Otomatis Tiket Macet

🎯 **Apa yang Diuji:** Memastikan halaman **Penuaan & Eskalasi** menampilkan lencana mode waktu & level eskalasi dengan rapi tanpa `NaN`, notifikasi eskalasi masuk ke atasan, dan tiket Darurat 24/7 yang dibiarkan macet otomatis naik ke Eskalasi Level 2 oleh mesin latar belakang.

🪟 **Jendela 5 (Arif Budiman — `head.eng@dutamedia.com`)**

### 📋 Langkah-Langkah
1. Klik menu kiri: **Management → Penuaan & Eskalasi**, lalu tekan **`F5`**.
2. Periksa tabel **`Daftar Kendala Tertahan`** yang tampil:
   - Cari **`Sinkronisasi Replika Database Staging Tertunda`** → pada kolom **Status Batas Waktu** pastikan tampil pil merah **`Terlewat (...j)`** + lencana **`Jam Kerja`** + **`Eskalasi Lv. 1`**.
   - Cari **`Layanan Callback Pembayaran Produksi Timeout`** *(tiket Darurat 24/7 yang sudah diterima PIC namun dibiarkan macet > 2,5 jam)* → pastikan tampil pil merah **`Terlewat (...j)`** + lencana merah **`Darurat 24/7`** *(dan lencana **`Eskalasi Lv. 2`** apabila mesin otomatis 5 menitan sudah berjalan)*.
   - **Cek kartu KPI `Dijeda Sementara`:** pastikan tiket yang sedang dijeda (bila ada) terpisah rapi dan tidak ikut kena eskalasi otomatis.
   - Pastikan di seluruh tabel **tidak ada tulisan `NaN`** dan layar tidak meluber ke kanan (tidak ada *scroll* horizontal aneh).
3. **Cek Mesin Eskalasi Otomatis Berjalan:**
   - Mesin eskalasi otomatis berjalan setiap **5 menit**. Jika baris **`Layanan Callback Pembayaran Produksi Timeout`** belum menampilkan lencana **`Eskalasi Lv. 2`**, tunggu maksimal 5 menit lalu klik tombol **`Segarkan Data`** di pojok kanan atas → pastikan lencana **`Eskalasi Lv. 2`** muncul *(tetap berjalan walau sedang di luar jam kantor karena bertipe `Darurat 24/7`!)*.
4. **Cek Notifikasi Masuk ke Atasan & Direktur:**
   - Di 🪟 **Jendela 5 (Arif Budiman — Head of Engineering)** → klik menu kiri: **Workspace → Notifikasi**.
     - Pastikan tampil notifikasi **`Eskalasi Otomatis Level 1: Sinkronisasi Replika Database Staging Tertunda`**.
   - Pindah ke 🪟 **Jendela 1 (Hendra Wijaya — Direktur)** → klik menu kiri: **Workspace → Notifikasi**.
     - Pastikan tampil notifikasi **`Eskalasi Otomatis Level 2: Layanan Callback Pembayaran Produksi Timeout`** *(juga otomatis terkirim ke 🪟 Jendela 4 Bambang Pratama selaku PIC)*.

### ✅ Nyatakan LULUS jika:
- Halaman `Penuaan & Eskalasi` rapi, menampilkan lencana `Jam Kerja`, `Darurat 24/7`, dan `Eskalasi Lv. 1 / Lv. 2` tanpa `NaN` dan tanpa layar meluber ke samping.
- Tiket `Layanan Callback Pembayaran Produksi Timeout` otomatis naik ke **Eskalasi Level 2** dan notifikasi Level 1 & Level 2 masuk tepat sasaran ke **Notifikasi** Head (Arif) & Direktur (Hendra).

### ❌ Nyatakan PERLU PERBAIKAN jika:
- Tiket Darurat 24/7 yang lewat batas waktu tidak kunjung naik level setelah > 5 menit, muncul `NaN`, atau notifikasi eskalasi masuk berulang-ulang ganda untuk tiket yang sama.

---

# BAGIAN E — PENUTUP SETELAH SELESAI MENGUJI

1. **Jika tadi Anda menjalankan UJI-00 (melonggarkan jam batas pagi):**
   - Di 🪟 **Jendela 1 (Hendra Wijaya)** → **Administration → Kebijakan & Cut-off** → klik **`+ Buat Versi Kebijakan Baru`** → pilih **`Jam Kerja & Batas Pengiriman (Cut-Off)`** → kembalikan Pagi ke **`09:00` / `09:30`** dan Sore ke **`17:00` / `21:00`** → alasan `Kembalikan batas waktu pagi ke jadwal normal kantor setelah uji coba selesai` → klik **`Simpan & Terapkan Versi Baru`**.
2. **Isi dan serahkan Lembar Rekap Hasil Uji di bawah** (beserta screenshot bila ada bagian yang berstatus **`PERLU PERBAIKAN`**).

---

# LEMBAR REKAP HASIL UJI (DIISI OLEH PENGUJI)

**Nama Penguji:** ___________________________ · **Tanggal & Jam Uji:** ___________________________

Berikan tanda **`LULUS`** atau **`PERLU PERBAIKAN`** pada kolom Status. Jika **`PERLU PERBAIKAN`**, tulis singkat apa yang terjadi dan lampirkan screenshot-nya agar langsung bisa diperbaiki sebelum lanjut ke Gelombang 4.

| Kode | Ringkasan Skenario Uji | Gelombang | Status (`LULUS` / `PERLU PERBAIKAN`) | Catatan Temuan / Screenshot |
|---|---|---|---|---|
| **UJI-01** | Tambah Kategori & Dampak tanpa "Kode Sistem", kode otomatis anti-bentrok, kelompok baru di atas `5. Lainnya` | G1 | | |
| **UJI-02** | Geser urutan kelompok (`↑ Naik` / `↓ Turun`) & urutan kategori sinkron ke `Lapor Blocker` & `Laporan Eksekutif` | G1 | | |
| **UJI-03** | Sorotan `Carry-Over · Hari ke-1` vs `Carry-Over Berulang · Hari ke-3` di `My Today` (Pagi & EOD) dan `Riwayat Saya` | G1 | | |
| **UJI-04** | Bahasa keterkaitan (`Menunggu kendala tersebut selesai dulu` & `Sekadar berkaitan`), tolak saling menunggu 2–3 tingkat, & *Auto-Resume* | G1 + Regresi | | |
| **UJI-05** | `Pulse Dashboard`: 3 filter periode (tanpa `NaN%`) & 4 jenis Peringatan Otomatis (termasuk Indikasi Risiko Disembunyikan) | G2A | | |
| **UJI-06** | `Pulse Dashboard`: modal `Detail Output` + foto Before–After, `Belum Submit` kecualikan Raka (Cuti) & CEO/Admin, & tab `Carry-Over` | G2A | | |
| **UJI-07** | Pembatasan akses Head Engineering di `Pulse Dashboard` (hanya lihat Divisi Engineering) | G2A | | |
| **UJI-08** | `Laporan Eksekutif`: Tab `Kepatuhan` & `Bantuan Lintas Tim` (0 log teknis sistem) + Unduh CSV | G2B | | |
| **UJI-09** | `Laporan Eksekutif`: Tab `Kategori & Eskalasi` (pola berulang, daftar siap eskalasi, filter 1 kategori) + Unduh CSV | G2B | | |
| **UJI-10** | `Laporan Eksekutif`: Tab `Beban Kerja Tim` (3 tingkat: Padat/Normal/Longgar, buka rincian anggota, Raka cuti, filter Magang) + Unduh CSV | G2B | | |
| **UJI-11** | Pembatasan akses Head Engineering di seluruh 4 tab `Laporan Eksekutif` (terkunci ke Engineering) | G2B | | |
| **UJI-12** | `Kebijakan & Cut-off`: Jam kerja dinamis (`09:00–17:00`), tolak jam terbalik, 0 kata `"SLA"`, & Tambah–Tolak Duplikat–Hapus Hari Libur | G3 | | |
| **UJI-13** | `Lapor Blocker`: centang otomatis `Darurat 24/7` saat `Layanan Langsung Pengguna`, kontras 2 tiket Kritis, & ubah mode di `Edit Tiket` | G3 | | |
| **UJI-14** | `Antrean Blocker`: lencana `Jam Kerja`/`Jeda Luar Jam Kantor`/`Darurat 24/7`, tombol `Ubah Mode Waktu` (tolak < 10 huruf & hitung ulang target) | G3 | | |
| **UJI-15** | Dampak `Ubah Mode Waktu`: catatan sistem tidak bocor ke `Riwayat Bantuan Tim` (`Pulse Dashboard`) & `Bantuan Lintas Tim` (`Laporan Eksekutif`) | G3 + Dampak | | |
| **UJI-16** | `Penuaan & Eskalasi` & `Notifikasi`: lencana mode/eskalasi rapi (0 `NaN`), tiket Darurat macet otomatis naik ke Lv. 2 & masuk notifikasi | G3 | | |
