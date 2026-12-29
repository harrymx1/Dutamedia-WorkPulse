# Rencana & Persiapan Matang Fase 7 — Data Asli Perusahaan, Diagram Teknis, Infografis, Buku Panduan Manual, & Uji Nyata Pra-*Launch*

**Proyek:** Dutamedia WorkPulse — **CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)**  
**Tanggal Penyusunan:** Selasa, 29 Desember 2026  
**Status Dokumen:** **SELESAI & TERUJI — FASE 7 DITUTUP RESMI DI REPO `origin` (29 DESEMBER 2026)** *(7 commit bukti: `e9edcfb`, `a20bb1a`, `4eb510a`, `37c3b7e`, `05e8e31`, `1b81bd4`, `64822bc`; gerbang kualitas aktual pasca-`64822bc`: `72/72` berkas uji backend [`595/595` tes], `51/51` berkas uji frontend [`402/402` tes], build backend & frontend `0` galat; 12 skenario simulasi live + 5 perbaikan temuan QA + 12 tangkapan layar asli & cetak ulang PDF final + Uji Akhir 2 Menit undangan Brevo nyata & koneksi 1 klik Telegram di ponsel lulus 100% serta telah direset bersih kembali; siap menuju Tahap 3–8: repo perusahaan, deploy `https://workpulse.dutamedia.com`, Grand Final Manual Test, Video Demo & Sosialisasi, serta Go-Live resmi)*  
**Dokumen Acuan Terkait:**
- `Dokumen-Rencana-Final-Launch/Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md` (`R-03`, `R-12`, `L-05`, Fase 7)
- `Dokumen-Rencana-Final-Launch/Data-Asli-Perusahaan/Formulir-Data-Perusahaan-Divisi-dan-Karyawan-v2-TERISI.xlsx` *(sumber data asli HRGA)*
- `Dokumen-Rencana-Final-Launch/Rencana-dan-Persiapan-Matang-Fase-4-Modul-AI-Rekomendasi-Bobot.md` *(SELESAI & TERUJI)*
- `Dokumen-Rencana-Final-Launch/Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md` *(4 syarat produksi AI & poin sosialisasi karyawan/atasan untuk Fase 7)*
- `Dokumen-Rencana-Final-Launch/Rencana-dan-Persiapan-Matang-Fase-5-Penyimpanan-Berkas-dan-Server-Produksi.md` *(SELESAI & TERUJI)*
- `Dokumen-Rencana-Final-Launch/Rencana-dan-Persiapan-Matang-Fase-6-Integrasi-Telegram-dan-Email-SMTP.md` *(SELESAI & TERUJI — 29 Desember 2026)*
- `Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.md` (**v2.0**)

---

## 1. Posisi Fase 7 & Kondisi Aktual Proyek Pasca-Fase 6

Fase 7 adalah **fase terakhir sebelum peluncuran resmi (*Go-Live*)** WorkPulse di lingkungan produksi kantor **CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)**. Seluruh fitur inti aplikasi dari Fase 1 sampai Fase 6 sudah selesai dibangun, lulus seluruh unit test, dan teruji langsung di server produksi (Vercel + Render + Supabase + Brevo + Telegram Bot).

Modal yang sudah tersedia dan menjadi titik berangkat Fase 7 per 29 Desember 2026:
1. **39 model tabel database PostgreSQL** di `backend/prisma/schema.prisma` yang mencakup seluruh modul: otentikasi & undangan, struktur organisasi, 16 kategori & 9 dampak Blocker, `Penanggung Jawab Kategori`, `Reviewer Sementara`, laporan harian 4 tab (termasuk `Laporan Lembur` terpisah), bukti kerja di *Object Storage* (Fase 5), Sistem Poin lengkap (Fase 3), Modul AI 3 Mode (Fase 4), dan Saluran Email + Telegram + `Email Pribadi` + Pengingat Harian (Fase 6).
2. **Data asli perusahaan dari HRGA** sudah tersimpan aman di dalam repositori pada `Dokumen-Rencana-Final-Launch/Data-Asli-Perusahaan/Formulir-Data-Perusahaan-Divisi-dan-Karyawan-v2-TERISI.xlsx` dan telah diperiksa baris demi baris bersama bagan struktur organisasi resmi perusahaan.
3. **Alat cetak dokumen profesional tersedia di lingkungan lokal:** Node.js, Python 3.13, Google Chrome, dan Microsoft Edge terpasang sehingga cetak HTML A4 → `.pdf` dan render gambar `.png` beresolusi tinggi untuk Diagram Teknis, Infografis, dan 2 Versi Buku Panduan dapat dilakukan langsung secara otomatis dan konsisten.
4. **Kepatuhan berkas terlindungi:** seluruh berkas arsip lama di `UAT/`, `Panduan-Serah-Terima/`, `UAT-Manual-Test-Cases.md`, `Dokumen-Sistem-Poin/Panduan-Presentasi-Sistem-Poin-WorkPulse.md`, `.gitignore`, dan `PKL dan Skripsi/` **tidak boleh diubah atau ditimpa**. Seluruh hasil dokumentasi baru Fase 7 disimpan pada folder keluaran baru **`Dokumen-Final-Launch-WorkPulse/`**.

---

## 2. Profil Resmi Perusahaan, 7 Divisi + Management, & Hasil Audit Lengkap Excel HRGA

### A. Profil Resmi Perusahaan (Lembar 1 Excel HRGA)

| Atribut | Nilai Resmi Perusahaan (`Formulir v2 TERISI`) | Kondisi Kode Sebelum Fase 7 | Tindakan Fase 7 |
|---|---|---|---|
| **Nama Resmi Badan Usaha** | **`CV CIPTA DUTA TEKNOLOGI`** *(spasi akhir dibersihkan)* | `PT Dutamedia Mandiri Pratama` | Ganti menyeluruh di backend, frontend, template email/PDF, & prompt AI |
| **Nama Singkat / Panggilan** | **`DUTAMEDIA`** | `Dutamedia` | Pertahankan & seragamkan di `app.ts`, kop PDF, dan infografis |
| **Bidang Usaha** | Pengembangan Perangkat Lunak (*Software*) | — | Cantumkan pada profil dokumen & kop pengantar panduan |
| **Alamat Lengkap Kantor** | Ruko Permata Tunggulwulung, Jl. Akordion No. Kav. 10–11, Tunggulwulung, Lowokwaru, Kota Malang, Prov. Jawa Timur – 65143 | — | Cantumkan di dokumen resmi & Buku Panduan |
| **Telepon / Email Kantor / Web** | `031 - 30004000` · `admin@dutamedia.com` · `dutamedia.com` | — | Cantumkan pada kop & kontak bantuan Buku Panduan |
| **Domain Email Kerja** | `@dutamedia.com` *(magang & sebagian staf memakai Gmail aktif)* | `@dutamedia.com` | Dukung `@dutamedia.com` maupun Gmail aktif yang benar-benar memiliki kotak masuk |
| **Direktur / Pimpinan Tertinggi** | **`EKA BUDI MAHARDHIKA PUTRA`** | Contoh `Hendra Wijaya` | Terkonfirmasi HRGA & diterapkan: `dhika@dutamedia.com` *(HP `+62 818-383-155`, Telegram `@dcikul`)* |
| **Hari Kerja Resmi** | **Terkonfirmasi Stakeholder (3 Kelompok):** Mayoritas **Senin – Jumat** · Security & OB **Senin – Sabtu** · Tim **Ops & Infra** jadwal *shift* (terkadang masuk Minggu lalu ambil libur pengganti di hari aktif Senin–Jumat) | Senin – Jumat wajib, Sabtu–Minggu opsional | **Tidak perlu rombak kalender 6 hari seluruh kantor.** Mayoritas tetap Senin–Jumat; Security/OB & Tim Ops tetap bisa lapor dan dapat poin penuh di Sabtu/Minggu sampai `21:00 WIB`; hari libur pengganti Tim Ops di Senin–Jumat dicatat satu pintu oleh **HRGA** melalui **`Manajemen Dispensasi` (`Libur Pengganti Jadwal Shift`)** *(otomatis menghapus `Tidak Lapor` & membatalkan pengurangan poin meski dicatat hari sama atau keesokan harinya; dievaluasi lagi akhir Masa Uji Coba Bulan ke-1)* |
| **Jam Kerja Resmi vs Batas Pagi** | Kantor `08:00 - 17:00 WIB` · Zona `WIB` | `09:00 - 17:00 WIB` | **Keputusan terkunci:** pertahankan batas tepat waktu `Morning Commitment` fleksibel (`09:00` / `09:30 WIB`) untuk memberi ruang budaya *startup*; dapat diubah kapan saja di menu `Kebijakan` |
| **Logo Resmi Perusahaan** | Kosong di Excel *(opsional diminta ke HRGA)* | Ikon `WP` WorkPulse | Pakai ikon `WP` WorkPulse yang sudah rapi; jika berkas PNG/SVG datang dari HRGA, tinggal disisipkan |

---

### B. Penyelarasan Daftar Divisi (10 Enum Lama → 7 Divisi Resmi + `Management`)

| No | Kode Excel | Nama Resmi Divisi (Tampilan Layar) | Nilai Enum `CanonicalFunction` | Kepala Divisi / Penanggung Jawab | Perubahan dari Kode Lama |
|---|---|---|---|---|---|
| 1 | `DLV` | **`Delivery`** | `Delivery` | `Adi Setiawan` *(Sementara — lewat `Reviewer Sementara`)* | Tetap |
| 2 | `ENG` | **`Engineering`** | `Engineering` | `Adi Setiawan` | Tetap |
| 3 | `OPS` | **`Operations & Infrastructure`** | `OperationsInfrastructure` | `Moch. Nasrulloh` | Tetap |
| 4 | `R&D` | **`R&D & Technical Advisory`** | `RnD` | `Mohammad Annas Al-Hariri` | Perbarui label layar dari `R&D` menjadi `R&D & Technical Advisory` |
| 5 | `SLS` | **`Sales`** | **`Sales`** *(Baru)* | `Fatchur Rozi` | **Menggabungkan** `BusinessDevelopment` + `SalesEnablementPresales` menjadi `Sales` |
| 6 | `FIN` | **`Finance`** | `Finance` | `Lisa Yusti Innah Eka Wulan Ratna Ningsih` *(terkonfirmasi HRGA sebagai `HEAD` & PIC `FINANCE`; `Oivi` akan dinonaktifkan setelah masa resign)* | Tetap |
| 7 | `HRGA` | **`HR & GA`** | `HRGA` | `Sagita Wulandari` | Perbarui label layar menjadi `HR & GA` *(atau `HR & GA (Legal)` pada deskripsi)* |
| 8 | `MGT` | **`Management`** *(khusus Direktur & Admin Sistem)* | `Management` | `Eka Budi Mahardhika Putra` | Tetap *(dihapus: `Quality`, `BusinessDevelopment`, `SalesEnablementPresales`)* |

---

### C. Daftar Master 29 Personel Perusahaan + 1 Akun Admin Sistem = 30 Akun Total (Hasil Pemetaan Excel + Bagan Organisasi + Konfirmasi Stakeholder)

> **Catatan Pemetaan & Keputusan Stakeholder:** Kolom `Peran WorkPulse` di bawah telah dikoreksi dari kesalahan pilih dropdown pada Excel HRGA agar sesuai hak akses asli aplikasi WorkPulse. Baris `#25` Excel HRGA (**Farid Ghoni**) **tidak dimasukkan ke sistem** atas konfirmasi resmi Stakeholder karena berada di perusahaan yang berbeda. **Pak Sugito (Security)** dan **Mas Erik Fajar (OB & Messenger)** **tetap dimasukkan** sesuai arahan Stakeholder. Seluruh **30 akun produksi resmi** di bawah ini telah **100% terkonfirmasi, tervalidasi, dan teruji**.

| No | NIK | Nama Lengkap | Email Login Target | Status Karyawan Target | Divisi Target | Jabatan | Peran WorkPulse Target | Atasan Langsung | Status Kelengkapan |
|---|---|---|---|---|---|---|---|---|---|
| 0A | — | **Sistem Administrator WorkPulse** | `admin@dutamedia.com` | `PERMANENT` | `Management` | Administrator Sistem WorkPulse | `SYSTEM_ADMIN` | — | **SIAP** *(akun khusus pengelolaan sistem, tidak masuk target poin)* |
| 0B | — | **Eka Budi Mahardhika Putra** | **`dhika@dutamedia.com`** | `PERMANENT` | `Management` | Direktur | `CEO_MANAGEMENT` | — | **SIAP 100%** *(HP `+62 818-383-155`, Telegram `@dcikul`)* |
| 1 | `2017010902` | Mohammad Annas Al-Hariri | `annas@dutamedia.com` | `PERMANENT` | `RnD` | Research and Development | `HEAD` | Eka Budi Mahardhika Putra | **SIAP** |
| 2 | `2019010203` | Thoriqul Aziz | `thoriq@dutamedia.com` | `PERMANENT` | `Engineering` | Senior Software Engineer | `EMPLOYEE` | Adi Setiawan | **SIAP** |
| 3 | `2019011105` | Moch. Nasrulloh | `nasrul@dutamedia.com` | `PERMANENT` | `OperationsInfrastructure` | Head of Operations & Infrastructure | `HEAD` | Eka Budi Mahardhika Putra | **SIAP** |
| 4 | `2020010806` | Ikhsan Maulana Yusup | `ikhsan@dutamedia.com` | `PERMANENT` | **`Delivery`** | Presales and Marketing Support | `EMPLOYEE` | **Adi Setiawan** | **SIAP 100%** *(pindah ke `Delivery` bawah Adi Setiawan)* |
| 5 | `2021010107` | Fakhrizal Asshiddiq | `fakhrizal.asshiddiq@dutamedia.com` | `PERMANENT` | `OperationsInfrastructure` | Network and Infrastructure | `EMPLOYEE` *(koreksi dari `Admin IT`)* | Moch. Nasrulloh | **SIAP** *(+ PIC Kategori `NETWORK`)* |
| 6 | `2022010308` | Achmad Noer Wahid Eka Putra | `achmad@dutamedia.com` | `PERMANENT` | `OperationsInfrastructure` | IT Specialist | `EMPLOYEE` *(koreksi dari `Admin IT`)* | Moch. Nasrulloh | **SIAP** *(+ PIC Kategori `INFRA`, `HOSTING_DOMAIN`)* |
| 7 | `2022011012` | Oivi Deasepta Riyani | `oivi@dutamedia.com` | `PERMANENT` | `Finance` | Finance | `EMPLOYEE` *(koreksi dari `HRGA`)* | **Lisa Yusti Innah** | **SIAP** *(akan dinonaktifkan HRGA setelah selesai resign)* |
| 8 | `2023010113` | Rahian M. Suari | `rahianfatih@dutamedia.com` | `PERMANENT` | `OperationsInfrastructure` | Technical Support | `EMPLOYEE` | Moch. Nasrulloh | **SIAP** *(+ PIC Kategori `WORK_DEVICE`)* |
| 9 | `2023010814` | Nicko Yan Utama | `nickoyanutama@dutamedia.com` | `PERMANENT` | `Engineering` | Technical Lead | `SUPERVISOR` | Adi Setiawan | **SIAP** *(+ PIC Kategori `TECHNICAL`)* |
| 10 | `2024010620` | Sugito | **`sugito@dutamedia.com`** *(undangan/reset via `personalEmail: gita@dutamedia.com`)* | `PERMANENT` | `HRGA` | General Affairs (Security) | `EMPLOYEE` | Sagita Wulandari | **SIAP 100%** *(tanpa HP/Telegram; jadwal Senin–Sabtu; didampingi 1–2 rekan HR & GA)* |
| 11 | `2024010723` | M. Rifqi Aulia Rochman | `m.rifqi@dutamedia.com` | `PERMANENT` | `Engineering` | Fullstack Developer | `EMPLOYEE` | Adi Setiawan | **SIAP** |
| 12 | `2025010126` | Abdur Rohman | `rohman@dutamedia.com` | `CONTRACT` | `Engineering` | Fullstack Mobile Developer | `EMPLOYEE` | Adi Setiawan | **SIAP** |
| 13 | `2025010427` | Bintang Setiawan | `bintang@dutamedia.com` | `CONTRACT` | `OperationsInfrastructure` | IT Support | `EMPLOYEE` | Moch. Nasrulloh | **SIAP** *(+ PIC Kategori `ACCESS_SECURITY`)* |
| 14 | `2025010431` | Dio Bayu Bagaskara | `diobayu@dutamedia.com` | `CONTRACT` | `Delivery` | Product Manager | `PROJECT_MANAGER` *(koreksi dari `EMPLOYEE`)* | Adi Setiawan | **SIAP** *(+ PIC Kategori `REQUIREMENT`)* |
| 15 | `2025010629` | Pranata Dito Fitriyansyah | `pranatadito@dutamedia.com` | `PERMANENT` | `OperationsInfrastructure` | IT Support | `EMPLOYEE` | Moch. Nasrulloh | **SIAP** |
| 16 | `2025021232` | Fatchur Rozi | `fatchurrozi@dutamedia.com` | `CONTRACT` | `Sales` | Head Sales | `HEAD` | Eka Budi Mahardhika Putra | **SIAP** |
| 17 | `2026010838` | Erik Fajar Setya Budi | `eerikfajar1@gmail.com` *(atau `@dutamedia.com` jika kotak surat dibuat IT)* | `CONTRACT` | `HRGA` | General Affairs (Office Boy & Messenger) | `EMPLOYEE` | Sagita Wulandari | **SIAP** *(terkonfirmasi Stakeholder masuk; jadwal Senin–Sabtu)* |
| 18 | `2026010839` | Sagita Wulandari | `gita@dutamedia.com` | `CONTRACT` | `HRGA` | HRGA and Corporate Legal | `HRGA` *(koreksi dari `HEAD`)* | Eka Budi Mahardhika Putra | **SIAP** *(+ PIC Kategori `OFFICE_FACILITY`, `LEGAL`)* |
| 19 | `2026010840` | Adi Setiawan | `adisetiawan@gmail.com` *(atau `@dutamedia.com` jika kotak surat dibuat IT)* | `CONTRACT` | `Engineering` *(+ `Reviewer Sementara` `Delivery`)* | Head of Engineering | `HEAD` | Eka Budi Mahardhika Putra | **SIAP** |
| 20 | `2026010841` | Gunawan | `gunawan@dutamedia.com` | **`PROBATION`** | `Engineering` | Front End Developer | `EMPLOYEE` | Adi Setiawan | **SIAP** |
| 21 | `2026010842` | Lisa Yusti Innah Eka Wulan Ratna Ningsih | `lisa@dutamedia.com` | **`PROBATION`** | `Finance` | Finance | **`HEAD`** | Eka Budi Mahardhika Putra | **SIAP 100%** *(+ PIC Kategori `FINANCE`)* |
| 22 | `2026010844` | Aisyaharani Nuriyanto | `aisyaharani@dutamedia.com` | `CONTRACT` | `Delivery` | Project Manager | `PROJECT_MANAGER` *(koreksi dari `EMPLOYEE`)* | Adi Setiawan | **SIAP** |
| 23 | `2026011143` | Lailatul Fadhilla Nur Hidayatulla | `dila@dutamedia.com` | **`PROBATION`** | `OperationsInfrastructure` | IT Support | `EMPLOYEE` | Moch. Nasrulloh | **SIAP** |
| 24 | `2026020636` | Hari Wibowo | `hari.wibowo@dutamedia.com` | `CONTRACT` | `Sales` | Business Development Executive | **`EMPLOYEE`** *(sejajar Head Sales — melapor langsung & dinilai Direktur)* | Eka Budi Mahardhika Putra | **SIAP 100%** *(terlindungi aturan isolasi rekan sejajar)* |
| 25 | — | Dinda Fajar Anggraini | `dindafjr.04@gmail.com` | `INTERN` | `HRGA` | Intern Admin HR | `EMPLOYEE` | Sagita Wulandari | **SIAP** *(27/07/2026 – 27/01/2027)* |
| 26 | — | Harry Phalosa Telumbanua | **`ryyphalosa@gmail.com`** | `INTERN` | `Engineering` | Intern Web Developer | `EMPLOYEE` | Adi Setiawan | **SIAP 100%** *(31/08/2026 – 07/03/2027)* |
| 27 | — | Srikandini Wahyuningratri Putri | **`rikanwswp@gmail.com`** | `INTERN` | `Sales` | Intern Employer Branding & Marketing | `EMPLOYEE` | Fatchur Rozi | **SIAP 100%** *(01/12/2026 – 31/05/2027)* |
| 28 | — | Adyatma Irfananda Baskara Yudha | **`adyatmaaiby2101@gmail.com`** | `INTERN` | `Sales` | Intern Employer Branding & Marketing | `EMPLOYEE` | Fatchur Rozi | **SIAP 100%** *(16/12/2026 – 30/04/2027)* |

> **Pengingat Keamanan Email Login:** Jangan menggunakan alamat `@dutamedia.com` buatan jika kotak suratnya tidak benar-benar dibuat oleh tim IT kantor, karena email login WorkPulse dipakai menerima tautan aktivasi, reset kata sandi, dan notifikasi email. Bagi magang atau staf yang belum punya kotak surat `@dutamedia.com`, tetap gunakan alamat Gmail aktifnya.

---

## 3. Draf Pemetaan Awal 16 Penanggung Jawab Kategori Blocker (`blocker_category_owners`) & Data Pendukung Pra-*Launch*

### A. Usulan Pemetaan 16 Kategori Blocker ke Karyawan Asli CV Cipta Duta Teknologi

> **Catatan Aturan Kerja:** Di WorkPulse, jika kategori memiliki `Penanggung Jawab Kategori` aktif (bukan magang, tidak sedang cuti), tiket kendala langsung mengarah kepadanya. Jika sedang cuti, tiket naik otomatis ke atasannya (`N+1 → N+2 → CEO`) atau `Reviewer Sementara`. Untuk kategori umum yang bergantung pada divisi pelapor (`APPROVAL`, `CROSS_TEAM`, `RESOURCE`, `VENDOR`, `OTHER`), `defaultDivision` dibiarkan kosong sehingga mengarah ke atasan langsung pelapor / divisi yang dipilih pelapor.

| No | Kelompok | Kode Kategori | Nama Kategori | Usulan Penanggung Jawab Kategori (PIC Utama) | Cadangan Divisi (`defaultDivision`) | Catatan Konfirmasi |
|---|---|---|---|---|---|---|
| 1 | 1. Teknis & Sistem | `TECHNICAL` | Teknis & Kode Program | **Nicko Yan Utama** (`Technical Lead`) | *(Atasan langsung / Engineering)* | Sesuai DEC-017: tiket teknis menuju Tech Lead lewat Penanggung Jawab Kategori |
| 2 | 1. Teknis & Sistem | `INFRA` | Server & Rilis Sistem | **Achmad Noer Wahid Eka Putra** (`IT Specialist`) | `OperationsInfrastructure` | Opsional juga bisa didampingi Fakhrizal |
| 3 | 1. Teknis & Sistem | `HOSTING_DOMAIN` | Hosting, Cloud & Domain | **Achmad Noer Wahid Eka Putra** (`IT Specialist`) | `OperationsInfrastructure` | Sesuai jabatan pemegang infrastruktur/cloud |
| 4 | 1. Teknis & Sistem | `ACCESS_SECURITY` | Akses & Keamanan Digital | **Bintang Setiawan** (`IT Support`) *(atau `Pranata Dito`)* | `OperationsInfrastructure` | Akses akun harian ke IT Support; eskalasi keamanan ke Head Ops (`Nasrul`) |
| 5 | 2. Kantor & Perangkat | `NETWORK` | Jaringan & Koneksi | **Fakhrizal Asshiddiq** (`Network and Infrastructure`) | `OperationsInfrastructure` | 100% sesuai jabatan |
| 6 | 2. Kantor & Perangkat | `WORK_DEVICE` | Perangkat Kerja | **Rahian M. Suari** (`Technical Support`) *(atau `Pranata Dito`)* | `OperationsInfrastructure` | Sesuai jabatan perangkat & dukungan teknis |
| 7 | 2. Kantor & Perangkat | `OFFICE_FACILITY` | Fasilitas & Sarana Kantor | **Sagita Wulandari** (`HRGA and Corporate Legal`) | `HRGA` | Urusan gedung, listrik, AC, ATK, kendaraan |
| 8 | 3. Orang & Keputusan | `REQUIREMENT` | Kebutuhan & Arahan Kerja | **Dio Bayu Bagaskara** (`Product Manager`) *(jalur proyek)* / *(Atasan langsung untuk non-proyek)* | *(Kosong — ikut proyek/atasan)* | Bila jalur Proyek dipilih, otomatis ke PM proyek terkait |
| 9 | 3. Orang & Keputusan | `APPROVAL` | Persetujuan & Tanda Tangan | *(Tidak dipatok 1 orang — ikut Atasan Langsung pelapor)* | *(Kosong)* | Menuju atasan masing-masing pelapor |
| 10 | 3. Orang & Keputusan | `CROSS_TEAM` | Menunggu Tim / Rekan Lain | *(Tidak dipatok 1 orang — ikut Divisi Rekan yang Dituju)* | *(Kosong)* | Pelapor memilih divisi yang ditunggu |
| 11 | 3. Orang & Keputusan | `RESOURCE` | Tenaga & Kapasitas Tim | *(Tidak dipatok 1 orang — ikut Atasan Langsung pelapor)* | *(Kosong)* | Menuju atasan/Head divisi pelapor |
| 12 | 4. Pihak Luar, Uang & Hukum | `CLIENT` | Klien & Calon Klien | **Fatchur Rozi** (`Head Sales`) *(penawaran/non-proyek; bila jalur Proyek otomatis ke PM `Aisyaharani` / `Dio`)* | **`Sales`** *(diperbarui dari `SalesEnablementPresales`)* | Selaras dengan penggabungan divisi `Sales` |
| 13 | 4. Pihak Luar, Uang & Hukum | `VENDOR` | Vendor & Pihak Ketiga | *(Tidak dipatok 1 orang — ikut Atasan Langsung pelapor)* | *(Kosong)* | Bergantung unit pengelola vendor terkait |
| 14 | 4. Pihak Luar, Uang & Hukum | `FINANCE` | Keuangan & Pembayaran | **Lisa Yusti Innah Eka Wulan Ratna Ningsih** (`Head of Finance`) | `Finance` | Ditetapkan langsung ke Bu Lisa agar alur tiket tidak terputus saat Bu Oivi *resign* |
| 15 | 4. Pihak Luar, Uang & Hukum | `LEGAL` | Hukum, Kontrak & Perizinan | **Sagita Wulandari** (`HRGA and Corporate Legal`) | `HRGA` | 100% sesuai jabatan |
| 16 | 5. Lainnya | `OTHER` | Kendala Lainnya | *(Tidak dipatok 1 orang — ikut Atasan Langsung pelapor)* | *(Kosong)* | Menuju atasan langsung pelapor |

### B. Data Pendukung Lain Sebelum & Saat Awal Uji Coba
1. **Kalender Hari Libur Nasional / Tanggal Merah 2027 (`company_holidays`):** wajib dimasukkan minimal untuk tahun berjalan (`2027`) berdasarkan SKB 3 Menteri agar penjadwal `00:15 WIB` tidak mencatat `Tidak Lapor` pada hari libur nasional.
2. **Daftar Proyek Aktif (`project_authority_mappings`):** disiapkan ruang impor proyek awal (diisi daftar proyek yang sedang dipegang `Aisyaharani` dan `Dio` jika tersedia sebelum *Go-Live*, atau ditambah langsung oleh Admin/HRGA/Head dari menu `Struktur Organisasi` di Hari ke-1).
3. **Contoh Bobot Pekerjaan (`work_weight_examples`):** seluruh 7 divisi resmi + `Management` langsung terisi contoh bawaan bermutu dari `starter-work-weight-examples.ts` (menggabungkan contoh `BusinessDevelopment` + `SalesEnablementPresales` ke `Sales` dan melengkapi seluruh bobot termasuk `Very High` serta `Management` menjadi **minimal 3 contoh per bobot** agar status di `/admin/ai-settings` langsung **`8 / 8 Siap`** sejak awal), lalu tiap Kepala Divisi menyempurnakannya sesuai pekerjaan nyata kantor selama Masa Uji Coba Bulan ke-1 (selaras `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md`).
4. **Pengaturan Awal Kebijakan (`Policy` — Terkunci & Tetap Dapat Diubah di Menu `Kebijakan`):**
   - `CHECKIN_TIMING`: `Morning Commitment` tepat waktu **`09:00 WIB`**, jam kunci **`09:30 WIB`**; `Evaluasi Sore` (`EOD`) tepat waktu **`18:00 WIB`** *(menyeragamkan cadangan `normalEodOnTime` di `policy.constants.ts` dari `17:00` ke `18:00`)*, jam kunci **`21:00 WIB`**.
   - `BLOCKER_SLA`: jam operasional **`08:00 – 17:00 WIB`** *(selaras jam kerja resmi kantor di Excel HRGA)*.
   - `POINT_SYSTEM`: **`pointsEffectiveStartDate`** dikunci tepat ke tanggal **Hari ke-1 *Go-Live***; mode awal **`Mode 1 — Persetujuan Penuh Atasan`** (atau dapat diaktifkan **`Uji Belakang Layar`** bila kunci AI API kantor sudah siap).

---

## 4. Penyelarasan Identitas Perusahaan, Status `PROBATION`, Daftar Divisi, & Hak Akses Struktur Nyata

### A. Pembaruan Identitas Resmi Perusahaan (`CV CIPTA DUTA TEKNOLOGI` / `DUTAMEDIA`)
Seluruh jejak `PT Dutamedia Mandiri Pratama` di kode aplikasi dan uji otomatis dibersihkan dan diganti seragam ke **`CV CIPTA DUTA TEKNOLOGI`** (dengan nama panggilan **`DUTAMEDIA`**):
- `backend/src/app.controller.ts` (`company: 'CV CIPTA DUTA TEKNOLOGI'`)
- `backend/src/ai/utils/ai-prompt-builder.util.ts` (konteks perusahaan pada petunjuk AI)
- `backend/src/notification/constants/notification-presets.ts` (`DEFAULT_COMPANY_DISPLAY_NAME = 'CV CIPTA DUTA TEKNOLOGI'` — **wajib sinkron dengan variabel lingkungan Render `COMPANY_DISPLAY_NAME`** karena `resolveCompanyDisplayName()` memprioritaskan `process.env.COMPANY_DISPLAY_NAME`; sekaligus meluruskan label pemicu #11 `LEAVE_WORKFLOW` dari *"Permohonan & Keputusan Cuti Resmi"* menjadi **`Pencatatan & Perubahan Cuti Resmi`** agar selaras 100% dengan `LeaveController` aktual)
- `.env.example` & `.env.production.example` (`COMPANY_DISPLAY_NAME="CV CIPTA DUTA TEKNOLOGI"`)
- `frontend/src/config/app.ts` (`organization: 'DUTAMEDIA'` dan `legalName: 'CV CIPTA DUTA TEKNOLOGI'` sebagai sumber tunggal identitas di frontend)
- `frontend/src/components/EnterpriseSidebar.vue` (caption organisasi mengambil dari `appConfig.organization` agar seragam)
- `frontend/src/views/dashboard/PulseDashboardView.vue` (lencana cakupan organisasi `CV CIPTA DUTA TEKNOLOGI`)
- `frontend/src/views/auth/LoginView.vue` (perbarui teks panduan dari *"Masukkan kredensial email Dutamedia..."* menjadi **`"Masukkan alamat email akun WorkPulse dan kata sandi Anda."`** serta placeholder `"nama@dutamedia.com atau email terdaftar"` agar tidak membingungkan magang atau staf yang masuk menggunakan Gmail aktif)
- `frontend/src/utils/dateTime.ts` (komentar dokumentasi)
- Seluruh berkas `.spec.ts` yang masih menguji teks `PT Dutamedia Mandiri Pratama` (`PulseDashboardView.spec.ts`, `LoginView.spec.ts`, `ActivateView.spec.ts`, `notification-templates.util.spec.ts`, dll.)

### B. Penambahan Status Karyawan Resmi `PROBATION` (`Masa Percobaan`)
- **Database:** migrasi SQL non-destruktif `ALTER TYPE employment_status_enum ADD VALUE IF NOT EXISTS 'PROBATION';` + penambahan `PROBATION` pada enum `EmploymentStatus` di `backend/prisma/schema.prisma`.
- **Aturan Bisnis:**
  - Di `backend/src/organization/utils/employment-status.util.ts` (termasuk penambahan `case 'PROBATION': return 'Masa Percobaan';` pada `formatEmploymentStatusLabel` agar laporan eksekutif & CSV tidak salah mencetak `Karyawan Tetap`), `point-target-tier.util.ts`, `admin-users.service.ts`, dan `blocker-taxonomy.service.ts`, status `PROBATION` **bukan** `INTERN`:
    - Tetap boleh memegang peran atasan/spesialis (bila ditunjuk), tetap boleh menjadi PIC Blocker dan Penanggung Jawab Kategori.
    - Kelompok target poin ditentukan otomatis sesuai jabatannya (Staf/Senior → `500`, bila jabatannya mengandung `Junior/Trainee` → `350`, bila `HEAD`/`SUPERVISOR`/`PM` → `Lead/Manager/Head/PM 500`).
    - Tanggal berakhir masa percobaan bersifat opsional (sama seperti `CONTRACT` — memanfaatkan kolom **`OrganizationalAssignment.endDate`** yang label layarnya menyesuaikan menjadi `Tanggal Selesai Kontrak / Masa Percobaan` saat dipilih `CONTRACT` atau `PROBATION`).
- **Tampilan Layar & Validasi:**
  - Perbarui DTO (`create-user.dto.ts`, `assign-org.dto.ts`, `admin-users.controller.ts`) dan `normalizeEmploymentStatusFilter` di `backend/src/organization/utils/employment-status.util.ts` (yang dipakai `DashboardService` & `ReportsService`) agar menerima **`PROBATION`**.
  - Perbarui sumber utama status di `frontend/src/utils/employmentStatus.ts` (`EmploymentStatusCode`, `EMPLOYMENT_STATUS_OPTIONS`, `EMPLOYMENT_STATUS_FILTER_OPTIONS`, `formatEmploymentStatusLabel`) beserta seluruh dropdown, filter, dan kelas lencana **`Masa Percobaan` (`badge-probation`)** pada `AdminUsersView.vue`, `OrgMappingView.vue`, `ProfileView.vue`, `PulseDashboardView.vue`, `ExecutiveReportsView.vue`, dan `TeamPointsRecapView.vue`.
- **Dukungan Kategori Jadwal *Shift* di `Manajemen Dispensasi` (`ExemptionManagementView.vue`):**
  - Tambahkan 1 pilihan kategori resmi **`Libur Pengganti Jadwal Shift`** pada dropdown formulir & filter `frontend/src/views/hrga/ExemptionManagementView.vue` (0 migrasi database karena kolom `exemptionCategory` sudah bertipe teks bebas), sehingga HRGA dapat mencatat hari libur pengganti tim `Operations & Infrastructure` secara rapi terpisah dari dinas luar atau gangguan operasional.

### C. Penyelarasan Daftar Divisi ke 7 Divisi Resmi + `Management`
- **Migrasi SQL Aman 1 Transaksi (`backend/prisma/migrations/..._align_company_divisions_and_probation/`):**
  1. Membuat tipe enum baru `canonical_function_enum_new` berisi tepat **8 nilai resmi**: `'Engineering'`, `'Operations & Infrastructure'`, `'R&D'`, `'Delivery'`, `'Sales'`, `'Finance'`, `'HRGA'`, `'Management'`.
  2. Mengonversi **seluruh 8 kolom di 7 tabel** (terverifikasi langsung dari `schema.prisma`):
     - 7 kolom tunggal: `organizational_assignments.function`, `project_authority_mappings.involved_function`, `blocker_categories.default_division`, `temporary_reviewer_assignments.target_function`, `blocker_tickets.waiting_for_function`, `work_weight_examples.function`, dan **`ai_weight_evaluations.division`**.
     - **1 kolom array PostgreSQL (`project_authority_mappings.involved_functions`):** wajib `ALTER TABLE "project_authority_mappings" ALTER COLUMN "involved_functions" DROP DEFAULT;` → ubah tipe memakai `ARRAY(SELECT CASE v::text WHEN 'Business Development' THEN 'Sales' WHEN 'Sales Enablement & Presales' THEN 'Sales' WHEN 'Quality' THEN 'Delivery' ELSE v::text END::"canonical_function_enum_new" FROM unnest("involved_functions") AS v)` (hilangkan duplikat jika ada) → pasang kembali `SET DEFAULT ARRAY[]::"canonical_function_enum_new"[]`.
     - Aturan pemetaan nilai lama: `'Business Development'` & `'Sales Enablement & Presales'` → `'Sales'`; `'Quality'` → `'Delivery'` *(hanya untuk baris sementara sebelum pembersihan data contoh di produksi)*.
  3. Memperbarui nilai JSON aktual pada database:
     - `policies` (`HOLIDAY_WORK_POLICY`): menyelaraskan **`configuration_values -> 'holidayWorkExpectations' -> 'divisions'`** (`BusinessDevelopment` / `SalesEnablementPresales` → `Sales`, hapus `Quality`, buang duplikat).
     - `company_holidays`: menyelaraskan **`expected_work_override -> 'divisions'`** bila terisi.
     - `policies` (`COMMITMENT_QUOTA` **dan** `COMPLIANCE_THRESHOLD`): menyelaraskan **`configuration_values -> 'divisionCommitmentLimits'`** ke tepat 8 kunci divisi resmi *(di database live Supabase, `divisionCommitmentLimits` aktif tersimpan pada `COMMITMENT_QUOTA` sejak Fase 1.6)*.
  4. Menghapus `canonical_function_enum` lama dan mengganti nama `canonical_function_enum_new` → `canonical_function_enum` secara bersih dalam transaksi yang sama.
- **Penyelarasan Seluruh Kode Backend & Frontend:**
  - Backend: `policy.constants.ts` (`CANONICAL_DIVISION_KEYS`, `normalizeCanonicalDivisionKey`, `formatCanonicalDivisionLabel`, serta `normalEodOnTime = '18:00'`), `blocker-taxonomy.defaults.ts` (`CLIENT.defaultDivision = CanonicalFunction.Sales`, `CANONICAL_FUNCTION_LABELS` menampilkan `R&D & Technical Advisory`, `HR & GA`, `Sales`), `starter-work-weight-examples.ts` (menggabungkan contoh `BusinessDevelopment` + `SalesEnablementPresales` ke `Sales`, menghapus blok `Quality`, serta melengkapi seluruh 8 divisi agar minimal **3 contoh per bobot** supaya langsung `8 / 8 Siap`), `backend/src/ai/services/ai-config.service.ts` (perbarui komentar & pastikan jumlah divisi dinamis dari `CANONICAL_DIVISION_KEYS`), **`backend/src/auth/auth.service.ts` (`formatFunctionLabel`)**, **`backend/src/organization/services/organization.service.ts`**, `reports.service.ts`, **`backend/prisma/seed.ts`**, **`backend/prisma/seed-takeover-demo.ts`**, **`backend/prisma/seed-uat-g1-g3.ts`**, serta seluruh unit test terkait.
  - Frontend: menyelaraskan seluruh daftar divisi di `AdminUsersView.vue`, `OrgMappingView.vue`, `PolicySettingsView.vue`, `AiSettingsView.vue` *(termasuk mengganti judul tetap `"3. Kesiapan 10 Divisi..."` dan `"Kesiapan Contoh Acuan 10 Divisi"` pada baris 1004 & 1069 menjadi dinamis sesuai jumlah divisi resmi / `"Kesiapan Contoh Acuan per Divisi"`)*, `PulseDashboardView.vue`, `ExecutiveReportsView.vue`, `CorrectionReviewView.vue`, `ProfileView.vue`, `WorkWeightExamplesView.vue`, `blockerStatus.ts`, dan `prompts.ts` agar 100% menampilkan tepat 7 divisi resmi + `Management` dengan penamaan seragam.

### D. Perbaikan Hak Akses `Reviewer Sementara` & Bawahan Langsung Lintas Divisi untuk Struktur Nyata (`Adi Setiawan`)
Dari audit langsung kode aktual, ditemukan bahwa selain `WorkWeightExamplesService`, **`DashboardService`, `ReportsService`, dan `CoachingService`** saat ini masih mengunci `HEAD` pada 1 divisi utama (`callerFunction`) dan belum membaca `TemporaryReviewerAssignment`. Maka pada `Siklus 7.2` keempatnya diperbaiki sekaligus secara seragam:
1. **`WorkWeightExamplesService` (`backend/src/points/services/work-weight-examples.service.ts`) + `WorkWeightExamplesView.vue`:** membaca `temporaryReviewerAssignment` aktif (`delegateUserId = actorUserId`, `effectiveDate <= today`, `expiryDate >= today`) sehingga `managedFunctions` mencakup `[assignment.function, ...delegatedFunctions]`; antarmuka menampilkan pemilih divisi yang dikelola bila pengguna memegang lebih dari 1 divisi.
2. **`DashboardService` (`backend/src/dashboard/services/dashboard.service.ts`) + `PulseDashboardView.vue`:** untuk `HEAD`, mengganti kunci tunggal `callerFunction` menjadi `allowedFunctions = [callerFunction, ...delegatedFunctions]` ditambah `directSubordinateIds` lintas divisi (sehingga `Adi Setiawan` bisa memantau `Engineering`, `Delivery`, serta `Ikhsan` jika tetap melapor langsung kepadanya, sambil tetap ditolak melihat `Finance` atau anggota `Sales` lain).
3. **`ReportsService` (`backend/src/reports/services/reports.service.ts`) + `ExecutiveReportsView.vue`:** memperluas cakupan `HEAD` menggunakan `allowedFunctions` yang sama (`[callerFunction, ...delegatedFunctions]` + `directSubordinateIds`), sehingga laporan & ekspor CSV mencakup divisi delegasi aktif tanpa melanggar isolasi divisi lain.
4. **`CoachingService` (`backend/src/coaching/services/coaching.service.ts`):** memperluas pemeriksaan wewenang `HEAD` dan `resolveManagedAssignments` agar turut mengakui `temporaryReviewerAssignment` aktif (selain `directManagerId` yang sudah ada), sehingga konsisten 100% di seluruh modul pengawasan.

---

## 5. Arsitektur Aman Pembersihan Data Contoh & Impor Data Asli Produksi (`R-03`)

### A. Pemisahan File & Struktur Skrip
- **Jangan mengubah `backend/prisma/seed.ts`** menjadi skrip produksi (biarkan `seed.ts` khusus untuk pengujian/pengembangan lokal — dengan penyesuaian enum divisi baru agar tetap bisa dikompilasi!).
- Buat pasangan file produksi baru yang terisolasi penuh:
  1. **`backend/prisma/data/company-production-data.ts`:** berisi data terstruktur perusahaan (`COMPANY_PROFILE`, `PRODUCTION_USERS` — 29 personel perusahaan + `admin@dutamedia.com` = 30 akun total, lengkap dengan dukungan kolom opsional `permanentExemptionReason?: string` untuk fleksibilitas masa depan, `PRODUCTION_TEMP_REVIEWERS`, `PRODUCTION_CATEGORY_OWNERS`, `PRODUCTION_PROJECTS`, `PRODUCTION_HOLIDAYS_2027`, `PRODUCTION_POLICY_OVERRIDES`). Mudah dibaca, mudah diperbarui saat balasan HRGA masuk, dan bebas dari kode logika database.
  2. **`backend/prisma/seed-production-company.ts`:** mesin validasi, pembersihan data contoh, dan impor data asli produksi.

### B. Validasi Otomatis Sebelum Menyentuh Database (`Pre-Flight Validator`) & Kepatuhan Trigger `trg_no_backdating`
Sebelum menghapus atau menulis 1 baris pun ke database, skrip wajib melakukan 9 pemeriksaan ketat:
1. Membersihkan spasi awal/akhir (`trim()`) pada seluruh teks dan mengubah seluruh alamat email menjadi huruf kecil (`toLowerCase()`).
2. Memastikan **tidak ada** data berstatus `[MENUNGGU]` / placeholder kosong yang masih lolos pada akun wajib.
3. Memastikan seluruh alamat email valid dan **100% unik** (tidak ada duplikasi).
4. Memastikan seluruh `directManagerEmail` merujuk ke email yang benar-benar ada di daftar pengguna dan **tidak membentuk siklus atasan melingkar**.
5. Memastikan tidak ada karyawan `INTERN` yang diberi peran non-`EMPLOYEE` atau ditunjuk sebagai `Penanggung Jawab Kategori` maupun `Reviewer Sementara`.
6. Memastikan setiap `INTERN` memiliki `endDate` (`OrganizationalAssignment.endDate`) yang valid.
7. Memastikan seluruh `function` termasuk dalam 8 nilai `CanonicalFunction` resmi.
8. Memastikan `pointsEffectiveStartDate` sudah diisi dengan format tanggal valid (`YYYY-MM-DD`).
9. **Kepatuhan Mutlak 6 Trigger `trg_no_backdating`:** karena PostgreSQL memasang trigger `BEFORE INSERT` (`enforce_no_backdating()`) pada 6 tabel (`organizational_assignments`, `project_authority_mappings`, `temporary_reviewer_assignments`, `policies`, `policy_owner_assignments`, `blocker_category_owners`) yang menolak keras `effective_date < CURRENT_DATE (Asia/Jakarta)`, seluruh baris baru yang dimasukkan skrip **wajib menggunakan `effectiveDate = todayDate` (`Asia/Jakarta`)** (atau tanggal *Go-Live* yang `>= todayDate`), **bukan** tanggal bergabung lama dari Excel maupun tanggal awal bulan lalu.

### C. Lima Pengaman Anti-Salah-Eksekusi & Anti-Kebocoran Kredensial
1. **Mode Simulasi Wajib (`--dry-run` — bawaan jika tanpa flag eksekusi):** hanya menjalankan validator + mencetak ringkasan jumlah baris data lama yang akan dibersihkan, daftar 30+ akun yang akan dibuat, struktur atasan, `Reviewer Sementara`, 16 PIC kategori, tanggal merah, dan pengaturan kebijakan — **0 perubahan ke database**.
2. **Kunci Konfirmasi Eksplisit (2 Mode Terpisah untuk Lingkungan 1 Server Live):**
   - **`--confirm-wipe-dummy`:** menghapus seluruh data contoh & akun contoh lalu memasukkan 30 akun asli + struktur + 16 PIC kategori + hari libur + contoh bobot + penyelarasan kebijakan.
   - **`--confirm-wipe-transactions-only`:** khusus dijalankan tepat setelah Simulasi Uji Nyata 12 Skenario (`Siklus 7.6`) selesai di lingkungan live sebelum Hari-H *Go-Live* — **hanya menghapus tabel transaksi, berkas bukti kerja uji di *Object Storage*, notifikasi, dan log audit uji**, sambil **mempertahankan 100% utuh** 30 akun asli (termasuk sandi 3 akun inti), struktur organisasi, `Reviewer Sementara`, 16 PIC kategori, tanggal merah 2027, kebijakan, serta koneksi Email/Telegram/AI yang sudah teruji!
3. **Kunci Perlindungan Produksi (`PRODUCTION_LOCKED=true`):** setelah hari *Go-Live*, pasang variabel lingkungan `PRODUCTION_LOCKED=true` di server Render; skrip pembersihan akan **langsung menolak berjalan** bila mendeteksi variabel ini atau bila menemukan akun pengguna asli (di luar daftar email dummy lama) sudah memiliki laporan harian aktif!
4. **Wajib *Backup* Sebelum Eksekusi:** jalankan langkah *backup* PostgreSQL (mengacu `Dokumen-Rencana-Final-Launch/Panduan-Operasi-Server-Produksi-dan-Backup-WorkPulse.md`) sebelum menjalankan pembersihan di server produksi.
5. **Larangan Menulis Berkas Kredensial di Dalam Repositori:** karena `.gitignore` adalah berkas terlindungi, skrip **wajib menolak** flag keluaran berkas kata sandi awal / cadangan tautan aktivasi (`--export-credentials-out`) jika path tujuannya berada di dalam folder repositori proyek. Keluaran kredensial hanya boleh dicetak 1 kali di terminal atau ditulis ke direktori di luar folder proyek (seperti `os.tmpdir()`).

### D. Pemisahan Tegas: Data yang Dibersihkan vs Data yang Dipertahankan

| Kelompok | Daftar Tabel / Penyimpanan | Tindakan Saat Reset Produksi (`R-03`) |
|---|---|---|
| **Transaksi & Data Contoh *(Dihapus Bersih)*** | `point_disputes`, `point_integrity_alerts`, `point_ledger_entries`, `monthly_point_closings`, `ai_weight_evaluations`, `work_evidence`, `overtime_reports`, `commitments`, `additional_work`, `daily_accountability_records`, `support_contributions`, `blocker_pause_logs`, `blocker_dependencies`, `blocker_tickets`, `correction_requests`, `compliance_events`, `manager_notes`, `leave_requests`, `bounded_exemptions`, `notifications`, `audit_logs`, `sessions`, `telegram_link_tokens`, `password_reset_tokens`, `user_invitations`, `system_job_locks` | **Hapus bersih seluruh baris contoh** dalam urutan relasi yang aman (*foreign-key safe*), **dan** buat instance mandiri `StorageService` (membaca `.env` aktif) untuk memanggil **`deleteWorkEvidence({ storageProvider, storageBucket, storageKey })`** pada setiap `work_evidence` yang memiliki `storageKey` sebelum barisnya dihapus (dengan toleransi `tidak ditemukan` agar tidak berhenti bila berkas sudah hilang), lalu tampilkan jumlah berkas fisik yang dibersihkan. |
| **Master Contoh *(Diganti Penuh Data Asli — Aman Foreign Key `onDelete: Restrict`)*** | `blocker_category_owners`, `temporary_reviewer_assignments`, `project_authority_mappings`, `organizational_assignments`, `policy_owner_assignments`, `users`, `company_holidays`, `work_weight_examples` | **Urutan wajib 3 langkah agar tidak melanggar `policies.created_by_user_id` (`onDelete: Restrict`):** **(1)** Pastikan/pertahankan akun resmi `admin@dutamedia.com` (`adminUserId`), lalu **alihkan seluruh `policies.created_by_user_id = adminUserId`** (serta kosongkan `updated_by_user_id` pada `ai_provider_configs` & `notification_channel_configs` bila merujuk user lama); **(2)** Hapus 7 tabel master contoh dan hapus semua `users` lama **kecuali** `adminUserId` (`WHERE id != adminUserId`); **(3)** Masukkan 29 personel asli **CV CIPTA DUTA TEKNOLOGI** + seluruh master produksi (`effectiveDate = todayDate` WIB, `createdByUserId = adminUserId`) + `starter-work-weight-examples` 8 divisi (`8 / 8 Siap`) + libur nasional 2027 + 8 pemilik kebijakan resmi (`Direktur`, `HRGA`, `Admin Sistem`) + `BoundedExemption` permanen bagi akun yang memiliki `permanentExemptionReason`. |
| **Konfigurasi Sistem *(Dipertahankan & Diselaraskan)*** | `policies` (8 kebijakan), `blocker_categories` (16 kategori), `blocker_impact_configs` (9 dampak), `ai_provider_configs`, `notification_channel_configs` | **TIDAK dihapus mentah.** Hanya diselaraskan nilai divisi (`Sales`), jam awal kebijakan (`09:00 / 09:30 / 18:00 / 21:00 WIB` & Blocker `08:00–17:00 WIB`), `pointsEffectiveStartDate` ke tanggal *Go-Live*, serta membiarkan konfigurasi AI API / SMTP / Telegram Bot resmi kantor tetap utuh bila sudah diisi sebelumnya. |

### E. Strategi Aktivasi Aman 30 Akun Asli (Keputusan Opsi A — Nol Kata Sandi Seragam)
1. **3 Akun Inti Pengelola (`admin@dutamedia.com`, Direktur `Eka Budi Mahardhika Putra`, & HRGA `Sagita Wulandari`):**
   - Dibuat berstatus **`ACTIVE`** saat *seed* produksi menggunakan **kata sandi acak kuat yang berbeda untuk setiap orang** (panjang min. 14 karakter, dibangkitkan dengan `crypto.randomBytes`, dicetak 1 kali saja di terminal lokal operator atau ke path aman **di luar folder repositori**), lalu diserahkan secara pribadi dan langsung diminta mengganti sandi di `Profil Saya`.
2. **27 Karyawan & Magang Lainnya:**
   - Langsung di-*seed* penuh datanya (`User` + `OrganizationalAssignment` aktif + status `PERMANENT`/`CONTRACT`/`PROBATION`/`INTERN` + `OrganizationalAssignment.endDate` untuk kontrak/magang; sedangkan `NIK` dicatat sebagai metadata referensi pada `company-production-data.ts` tanpa mengubah skema `users`) dalam status **`INVITED`**, sehingga HRGA tidak perlu mengetik ulang 27 formulir satu per satu!
   - Disertai perintah/opsi skrip **`--send-go-live-invitations`** (dijalankan **hanya** tepat pada hari *Go-Live* setelah Uji Pra-*Launch* lulus) yang menerbitkan token undangan 72 jam unik untuk tiap akun `INVITED` dan mengirimkannya otomatis lewat layanan Email Fase 6 ke email aktif masing-masing *(dengan jeda aman 500 ms antar email agar tidak melampaui batas kirim penyedia email, serta opsi menulis berkas cadangan tautan aktivasi ke direktori **di luar repositori proyek** bagi alamat mana pun yang gagal terkirim agar HRGA bisa meneruskannya lewat WhatsApp secara pribadi)*.

---

## 6. Rancangan Paket Diagram Teknis & Infografis Visual Sosialisasi (`R-12`)

Seluruh luaran dokumentasi baru Fase 7 disimpan pada folder terstruktur **`Dokumen-Final-Launch-WorkPulse/`** (terpisah 100% dari folder lama `UAT/` dan `Panduan-Serah-Terima/`):

```text
Dokumen-Final-Launch-WorkPulse/
├── 01-Diagram-Teknis/
│   ├── Dokumen-Diagram-Teknis-WorkPulse.md
│   ├── Dokumen-Diagram-Teknis-WorkPulse.pdf
│   └── gambar/ (DFD-Level-0.png, DFD-Level-1.png, Arsitektur-Produksi.png, ERD-Domain-1..3.png, Alur-Persetujuan-Poin.png)
├── 02-Infografis-Sosialisasi/
│   ├── Infografis-Panduan-Harian-Karyawan-dan-Magang.png / .pdf
│   └── Infografis-Panduan-Pengawasan-Atasan-HRGA-dan-PM.png / .pdf
├── 03-Buku-Panduan-Manual/
│   ├── Buku-Panduan-WorkPulse-Karyawan-dan-Magang.md / .pdf
│   ├── Buku-Panduan-WorkPulse-Atasan-HRGA-dan-Pimpinan.md / .pdf
│   ├── Daftar-Pengambilan-Gambar-Buku-Panduan-Final.md
│   └── gambar/ (slot tangkapan layar aplikasi final pasca-deploy identitas CV)
└── 04-Uji-Pra-Launch-dan-Go-Live/
    ├── Panduan-Simulasi-Uji-Nyata-Pra-Launch-CV-Cipta-Duta-Teknologi.md
    └── Checklist-Cutover-dan-Go-Live-WorkPulse.md
```

### A. Paket 4 Diagram Teknis (`01-Diagram-Teknis/`)
Seluruh diagram disusun berdasarkan **kode dan skema aktual pasca-Fase 6** (bukan rancangan lama):
1. **DFD Level 0 (*Context Diagram*) & DFD Level 1:**
   - Aktor eksternal: `Karyawan & Magang`, `Atasan / Supervisor / PM / Head`, `HRGA`, `Direktur (CEO)`, `Admin Sistem`, serta 3 sistem eksternal (`Layanan AI API`, `Layanan Email SMTP/HTTP API`, `Telegram Bot API`).
   - 7 proses utama DFD Level 1: (1) Otentikasi & Manajemen Struktur Organisasi, (2) Laporan Harian 4 Tab & Unggah Bukti, (3) Pengelolaan & Eskalasi Blocker, (4) Mesin Hitung & Persetujuan Poin, (5) Modul Rekomendasi Bobot AI, (6) Pengiriman Notifikasi Luar & Pengingat Harian, dan (7) Laporan Eksekutif, Kepatuhan, & Tutup Buku Bulanan.
2. **Diagram Arsitektur Produksi 24 Jam:**
   - Menggambarkan alur nyata: Pengguna (Desktop/Ponsel) → **Vercel** (Vue 3 + Vite SPA) → **Render** (NestJS REST API + Penjadwal Cron 5-menitan & `00:15 WIB` + *Healthcheck* + `SystemJobLock`) → **Supabase PostgreSQL** (39 tabel + *connection pooling*) & **Supabase Storage** (`workpulse-evidence`, berkas bukti kerja) + integrasi keluar terenkripsi `AES-256-GCM` ke **AI API (Gemini/DeepSeek/OpenAI/Groq)**, **Email (SMTP/Brevo/Resend)**, dan **Telegram Bot API (Webhook + HTTPS)**.
3. **ERD Database Lengkap (39 Model Tabel):**
   - Agar benar-benar tajam dan mudah dibaca (tidak terlalu kecil saat dicetak A4), ERD dibagi ke **3 kelompok domain yang saling terhubung** (+ 1 peta ringkas lintas domain):
     - *Domain 1 — Pengguna, Organisasi, & Kebijakan (13 tabel):* `User`, `UserInvitation`, `PasswordResetToken`, `Session`, `OrganizationalAssignment`, `ProjectAuthorityMapping`, `TemporaryReviewerAssignment`, `Policy`, `PolicyOwnerAssignment`, `CompanyHoliday`, `LeaveRequest`, `BoundedExemption`, `AuditLog`.
     - *Domain 2 — Laporan Harian, Bukti Kerja, & Blocker (15 tabel):* `DailyAccountabilityRecord`, `Commitment`, `AdditionalWork`, `OvertimeReport`, `WorkEvidence`, `CorrectionRequest`, `ComplianceEvent`, `ManagerNote`, `BlockerCategory`, `BlockerImpactConfig`, `BlockerCategoryOwner`, `BlockerTicket`, `BlockerDependency`, `BlockerPauseLog`, `SupportContribution`.
     - *Domain 3 — Sistem Poin, AI Rekomendasi, & Saluran Notifikasi (11 tabel):* `WorkWeightExample`, `PointLedgerEntry`, `PointDispute`, `PointIntegrityAlert`, `MonthlyPointClosing`, `AiProviderConfig`, `AiWeightEvaluation`, `Notification`, `NotificationChannelConfig`, `TelegramLinkToken`, `SystemJobLock`.
4. **Diagram Alur Persetujuan Sistem Poin (3 Mode Lengkap):**
   - Menggambarkan alur keputusan end-to-end dari pengiriman `EOD Outcome` / `Laporan Lembur` → pencabangan **`Mode 1 (Manual Penuh)`**, **`Uji Belakang Layar`**, dan **`Mode 2 (Rekomendasi AI)`** (termasuk syarat auto-sah `pilihan == AI` + `confidence >= ambang` + `!= VERY_HIGH` + tidak melanggar pola bobot tinggi tidak wajar + *Auto-Fallback* ke Mode 1 saat gangguan AI) → `Pemeriksaan Poin Tim` (terpisah antara Bobot vs Lembur/Tanggal Merah) → `Catatan Riwayat Poin Permanen` → `Klarifikasi 2 Hari Kerja` → `Tutup Buku Akhir Bulan`.

### B. Dua Infografis Visual Sosialisasi (`02-Infografis-Sosialisasi/`)
Dibuat menggunakan tata letak HTML/SVG presisi tinggi (bertema warna hijau tua resmi WorkPulse `#065F46`, ikon jelas, huruf besar mudah dibaca di layar HP) lalu dirender ke **`.png` resolusi tinggi** (siap dibagikan di grup WhatsApp/Telegram kantor) dan **`.pdf`**:
1. **Infografis 1 — Panduan Cepat Harian Karyawan & Magang:**
   - Alur 4 tab `My Today` + jam batas harian WIB, 4 ukuran bobot (`Low +5`, `Medium +10`, `High +20`, `Very High +30`), syarat bukti *Before–After*, aturan `Prioritas Tinggi` & `Laporan Lembur` vs Akhir Pekan, cara melapor & membantu `Blocker` (termasuk 2 cara resmi bagi magang), cara membaca 3 angka Rapor Poin + 2 tanggal riwayat, dan langkah 1 klik hubungkan Telegram.
2. **Infografis 2 — Panduan Cepat Atasan, PM, & HRGA:**
   - Rutinitas harian `≤ 10 menit` (`Antrean Blocker` → `Pemeriksaan Poin Tim` → `Review Koreksi & Catatan Coaching`), alur 1 kartu gabungan per karyawan + tombol setujui sekaligus, cara kerja `Rekap Poin & Beban Kerja Tim` (tanpa peringkat adu skor), `Sesuaikan Poin` terikat objek, ringkasan 3 Mode AI & `Saluran Notifikasi`, serta alur satu pintu HRGA (`Pencatatan Cuti Resmi` & `Manajemen Dispensasi`).

---

## 7. Rancangan Struktur Lengkap 2 Versi Buku Panduan Manual (`.md` & `.pdf` — `R-12`)

Kedua buku panduan ditulis dengan Bahasa Indonesia yang simpel, langsung, harfiah, bebas kata kiasan, dan **100% mengacu ke tampilan serta aturan akhir Fase 1–6** (menjadikan dokumen `UAT/Buku-Panduan-*.md` lama hanya sebagai referensi baca, **tidak menimpanya**).

### A. Versi 1 — `Buku-Panduan-WorkPulse-Karyawan-dan-Magang.md` & `.pdf`
*Sasaran pembaca: Seluruh karyawan tetap, karyawan kontrak, masa percobaan (`Probation`), dan karyawan magang (PKL).*

1. **Bab 1 — Pengenalan WorkPulse & Tujuan Sistem:** apa yang diukur (hasil nyata harian berbukti & kecepatan mengatasi kendala), 3 prinsip utama (jujur melapor risiko tidak dikurangi poin, aturan pasti, bukan peringkat adu skor), dan pengenalan Masa Uji Coba 1 Bulan.
2. **Bab 2 — Aktivasi Akun, Masuk Aplikasi, & Menghubungkan Telegram (1 Klik):** cara mengaktifkan akun dari undangan yang masuk ke `Email Pribadi` (membedakan Email Perusahaan untuk login vs Email Pribadi), mengatur kata sandi, melengkapi `Profil Saya`, menghubungkan notifikasi Telegram 1 klik, serta langkah saat lupa kata sandi.
3. **Bab 3 — Mengisi Laporan Harian 4 Tab (`My Today`):**
   - Tab 1 **`Morning Commitment`**: mengisi 1–3 komitmen terukur, menyalin draf tugas berlanjut, syarat bukti *Before*, memilih bobot (`Low / Medium / High / Very High`) dengan bantuan panel **`Contoh Pekerjaan Divisi`** (+ saran AI opsional bila aktif), memilih `Prioritas Tinggi` (kuota 2 mandiri/hari), status risiko (`GREEN / YELLOW / RED`), menautkan `Blocker yang Dikerjakan`, dan kapan memakai **`0 Komitmen`**.
   - Tab 2 **`Additional Work`**: memilih alasan yang tepat (`Penugasan Baru dari Atasan` wajib nama atasan, `Perbaikan Error / Bug Kritis` otomatis Prioritas Tinggi, batas 5 buatan sendiri / 10 total/hari, serta penjelasan alasan lupa catat pagi).
   - Tab 3 **`EOD Outcome`**: mengisi hasil (`Selesai`, `Sebagian`, `Belum Selesai`, `Dibatalkan`), bukti *After* wajib, keputusan kelanjutan tugas besok, menautkan tiket Blocker bila tertahan, dan aturan `Klaim Kerja Tanggal Merah`.
   - Tab 4 **`Laporan Lembur`**: syarat wajib (hari kerja normal Senin–Jumat setelah EOD terkirim, batas jendela pengiriman hari kerja berikutnya), 3 jenis laporan lembur, serta **aturan tegas kerja Akhir Pekan (Sabtu–Minggu) dan kerja malam lewat `21:00 WIB`** *(Sabtu–Minggu dicatat lewat tab 1–3 sampai `21:00 WIB` tanpa `Laporan Lembur`, tetap poin penuh tanpa menambah target bulanan; bila terpaksa kerja lewat `21:00 WIB` di Sabtu/Minggu malam, dicatat pada hari kerja berikutnya/Senin lengkap dengan keterangan jam kerja dan bukti Before–After)*.
4. **Bab 4 — Melaporkan & Membantu Penanganan Kendala (`Lapor Blocker`):**
   - Cara mengisi 16 kategori & memilih 1–3 dampak, jalur kewenangan (Struktural vs Proyek), `Undang Rekan Bantu` (maks. 3 orang), `Keterkaitan Blocker` (tambah/ubah/hapus), siapa yang menerima notifikasi, cara mengonfirmasi `Tandai Selesai & Tutup Tiket` vs `Kembalikan Tiket`, dan cara membantu rekan lewat **`Beri Bantuan`**.
   - **Sub-bab Khusus — 2 Cara Resmi Melibatkan Karyawan Magang pada Penanganan Blocker:** (a) melalui `Undang Rekan Bantu` → `Beri Bantuan` (tetap dapat poin tanpa risiko potongan keterlambatan sementara PIC tetap mengawasi), dan (b) melalui penugasan harian `Morning Commitment` / `Additional Work` yang ditautkan ke `Blocker yang Dikerjakan`.
5. **Bab 5 — Koreksi Laporan, `Cuti Saya` (Riwayat Resmi), Jadwal *Shift* Ops & Security/OB, & Riwayat Saya:** batas waktu dan cara mengajukan `Koreksi Komitmen Pagi` & `Koreksi Evaluasi Sore` (termasuk kapan revisi bobot tersedia), cara melihat riwayat cuti resmi di menu **`Cuti Saya`** *(bersifat hanya baca / `read-only` karena pencatatan cuti resmi dilakukan satu pintu oleh HRGA setelah cuti disetujui di luar sistem)*, memantau `Riwayat Saya`, **panduan praktis Tim `Operations & Infrastructure` (*shift*)** saat masuk Sabtu/Minggu (tetap lapor lewat `My Today` s.d. `21:00 WIB` berpoin penuh) dan saat mengambil hari libur pengganti di Senin–Jumat (dikoordinasikan dengan Head Ops & dicatat satu pintu oleh HRGA di **`Manajemen Dispensasi`** kategori **`Libur Pengganti Jadwal Shift`** — tetap aman meski baru tercatat hari yang sama atau keesokan harinya karena sistem otomatis menghapus `Tidak Lapor` & membatalkan pengurangan poin), serta catatan kerja hari Sabtu bagi Security & OB.
6. **Bab 6 — Membaca `Rapor Poin Saya` & Hak `Ajukan Klarifikasi (2 Hari Kerja)`:**
   - Memahami 3 angka utama (`Poin Kinerja +`, `Pengurangan -`, `Skor Bersih & % Target`), status `Menunggu Persetujuan Atasan`, penyesuaian target bulanan saat cuti/libur/masuk tengah bulan, dan perlindungan poin saat tertahan Blocker aktif.
   - **Sub-bab Khusus — Cara Membaca 2 Tanggal pada `Riwayat Catatan Poin`:** tanggal pertama di kiri adalah **hari kerja yang dinilai**, sedangkan keterangan **`dicatat ... WIB`** adalah **waktu catatan resmi masuk ke sistem sekaligus patokan batas 2 hari kerja** untuk mengajukan `Ajukan Klarifikasi`.
   - Langkah lengkap mengajukan `Klarifikasi / Banding (2 Hari Kerja)` disertai bukti.
7. **Bab 7 — Ringkasan Tabel Aturan Poin, Panduan Singkat Fitur Saran AI (Bila Aktif), & Tanya Jawab Lapangan (FAQ):** memuat poin sosialisasi karyawan dari `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md` (saran AI bersifat alat bantu dan tidak mengunci pilihan, tips menulis uraian tugas spesifik agar akurat, perlindungan otomatis saat AI sedang gangguan, serta penyaringan data pribadi sebelum dikirim ke penyedia AI).

### B. Versi 2 — `Buku-Panduan-WorkPulse-Atasan-HRGA-dan-Pimpinan.md` & `.pdf`
*Sasaran pembaca: Supervisor / Technical Lead, Project Manager, Kepala Divisi (`Head`), HRGA, Direktur (`CEO`), dan Admin Sistem.*

1. **Bab 1 — Peta Peran & Wewenang di CV Cipta Duta Teknologi:** tabel lengkap wewenang 7 peran (`EMPLOYEE`, `SUPERVISOR`, `PROJECT_MANAGER`, `HEAD`, `HRGA`, `CEO_MANAGEMENT`, `SYSTEM_ADMIN`), aturan *Anti Self-Approval*, `Reviewer Sementara`, dan `Penanggung Jawab Kategori`.
2. **Bab 2 — Menangani Kendala Tim (`Antrean Blocker` & `Keterlambatan Penanganan Blocker`):** alur mulai kerjakan, jeda sah (`Internal` vs `Pihak Luar`), `Alihkan PIC`, `Terima Bantuan Sebagian`, `Selesaikan` / `Lanjut dengan Mitigasi`, eskalasi otomatis, serta aturan pelibatan magang.
3. **Bab 3 — Pemeriksaan Harian Atasan (`Pemeriksaan Poin Tim`, `Review Koreksi`, & `Catatan Coaching`):** rutinitas harian hemat waktu, 1 kartu gabungan per karyawan dengan bukti *Before–After*, persetujuan terpisah Bobot vs Lembur/Tanggal Merah, revisi bobot + centang **`Simpan ke Daftar Contoh Acuan Divisi`**, `Setujui Sekaligus`, revisi tugas sah otomatis di sub-tab `Sudah Diperiksa`, arti spanduk kuning pengalihan manual saat gangguan AI, penanganan `Peringatan Integritas` (`-25`, ajukan `-50` ke Direktur, `-20`, atau `Tutup Peringatan Wajar`), tab `Menunggu Keputusan Direktur`, dan tab `Klarifikasi & Banding Poin`.
4. **Bab 4 — Memantau Kinerja Tim (`Rekap Poin & Beban Kerja Tim`, `Pulse Dashboard`, & `Laporan Eksekutif`):** cara membaca komposisi bobot (`Low/Medium/High/Very High`) dan kolom `Tugas Tertahan Blocker`, panduan penggunaan **`+ Penyesuaian Poin Manual` (`±30` / `±20` PM)** yang terikat objek dan berkuota, `Tutup Buku Akhir Bulan`, dan ekspor CSV/PDF.
5. **Bab 5 — Mengelola `Contoh Bobot Tugas` & `Pengaturan Layanan AI` (3 Mode):** cara menyusun contoh acuan divisi (min. 3–5 contoh tegas per bobot di 8 divisi), 4 syarat wajib pra-produksi AI dari `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md` (kunci enkripsi permanen, akun API resmi perusahaan berbayar ringan, kelengkapan 8/8 contoh divisi + Uji Akurasi Jujur `>= 80%`, aktivasi bertahap `Mode 1 → Shadow Mode → Mode 2` setelah akurasi nyata `>= 85%`), cara mengganti penyedia AI tanpa ubah kode, pemantauan Kartu 3, dan cara kerja cadangan otomatis ke Mode 1 saat AI gangguan.
6. **Bab 6 — Administrasi HRGA & Pengelolaan Akun:**
   - `Kelola Pengguna & Undangan` (mengisi `Email Pribadi` penerima undangan, kirim ulang dengan koreksi `Email Pribadi`, `Reset Kata Sandi`, mengelola status `Tetap / Kontrak / Masa Percobaan / Magang`, memantau koneksi Telegram).
   - `Struktur Organisasi` (penugasan atasan, `Pemetaan Proyek`, `Reviewer Sementara` seperti rangkap jabatan Delivery, dan `Penanggung Jawab 16 Kategori Blocker`).
   - `Pencatatan Cuti Resmi` *(satu pintu di HRGA/Direktur/Admin; karyawan melihat riwayatnya secara `read-only` di `Cuti Saya`)* & `Manajemen Dispensasi` *(termasuk prosedur satu pintu HRGA untuk hari libur pengganti Tim Ops & Infra: Head Ops mengirim jadwal libur pengganti mingguan tiap Jumat sore ke HRGA lalu HRGA mencatatnya di `Manajemen Dispensasi` kategori **`Libur Pengganti Jadwal Shift`**; tetap aman bila mendadak karena `ExemptionService` otomatis menghapus `Tidak Lapor` & membatalkan pengurangan poin; evaluasi bersama akhir Masa Uji Coba Bulan ke-1 apakah perlu izin input langsung bagi Head Ops; serta catatan evaluasi jadwal Sabtu Security & OB)*, `Tanggal Merah Kantor`, `Pemantauan Kepatuhan`, dan pembatalan pengurangan tidak lapor yang sah.
7. **Bab 7 — Pengaturan `Kebijakan` (8 Kategori) & `Saluran Notifikasi` (Email + Telegram):** panduan lengkap mengubah batas waktu, angka poin, `pointsEffectiveStartDate`, menyambungkan Email SMTP/HTTP API & Bot Telegram, mengatur Matriks 12 Pemicu, serta memantau `Pengingat Harian`.
8. **Bab 8 *(Wajib — Sesuai Permintaan Khusus)* — Latar Belakang & Alasan di Balik Setiap Aturan Utama WorkPulse:**
   Menjelaskan secara lugas alasan bisnis, keadilan, dan pengendalian risiko di balik 12 aturan kunci agar Direktur, Head, dan HRGA dapat mengambil keputusan kebijakan yang tepat di masa depan:
   1. Mengapa penilaian berbasis bobot kesulitan berbukti, bukan jumlah tugas atau lamanya jam kerja.
   2. Mengapa **tidak ada peringkat adu skor (`#1, #2, #3`)** dan hanya memakai tabel rekap alfabetis beban kerja.
   3. Mengapa **karyawan magang dilarang menjadi PIC Blocker / peran atasan**, namun tetap diizinkan membantu melalui `Beri Bantuan` dan tugas harian.
   4. Mengapa **penerima notifikasi Edit/Hapus Blocker dibatasi** (tidak dikirim massal ke seluruh rekan diundang) untuk mencegah banjir notifikasi yang menutupi peringatan penting.
   5. Mengapa **`Laporan Lembur` dipisah dari `Evaluasi Sore` (`EOD Outcome`)** dan diberi jendela hari kerja berikutnya.
   6. Mengapa **Sabtu–Minggu tidak memakai tambahan `+5` `Laporan Lembur`** (agar tidak memicu penundaan tugas hari Jumat ke akhir pekan dan karena akhir pekan tidak menambah target bulanan) beserta aturan pencatatan kerja malam lewat `21:00 WIB` di hari kerja berikutnya.
   7. Mengapa **fitur `Sesuaikan Poin` (`±30` / `±20`) wajib terikat objek pekerjaan, wajib alasan tertulis, dan dibatasi kuota bulanan**.
   8. Mengapa **anti-poin ganda Blocker mengambil nilai tertinggi** (tidak menjumlahkan poin tugas harian + poin PIC Blocker untuk tiket yang sama).
   9. Mengapa **`Riwayat Catatan Poin` menampilkan 2 tanggal** saat hari kerja yang dinilai berbeda dengan waktu pencatatan (menjaga keakuratan fakta waktu dan keadilan batas 2 hari kerja pengajuan klarifikasi).
   10. Mengapa **penghitungan inti Sistem Poin 100% memakai aturan pasti** sementara AI diposisikan sebagai alat bantu opsional 3 mode dengan cadangan otomatis ke Mode 1.
   11. Mengapa **pembinaan pelanggaran membedakan lupa 1x (`0`), tugas berlanjut tanpa Blocker (`-5/hari`), dan menyembunyikan risiko (`-25` / `-50` lewat persetujuan Direktur)**.
   12. Mengapa **jam tepat waktu pagi dibuat fleksibel (`09:00` / `09:30 WIB`)** meski jam kantor dimulai `08:00 WIB`, serta batas aman saat mengubah angka di menu `Kebijakan`.
9. **Bab 9 — Panduan Operasi Produksi Ringkas, *Backup* Rutin, & Pemulihan Gangguan** *(merangkum panduan Fase 5 bagi Admin Sistem)*.

### C. Strategi Tangkapan Layar & Cetak `.pdf` (Keputusan Opsi A)
- Pada penyusunan awal (`Siklus 7.5`), kedua buku panduan `.md` dilengkapi diagram alur visual bawaan + penanda lokasi gambar terstruktur (`<!-- SLOT-GAMBAR: ... -->`) + berkas `Daftar-Pengambilan-Gambar-Buku-Panduan-Final.md` yang menandai tangkapan layar prioritas tinggi.
- Dibangun 1 skrip cetak reusable (`scripts/render-docs-pdf.mjs` — memanfaatkan HTML A4 terdesain + Chrome/Edge Headless dengan kop resmi `CV CIPTA DUTA TEKNOLOGI — DUTAMEDIA`, daftar isi otomatis, nomor halaman, dan aturan anti-potong tabel `break-inside: avoid`) agar `.pdf` selalu bisa dicetak ulang bersih dalam 1 perintah!
- Setelah kode Fase 7 (*rebrand* CV + 7 divisi + `PROBATION`) di-*deploy* dan uji nyata selesai (`Siklus 7.6`), tangkapan layar terbaru dimasukkan ke `03-Buku-Panduan-Manual/gambar/` dan kedua `.pdf` dicetak ulang final sehingga 100% tampilan layar di PDF sinkron dengan aplikasi produksi.

---

## 8. Rekap Risiko Kritis, Keputusan Strategis Terkunci, & Matriks Ketahanan Jawaban HRGA / Stakeholder

### A. Ringkasan 10 Risiko & Pengamannya
1. **Gagal migrasi enum PostgreSQL `CanonicalFunction` (8 kolom termasuk array `involved_functions`) / JSON `policies` & `company_holidays` kadaluarsa** → migrasi SQL 1 transaksi yang mengonversi seluruh 8 kolom (dengan `DROP DEFAULT` → `unnest(...)` → `SET DEFAULT` pada `involved_functions`) serta memperbarui JSON `holidayWorkExpectations.divisions`, `expected_work_override->'divisions'`, dan `divisionCommitmentLimits` sebelum membangun ulang enum 8 nilai.
2. **Rangkap jabatan `Adi Setiawan` (`Delivery` + `Ikhsan`) & struktur Finance/Sales nyata** → `WorkWeightExamplesService`, `DashboardService`, `ReportsService`, dan `CoachingService` diperluas mengakui `TemporaryReviewerAssignment` aktif + `directManagerId` lintas divisi; peran `Hari Wibowo` & `Finance` disesuaikan dengan konfirmasi HRGA.
3. **Salah hapus konfigurasi / ditolak trigger `trg_no_backdating` saat membersihkan & mengimpor data produksi** → skrip terpisah `seed-production-company.ts`, seluruh `effectiveDate = todayDate` (`Asia/Jakarta`), wajib `--dry-run`, 2 mode eksplisit (`--confirm-wipe-dummy` & `--confirm-wipe-transactions-only`), blokir otomatis `PRODUCTION_LOCKED=true`, *backup* dulu, hapus berkas bukti dummy lewat `StorageService.deleteWorkEvidence(...)` tanpa menghapus `Policy`/`AiProviderConfig`/`NotificationChannelConfig`.
4. **Bahaya 1 kata sandi seragam atau berkas kredensial masuk Git saat *Go-Live*** → 3 akun inti memakai sandi acak kuat berbeda-beda, 27 karyawan & magang di-*seed* berstatus `INVITED` lalu mengaktifkan akun lewat tautan unik 72 jam; skrip menolak keras menulis berkas kredensial ke dalam folder repositori proyek.
5. **Staf *shift* Tim Ops & Infra terkena `Tidak Lapor` pada hari libur pengganti Senin–Jumat** → hari libur pengganti dicatat satu pintu oleh HRGA lewat **`Manajemen Dispensasi` (`Libur Pengganti Jadwal Shift`)** *(otomatis menghapus `Tidak Lapor` & membatalkan pengurangan poin lewat `ExemptionService` meski dicatat susulan; dievaluasi lagi akhir Bulan ke-1)*; `pointsEffectiveStartDate` dikunci tepat ke Hari ke-1 *Go-Live*.
6. **Tiket kendala menumpuk di Head karena PIC kategori kosong** → draf 16 `Penanggung Jawab Kategori` asli disiapkan dan diimpor saat *seed* produksi.
7. **Tertimpanya berkas lama yang dilindungi (`UAT/` & `Panduan-Serah-Terima/`)** → seluruh dokumen baru disimpan di folder baru `Dokumen-Final-Launch-WorkPulse/`.
8. **Ekspor PDF buram / tabel terpotong & ketidakcocokan variabel lingkungan Render** → cetak via HTML A4 terformat + Chrome/Edge Headless (`break-inside: avoid`, kop resmi CV, nomor halaman), serta audit eksplisit env Render (`COMPANY_DISPLAY_NAME`, `ALLOW_VERCEL_PREVIEW_CORS=false`, `STORAGE_DRIVER`, `PRODUCTION_LOCKED`).
9. **Buku panduan tidak mencakup fitur baru Fase 3–6** → struktur 2 versi panduan dikunci memuat seluruh fitur Fase 1–6 + Bab Khusus alasan di balik 12 aturan utama.
10. **Data simulasi uji pra-*launch* tertinggal di produksi Hari ke-1** → karena berjalan di 1 lingkungan live, sesudah Simulasi 12 Skenario selesai dijalankan mode khusus **`--confirm-wipe-transactions-only`** agar 30 akun asli, struktur organisasi, 16 PIC, kebijakan, & koneksi Email/Telegram/AI tetap utuh sementara seluruh data transaksi & bukti uji dibersihkan total sebelum pembagian undangan *Go-Live*.

### B. Sebelas Keputusan Strategis yang Sudah Disetujui Harry
1. **Identitas resmi:** `CV CIPTA DUTA TEKNOLOGI` (nama panggilan `DUTAMEDIA`) di kode, template, `.env*.example`, dan env Render `COMPANY_DISPLAY_NAME`.
2. **Daftar divisi:** 7 divisi resmi Excel (`Delivery`, `Engineering`, `Operations & Infrastructure`, `R&D & Technical Advisory`, `Sales`, `Finance`, `HR & GA`) + `Management`, termasuk penyesuaian judul dinamis `AiSettingsView.vue` (bebas angka mati `"10 Divisi"`) dan pengayaan contoh bawaan minimal 3/bobot di seluruh 8 divisi (`8 / 8 Siap`).
3. **Status `Masa Percobaan`:** tambah nilai resmi **`PROBATION`** pada `EmploymentStatus` lengkap di backend, frontend, filter, lencana, dan ekspor laporan.
4. **Pengaturan awal jam kebijakan (tetap dapat diubah di menu `Kebijakan`):** `Morning Commitment` tepat waktu `09:00 WIB` / kunci `09:30 WIB`, `Evaluasi Sore` tepat waktu `18:00 WIB` / kunci `21:00 WIB`, dan jam operasional Blocker `08:00 – 17:00 WIB`.
5. **Hak akses `Reviewer Sementara` & bawahan langsung lintas divisi:** perluas `WorkWeightExamplesService`, `DashboardService`, `ReportsService`, dan `CoachingService` (serta pemilih divisi pada layar terkait) agar `Adi Setiawan` dapat mengelola, membina, dan memantau `Engineering` + `Delivery` (+ bawahan langsungnya) tanpa melanggar isolasi divisi lain.
6. **Aktivasi 30 akun asli (Opsi A):** 3 akun pengelola inti `ACTIVE` dengan sandi kuat acak masing-masing, 27 akun lainnya di-*seed* lengkap dalam status `INVITED` untuk aktivasi mandiri lewat tautan 72 jam; 0 berkas kredensial ditulis di dalam repositori.
7. **Draf 16 `Penanggung Jawab Kategori Blocker`:** disusun di dokumen ini berdasarkan jabatan asli dan disesuaikan bersama atasan sebelum impor.
8. **Folder keluaran baru:** **`Dokumen-Final-Launch-WorkPulse/`** (0 perubahan pada `UAT/` dan `Panduan-Serah-Terima/`).
9. **Tangkapan layar Buku Panduan (Opsi A) & Pembersihan Pasca-Simulasi 1 Server Live:** panduan disusun lengkap dengan slot gambar + cetak ulang `.pdf` final pasca-deploy identitas baru, serta pasca-simulasi 12 skenario dibersihkan aman memakai `--confirm-wipe-transactions-only` tanpa menghapus 30 akun asli.
10. **Satu Pintu HRGA untuk Libur Pengganti *Shift* & Pelurusan Alur Cuti (Opsi 1):** selaras kode aktual `LeaveController` (arsip cuti & dispensasi hanya-baca di `Riwayat Saya` `/daily/history`, sedangkan `Pencatatan Cuti Resmi` `/admin/leaves` khusus HRGA/Direktur/Admin), seluruh libur pengganti *shift* Tim Ops dicatat satu pintu oleh HRGA lewat `Manajemen Dispensasi` (`/exemptions`) kategori `Libur Pengganti Jadwal Shift` (dievaluasi ulang akhir Bulan ke-1 Uji Coba).
11. **Penyempurnaan 2 Lapis Audit Independen:** seluruh temuan audit kode aktual (termasuk `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md`, 5 berkas tambahan, dan label pemicu #11 `Pencatatan & Perubahan Cuti Resmi`) sudah masuk resmi ke rencana 7 siklus.

### C. Matriks Ketahanan & Status Konfirmasi 7 Poin Data (HRGA & Stakeholder)
Seluruh **7 poin keputusan & data** dari Stakeholder dan HRGA telah **100% terkonfirmasi, diterapkan, dan teruji** di Fase 7:

| No | Poin Data / Kebijakan | Status Saat Ini | Keputusan Final yang Sudah Diterapkan & Teruji |
|---|---|---|---|
| **1** | **Security (`Sugito`) & OB (`Erik`)** | **TERKONFIRMASI 100% (FINAL)** | Keduanya **masuk sistem** (`EMPLOYEE`, `HR & GA`, atasan `Sagita Wulandari`). `Sugito` memakai `sugito@dutamedia.com` dengan `personalEmail: gita@dutamedia.com` (pendampingan HR & GA); `Erik` memakai `eerikfajar1@gmail.com`. Senin–Jumat wajib lapor normal; hari Sabtu tetap bisa mengisi `My Today` s.d. `21:00 WIB` berpoin penuh (dievaluasi lagi akhir Masa Uji Coba Bulan ke-1). |
| **2** | **Hari Kerja (`Senin–Jumat` + *Shift* Ops + `Senin–Sabtu` Security/OB)** | **TERKONFIRMASI 100% (FINAL)** | Mayoritas resmi **Senin – Jumat** (**tidak perlu rombak kalender 6 hari seluruh kantor**). Tim Ops & Infra saat masuk Sabtu/Minggu lapor normal di `My Today` berpoin penuh; saat ambil libur pengganti di Senin–Jumat dicatat satu pintu oleh HRGA lewat **`Manajemen Dispensasi` (`Libur Pengganti Jadwal Shift`)** *(otomatis menghapus `Tidak Lapor` & membatalkan pengurangan poin meski dicatat susulan; dievaluasi lagi akhir Bulan ke-1 Uji Coba)*. |
| **3** | **Penempatan `Farid Ghoni`** | **TERKONFIRMASI 100% (FINAL)** | **Tidak dimasukkan ke sistem** karena berada di perusahaan yang berbeda. Total akun final = **29 personel + 1 Admin Sistem = 30 akun**. |
| **4** | **Jalur Pelaporan `Finance` (`Lisa` vs `Oivi`)** | **TERKONFIRMASI HRGA (100% FINAL)** | **`Lisa Yusti Innah`** ditetapkan sebagai `HEAD` Divisi `Finance` sekaligus **Penanggung Jawab Kategori `FINANCE`**; **`Oivi Deasepta Riyani`** sebagai `EMPLOYEE` di bawah `Lisa` (akan dinonaktifkan HRGA setelah masa *resign* selesai). |
| **5** | **Jalur Pelaporan `Sales` (`Fatchur Rozi`, `Hari Wibowo`, `Ikhsan`)** | **TERKONFIRMASI HRGA (100% FINAL)** | **`Fatchur Rozi`** sebagai `HEAD` Divisi `Sales`; **`Hari Wibowo`** melapor langsung ke Direktur (sejajar `Head Sales`, dengan aturan isolasi rekan sejajar terverifikasi live sehingga `Fatchur Rozi` tidak dapat menilai poin/coaching `Hari Wibowo`); **`Ikhsan Maulana Yusup`** dipindahkan ke Divisi `Delivery` di bawah `Adi Setiawan`. |
| **6** | **Email Direktur, 4 Magang, & `Sugito`** | **TERKONFIRMASI HRGA (100% FINAL)** | Seluruh 30 email final lengkap dan tervalidasi: Direktur `dhika@dutamedia.com`, `Harry` `ryyphalosa@gmail.com`, `Dinda` `dindafjr.04@gmail.com`, `Srikandini` `rikanwswp@gmail.com`, `Adyatma` `adyatmaaiby2101@gmail.com`, `Sugito` `sugito@dutamedia.com` (`personalEmail: gita@dutamedia.com`). Opsi A diterapkan penuh (24 akun `@dutamedia.com` + 6 akun Gmail asli, 0 *bounce*). |
| **7** | **Kelengkapan Opsional (Logo, Proyek Aktif, SMTP/Bot/AI Produksi)** | **SIAP & BERJALAN** | Logo memakai ikon `WP` resmi; `PRODUCTION_PROJECTS` siap ditambah HRGA/Admin kapan saja di `/admin/organization`; Email Brevo (`WorkPulse Dutamedia`) & Bot Telegram uji terverifikasi 100% live; modul AI berjalan aman di **Mode 1**. |

---

## 9. Rancangan Simulasi Uji Nyata Pra-*Launch* (`L-05`) & Daftar Periksa *Go-Live*

### A. 12 Skenario Wajib Simulasi Uji Nyata Pra-*Launch* (Menggunakan Struktur Asli `CV CIPTA DUTA TEKNOLOGI`)
1. **Verifikasi Identitas & 7 Divisi + `PROBATION`:** login sebagai `Admin Sistem` dan `HRGA` (`Sagita Wulandari`) → pastikan seluruh kop, lencana `Pulse Dashboard`, pilihan divisi (tepat 7 divisi + `Management`), dan filter status `Masa Percobaan` (`Gunawan`, `Lisa`, `Lailatul Fadhilla`) tampil akurat tanpa jejak `PT Dutamedia Mandiri Pratama` maupun `Quality`.
2. **Aktivasi Akun `INVITED` lewat Undangan Email & Hubungkan Telegram 1 Klik:** kirim undangan ke 1 akun uji → terima email beridentitas `CV CIPTA DUTA TEKNOLOGI` → aktivasi akun → masuk memakai email login → hubungkan Telegram 1 klik di `Profil Saya`.
3. **Alur Harian Karyawan Tetap/Probation & Panel Contoh Divisi:** login `Gunawan` (`PROBATION`, `Engineering`) → buka `Morning Commitment` → lihat contoh bobot divisi `Engineering` → kirim komitmen + bukti *Before* → catat `Additional Work` → kirim `EOD Outcome` + bukti *After*.
4. **Rangkap Jabatan `Adi Setiawan` (`Engineering` + `Delivery` + `Ikhsan`):**
   - Login `Adi Setiawan` → buka `Contoh Bobot Tugas` → pastikan bisa melihat dan mengelola contoh bobot **`Engineering` DAN `Delivery`** (lewat `TemporaryReviewerAssignment`).
   - Buka `Pemeriksaan Poin Tim` → pastikan kartu `Gunawan` (`Engineering`), `Dio` (`Delivery`), `Aisyaharani` (`Delivery`), dan `Ikhsan` muncul rapi dan bisa disetujui.
5. **Alur Jalur Proyek (`Project Authority`) oleh `Dio` / `Aisyaharani` (`PROJECT_MANAGER`):** lapor Blocker jalur proyek → otomatis mengarah ke `Aisyaharani` / `Dio` → selesaikan tiket → cek penyesuaian poin proyek (`±20`) berfungsi.
6. **Pengarahan Otomatis 16 Kategori Blocker (`Penanggung Jawab Kategori`):**
   - Lapor kategori `TECHNICAL` → otomatis mengarah ke `Nicko Yan Utama`.
   - Lapor kategori `NETWORK` → otomatis mengarah ke `Fakhrizal Asshiddiq`.
   - Lapor kategori `INFRA` / `HOSTING_DOMAIN` → otomatis mengarah ke `Achmad Noer Wahid Eka Putra`.
   - Lapor kategori `LEGAL` / `OFFICE_FACILITY` → otomatis mengarah ke `Sagita Wulandari`.
   - Lapor kategori `FINANCE` → otomatis mengarah ke PIC Finance terkonfirmasi.
7. **Karyawan Magang (`Dinda` / `Harry` / `Srikandini` / `Adyatma`) & 2 Cara Pelibatan Blocker:** verifikasi target poin otomatis `Magang / Junior (350)`, verifikasi magang tidak bisa dipilih sebagai PIC Blocker, lalu uji `Undang Rekan Bantu` → `Beri Bantuan` dan penautan `Blocker yang Dikerjakan` di `Morning Commitment`.
8. **`Laporan Lembur` Terpisah & Aturan Akhir Pekan:** kirim `Laporan Lembur` pada hari kerja normal pasca-EOD → periksa pemisahan persetujuan Bobot vs Tambahan Lembur di `Pemeriksaan Poin Tim` → cek tampilan 2 tanggal di `Riwayat Catatan Poin`.
9. **Libur Pengganti *Shift* Tim Ops & Pencatatan Cuti Resmi Satu Pintu HRGA (Opsi 1):** (a) `Sagita Wulandari` (`HRGA`) membuat dispensasi 1 hari berkategori **`Libur Pengganti Jadwal Shift`** untuk `Bintang` → pastikan spanduk dispensasi muncul di `My Today`, pengingat dilewati, target bulanan menyesuaikan, dan bebas `Tidak Lapor` (termasuk uji pembatalan otomatis `Tidak Lapor` bila dicatat susulan); (b) `Sagita Wulandari` mencatat 1 data uji di **`Pencatatan Cuti Resmi`** untuk `Rahian` → pastikan `Rahian` melihat catatan tersebut di **`Cuti Saya`** (*read-only*) dan target bulanan menyesuaikan otomatis.
10. **Hak Akses & Eskalasi Pucuk Pimpinan (`Direktur` `Eka Budi Mahardhika Putra`):** login Direktur → verifikasi akses lintas 7 divisi di `Pulse Dashboard`, `Rekap Poin Tim`, tab `Menunggu Keputusan Direktur`, `Pengaturan AI` (memastikan judul bebas `"10 Divisi"` & status **`8 / 8 Siap`**), dan `Saluran Notifikasi`.
11. **Verifikasi Layanan AI (Mode 1 & Uji Belakang Layar / Mode 2) & Saluran Notifikasi:** pastikan Mode 1 bekerja mandiri 100% tanpa bergantung AI, cek label pemicu #11 berbunyi **`Pencatatan & Perubahan Cuti Resmi`**, dan bila kunci AI/Email/Telegram kantor terpasang, uji kirim nyata berhasil.
12. **Pembersihan Transaksi Uji Pasca-Simulasi (`--confirm-wipe-transactions-only`):** setelah seluruh skenario 1–11 lulus, jalankan `seed-production-company.ts --confirm-wipe-transactions-only` → verifikasi 30 akun asli, struktur organisasi, 16 PIC kategori, tanggal merah, kebijakan, dan konfigurasi Email/Telegram/AI **tetap utuh 100%**, sementara seluruh data transaksi simulasi & berkas bukti uji di *Object Storage* bersih `0` baris, dan `pointsEffectiveStartDate` tepat di tanggal Hari ke-1 *Go-Live*.

### B. Daftar Periksa *Cutover & Go-Live*
- **H-3:** Seluruh jawaban HRGA masuk dan diperbarui di `company-production-data.ts`; draf 16 PIC kategori dan daftar proyek awal disetujui atasan; tinjau 4 syarat pra-produksi AI di `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md` (konfirmasi mulai dari Mode 1 atau *Shadow Mode*).
- **H-1:** *Backup* penuh database Supabase (panduan Fase 5); periksa & perbarui variabel lingkungan **Render** (`COMPANY_DISPLAY_NAME=CV CIPTA DUTA TEKNOLOGI`, `ALLOW_VERCEL_PREVIEW_CORS=false`, `STORAGE_DRIVER=SUPABASE`, `APP_PUBLIC_URL`, `BACKEND_PUBLIC_URL`, kunci enkripsi `AES-256-GCM`); jalankan `seed-production-company.ts --dry-run` (verifikasi 0 error) → jalankan `--confirm-wipe-dummy` → jalankan Simulasi Uji Nyata 12 Skenario → jalankan `--confirm-wipe-transactions-only` untuk membersihkan data uji sambil menjaga 30 akun asli & konfigurasi tetap utuh → uji login 3 akun inti (`Admin`, `Direktur`, `HRGA`) → pastikan konfigurasi resmi Email SMTP/HTTP API & Bot Telegram kantor aktif di `/admin/notifications` → kunci `pointsEffectiveStartDate` ke Hari-H → aktifkan `PRODUCTION_LOCKED=true` di Render.
- **Hari-H (*Go-Live*):** Jalankan pengiriman undangan aktivasi ke 27 akun `INVITED` → bagikan 2 Infografis (`.png`) dan 2 Buku Panduan Manual (`.pdf`) ke grup kantor → dampingi aktivasi & koneksi Telegram 1 klik karyawan.
- **H+1 s.d. H+7:** Pantau log pengiriman Email/Telegram, pengingat harian, dan kendala pemakaian minggu pertama Masa Uji Coba Bulan ke-1.

---

## 10. Rencana Langkah Kerja Detail & Terstruktur Fase 7 (`Siklus 7.1` s.d. `Siklus 7.7`)

Urutan siklus disusun agar **Siklus 7.1 sampai Siklus 7.5 dapat langsung dikerjakan tanpa harus menunggu seluruh jawaban HRGA/Stakeholder**, sedangkan jawaban final dimasukkan bersih di Siklus 7.6 sebelum uji nyata dan *Go-Live*.

---

### Siklus 7.1 — Penyelarasan Identitas Resmi (`CV CIPTA DUTA TEKNOLOGI`) & Penambahan Status Karyawan `PROBATION` (`Masa Percobaan`)
**Tujuan:** Mengganti seluruh nama badan usaha lama di kode aplikasi ke `CV CIPTA DUTA TEKNOLOGI` / `DUTAMEDIA` dan menambahkan status resmi `PROBATION` (`Masa Percobaan`) secara non-destruktif.

**Berkas yang diperbarui:**
- **Database:** `backend/prisma/schema.prisma` (`EmploymentStatus.PROBATION`) + migrasi SQL non-destruktif `ADD VALUE IF NOT EXISTS 'PROBATION'`.
- **Backend & Env:** `.env.example`, `.env.production.example`, `backend/src/app.controller.ts`, `backend/src/ai/utils/ai-prompt-builder.util.ts`, `backend/src/notification/constants/notification-presets.ts` *(termasuk pelurusan label pemicu #11 menjadi `Pencatatan & Perubahan Cuti Resmi`)*, `backend/src/admin/dto/create-user.dto.ts`, `backend/src/organization/dto/assign-org.dto.ts`, `backend/src/admin/admin-users.service.ts` (penanganan `PROBATION` + `OrganizationalAssignment.endDate` opsional), `backend/src/organization/utils/point-target-tier.util.ts` & **`backend/src/organization/utils/employment-status.util.ts`** (`formatEmploymentStatusLabel` → `case 'PROBATION': return 'Masa Percobaan'` serta `normalizeEmploymentStatusFilter` menerima `PROBATION`), serta seluruh `.spec.ts` terkait.
- **Frontend:** `frontend/src/config/app.ts` (`organization: 'DUTAMEDIA'`, `legalName: 'CV CIPTA DUTA TEKNOLOGI'`), **`frontend/src/components/EnterpriseSidebar.vue`**, **`frontend/src/views/auth/LoginView.vue`** (teks login ramah Gmail), **`frontend/src/utils/employmentStatus.ts`**, `frontend/src/views/dashboard/PulseDashboardView.vue`, `frontend/src/utils/dateTime.ts`, **`frontend/src/views/hrga/ExemptionManagementView.vue`** (tambah pilihan kategori **`Libur Pengganti Jadwal Shift`** pada formulir & filter), serta dropdown/filter/lencana `Masa Percobaan` (`badge-probation`) pada `AdminUsersView.vue`, `OrgMappingView.vue`, `ProfileView.vue`, **`ExecutiveReportsView.vue`**, `TeamPointsRecapView.vue`, dan berkas `.spec.ts` terkait.

**Syarat Selesai (*Definition of Done*) Siklus 7.1:**
- Pencarian teks `PT Dutamedia Mandiri Pratama` di seluruh `backend/src` dan `frontend/src` menghasilkan **`0` temuan** (kecuali jika ada catatan sejarah di dokumen arsip).
- Migrasi enum `PROBATION` teruji aman; akun berstatus `PROBATION` dapat dibuat/diundang, disaring di `/admin/users`, tampil berlencana **`Masa Percobaan`**, dapat menjadi PIC Blocker, dan target poinnya otomatis mengikuti jabatannya.
- `npm run test:backend`, `npm run build:backend`, `npm run test:frontend`, dan `npm run build:frontend` lulus 100%.

---

### Siklus 7.2 — Penyelarasan Daftar Divisi (7 Divisi Resmi + `Management`) & Perbaikan Hak Akses `Reviewer Sementara` (`Adi Setiawan`)
**Tujuan:** Menyederhanakan dan menyelaraskan `CanonicalFunction` ke tepat 7 divisi resmi Excel + `Management`, memperbarui JSON `policies` (`HOLIDAY_WORK_POLICY`, `COMMITMENT_QUOTA`, & `COMPLIANCE_THRESHOLD`) dan contoh bobot bawaan (`8 / 8 Siap`), serta memastikan `Reviewer Sementara` aktif diakui penuh di `WorkWeightExamplesService`, `DashboardService`, `ReportsService`, dan `CoachingService`.

**Berkas yang diperbarui:**
- **Database:** `backend/prisma/schema.prisma` (`CanonicalFunction`: 8 nilai resmi termasuk `Sales`, tanpa `Quality`, `BusinessDevelopment`, `SalesEnablementPresales`) + migrasi SQL 1 transaksi yang mengonversi **seluruh 8 kolom di 7 tabel** (termasuk `project_authority_mappings.involved_function`, **kolom array** `project_authority_mappings.involved_functions` dengan `DROP DEFAULT` → `unnest(...)` → `SET DEFAULT`, dan `ai_weight_evaluations.division`) serta menyelaraskan JSON `policies` (`HOLIDAY_WORK_POLICY.holidayWorkExpectations.divisions`, serta **`COMMITMENT_QUOTA`** & `COMPLIANCE_THRESHOLD` `divisionCommitmentLimits`) dan `company_holidays` (`expected_work_override->'divisions'`).
- **Backend:** `backend/src/policy/policy.constants.ts` (termasuk `normalEodOnTime = '18:00'`), `backend/src/daily/constants/blocker-taxonomy.defaults.ts`, `backend/src/points/constants/starter-work-weight-examples.ts` *(gabung `Sales`, hapus `Quality`, & lengkapi minimal 3 contoh/bobot untuk seluruh 8 divisi agar langsung `8 / 8 Siap`)*, `backend/src/ai/services/ai-config.service.ts`, **`backend/src/auth/auth.service.ts`** (`formatFunctionLabel`), **`backend/src/organization/services/organization.service.ts`**, `backend/src/points/services/work-weight-examples.service.ts` *(tambah dukungan `TemporaryReviewerAssignment` aktif untuk `managedFunctions`)*, **`backend/src/dashboard/services/dashboard.service.ts`**, **`backend/src/reports/services/reports.service.ts`**, & **`backend/src/coaching/services/coaching.service.ts`** *(perluas `HEAD` mengakui `TemporaryReviewerAssignment` aktif + bawahan langsung lintas divisi `directManagerId` + divisi `Sales`)*, `backend/prisma/seed.ts`, **`backend/prisma/seed-takeover-demo.ts`**, **`backend/prisma/seed-uat-g1-g3.ts`** *(penyesuaian agar kompilasi TypeScript seluruh berkas `backend/prisma/` tetap bersih pada 8 enum baru)*, serta seluruh `.spec.ts` terkait.
- **Frontend:** `AdminUsersView.vue`, `OrgMappingView.vue`, `PolicySettingsView.vue`, `AiSettingsView.vue` *(termasuk mengganti judul tetap `"10 Divisi"` pada baris 1004 & 1069 menjadi dinamis sesuai jumlah divisi resmi)*, `PulseDashboardView.vue` *(pemilih divisi delegasi untuk `HEAD`)*, `ExecutiveReportsView.vue` *(pemilih divisi delegasi untuk `HEAD`)*, `CorrectionReviewView.vue`, `ProfileView.vue`, `WorkWeightExamplesView.vue` *(pemilih divisi saat atasan mengelola >1 divisi lewat `Reviewer Sementara`)*, `frontend/src/utils/blockerStatus.ts`, `frontend/src/config/prompts.ts`, dan berkas `.spec.ts` terkait.

**Syarat Selesai (*Definition of Done*) Siklus 7.2:**
- Pencarian `BusinessDevelopment`, `SalesEnablementPresales`, `CanonicalFunction.Quality`, dan `"10 Divisi"` di seluruh `backend/src` dan `frontend/src` menghasilkan **`0` temuan**.
- Unit test khusus memverifikasi bahwa `HEAD` `Engineering` dengan `TemporaryReviewerAssignment` aktif untuk `Delivery` (dan bawahan langsung lintas divisi) dapat mengelola `Contoh Bobot Tugas` divisi `Delivery`, membina di `Catatan Coaching`, serta memantau tim `Delivery` di `Pulse Dashboard` dan `Laporan Eksekutif`, tetapi tetap ditolak untuk divisi lain (`Finance`/`Sales`).
- Migrasi SQL teruji berhasil di database PostgreSQL dengan data lama yang berisi `BusinessDevelopment`, `SalesEnablementPresales`, dan `Quality` pada seluruh 8 kolom (termasuk array `involved_functions`) dan JSON `policies` tanpa error.
- Seluruh unit test & build backend + frontend lulus 100%.

---

### Siklus 7.3 — Skrip Pembersihan Data Contoh & Impor Data Asli Produksi Tervalidasi (`R-03`)
**Tujuan:** Membangun pasangan berkas data & skrip impor produksi yang aman, patuh pada 6 trigger `trg_no_backdating`, tervalidasi ketat, memiliki mode `--dry-run`, mampu membersihkan berkas bukti dummy melalui `StorageService.deleteWorkEvidence`, serta mendukung aktivasi aman Opsi A tanpa kata sandi seragam dan tanpa menulis kredensial ke dalam repositori.

**Berkas yang dibuat:**
- `backend/prisma/data/company-production-data.ts` (profil `CV CIPTA DUTA TEKNOLOGI`, **29 personel perusahaan + `admin@dutamedia.com` = 30 akun total** tanpa `Farid Ghoni`, dukungan opsional `permanentExemptionReason`, `TemporaryReviewerAssignment` `Adi Setiawan` → `Delivery`, draf 16 `BlockerCategoryOwner`, tanggal merah 2027, daftar proyek awal, pengaturan awal kebijakan `09:00 / 09:30 / 18:00 / 21:00 WIB` & Blocker `08:00–17:00 WIB`, serta `pointsEffectiveStartDate`).
- `backend/prisma/seed-production-company.ts` (validator 9 aturan termasuk kepatuhan `effectiveDate = todayDate` untuk `trg_no_backdating`, pembersih teks/email otomatis, pengaman `--dry-run`, 2 mode eksplisit `--confirm-wipe-dummy` [dengan urutan aman foreign key `onDelete: Restrict`: pertahankan/buat `admin@dutamedia.com` → alihkan `policies.created_by_user_id` → hapus transaksi, master, & `users` lain → masukkan 29 personel asli] & **`--confirm-wipe-transactions-only`** [hapus transaksi & bukti uji sambil mempertahankan 30 akun asli + struktur + 16 PIC + kebijakan + koneksi Email/Telegram/AI], blokir `PRODUCTION_LOCKED=true`, larangan menulis berkas kredensial di dalam folder repositori, pembersihan tabel transaksi dummy + pemanggilan mandiri `StorageService.deleteWorkEvidence(...)`, aktivasi aman Opsi A + `--send-go-live-invitations`).
- `backend/prisma/seed-production-company.spec.ts` (unit test penuh validator, deteksi siklus atasan, larangan magang jadi PIC, kepatuhan `effectiveDate >= todayDate`, penolakan path kredensial di dalam repositori, pencegahan wipe saat `PRODUCTION_LOCKED=true`, dan pembersihan spasi/email).

**Syarat Selesai (*Definition of Done*) Siklus 7.3:**
- `seed-production-company.spec.ts` lulus 100%.
- Eksekusi `--dry-run` berjalan bersih dan mencetak laporan ringkas jumlah data, validasi struktur, serta daftar baris yang masih bertanda `[MENUNGGU]` (menolak eksekusi tulis bila masih ada baris `[MENUNGGU]` yang belum dilengkapi).
- `npm run build:backend` lulus `0` error.

---

### Siklus 7.4 — Paket Diagram Teknis (4 Diagram) & 2 Infografis Visual Sosialisasi (`R-12`)
**Tujuan:** Menghasilkan seluruh dokumen diagram teknis akurat sesuai kondisi akhir Fase 1–6 (39 tabel) serta 2 infografis visual siap bagikan untuk sosialisasi kantor.

**Berkas yang dibuat di `Dokumen-Final-Launch-WorkPulse/`:**
- `01-Diagram-Teknis/Dokumen-Diagram-Teknis-WorkPulse.md` & `.pdf` + berkas gambar `.png` beresolusi tinggi (DFD Level 0, DFD Level 1, Arsitektur Produksi 24 Jam, ERD 39 Tabel per 3 Domain + Peta Lintas Domain, dan Diagram Alur Persetujuan Sistem Poin 3 Mode).
- `02-Infografis-Sosialisasi/Infografis-Panduan-Harian-Karyawan-dan-Magang.png` & `.pdf`.
- `02-Infografis-Sosialisasi/Infografis-Panduan-Pengawasan-Atasan-HRGA-dan-PM.png` & `.pdf`.
- Skrip cetak pendukung (`scripts/render-docs-pdf.mjs` — memanfaatkan HTML A4 terdesain + Chrome/Edge Headless).

**Syarat Selesai (*Definition of Done*) Siklus 7.4:**
- Seluruh 39 model tabel dari `schema.prisma` tergambar lengkap di ERD tanpa ada yang terlewat atau usang.
- Seluruh gambar `.png` dan `.pdf` diperiksa visual (tajam, huruf terbaca jelas, tidak ada teks bertumpuk atau tabel terpotong).
- `0` berkas di `UAT/` dan `Panduan-Serah-Terima/` disentuh.

---

### Siklus 7.5 — Penyusunan 2 Versi Buku Panduan Manual Lengkap (`.md`, `.pdf`, & Daftar Ambil Gambar Final — `R-12`)
**Tujuan:** Menulis ulang 2 versi Buku Panduan Manual yang lengkap, sistematis, mudah dipahami, berbahasa sederhana tanpa kiasan, dan mencakup 100% fitur akhir Fase 1–6 beserta Bab Khusus alasan di balik 12 aturan utama sistem.

**Berkas yang dibuat di `Dokumen-Final-Launch-WorkPulse/03-Buku-Panduan-Manual/`:**
- `Buku-Panduan-WorkPulse-Karyawan-dan-Magang.md` & `.pdf` (draf lengkap + diagram alur visual + penanda slot gambar terstruktur).
- `Buku-Panduan-WorkPulse-Atasan-HRGA-dan-Pimpinan.md` & `.pdf` (draf lengkap termasuk **Bab 8: Latar Belakang & Alasan di Balik 12 Aturan Utama WorkPulse** + diagram alur visual + penanda slot gambar terstruktur).
- `Daftar-Pengambilan-Gambar-Buku-Panduan-Final.md` (daftar terurut tangkapan layar yang perlu diambil pasca-deploy identitas `CV CIPTA DUTA TEKNOLOGI`).

**Syarat Selesai (*Definition of Done*) Siklus 7.5:**
- Seluruh butir wajib di `Rencana-Master-7-Fase` (`R-12`) dan `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md` — termasuk aturan Sabtu–Minggu & lewat `21:00 WIB`, 2 cara melibatkan magang di Blocker, cara membaca 2 tanggal di `Riwayat Catatan Poin`, `Email Pribadi` & Telegram 1 klik, alur akurat `Cuti Saya` (*read-only*) + `Pencatatan Cuti Resmi` & `Manajemen Dispensasi` (`Libur Pengganti Jadwal Shift`) satu pintu HRGA, 4 syarat produksi + poin sosialisasi 3 Mode AI, dan 12 alasan kebijakan di Versi 2 — terverifikasi lengkap 100%.
- Cek bahasa otomatis memastikan `0` kata kiasan, `0` kata `"Transaksi"` untuk poin, `0` istilah `PT Dutamedia Mandiri Pratama`, dan `0` kebocoran kode enum mentah.
- Kedua `.pdf` terverifikasi tampil rapi (kop resmi, daftar isi, nomor halaman, tidak ada tabel terpotong).

---

### Siklus 7.6 — Pembaruan Data Final HRGA/Stakeholder, Simulasi Uji Nyata Pra-*Launch* (`L-05`), & Finalisasi Tangkapan Layar Buku Panduan
**Tujuan:** Memasukkan seluruh jawaban final HRGA & Stakeholder ke `company-production-data.ts`, menjalankan 1 putaran penuh Simulasi Uji Nyata 12 Skenario memakai struktur asli `CV CIPTA DUTA TEKNOLOGI`, serta melengkapi tangkapan layar akhir dan mencetak ulang 2 Buku Panduan `.pdf` final.

**Berkas yang dibuat/diperbarui:**
- `backend/prisma/data/company-production-data.ts` (seluruh 4 baris sisa `[MENUNGGU HRGA]` terisi 100% terkonfirmasi sesuai Bagian 8.C).
- `Dokumen-Final-Launch-WorkPulse/04-Uji-Pra-Launch-dan-Go-Live/Panduan-Simulasi-Uji-Nyata-Pra-Launch-CV-Cipta-Duta-Teknologi.md`
- `Dokumen-Final-Launch-WorkPulse/04-Uji-Pra-Launch-dan-Go-Live/Checklist-Cutover-dan-Go-Live-WorkPulse.md`
- `Dokumen-Final-Launch-WorkPulse/03-Buku-Panduan-Manual/gambar/*` + cetak ulang final `Buku-Panduan-WorkPulse-Karyawan-dan-Magang.pdf` & `Buku-Panduan-WorkPulse-Atasan-HRGA-dan-Pimpinan.pdf`.

**Syarat Selesai (*Definition of Done*) Siklus 7.6:**
- `seed-production-company.ts --dry-run` lulus **0 error dan 0 data `[MENUNGGU]`**.
- Seluruh 12 skenario Simulasi Uji Nyata Pra-*Launch* (`L-05`) lulus 100% tanpa cacat.
- Kedua Buku Panduan `.pdf` final telah memuat tangkapan layar terbaru beridentitas `CV CIPTA DUTA TEKNOLOGI` dan 7 divisi resmi.

---

### Siklus 7.7 — Gerbang Kualitas Akhir, Eksekusi *Cutover* Produksi *Go-Live*, & Penutupan Resmi Fase 7
**Tujuan:** Memastikan seluruh sistem 100% siap diluncurkan, membersihkan data contoh di produksi secara aman, memasukkan data asli `CV CIPTA DUTA TEKNOLOGI`, dan menutup resmi seluruh 7 Fase pada Rencana Master.

**Langkah verifikasi wajib:**
1. **Gerbang Kualitas Otomatis Penuh:**
   - `npm run test:backend` → **100% lulus (`0` gagal)**
   - `npm run build:backend` → **`0` error**
   - `npm run test:frontend` → **100% lulus (`0` gagal)**
   - `npm run build:frontend` → **`0` error**
2. **Audit `git status` & `git diff`:**
   - `0` berkas terlindungi tersentuh (`UAT/`, `Panduan-Serah-Terima/`, `.gitignore`, `UAT-Manual-Test-Cases.md`, `Panduan-Presentasi-Sistem-Poin-WorkPulse.md`, `PKL dan Skripsi/`).
   - `0` rahasia / kata sandi acak / berkas cadangan tautan aktivasi ikut masuk ke Git.
3. **Persetujuan Commit, Push, Deploy, & *Cutover* Produksi:**
   - Commit & push kode Fase 7 → periksa & perbarui variabel lingkungan Render (`COMPANY_DISPLAY_NAME=CV CIPTA DUTA TEKNOLOGI`, `ALLOW_VERCEL_PREVIEW_CORS=false`, `STORAGE_DRIVER=SUPABASE`, `APP_PUBLIC_URL`, `BACKEND_PUBLIC_URL`) → deploy ulang Render & Vercel → jalankan migrasi database di Supabase.
   - Jalankan *Checklist Cutover H-1 & Hari-H* (*backup* DB → `--dry-run` → `--confirm-wipe-dummy` → Simulasi Uji 12 Skenario → `--confirm-wipe-transactions-only` → uji login 3 akun inti + uji Email/Telegram resmi → kunci `pointsEffectiveStartDate` → pasang `PRODUCTION_LOCKED=true` → kirim undangan aktivasi *Go-Live* & bagikan Infografis + 2 Buku Panduan `.pdf`).
4. **Penutupan Resmi:** setelah disetujui Harry, perbarui status **Fase 7** menjadi **`SELESAI & TERUJI — SIAP GO-LIVE`** pada `Dokumen-Rencana-Final-Launch/Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md`.
