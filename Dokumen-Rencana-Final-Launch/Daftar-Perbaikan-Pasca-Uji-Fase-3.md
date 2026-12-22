# Daftar Perbaikan & Penyempurnaan Pasca-Pengujian Fase 3

**Tanggal Pencatatan:** Selasa, 22 Desember 2026  
**Status:** Selesai Dikerjakan & Teruji (7/7 Perbaikan — Commit Lokal, Belum Push)  
**Tujuan Dokumen:** Mengumpulkan seluruh hasil diskusi di percakapan utama maupun percakapan sampingan (*side questions*) agar tidak ada satu pun perbaikan, syarat, maupun detail tampilan yang terlewat saat tahap pengerjaan berikutnya.

---

## Ringkasan 7 Butir Perbaikan

| No | Sumber Diskusi | Judul Perbaikan | Area Layar & Mesin Belakang |
|---|---|---|---|
| **1** | Percakapan Utama | Penjelasan pemisah tegas antara `Penugasan Baru dari Atasan` dan `Pengalihan Prioritas Kerja` | `AdditionalWorkView.vue` |
| **2** | Percakapan Utama | Perlindungan otomatis bagi Komitmen Pagi yang belum tuntas karena tergeser `Penugasan Baru dari Atasan` atau `Perbaikan Error / Bug Kritis` yang berbukti | `point-ledger-engine.service.ts`, `point-reviews.service.ts`, `PointReviewsView.vue` |
| **3** | Percakapan Utama | `Prioritas Tinggi` ke-3+ di `Additional Work` tidak dikunci mati (sesuai cara kerja cepat startup), melainkan masuk tanda sorotan dengan tombol 1 klik `Turunkan ke Normal` di `Pemeriksaan Poin Tim` | `AdditionalWorkView.vue`, `daily.service.ts`, `point-reviews.service.ts`, `PointReviewsView.vue` |
| **4** | Side Question 1 (`effe30e9`) | Fitur `Alihkan PIC` pada tiket Blocker aktif (wajib isi alasan; langsung berlaku ke bawahan sendiri; wajib persetujuan jika ke bukan bawahan; dilarang ke pelapor sendiri) | `blocker.service.ts`, `blocker.controller.ts`, `BlockerQueueView.vue`, `point-ledger-engine.service.ts` |
| **5** | Side Question 2 (`effe30e9`) | Menghapus kolom input `Tautan Referensi (Opsional)` yang tumpang tindih dengan tautan pada `Bukti Kondisi Sebelum` (sambil tetap menjaga data lama tetap tampil) | `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `MorningCorrectionRequestView.vue` |
| **6** | Temuan UI Langsung (#3) | Memperbaiki warna *hover* kartu `Prioritas Tinggi` yang masih hijau agar selaras dengan warna oranye saat kartu aktif/dipilih | `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `OvertimeReportView.vue` |
| **7** | Side Question 4 (`c02dbd90`) | Menambahkan pilihan `Penugasan Baru dari Atasan` (beserta pilihan nama atasan pemberi tugas) pada mode `Tugas Lembur Baru / Darurat` di `Laporan Lembur` | `OvertimeReportView.vue`, `overtime-report.service.ts`, `PointReviewsView.vue` |

---

## Rincian Lengkap Masalah, Alasan, & Solusi per Butir

### 1. Pemisah Tegas `Penugasan Baru dari Atasan` vs `Pengalihan Prioritas Kerja` di `Additional Work`

- **Masalah Saat Ini:**
  - Di halaman `Additional Work` (`frontend/src/views/daily/AdditionalWorkView.vue`), saat atasan/PM/Lead meminta karyawan menunda pekerjaan pagi dan mengerjakan tugas mendadak di siang hari, karyawan rawan memilih `Pengalihan Prioritas Kerja` karena bunyi katanya mirip.
  - Padahal pilihan yang memiliki kolom wajib nama atasan (`Ditugaskan Oleh *`), bebas batas 5 tugas mandiri, dan bebas kuota `2 Prioritas Tinggi` mandiri adalah `Penugasan Baru dari Atasan`.
  - Jika kedua pilihan sama-sama dibuat meminta nama atasan, perbedaannya menjadi terlalu tipis dan membuat karyawan bingung memilih.
- **Alasan Keputusan:**
  - Menjaga fungsi masing-masing pilihan tetap tegas dan tidak tumpang tindih: semua perintah atau pengalihan dari atasan/PM/Lead masuk lewat `Penugasan Baru dari Atasan`, sedangkan penyesuaian urutan kerja atas keputusan karyawan sendiri di lapangan masuk lewat `Pengalihan Prioritas Kerja`.
- **Solusi Konkret yang Akan Dikerjakan:**
  - Tambahkan kalimat petunjuk singkat tepat di bawah dropdown `Alasan Pekerjaan Tambahan *`:
    > *"Jika pekerjaan atau pengalihan prioritas berasal dari arahan atasan/PM/Lead, pilih **Penugasan Baru dari Atasan** agar tercatat nama pemberi arahan dan tidak memotong kuota mandiri."*

---

### 2. Perlindungan Otomatis bagi Komitmen Pagi yang Tergeser Tugas Tambahan Darurat / Arahan Atasan

- **Masalah Saat Ini:**
  - Di `backend/src/points/services/point-ledger-engine.service.ts`, pembebasan potongan keterlambatan `-5 poin` (`PENALTY_CARRYOVER`) dan kelonggaran batas hari `Bonus Prioritas Tinggi` baru berlaku apabila komitmen pagi tertahan **tiket Blocker aktif**.
  - Poin dasar komitmen pagi memang tidak hangus (tetap cair saat diselesaikan esok hari, atau cair cicilan jika `Sebagian`), tetapi ada **2 kerugian tidak adil** jika karyawan disuruh atasan mengerjakan tugas mendadak atau menangani bug kritis:
    1. Jika komitmen pagi yang tergeser itu kebetulan sudah berada di batas hari berlanjut (misalnya `Prioritas Tinggi` Hari ke-1 atau `Normal` Hari ke-2), karyawan tetap terkena potongan `-5 poin`.
    2. Jika komitmen pagi berukuran `Low` / `Medium` berstatus `Prioritas Tinggi` terpaksa mundur ke besok karena disela perintah atasan / bug kritis, `Bonus Prioritas Tinggi` (`+5`) hangus.
- **Syarat Ketat Anti-Penyalahgunaan (Tidak Semua Tugas Tambahan Boleh Jadi Alasan):**
  1. **Hanya 2 alasan Pekerjaan Tambahan yang sah membebaskan komitmen pagi:**
     - `Penugasan Baru dari Atasan` (`NEWLY_ASSIGNED` — tercatat siapa atasan pemberi tugas), atau
     - `Perbaikan Error / Bug Kritis` (`OPERATIONAL_INCIDENT` — insiden darurat).
     *(Alasan buatan sendiri seperti `Tugas Terlewat Dicatat Pagi`, `Komitmen Pagi Terlewat`, `Pengalihan Prioritas Kerja` mandiri, dan `Lainnya` **tidak pernah** membebaskan komitmen pagi dari aturan keterlambatan.)*
  2. **Harus benar-benar dikerjakan dan memiliki bukti:** pada `EOD Outcome` hari yang sama, hasil pekerjaan tambahan penyela tersebut wajib berstatus **`Selesai`** atau **`Sebagian`** dengan **bukti kondisi sesudah** *(tidak berlaku bila pekerjaan tambahannya sendiri `Belum Selesai` atau `Dibatalkan`)*.
- **Solusi Konkret yang Akan Dikerjakan:**
  - Apabila syarat di atas terpenuhi pada hari kerja yang sama, maka untuk komitmen pagi yang berstatus `Sebagian` atau `Belum Selesai` pada hari tersebut:
    1. **Otomatis bebas dari potongan `-5 poin` (`PENALTY_CARRYOVER`)** pada hari terjadinya pergeseran tersebut.
    2. **Mendapat kelonggaran +1 hari kerja untuk `Bonus Prioritas Tinggi`** apabila diselesaikan pada hari kerja berikutnya.
    3. Poin dasar komitmen pagi tetap hanya cair ketika komitmen itu benar-benar dikerjakan/diselesaikan (tidak ada poin ganda).
    4. Pada kartu harian di `Pemeriksaan Poin Tim`, tampilkan keterangan ringkas agar atasan langsung melihat bahwa komitmen pagi bergeser karena adanya penugasan atasan / perbaikan bug kritis hari itu.

---

### 3. Mekanisme Startup untuk `Prioritas Tinggi` ke-3+ di `Additional Work` (Tanpa Kunci Mati, Masuk Sorotan Pemeriksaan 1 Klik)

- **Masalah Saat Ini:**
  - Di lingkungan kerja startup yang serba cepat, karyawan sering harus langsung menangani permintaan mendadak klien atau perubahan kebutuhan proyek di tengah hari (`Lainnya` atau `Pengalihan Prioritas Kerja`) tanpa birokrasi meminta izin atasan terlebih dahulu.
  - Saat ini, jika kuota `2/2` `Prioritas Tinggi` mandiri sudah habis di pagi hari, kartu `Prioritas Tinggi` pada `Additional Work` dikunci mati (`disabled`). Di sisi lain, mengandalkan atasan untuk membuka `Rekap Poin Tim` dan mengisi form `+ Penyesuaian Poin Manual` demi menambah `+5` atau `+10` poin tidak realistis di lapangan.
- **Alasan Keputusan:**
  - Menghilangkan hambatan birokrasi sebelum bekerja dan tidak menggantungkan hak karyawan pada kerajinan atasan menambah poin manual, namun tetap memberi kendali cepat 1 klik kepada atasan agar tidak disalahgunakan untuk menandai semua tugas harian sebagai `Prioritas Tinggi`.
- **Solusi Konkret yang Akan Dikerjakan:**
  1. **Di `Morning Commitment`:** batas maksimal `2 Prioritas Tinggi` mandiri **tetap dikunci** (kecuali terkait tiket Blocker `CRITICAL`) supaya rencana pagi dari maksimal 3 komitmen tetap memiliki prioritas yang jelas.
  2. **Di `Additional Work`:**
     - Untuk `Tugas Terlewat Dicatat Pagi` dan `Komitmen Pagi Terlewat`: **tetap terkunci di `Normal`**.
     - Untuk `Pengalihan Prioritas Kerja` dan `Lainnya`: meskipun kuota `2/2` sudah penuh, kartu **`Prioritas Tinggi` tetap bisa dipilih** (tidak `disabled`).
     - Saat karyawan memilih `Prioritas Tinggi` yang melebihi kuota `2/2`, tampil pemberitahuan bahwa pilihan tersebut akan diberi tanda sorotan untuk diperiksa atasan, dan karyawan wajib mengisi keterangan singkat alasan mendesak *(pada `Lainnya` memakai kolom `Keterangan Alasan Lainnya *`; pada `Pengalihan Prioritas Kerja` muncul kolom singkat alasan mendesak)*.
  3. **Di `Pemeriksaan Poin Tim` (`/points/reviews`):**
     - Tugas `Prioritas Tinggi` ke-3+ mandiri tersebut otomatis diberi **spanduk sorotan kuning**: **`Melebihi kuota 2 Prioritas Tinggi mandiri — cek kewajaran alasan mendesak`**.
     - Bonus `Prioritas Tinggi` (`+5` atau `+10` jika tuntas tepat waktu) **sudah ikut terhitung secara bawaan**, sehingga jika memang wajar, atasan cukup menyetujui seperti biasa tanpa mengetik form tambahan.
     - Tersedia tombol **1 klik `Turunkan ke Normal`** pada item tersebut apabila atasan menilai tugas itu tidak mendesak (mengubah tingkat prioritas menjadi `Normal` dan bonus prioritas menjadi `0`, sementara poin dasar hasil kerja tetap cair utuh).

---

### 4. Fitur `Alihkan PIC` pada Tiket Blocker Aktif (Dari Side Question `effe30e9` — Kutipan 1A & 1B)

- **Masalah & Fakta Kode Saat Ini:**
  1. Di kode saat ini (`backend/src/daily/services/blocker.service.ts`), sistem selalu mencegah pelapor menjadi PIC tiketnya sendiri, dan pelapor dilarang melakukan tindakan PIC (`Terima & Tangani` / `Selesaikan`) atas tiket buatannya sendiri. Karena itu, tiket laporan sendiri memang tidak pernah muncul di kolom atas `Blocker yang Dikerjakan (Opsional)`.
  2. Saat ini **belum ada fitur untuk mengubah atau mengalihkan PIC tiket Blocker** di `Antrean Blocker` setelah tiket terbit (PIC hanya berubah otomatis bila pelapor mengubah kategori ketika status tiket masih `OPEN`). Padahal dalam kerja nyata, seorang Head/Lead sering perlu mendelegasikan tiket ke anggota timnya, atau seorang PIC perlu mengalihkan tiket yang ternyata menjadi ranah tim/spesialis lain.
- **Alasan Keputusan:**
  - Memberikan alur resmi pengalihan tanggung jawab tiket Blocker yang jelas, tercatat, tidak bisa dipakai melempar tanggung jawab sepihak menjelang batas waktu habis, dan tetap selaras dengan aturan kewenangan organisasi.
- **Solusi Konkret yang Akan Dikerjakan:**
  1. **Tombol `Alihkan PIC` di `Antrean Blocker` (`/blockers`):** tersedia bagi PIC tiket saat ini atau atasan dalam garis wewenang PIC tersebut selama tiket masih aktif (`OPEN`, `ACKNOWLEDGED`, `IN_PROGRESS`, `PAUSED`).
  2. **Wajib mengisi alasan pengalihan** (minimal 10 karakter) yang disimpan ke riwayat tiket Blocker.
  3. **Dua jalur berdasarkan hubungan jabatan:**
     - **Jalur A — Dialihkan ke bawahan sendiri yang aktif:** langsung berlaku seketika tanpa menunggu persetujuan. `assignedOwnerId` langsung berpindah ke bawahan tersebut, notifikasi dikirim ke PIC baru dan Pelapor, serta tiket otomatis tampil sebagai `[PIC Anda · ...]` pada dropdown `Blocker yang Dikerjakan` milik PIC baru.
     - **Jalur B — Dialihkan ke orang yang bukan bawahannya** *(rekan sejajar, staf/PIC divisi lain, atau atasan)*: masuk status **`Menunggu Persetujuan Pengalihan PIC`**.
       - **Selama belum disetujui, PIC lama tetap bertanggung jawab penuh** atas tiket dan perhitungan batas waktu penanganannya.
       - Calon PIC baru (atau Head divisi tujuan) menerima notifikasi dan melihat tombol **`Terima Pengalihan`** atau **`Tolak Pengalihan`** (wajib isi alasan penolakan). Jika diterima, PIC resmi berpindah; jika ditolak, tiket tetap pada PIC lama.
  4. **Aturan pengaman wajib:**
     - Dilarang mengalihkan PIC ke **Pelapor tiket sendiri**, **karyawan magang (`INTERN`)**, pengguna nonaktif, atau pengguna yang sedang **Cuti Resmi** pada hari itu.
     - Sesuai aturan Sistem Poin: poin penyelesaian diberikan kepada PIC yang benar-benar menuntaskan tiket, sedangkan jika batas waktu penanganan sudah terlewati sebelum pengalihan disetujui, potongan keterlambatan (`-5/-10/-15/-25`) tetap tercatat pada PIC saat batas waktu terlewati (tidak dibebankan ke PIC baru).

---

### 5. Menghapus Tumpang Tindih Kolom `Tautan Referensi (Opsional)` dengan `Bukti Kondisi Sebelum` (Dari Side Question `effe30e9` — Kutipan 2)

- **Masalah Saat Ini:**
  - Di `Morning Commitment` (`MorningCommitmentView.vue`) dan `Additional Work` (`AdditionalWorkView.vue`), terdapat kolom `Tautan Referensi (Opsional)` di baris atas, lalu tepat di bawahnya terdapat kotak `Bukti Kondisi Sebelum` (`EvidenceUploader`) yang juga memiliki kolom tempel tautan (`Atau tempel link (https://...) lalu klik Tautkan`).
  - Di mesin belakang (`work-evidence.service.ts`), isi `Tautan Referensi (Opsional)` sebenarnya otomatis digabungkan menjadi item `Bukti Kondisi Sebelum`. Adanya 2 kolom input link yang berdekatan untuk fungsi yang sama membingungkan pengguna.
- **Alasan Keputusan:**
  - Menyederhanakan formulir agar pengguna cukup memasukkan semua bukti awal (baik gambar, dokumen, maupun satu/beberapa link `https://...`) di **1 tempat saja**, tanpa merusak data lama.
- **Solusi Konkret yang Akan Dikerjakan:**
  1. Hapus input `Tautan Referensi (Opsional)` dari formulir pengisian di `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, dan formulir koreksi terkait (`MorningCorrectionRequestView.vue` bila menampilkan input serupa).
  2. Ubah baris konteks atas pada `Morning Commitment` dan `Additional Work` dari 3 kolom menjadi **2 kolom sejajar yang rapi**: **`Proyek Terkait (Opsional)`** dan **`Blocker yang Dikerjakan (Opsional)`**.
  3. Pertahankan kolom `referenceLink` di basis data beserta pembacaan otomatis di `work-evidence.service.ts` (`enrichWorkItemWithEvidences`) agar seluruh data riwayat lama dan data awal (`seed.ts`) tetap tampil utuh di daftar Bukti Kondisi Sebelum.

---

### 6. Memperbaiki Warna *Hover* Kartu `Prioritas Tinggi` agar Selaras dengan Warna Oranye Saat Aktif (Temuan UI #3)

- **Masalah Saat Ini:**
  - Di `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, dan `OvertimeReportView.vue`, kartu `Prioritas Tinggi` (`.priority-option-card.high`) saat aktif/dipilih berwarna **oranye** (latar `#fff7ed`, garis tepi `#ea580c`, teks judul `#c2410c`).
  - Namun saat kursor diarahkan (*hover*) sebelum diklik, ketiganya masih memakai aturan umum `.priority-option-card:hover:not(.selected):not(.disabled)` yang mengambil `--color-surface-subtle` (`#EFF5F2`, hijau muda) dan `--color-border-strong` (`#A9C7BC`, hijau). Akibatnya saat di-*hover* warnanya hijau, tetapi begitu diklik berubah menjadi oranye.
- **Alasan Keputusan:**
  - Menjaga konsistensi isyarat warna di antarmuka: kartu `Normal` bernuansa hijau saat di-*hover* maupun dipilih, sedangkan kartu `Prioritas Tinggi` bernuansa oranye sejak di-*hover* hingga dipilih.
- **Solusi Konkret yang Akan Dikerjakan:**
  - Tambahkan aturan CSS `.priority-option-card.high:hover:not(.selected):not(.disabled)` pada ketiga berkas (`MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `OvertimeReportView.vue`) menggunakan warna oranye lembut yang selaras (latar `#fffaf5` / `#fff7ed`, garis tepi `#fb923c` / `#fdba74`, dan teks judul `#c2410c`).

---

### 7. Menambahkan Opsi `Penugasan Baru dari Atasan` pada `Tugas Lembur Baru / Darurat` di `Laporan Lembur` (Dari Side Question `c02dbd90` — Nomor 4)

- **Masalah Saat Ini:**
  - Di halaman `Laporan Lembur` (`/daily/overtime` — `OvertimeReportView.vue` & `overtime-report.service.ts`), ketika pengguna memilih mode **`Tugas Lembur Baru / Darurat`** (`NEW_OVERTIME_TASK`), saat ini baru tersedia kotak centang **`Perbaikan Error / Bug Kritis`** dan dropdown **`Blocker yang Dikerjakan (Opsional)`**.
  - Belum tersedia pilihan **`Penugasan Baru dari Atasan`** beserta pemilihan nama atasan pemberi tugas seperti yang ada di `Additional Work`.
  - Akibatnya, apabila setelah jam kerja normal (sesudah EOD dikirim) atasan memberikan tugas lembur baru yang mendesak (tetapi bukan error/bug kritis dan bukan tiket Blocker `CRITICAL`) sementara kuota `2/2` `Prioritas Tinggi` mandiri karyawan pada tanggal tersebut sudah penuh, karyawan tidak dapat mencatat siapa atasan pemberi tugas dan tidak dapat memilih `Prioritas Tinggi` yang bebas dari pemotongan kuota mandiri.
- **Alasan Keputusan:**
  - Menyamakan kelengkapan aturan kewenangan dan pengecualian kuota `Prioritas Tinggi` antara `Additional Work` (di dalam jam pelaporan harian) dan `Tugas Lembur Baru / Darurat` (di luar jam kerja normal setelah EOD).
- **Solusi Konkret yang Akan Dikerjakan:**
  1. Pada mode **`Tugas Lembur Baru / Darurat`** di `OvertimeReportView.vue`, tambahkan pilihan **`Penugasan Baru dari Atasan`** beserta dropdown wajib **`Ditugaskan Oleh (Atasan Langsung / Lead / PM) *`** (menyaring diri sendiri dan karyawan magang, sama seperti di `Additional Work`).
  2. Simpan informasi atasan penugas pada laporan lembur baru tersebut, tampilkan pada daftar riwayat `Laporan Lembur` serta pada kartu **`Pemeriksaan Poin Tim`** (`/points/reviews`), dan kirim notifikasi penugasan kepada atasan terkait.
  3. Kecualikan `Tugas Lembur Baru` yang beralasan `Penugasan Baru dari Atasan` (dengan nama atasan valid) dari perhitungan kuota maksimal `2 Prioritas Tinggi` mandiri per hari — sejajar dengan pengecualian `Perbaikan Error / Bug Kritis` dan Blocker `CRITICAL`.
