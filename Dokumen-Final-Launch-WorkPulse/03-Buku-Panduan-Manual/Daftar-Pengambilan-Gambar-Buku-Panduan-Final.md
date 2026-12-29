# Daftar Pengambilan Gambar Tangkapan Layar — Buku Panduan Final WorkPulse

**Perusahaan:** CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)  
**Tujuan:** Panduan terurut untuk mengambil 12 tangkapan layar aplikasi final setelah kode Fase 7 (*rebrand* `CV CIPTA DUTA TEKNOLOGI`, 7 divisi resmi + `Management`, status `Masa Percobaan / Probation`, dan kategori `Libur Pengganti Jadwal Shift`) selesai di-*deploy* ke server produksi pada **Siklus 7.6**.  
**Folder Penyimpanan Gambar:** `Dokumen-Final-Launch-WorkPulse/03-Buku-Panduan-Manual/gambar/`  
**Perintah Cetak Ulang Otomatis PDF Setelah Gambar Terisi:**
```bash
node scripts/render-docs-pdf.mjs --manuals
```
*(Begitu seluruh atau sebagian berkas `.png` di bawah diletakkan di folder `gambar/`, perintah di atas akan otomatis mengganti kotak `SLOT TANGKAPAN LAYAR FINAL` menjadi gambar tangkapan layar asli di kedua file `.pdf`!)*

---

## A. Enam Gambar untuk Buku Panduan Versi 1 (`Karyawan & Magang`)

| No | Nama Berkas Target (`gambar/...`) | Akun Login Uji | Halaman / URL | Elemen Wajib Terlihat Jelas di Gambar |
|---|---|---|---|---|
| **1** | `01-halaman-login-dan-aktivasi.png` | *(Belum login)* | `/login` | Kop WorkPulse `DUTAMEDIA`, teks panduan login ramah Gmail (`Masukkan alamat email akun WorkPulse dan kata sandi Anda.`), dan input email/sandi yang bersih. |
| **2** | `02-profil-saya-hubungkan-telegram.png` | Karyawan `PROBATION` (`Gunawan`) | `/profile` | Identitas pengguna, lencana **`Masa Percobaan`**, divisi resmi, nama atasan langsung, kolom `Email Pribadi`, dan tombol **`Hubungkan Telegram`**. |
| **3** | `03-my-today-morning-commitment.png` | Karyawan (`Gunawan`) | `/today` (Tab 1) | Formulir `Morning Commitment`, pilihan 4 bobot (`Low/Medium/High/Very High`), tombol unggah bukti *Before*, dan panel **`Contoh Pekerjaan Divisi`** yang terbuka di samping. |
| **4** | `04-my-today-eod-dan-lembur.png` | Karyawan (`Gunawan`) | `/today` (Tab 3 & Tab 4) | Tampilan `EOD Outcome` dengan unggah bukti *After* dan/atau tampilan Tab 4 **`Laporan Lembur`** terpisah. |
| **5** | `05-lapor-blocker-16-kategori-9-dampak.png` | Karyawan / Magang | `/raise-blockers` | Modal/form `Lapor Blocker` menampilkan dropdown 16 Kategori dalam 5 kelompok dan kotak centang 9 Dampak (pilih 1–3). |
| **6** | `06-rapor-poin-saya-dan-riwayat-2-tanggal.png` | Karyawan (`Gunawan`) | `/my-points` | 3 kartu angka utama (`Poin Kinerja +`, `Pengurangan -`, `Skor Bersih & % Target`), tabel `Riwayat Catatan Poin` yang memperlihatkan 2 tanggal (`tanggal kerja` & `dicatat ... WIB`), serta tombol `Ajukan Klarifikasi`. |

---

## B. Enam Gambar untuk Buku Panduan Versi 2 (`Atasan, HRGA, & Pimpinan`)

| No | Nama Berkas Target (`gambar/...`) | Akun Login Uji | Halaman / URL | Elemen Wajib Terlihat Jelas di Gambar |
|---|---|---|---|---|
| **7** | `07-antrean-blocker-dan-jeda-sla.png` | `Technical Lead` (`Nicko`) atau `Head` (`Adi`) | `/blockers` | Daftar tiket kendala dengan detail Kategori & Multi-Dampak lengkap (tanpa badge singkatan kaku), indikator batas waktu/jeda SLA, dan tombol tindakan PIC. |
| **8** | `08-pemeriksaan-poin-tim-1-kartu-gabungan.png` | `Head of Engineering` (`Adi Setiawan`) | `/points/reviews` | 1 kartu gabungan per karyawan dengan pratinjau bukti *Before–After*, persetujuan terpisah Bobot vs Lembur, tombol `Setujui Sekaligus`, dan centang `Simpan ke Daftar Contoh Acuan Divisi`. |
| **9** | `09-rekap-poin-tim-dan-penyesuaian-manual.png` | `Head` (`Adi`) atau `Direktur` (`Eka`) | `/points/team-recap` | Tabel alfabetis `Rekap Poin Tim` (tanpa nomor peringkat), kolom `Komposisi Bobot` & `Tugas Tertahan Blocker`, serta tombol `+ Penyesuaian Poin Manual`. |
| **10** | `10-contoh-bobot-tugas-dan-pengaturan-ai.png` | `Head` (`Adi`) / `Direktur` (`Eka`) | `/point-examples` & `/admin/ai-settings` | Pemilih divisi `Engineering` & `Delivery` milik `Adi Setiawan` di `/point-examples` atau Kartu 3 `/admin/ai-settings` menampilkan **`8 / 8`** divisi siap (bebas teks `"10 Divisi"`). |
| **11** | `11-hrga-cuti-resmi-dan-dispensasi-shift.png` | `HR & GA` (`Sagita Wulandari`) | `/hrga/exemptions` | Formulir `Manajemen Dispensasi` menampilkan pilihan kategori **`Libur Pengganti Jadwal Shift`** serta tautan/tampilan `Pencatatan Cuti Resmi`. |
| **12** | `12-saluran-notifikasi-email-telegram-12-pemicu.png` | `Admin Sistem` atau `HR & GA` | `/admin/notifications` | Kartu status `Email` & `Telegram Bot` aktif beserta tab **`Matriks Pemicu (12)`** yang menampilkan label pemicu #11 **`Pencatatan & Perubahan Cuti Resmi`**. |

---

## C. Standar Kualitas Pengambilan Gambar
1. **Resolusi layar:** `1440 x 900` atau `1366 x 768` (zoom browser `100%`) agar huruf tajam dan tidak terpotong.
2. **Privasi data:** pastikan tidak ada kata sandi, kunci API penuh, token bot Telegram, atau nomor HP pribadi yang tampak pada gambar.
3. **Konsistensi identitas:** seluruh gambar diambil setelah *deploy* Fase 7 sehingga lencana organisasi menampilkan **`CV CIPTA DUTA TEKNOLOGI`** / **`DUTAMEDIA`** dan tepat **7 divisi resmi + `Management`**.
