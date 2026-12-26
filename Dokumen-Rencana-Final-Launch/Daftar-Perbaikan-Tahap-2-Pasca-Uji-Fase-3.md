# Daftar Perbaikan Tahap 2 Pasca-Pengujian Fase 3 (Akses Kolaborasi Blocker, Saringan Kategori Sensitif, Undangan Bantuan Rekan, Kejelasan Kelanjutan, Batas Susulan, Multi-Laporan Lembur, Perombakan Penyesuaian Poin Terikat Objek, & Pembersihan Istilah Layar)

**Tanggal Pencatatan:** Rabu, 23 Desember 2026 *(Diperbarui: Sabtu, 26 Desember 2026)*  
**Status:** Tercatat Lengkap (`15 Butir`: `2.1` s.d. `2.15`) — Pengujian sebelumnya resmi dihentikan dan dianggap selesai sampai Uji 5; siap dikerjakan begitu Harry memberi instruksi mulai Perbaikan Tahap 2  
**Dokumen Pendahulu (Titik Awal Wajib):** [Daftar-Perbaikan-Pasca-Uji-Fase-3.md](file:///d:/PKL%20Duta%20Media/Dutamedia-WorkPulse/Dokumen-Rencana-Final-Launch/Daftar-Perbaikan-Pasca-Uji-Fase-3.md) (**Perbaikan Tahap 1 — 7 Butir**, sudah tersimpan di commit lokal `f4af412`, **belum di-push**).

---

## 1. Konteks Titik Awal & Aturan Penggabungan (`Tahap 1` + `Tahap 2`)

Dokumen ini disusun agar saat pengerjaan dimulai nanti tidak terjadi salah paham, tumpang tindih, konflik kode, maupun pengulangan logika dengan **Perbaikan Tahap 1**:

1. **Kondisi Cabang Git Saat Ini:**
   - Versi yang sedang aktif di server pengujian (Vercel & Render) adalah commit **`6fd4ffe`** (`origin/main`).
   - Di repositori lokal, sudah ada commit **`f4af412`** (`main`, `ahead 1` dari `origin/main`) yang berisi **Perbaikan Tahap 1 (Butir `#1` s.d. `#7`)** dan **sengaja belum di-push**.
2. **Titik Awal Pengerjaan Tahap 2:**
   - Seluruh pengerjaan **Perbaikan Tahap 2 (`2.1` s.d. `2.15`)** di dokumen ini **WAJIB dimulai langsung di atas commit lokal `f4af412`** (bukan dari `6fd4ffe`), sehingga seluruh hasil Tahap 1 (khususnya **Butir `#4` Fitur `Alihkan PIC`** pada `blocker.service.ts`, `BlockerQueueView.vue`, `navigation.ts`, `category-owner.util.ts`, dan `point-ledger-engine.service.ts`) langsung dilanjutkan dan diselaraskan.
3. **Strategi Commit, Push, Deploy, & Panduan Uji Ulang Menyeluruh:**
   - Rangkaian pengujian lama resmi dihentikan di Uji 5.
   - Begitu Harry memberi instruksi mulai, seluruh **Perbaikan Tahap 2 (`2.1` s.d. `2.15`)** dikerjakan secara berurutan, diverifikasi penuh (`test:backend`, `build:backend`, `test:frontend`, `build:frontend`), di-commit lokal, lalu **di-push bersamaan dengan commit `f4af412` (Tahap 1 + Tahap 2 menyatu)** ke `origin/main`.
   - Setelah di-deploy ulang oleh Harry, barulah disusun ulang **1 Panduan Uji Menyeluruh** yang 100% sesuai dengan seluruh fitur akhir Tahap 1 + Tahap 2.
4. **Batasan Teknis Tetap Sama:**
   - **Tanpa perubahan `schema.prisma` dan tanpa migrasi SQL baru** (memanfaatkan tabel `notifications`, baris penanda siklus hidup pada `support_contributions`, kolom `sourceEntityType` / `sourceEntityId` / `chainRootId` / `projectCode` / `reversedEntryId` pada `point_ledger_entries`, serta `audit_logs` yang sudah ada).
   - **Tanpa menyentuh berkas terlindungi** (`.gitignore`, `Dokumen-Sistem-Poin/Panduan-Presentasi-Sistem-Poin-WorkPulse.md`, `Panduan-Serah-Terima/*`, `UAT-Manual-Test-Cases.md`, `UAT/*`, `PKL dan Skripsi/*`).

---

## 2. Aturan & Panduan Wajib Pengerjaan Perbaikan Tahap 2

Seluruh ketentuan di Bagian 2 ini **wajib dipatuhi penuh tanpa pengecualian** di setiap langkah pengerjaan Perbaikan Tahap 2. Bagian ini mengadopsi seluruh aturan resmi dari [Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md](file:///d:/PKL%20Duta%20Media/Dutamedia-WorkPulse/Dokumen-Rencana-Final-Launch/Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md#L168-L227) dan menyesuaikannya secara khusus terhadap kondisi titik awal commit lokal **`f4af412`** (**Perbaikan Tahap 1**).

### A. Adopsi Aturan Bahasa, Standar Kualitas, & Enam Aturan Inti Sistem
1. **Bahasa Kantor yang Jelas, Harfiah, & Empatis:**
   - Seluruh teks layar, label tombol, pesan validasi/error, isi notifikasi, maupun diskusi wajib memakai Bahasa Indonesia kerja kantor sehari-hari yang simpel, langsung, harfiah, dan konkret.
   - **Dilarang keras** memakai kata kiasan/analogi, istilah asing/teknis di luar konteks (khususnya **dilarang memakai kata `"Transaksi"`** di seluruh sistem poin), atau membocorkan kode mentah ke layar (`PARTIALLY_COMPLETED`, `BUSINESS_HOURS`, `PENDING_MANAGER_REVIEW`, `null`, `undefined`, `NaN`), kecuali 4 label ukuran bobot resmi: **`Low`**, **`Medium`**, **`High`**, **`Very High`**.
2. **Enam Aturan Inti Sistem yang Wajib Tetap Utuh (Nol Regresi):**
   - **Eskalasi Cuti Vertikal (`DEC-014`):** saat pemeriksa/PIC tercatat Cuti Resmi aktif, wewenang beralih ke `Reviewer Sementara` aktif atau naik vertikal (`N+1 → Head → Direktur`), tidak pernah turun ke rekan/bawahan tanpa mandat.
   - **Penanggung Jawab Kategori (`DEC-017`):** pengarahan 16 kategori Blocker ke spesialis melalui `blocker_category_owners` dan `isCategoryOwner` tetap terjaga.
   - **Isolasi Hak Akses Divisi & Kebersihan Halaman Organisasi (`RBAC` & `DEC-019`):** `HEAD` hanya melihat/memutuskan data divisinya sendiri; `CEO_MANAGEMENT`, `SYSTEM_ADMIN`, & `Dispensasi Permanen` bebas kewajiban laporan harian & `Belum Submit`; halaman `/admin/organization` tetap 100% bersih dari urusan poin.
   - **Zona Waktu Tunggal `Asia/Jakarta` (`WIB` / `UTC+07:00`):** dipakai konsisten untuk tanggal kerja (`workDate`), batas jam (`09:30 WIB`, `18:00 WIB`, `21:00 WIB`), perhitungan hari kerja aktif, dan tutup buku bulanan.
   - **Pemisahan Catatan Siklus Hidup Sistem vs Bantuan Rekan:** seluruh baris penanda siklus hidup pada `support_contributions` (`[PIC_TRANSFER...]`, `[HELP_INVITED...]`, `[TICKET_PAUSED]`, `[TICKET_RESUMED]`, `[SLA_MODE_CHANGED]`, `[SOLUSI PIC]`, `[RISIKO DITERIMA...]`, `[DITUTUP PELAPOR]`, `[DIBUKA KEMBALI...]`) **tidak boleh pernah** dihitung sebagai `Beri Bantuan` rekan maupun pasangan kolusi `≥4x/bulan`.
   - **Tanpa Perubahan Skema DB & Tanpa Menyentuh Berkas Terlindungi:**
     - **0 perubahan** pada `backend/prisma/schema.prisma` dan **0 migrasi SQL baru** (tetap mematuhi trigger `trg_no_backdating`).
     - **Dilarang menyentuh, mengubah, me-*revert*, atau men-*stage*** berkas terlindungi/kotor di luar lingkup Tahap 2: `.gitignore`, `Dokumen-Sistem-Poin/Panduan-Presentasi-Sistem-Poin-WorkPulse.md`, `Panduan-Serah-Terima/*`, `UAT-Manual-Test-Cases.md`, `UAT/*`, `PKL dan Skripsi/*`. Setiap `git add` wajib menyebut path berkas secara spesifik.

---

### B. Matriks Audit Irisan & Penyesuaian Eksplisit terhadap Hasil Perbaikan Tahap 1 (`HEAD = f4af412`)

Commit lokal **`f4af412`** telah mengubah **34 berkas** untuk **7 Butir Perbaikan Tahap 1** ([Daftar-Perbaikan-Pasca-Uji-Fase-3.md](file:///d:/PKL%20Duta%20Media/Dutamedia-WorkPulse/Dokumen-Rencana-Final-Launch/Daftar-Perbaikan-Pasca-Uji-Fase-3.md)). Beberapa butir di Tahap 2 menyentuh berkas yang sama — ada yang harus **mempertahankan utuh** hasil Tahap 1, dan ada yang secara sadar **menyempurnakan/menggantikan** bagian tertentu dari Tahap 1. Tabel ini menjadi acuan wajib sebelum mengedit berkas terkait:

| Kelompok Berkas di `f4af412` | Hasil Tahap 1 (`#1`–`#7`) yang Sudah Ada di `HEAD` | Yang **WAJIB Dipertahankan Utuh** Saat Mengerjakan Tahap 2 | Bagian Tahap 1 yang **Disesuaikan / Disempurnakan** oleh Tahap 2 *(Bersihkan Tuntas Tanpa Sisa Logika Ganda)* |
|---|---|---|---|
| **1. `blocker.service.ts`, `blocker.controller.ts`, `raise-blocker.dto.ts`** | **Tahap 1 `#4`:** Fitur `Alihkan PIC` (langsung ke bawahan; `Menunggu Persetujuan` ke non-bawahan lewat `[PIC_TRANSFER_REQUEST:...]`, `[PIC_TRANSFER_ACCEPTED:...]`, `[PIC_TRANSFER_REJECTED:...]`). | Seluruh alur `Alihkan PIC`, larangan ke pelapor/magang/cuti, atribusi potongan keterlambatan pada PIC saat batas waktu terlewati, serta **hak lihat calon PIC tujuan (`pendingPicTransfer`) termasuk pada 4 kategori Sensitif**. | • **Butir `2.4`:** memperbaiki baris `respondToPicTransfer` (`ACCEPT`) dari `f4af412` agar `reporterDecision` tetap `PENDING` (menghapus `RESOLVE_AND_CLOSE` yang berisiko menggugurkan poin PIC baru).<br>• **Butir `2.1` & `2.3`:** mengganti `filterBlockersByViewerScope` menjadi saringan 2 mode (`COLLABORATION_QUEUE` vs `STRICT_MANAGEMENT_AGING`); bila rekan terundang `[HELP_INVITED:...]` diangkat menjadi PIC lewat `Alihkan PIC`, status `isViewerInvitedHelper` otomatis menjadi `false`. |
| **2. `navigation.ts`, `category-owner.util.ts`, `auth.service.ts`, `auth.guard.ts`, `stores/auth.ts`** | **Tahap 1 `#4`:** Penanda sesi `hasAssignedBlockers` serta `allowAssignedBlockerPic: true` pada `/blockers` dan `/blockers/aging`. | Perhitungan `hasAssignedBlockers` di sesi login pengguna dan `allowAssignedBlockerPic: true` pada **`/blockers/aging` (`Penuaan & Eskalasi`)** tetap dipertahankan penuh. | • **Butir `2.2`:** menghapus `allowAssignedBlockerPic` dari item **`/blockers` (`Antrean Blocker`)** karena `/blockers` kini dibuka bagi seluruh peran aktif (`EMPLOYEE` murni melihatnya di grup `Workspace`, peran manajerial/delegasi di grup `Management` — **0 duplikasi**). Sebaliknya, menyelaraskan `allowAssignedBlockerPic: true` ke `meta` rute `/blockers/aging` di `router/index.ts`. |
| **3. `BlockerQueueView.vue` & `blockerStatus.ts`** | **Tahap 1 `#4`:** Tombol & modal `Alihkan PIC`, kotak `Terima/Tolak Pengalihan`, dan pemformat riwayat `PIC_TRANSFER_*`. | Tombol `Alihkan PIC` untuk PIC aktif / atasan dalam garis wewenang PIC, kotak `Terima/Tolak Pengalihan` khusus calon PIC tujuan, dan tampilan riwayat `PIC_TRANSFER_*`. | • **Butir `2.2`, `2.3`, `2.4`, `2.10`:** mengunci ketat agar `EMPLOYEE` non-PIC yang masuk ke `/blockers` **tidak pernah** melihat tombol `Alihkan PIC` maupun tombol kewenangan PIC lainnya (hanya `Beri Bantuan` & `Salin Tautan Tiket`); menambahkan tipe riwayat `HELP_INVITED` berdampingan dengan `PIC_TRANSFER_*`; memperbaiki `parseBlockerTextParts` tanpa merusak pemformat riwayat Tahap 1. |
| **4. `OvertimeReportView.vue`, `overtime-report.service.ts`, `overtime-report.dto.ts`** | **Tahap 1 `#6` & `#7`:** Warna *hover* oranye pada kartu `Prioritas Tinggi` serta pilihan `Penugasan Baru dari Atasan` (`assignedByUserId`, wajib `Ditugaskan Oleh *`, bebas kuota mandiri `2/2`, notifikasi ke atasan penugas) pada `Tugas Lembur Baru / Darurat`. | CSS *hover* oranye `.priority-option-card.high`, pilihan `Penugasan Baru dari Atasan` + dropdown `Ditugaskan Oleh *`, pengecualian kuota `2/2` mandiri, notifikasi penugas, dan tampilan nama penugas pada kartu laporan lembur terkirim. | • **Butir `2.1`, `2.4`, `2.5`, `2.6`, `2.7`:** saringan Blocker Sensitif, pembedaan teks pengingat PIC vs Penolong, penolakan tugas `DO_NOT_CONTINUE`, batas susulan kemarin `09:30 WIB` + anti-dobel lintas hari + pembaca query `?workDate=`, pembatasan `+5` lembur maks. 1x/hari (`NOT_REQUIRED` pada laporan ke-2+ & promosi otomatis saat laporan ke-1 dihapus), serta tata letak baru `OvertimeReportView.vue` (`Laporan Lembur Terkirim` di atas + form terlipat `+ Tambah Laporan Lembur Lain` yang tetap memuat utuh fitur `Penugasan Baru dari Atasan` Tahap 1 `#7`). |
| **5. `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `MorningCorrectionRequestView.vue`, `daily.service.ts`** | **Tahap 1 `#1`, `#3`, `#5`, `#6`:** Petunjuk pemisah alasan `Additional Work`, pembukaan kunci `Prioritas Tinggi` ke-3+ mandiri + alasan mendesak, penghapusan input `Tautan Referensi` (baris konteks atas 2 kolom), & *hover* oranye. | **100% dipertahankan utuh**: petunjuk pemisah alasan, alur `Prioritas Tinggi` ke-3+ tanpa `disabled` + kolom alasan mendesak, baris konteks 2 kolom tanpa input `Tautan Referensi`, pembacaan data lama `referenceLink`, dan *hover* oranye. | • **Butir `2.1`, `2.6`, `2.8`:** saringan Blocker Sensitif pada kandidat Blocker di `daily.service.ts`, penambahan `previousWorkdayOvertimeReminder` + spanduk pengingat pagi di atas `Draf Tugas Berlanjut dari Kemarin` pada `MorningCommitmentView.vue`, serta penyeragaman CSS `.submitted-banner-actions` (`flex + wrap + gap: 10px`). |
| **6. `PointReviewsView.vue`, `point-reviews.service.ts`, `point-reviews.dto.ts`, `point-ledger-engine.service.ts`** | **Tahap 1 `#2`, `#3`, `#7`:** Perlindungan komitmen pagi yang tergeser tugas atasan/bug kritis berbukti (bebas `-5` + kelonggaran `+1 hari` Bonus Prioritas) + spanduk `displaced-commitment-info`; spanduk sorotan kuning `exceededSelfHighQuota` + tombol 1 klik `Turunkan ke Normal`; label `Ditugaskan oleh` pada item lembur. | **Wajib dibawa utuh 100%** ke dalam tata letak baru `PointReviewsView.vue` dan mesin hitung poin: spanduk `displaced-commitment-info` pada header karyawan terpilih di kolom kanan, spanduk kuning + tombol 1 klik `Turunkan ke Normal` di dalam kartu tugas mandiri, label `Ditugaskan oleh` pada kartu lembur, dan aturan kelonggaran `+1 hari` Bonus Prioritas pada `point-ledger-engine.service.ts`. | • **Butir `2.4`, `2.7`, `2.11`, `2.14`, `2.15`:** pengaman baris siklus hidup di `point-ledger-engine.service.ts`; info jam lembur beririsan & status `+5` tercakup; **perombakan tata letak Tab `Pemeriksaan Harian` `PointReviewsView.vue`** menjadi 2 kolom + 1 kartu mandiri per pengajuan + `Perlu dicek:` + hapus banner panjang `k07-blocker-info`; penambahan tampilan `Sudah Diperiksa (Bulan Ini)` + modal `Revisi / Koreksi Poin Tugas` (**rekonsiliasi Jenis 1A wajib tetap menghormati kelonggaran `+1 hari` Bonus Prioritas dari Tahap 1 `#2`**); serta penggantian kata `Transaksi` → `Catatan Poin`. |

---

### C. Protokol Pengerjaan Satu per Satu (*One-Item-At-A-Time* — 6 Langkah Disiplin Wajib di Setiap Butir)

Dilarang keras menggabungkan atau melompati pengerjaan antar butir. Seluruh 15 butir dikerjakan **satu per satu secara berurutan (Siklus 1 → Siklus 15)**, dan setiap 1 butir **wajib** melewati 6 langkah disiplin berikut dari awal sampai tuntas sebelum pindah ke butir berikutnya:

1. **Langkah A — Pemahaman Konteks Menyeluruh Sebelum Menulis Kode:**
   - Baca ulang alasan sumber diskusi, masalah nyata yang dialami pengguna, tujuan perbaikan, dan rincian spesifikasi butir tersebut di Bagian 4 dokumen ini.
   - Baca langsung kode aktual di `HEAD` pada seluruh berkas backend, frontend, dan unit test yang akan disentuh, lalu cocokkan dengan **Matriks Irisan Tahap 1 (Bagian 2.B)** agar tidak ada bagian Tahap 1 yang tertimpa tanpa sengaja.
2. **Langkah B — Analisis Logis, Kritis, & Empatis atas Solusi dan Kasus Batas (*Edge Cases*):**
   - Uji secara kritis sebelum mengedit: apakah alur ini sudah masuk akal bagi semua peran (`EMPLOYEE`, `INTERN`, `SUPERVISOR`, `PROJECT_MANAGER`, `HEAD`, `HRGA`, `CEO_MANAGEMENT`, `SYSTEM_ADMIN`, `Reviewer Sementara`, `Penanggung Jawab Kategori`)? Apakah ada celah data ganda, salah tolak, atau kebingungan tampilan di desktop maupun ponsel?
   - Bila ditemukan hal baru yang mengubah kesepakatan aturan bisnis di luar dokumen ini, **wajib berhenti dan meminta keputusan Harry lebih dulu** sebelum mengubah kode.
3. **Langkah C — Implementasi Bersih, Tepat, & Konsisten Desain (Tanpa Tambal Sulam):**
   - Terapkan perubahan backend dan/atau frontend secara utuh dari hulu ke hilir untuk butir tersebut.
   - Pastikan komponen UI, palet warna, tipografi, jarak (`padding`/`gap`), dan perilaku responsif 100% konsisten dengan halaman WorkPulse lainnya; bersihkan sisa kode lama yang digantikan agar tidak ada logika mati atau duplikat.
4. **Langkah D — Penulisan & Pembaruan Unit Test Komprehensif (`*.spec.ts`):**
   - Tambahkan pengujian untuk skenario utama, kasus batas/penolakan, serta pastikan seluruh unit test lama (termasuk unit test Tahap 1 di berkas yang sama) tetap relevan dan lulus.
5. **Langkah E — Audit Mandiri `git diff` & Eksekusi Gerbang Kualitas (*Quality Gate*):**
   - Periksa `git diff` baris demi baris secara kritis: pastikan `0` kesalahan logika, `0` istilah terlarang/kode mentah di UI, `0` kehilangan fitur Tahap 1, dan `0` berkas terlindungi tersentuh.
   - Jalankan unit test dan build (`npm run test:backend` / `npm run build:backend` / `npm run test:frontend` / `npm run build:frontend`) hingga **100% hijau (`0` gagal, `0` error)**.
6. **Langkah F — Pemeriksaan *Definition of Done* (DoD) & Pencatatan Kemajuan:**
   - Tandai siklus tersebut `SELESAI & TERUJI` pada Tabel Pelacakan Bagian 5 hanya setelah seluruh 7 syarat DoD di bawah terpenuhi, baru lanjut ke siklus berikutnya.

---

### D. Tujuh Syarat Penyelesaian (*Definition of Done* / DoD) Wajib per Butir

Satu butir perbaikan **belum boleh dianggap selesai** apabila masih ada satu saja dari 7 syarat ini yang belum terpenuhi:

1. **Ketepatan Solusi & Konteks (100%):** seluruh aturan bisnis, alur pengguna, dan kasus batas pada spesifikasi butir tersebut bekerja akurat sesuai tujuan aslinya (bukan sekadar jalan di kasus normal).
2. **Keutuhan Tahap 1 & Aturan Inti (Nol Regresi):** tidak merusak satu pun hasil Perbaikan Tahap 1 (`f4af412`) yang wajib dipertahankan maupun ke-6 aturan inti sistem (`DEC-014`, `DEC-017`, `DEC-018`, `DEC-019`, `DEC-020`).
3. **Konsistensi UI/UX & Responsivitas:** tampilan bersih, sejajar, tidak tumpang tindih, tombol tidak terpotong buruk, dan rapi baik di layar desktop maupun mobile.
4. **Kepatuhan Bahasa 100%:** bebas kata kiasan, bebas kode enum mentah di layar, dan bebas istilah salah konteks (khususnya `0` kata `"Transaksi"` pada tampilan/pesan baru).
5. **Unit Test Lulus 100%:** seluruh test baru dan test regresi pada berkas terdampak lulus penuh (`0` failed).
6. **Build Bersih 100%:** kompilasi TypeScript backend dan/atau Vite/vue-tsc frontend lulus tanpa satu pun error (`0` error).
7. **Kebersihan Git & Skema:** `0` perubahan pada `schema.prisma`, `0` berkas terlindungi tersentuh, dan diff murni hanya berisi perubahan yang sah untuk butir tersebut.

---

## 3. Ringkasan 15 Butir Perbaikan Tahap 2

| Kode | Sumber Diskusi | Judul Perbaikan | Berkas Utama yang Terkait |
|---|---|---|---|
| **2.1** | Diskusi Side Question (`b5a5cc6d`) | Pemisahan tegas tiket Blocker **Sensitif (4 kategori)** vs **Non-Sensitif (12 kategori)** secara konsisten di `/blockers`, dropdown harian, lembur, dan ketergantungan tiket | `blocker.service.ts`, `daily.service.ts`, `overtime-report.service.ts`, `blocker-dependency-sla.service.ts`, `blockerStatus.ts` |
| **2.2** | Diskusi Side Question (`b5a5cc6d`) | Pembukaan akses halaman `Antrean Blocker` (`/blockers`) bagi seluruh karyawan aktif (`EMPLOYEE`) untuk kolaborasi `Beri Bantuan`, dengan batas tombol PIC dan struktur grup sidebar yang rapi | `navigation.ts`, `router/index.ts`, `BlockerQueueView.vue`, `blocker-dependency-sla.service.ts` |
| **2.3** | Diskusi Side Question (`b5a5cc6d`) | Fitur ringan **`Undang Rekan Membantu`** (maksimal 3 orang per tiket, khusus Non-Sensitif, notifikasi langsung) + tombol 1 klik **`Salin Tautan Tiket`** | `raise-blocker.dto.ts`, `blocker.controller.ts`, `blocker.service.ts`, `RaiseBlockerView.vue`, `BlockerQueueView.vue`, `blockerStatus.ts` |
| **2.4** | Audit Silang Tahap 1 (`f4af412`) & Tahap 2 | Penyelarasan silang dengan Tahap 1 (`f4af412`): pengaman `reporterDecision` agar `Alihkan PIC` & `Undang Rekan` tidak memblokir poin PIC, penyelarasan kalimat pengingat `EOD`/`Lembur`, dan pembaruan unit test | `blocker.service.ts`, `point-ledger-engine.service.ts`, `EodOutcomeView.vue`, `OvertimeReportView.vue`, berkas `*.spec.ts` |
| **2.5** | Diskusi Side Question (`b5a5cc6d`) | Kejelasan pilihan kelanjutan tugas di `EOD Outcome` (`Lanjutkan (Besok / Lembur Hari Ini)`) & penutupan celah tugas `Tidak Dilanjutkan` di `Laporan Lembur` | `EodOutcomeView.vue`, `overtime-report.service.ts`, `EodOutcomeView.spec.ts`, `overtime-report.service.spec.ts` |
| **2.6** | Diskusi Side Question (`9eecf21f`) | Pengetatan batas susulan **`Laporan Lembur`** kemarin sampai **`09:30 WIB`** (selaras batas kunci `Morning Commitment`), pengingat kontekstual di `Morning Commitment`, pengaman anti-dobel lintas hari, & penyembunyian tanggal kemarin yang tidak memenuhi syarat | `overtime-report.service.ts`, `daily.service.ts`, `OvertimeReportView.vue`, `MorningCommitmentView.vue`, `overtime-report.service.spec.ts`, `OvertimeReportView.spec.ts`, `MorningCommitmentView.spec.ts` |
| **2.7** | Diskusi Side Question (`0e00cb93`) | Aturan multi-laporan pada **`Laporan Lembur`** di tanggal kerja sama: batas tambahan **`+5 poin` lembur maksimal 1x/hari kerja**, jam beririsan tetap diizinkan (catatan info ringan ke atasan, tidak diblokir keras), serta tata letak layar **`Laporan Lembur Terkirim`** di atas dengan form tambahan di balik tombol **`+ Tambah Laporan Lembur Lain`** | `overtime-report.service.ts`, `point-ledger-engine.service.ts`, `point-reviews.service.ts`, `OvertimeReportView.vue`, `PointReviewsView.vue`, berkas `*.spec.ts` |
| **2.8** | Temuan UI Langsung (`0e00cb93`) | Perbaikan jarak tombol pada spanduk terkunci **`EOD Outcome`** (`Ajukan Koreksi EOD` vs `Ada lembur malam ini? Buka Laporan Lembur`) yang terlalu mepet, serta penyeragaman kelas `.submitted-banner-actions` lintas halaman harian | `EodOutcomeView.vue`, `MorningCommitmentView.vue`, `AdditionalWorkView.vue` |
| **2.9** | Temuan UI Langsung (`0e00cb93`) | Penghapusan label biru **`Jam Kerja`** pada kartu **`Blocker Saya`** (`RaiseBlockerView.vue`) agar kartu hanya menampilkan label merah **`Darurat 24/7`** khusus untuk tiket darurat (`EMERGENCY_24_7`) | `RaiseBlockerView.vue`, `RaiseBlockerView.spec.ts` |
| **2.10** | Temuan UI Langsung (`0e00cb93`) | Perbaikan pemotongan judul Blocker 50 karakter di tengah kata & duplikasi subjudul pada tiket tanpa format `[Judul] Deskripsi` (`parseBlockerTextParts`), serta penyeragaman format tiket contoh `CI runner OOM` di `seed.ts` | `blockerStatus.ts`, `RaiseBlockerView.vue`, `BlockerQueueView.vue`, `seed.ts`, `RaiseBlockerView.spec.ts` |
| **2.11** | Temuan UI/UX Langsung (`b8f768b9`, `67416427`) | Perombakan UX Tab **`Pemeriksaan Harian`** (`/points/reviews`): keterangan mode pemeriksaan aktif, label **`Perlu dicek:`** di tiap kartu pengajuan, tata letak 2 kolom (**Daftar Karyawan Kiri** + **Detail Kanan**), pemisahan tegas **1 kartu mandiri per pengajuan tugas**, dan **penghapusan banner panjang aturan anti-poin ganda Blocker** (diganti label kode Blocker ringkas + catatan 1 baris hanya jika poin Blocker sudah cair dan memengaruhi angka poin tugas) | `point-reviews.service.ts`, `point-reviews.service.spec.ts`, `PointReviewsView.vue`, `PointReviewsView.spec.ts` |
| **2.12** | Temuan UI Langsung Uji 6 (`7590c30f`) | Perbaikan posisi tulisan catatan **`tugas tertahan Blocker`** yang mepet tepi kiri dan tepi bawah kartu pada **`Rapor Poin Saya`** (`MyPointsView.vue`), serta perbaikan syarat tampil **`(Y hari kerja terdampak)`** (`blockedWorkdaysCount > 0`) di `MyPointsView.vue` dan `TeamPointsRecapView.vue` | `MyPointsView.vue`, `TeamPointsRecapView.vue`, `MyPointsView.spec.ts`, `TeamPointsRecapView.spec.ts` |
| **2.13** | Temuan UI Langsung Uji 6 (`7590c30f`) | Perbaikan tombol aksi pada kolom `AKSI` tabel **`Rekap Poin Tim`** (`TeamPointsRecapView.vue`) agar selalu tampil rapi dalam **1 baris** (`white-space: nowrap`, diselaraskan dengan label **`Sesuaikan Poin`** pada Butir `2.14`) | `TeamPointsRecapView.vue` |
| **2.14** | Evaluasi Konsep Menyeluruh Uji 6 & Catatan Presentasi #1–#3 (`26/12/2026`) | Perombakan total konsep **`Penyesuaian Poin`** menjadi **4 Jenis Terikat Objek Nyata & Skala Performa Baku** (Revisi Bobot/Klaim & Penilaian Kualitas Tugas, Penambahan Poin Skala Performa/Kontribusi Proyek terkunci `+`, Kompensasi Hambatan Blocker tertaut tiket nyata terkunci `+`, & Pembatalan Catatan Poin Keliru otomatis 1:1), penambahan tampilan **`Sudah Diperiksa (Bulan Ini)`** di `Pemeriksaan Poin Tim`, penghapusan potongan poin bebas tanpa objek, serta batas akumulasi bulanan | `team-points-recap.dto.ts`, `team-points-recap.controller.ts`, `team-points-recap.service.ts`, `point-reviews.controller.ts`, `point-reviews.service.ts`, `point-ledger-engine.service.ts`, `my-points.service.ts`, `policy.constants.ts`, `TeamPointsRecapView.vue`, `PointReviewsView.vue`, `MyPointsView.vue`, berkas `*.spec.ts` |
| **2.15** | Temuan Bahasa Layar Uji 6 (`24–26/12/2026`) | Pembersihan total istilah **`Transaksi`** yang salah konteks di seluruh tampilan & pesan modul Sistem Poin (`MyPointsView.vue`, `PointReviewsView.vue`, dan pesan teks backend `points/`), diganti menjadi **`Riwayat Catatan Poin`** / **`Catatan Poin`** | `MyPointsView.vue`, `PointReviewsView.vue`, `my-points.service.ts`, `point-reviews.service.ts`, `team-points-recap.service.ts`, berkas `*.spec.ts` |

---

## 4. Rincian Masalah, Alasan, & Spesifikasi Solusi per Butir

### Butir 2.1 — Pemisahan Tegas Tiket Blocker `Sensitif` vs `Non-Sensitif` secara Konsisten di Seluruh Sistem

#### Masalah & Kontradiksi Saat Ini
1. Di kode saat ini (`backend/src/daily/services/blocker.service.ts` pada `filterBlockersByViewerScope`), halaman `Antrean Blocker` (`/blockers`) tertutup bagi karyawan biasa (`EMPLOYEE`) yang bukan pihak langsung tiket dan bukan Penanggung Jawab Kategori. Akibatnya, fitur **`Beri Bantuan`** (dan poin bantuan rekan / bonus lintas divisi `+5`) tidak dapat dipakai oleh mayoritas staf operasional (developer, QA, staf divisi), padahal merekalah yang paling sering saling membantu menyelesaikan kendala teknis harian.
2. Sebaliknya, di `backend/src/daily/services/daily.service.ts` (baris ~1025), `backend/src/daily/services/overtime-report.service.ts` (baris ~574), dan `backend/src/daily/services/blocker-dependency-sla.service.ts` (`listCandidateBlockersForLinking`), daftar tiket Blocker aktif diambil tanpa saringan kategori sensitif. Akibatnya, judul tiket sensitif (seperti urusan hukum atau keuangan) justru bisa terlihat di dropdown `Blocker yang Dikerjakan` milik staf biasa.

#### Aturan Klasifikasi Baku (1 Sumber Kebenaran Tunggal / Tanpa Duplikasi)
- **4 Kategori Sensitif (`SENSITIVE_BLOCKER_TYPES`):**
  1. `LEGAL` — *Hukum, Kontrak & Kepatuhan*
  2. `FINANCE` — *Keuangan & Pembayaran*
  3. `RESOURCE` — *Tenaga & Kapasitas Tim*
  4. `APPROVAL` — *Persetujuan & Tanda Tangan*
  - **Hak Lihat Tiket Sensitif:** **HANYA** boleh dilihat dan diakses oleh:
    1. Pihak langsung pada tiket: Pelapor (`raisedByUserId`), PIC saat ini (`assignedOwnerId`), Kontributor bantuan yang sudah tercatat, atau calon PIC aktif pada usulan `Alihkan PIC` (`[PIC_TRANSFER_REQUEST:<userId>:...]` dari Tahap 1 `#4`).
    2. Atasan berjenjang (`directManagerId` ke atas), Head Divisi, atau Reviewer Sementara aktif pada divisi Pelapor maupun divisi PIC.
    3. Pemimpin/Pengarah Proyek terkait (`projectManagerId`, `escalationReviewerId`, atau Head/Reviewer Sementara divisi proyek) apabila tiket memiliki `projectCodeReference`.
    4. Penanggung Jawab Kategori resmi untuk kategori sensitif tersebut (`blocker_category_owners`) atau pimpinan divisi tujuan kategori tersebut (`HEAD` / `SUPERVISOR`).
    5. Pengawas tingkat perusahaan (`CEO_MANAGEMENT`, `HRGA`, `SYSTEM_ADMIN`).
- **12 Kategori Non-Sensitif:**
  `TECHNICAL`, `INFRA`, `HOSTING_DOMAIN`, `ACCESS_SECURITY`, `NETWORK`, `WORK_DEVICE`, `OFFICE_FACILITY`, `REQUIREMENT`, `CROSS_TEAM`, `CLIENT`, `VENDOR`, `OTHER`.
  - **Hak Lihat Tiket Non-Sensitif:** dapat dilihat oleh **seluruh pengguna aktif yang masuk ke sistem** (`EMPLOYEE`, `SUPERVISOR`, `PROJECT_MANAGER`, `HEAD`, `HRGA`, `CEO_MANAGEMENT`, `SYSTEM_ADMIN`) agar rekan lintas tim/divisi dapat membaca konteks kendala, melihat riwayat kontribusi, dan mengirimkan **`Beri Bantuan`**.

#### Spesifikasi Penerapan Teknis
1. Definisikan **1 konstanta & fungsi saringan bersama** di backend (mis. `SENSITIVE_BLOCKER_TYPES` dan metode publik/helper pada `BlockerService` untuk memeriksa visibilitas tiket bagi `viewerUserId` dengan 2 mode: `'COLLABORATION_QUEUE'` vs `'STRICT_MANAGEMENT_AGING'`), serta 1 konstanta selaras `SENSITIVE_BLOCKER_TYPES` / `isSensitiveBlockerType(type)` di `frontend/src/utils/blockerStatus.ts`.
2. Terapkan mode `'COLLABORATION_QUEUE'` (Non-Sensitif terbuka bagi seluruh akun aktif; Sensitif tetap disaring ketat) secara seragam pada:
   - `BlockerService.getBlockerQueue` (`GET /blockers`)
   - `BlockerService.addSupportContribution` (`POST /blockers/:id/support`)
   - `DailyService.getTodayState` + validasi pemilihan `resolvingBlockerId` / `linkedBlockerId` pada `submitMorningCheckin`, `addAdditionalWork`, `updateAdditionalWork`, dan `submitEodOutcome`
   - `OvertimeReportService.getContext` + validasi `linkedBlockerId` pada `createOvertimeReport`
   - `BlockerDependencySlaService.listCandidateBlockersForLinking` (`GET /blockers/link-candidates`, ditambah parameter `req.user.id`)
3. Pertahankan mode `'STRICT_MANAGEMENT_AGING'` (saringan ketat pengelola/PIC seperti saat ini) pada:
   - `BlockerService.getEscalationAgingMetrics` (`GET /blockers/aging`), karena halaman `Penuaan & Eskalasi` tetap khusus untuk pengelola, Penanggung Jawab Kategori, dan pengguna yang sedang menjadi PIC aktif.

---

### Butir 2.2 — Pembukaan Akses `Antrean Blocker` (`/blockers`) bagi Seluruh Karyawan Aktif dengan Struktur Sidebar & Batas Tombol yang Tegas

#### Keputusan Alur Bisnis
1. **Pelapor tetap tidak boleh memilih sembarang karyawan biasa (`EMPLOYEE`) sebagai PIC langsung saat melapor di `Lapor Blocker` (`/raise-blockers`):**
   - Alasannya: menjadi PIC membawa batas waktu penanganan dan risiko pengurangan poin keterlambatan (`-5` s/d `-25`). Rekan sejajar tidak boleh dibebani risiko potongan poin secara sepihak tanpa persetujuan.
   - PIC awal tetap diarahkan ke **Penanggung Jawab Kategori resmi**, **Atasan/Head**, atau **PM/Lead Proyek**. Staf biasa hanya menjadi PIC melalui penetapan Penanggung Jawab Kategori atau melalui **`Alihkan PIC`** (Tahap 1 `#4`).
2. **Seluruh karyawan aktif (`EMPLOYEE`) dapat membuka `Antrean Blocker` (`/blockers`):**
   - Digunakan untuk melihat kendala Non-Sensitif (serta tiket di mana ia terlibat langsung), membaca riwayat kontribusi, dan menekan tombol **`Beri Bantuan`** tanpa birokrasi.

#### Penyelarasan Struktur Sidebar & Guard Rute (Bebas Konflik & Bebas Duplikasi dengan Tahap 1 `#4`)
Di `frontend/src/router/navigation.ts`, `frontend/src/router/index.ts`, dan `frontend/src/router/navigation.spec.ts`, terdapat aturan arsitektur baku yang **wajib tetap terjaga**:
- Akun `EMPLOYEE` murni (tanpa bawahan, tanpa delegasi) **hanya boleh melihat grup `Workspace`** di sidebar (tidak boleh memunculkan grup `Management`).
- Akun `CEO_MANAGEMENT` dan `SYSTEM_ADMIN` **hanya melihat grup `Management` dan `Administration`** (tidak memiliki grup `Workspace`).
- Tidak boleh ada 1 pun akun yang melihat menu menuju `/blockers` muncul **dua kali** di sidebar.

**Cara penerapan yang bersih dan bebas redundansi:**
1. **`canAccessRoute('/blockers', user)` dan `meta` rute `/blockers` di `router/index.ts`:**
   - Mengizinkan seluruh 7 peran terautentikasi aktif (`EMPLOYEE`, `SUPERVISOR`, `PROJECT_MANAGER`, `HEAD`, `HRGA`, `CEO_MANAGEMENT`, `SYSTEM_ADMIN`).
   - `/blockers` **tidak** dimasukkan ke `DAILY_ROUTINE_EXEMPT_PATHS`, sehingga pengguna dengan `Dispensasi Permanen` tetap bisa membuka `/blockers` (sama seperti `/raise-blockers`).
2. **Penempatan di Sidebar (`navigation.ts`):**
   - Untuk pengguna yang **memiliki grup `Management`** (`ALL_MANAGERIAL`, `isProjectLead`, `isTemporaryReviewer`, `isCategoryOwner`, `hasAssignedBlockers`, atau `hasSubordinates`), menu **`Antrean Blocker`** (`/blockers`) tampil di grup **`Management`** seperti sekarang.
   - Untuk pengguna operasional yang **tidak menampilkan `/blockers` di grup `Management`** (yaitu `EMPLOYEE` murni), menu **`Antrean Blocker`** (`/blockers`) ditampilkan di dalam grup **`Workspace`** tepat di bawah **`Lapor Blocker`**.
   - Dengan aturan ini: `EMPLOYEE` murni tetap hanya melihat 1 grup (`Workspace`), `CEO`/`Admin` tetap melihatnya di `Management`, dan **0 pengguna** melihat menu `/blockers` terduplikasi.
3. **Penghapusan Redundansi `allowAssignedBlockerPic` pada `/blockers` & Pemertahanan pada `/blockers/aging`:**
   - Pada Tahap 1 (`f4af412`), kita menambahkan `hasAssignedBlockers` dan `allowAssignedBlockerPic: true` pada `/blockers` dan `/blockers/aging`.
   - Di Tahap 2:
     - Hapus `allowAssignedBlockerPic` dari item `/blockers` karena `/blockers` sudah terbuka untuk seluruh peran aktif (tidak perlu pengecekan ganda).
     - **Pertahankan `allowAssignedBlockerPic: true` pada `/blockers/aging` (`Penuaan & Eskalasi`)** di `navigation.ts` **dan selaraskan juga pada `meta` rute `/blockers/aging` di `router/index.ts`**, sehingga staf `EMPLOYEE` biasa tidak melihat `/blockers/aging`, kecuali staf tersebut sedang memegang tiket aktif sebagai PIC / calon PIC (`hasAssignedBlockers`) atau merupakan Penanggung Jawab Kategori (`isCategoryOwner`).

#### Pembatasan Tegas Tombol Aksi di `BlockerQueueView.vue` & Endpoint Backend
Saat seorang `EMPLOYEE` yang **bukan PIC** membuka suatu tiket Non-Sensitif di `/blockers`:
- **Tombol yang Boleh Muncul & Diakses:**
  - **`Beri Bantuan`** (selama tiket berstatus aktif `OPEN` / `ACKNOWLEDGED` / `IN_PROGRESS` / `PAUSED` dan pengguna bukan Pelapor tiket tersebut).
  - **`Salin Tautan Tiket`** (lihat Butir 2.3).
  - **`Undang Rekan Bantu`** hanya jika pengguna adalah **Pelapor** tiket tersebut (lihat Butir 2.3).
  - Tombol milik Pelapor (`Edit Tiket` saat masih `OPEN`, `Hapus Tiket`, konfirmasi bantuan, `Tutup Tiket`, `Kembalikan Tiket`) hanya jika pengguna adalah Pelapor tiket tersebut.
  - Tombol **`Terima Pengalihan` / `Tolak Pengalihan`** (dari Tahap 1 `#4`) hanya jika pengguna adalah calon PIC tujuan pada `pendingPicTransfer`.
- **Tombol Kewenangan PIC/Pengelola yang Tetap Disembunyikan & Ditolak Backend bagi Staf Non-PIC:**
  - `Terima & Tangani` (`acknowledgeBlocker`)
  - `Selesaikan` (`resolveBlocker`)
  - `Lanjut dengan Mitigasi` (`acceptRiskBlocker`)
  - `Jeda Tiket` & `Lanjutkan Penanganan` (`pauseBlocker` / `resumeBlocker`)
  - `Ubah Mode Waktu` (`changeSlaClockMode`)
  - `Alihkan PIC` (`requestOrExecutePicTransfer`)
  - `Tambah / Hapus Ketergantungan Blocker` (`BlockerDependencySlaService.addDependency` & `removeDependency` — pastikan backend memeriksa bahwa pemanggil adalah Pelapor, PIC tiket, atau pengelola berwenang, bukan sembarang penonton Non-Sensitif).

---

### Butir 2.3 — Fitur Ringan `Undang Rekan Membantu` (Maks. 3 Orang, Khusus Non-Sensitif) + `Salin Tautan Tiket`

#### Masalah yang Diselesaikan
Di lingkungan kerja cepat startup, ketika Pelapor membuat tiket Blocker (misalnya kendala kode/API/jaringan) dan ingin meminta bantuan rekan kerja yang paling paham untuk menyelesaikannya melalui **`Beri Bantuan`**, notifikasi bawaan sistem hanya terkirim ke PIC utama (Atasan / Penanggung Jawab Kategori / PM). Rekan yang dimintai tolong tidak menerima pemberitahuan di WorkPulse. Mengirim notifikasi massal ke seluruh tim tidak dipilih karena akan menimbulkan banjir notifikasi.

#### Aturan Bisnis & Pengaman Lengkap
1. **Khusus 12 Kategori Non-Sensitif:**
   - Pada 4 kategori Sensitif (`LEGAL`, `FINANCE`, `RESOURCE`, `APPROVAL`), kolom dan tombol `Undang Rekan Membantu` **disembunyikan di layar** dan **ditolak di backend** agar tiket sensitif tidak pernah dikirimkan ke karyawan di luar wewenang.
2. **Batas Maksimal 3 Rekan per Tiket (Anti-Banjir Notifikasi):**
   - Setiap tiket Non-Sensitif dapat mengundang maksimal **3 orang rekan** secara total (gabungan saat tiket baru dibuat + undangan susulan saat tiket aktif).
3. **Syarat Rekan yang Dapat Diundang:**
   - Akun berstatus `ACTIVE` (bukan `SYSTEM_ADMIN` dan bukan akun `INVITED`/nonaktif).
   - Bukan Pelapor tiket sendiri (`raisedByUserId`).
   - Bukan PIC tiket saat ini (`assignedOwnerId`).
   - Belum pernah diundang pada tiket yang sama.
   - Tidak sedang **Cuti Resmi (`APPROVED`)** pada hari tersebut (ditandai/disaring di dropdown dan divalidasi di backend agar pelapor tidak menunggu rekan yang sedang cuti).
   - *(Karyawan berstatus `INTERN` / Magang tetap boleh diundang untuk membantu secara sukarela dengan keterangan jabatan karena `Beri Bantuan` tidak memikul batas waktu maupun potongan poin; namun `INTERN` tetap dilarang menjadi PIC).*
4. **Tanpa Birokrasi & Tanpa Risiko Potongan Poin:**
   - Undangan ini **tidak mengubah PIC resmi** dan **tidak mewajibkan rekan menekan tombol tolak/terima**.
   - Jika rekan sedang sibuk dan mengabaikan undangan: `0` potongan poin.
   - Jika rekan membantu dan mengisi **`Beri Bantuan`**: Pelapor dapat memilih **`Tandai Selesai & Tutup Tiket`** (tiket langsung `CLOSED`, penolong mendapat poin penuh setara PIC + `+5` lintas divisi bila beda divisi, PIC resmi bebas potongan keterlambatan dan tidak mendapat poin ganda) atau **`Terima Bantuan (Membantu Sebagian)`** (`+5 poin`), tetap dilindungi aturan anti-kolusi pasangan `≥4x/bulan` (`SUPPORT_PAIR_4X`).

#### Rincian Antarmuka & Endpoint (Tanpa Perubahan `schema.prisma`)
1. **Saat Membuat Tiket di `Lapor Blocker` (`RaiseBlockerView.vue` & `RaiseBlockerDto`):**
   - Tambahkan field opsional pada `RaiseBlockerDto`:
     - `invitedHelperUserIds?: string[]` (`@IsOptional()`, `@IsArray()`, `@ArrayMaxSize(3)`, `@ArrayUnique()`, `@IsUUID('4', { each: true })`).
   - Di formulir `RaiseBlockerView.vue` (hanya muncul bila `blockerType` adalah **Non-Sensitif**):
     - Tampilkan pemilih opsional yang rapi **`Undang Rekan untuk Membantu (Opsional — maks. 3 orang)`** beserta kolom cari nama/divisi dan daftar chip rekan terpilih (`0/3 dipilih`), dengan keterangan singkat: *"Rekan yang dipilih akan menerima notifikasi permintaan bantuan sukarela (bukan sebagai PIC utama dan tanpa risiko pengurangan poin)."*
     - Jika pengguna mengganti kategori tiket dari Non-Sensitif ke Sensitif, daftar `invitedHelperUserIds` otomatis dikosongkan.
2. **Saat Tiket Sudah Aktif (`Blocker Saya` di `RaiseBlockerView.vue` & Detail Tiket di `BlockerQueueView.vue`):**
   - Endpoint baru `POST /blockers/:id/invite-helpers` dengan `InviteBlockerHelpersDto`:
     - `helperUserIds: string[]` (`1` s.d. sisa kuota dari `3` orang)
     - `note?: string` (catatan singkat opsional maks. 500 karakter, mis. *"Tolong bantu cek konfigurasi query di modul pembayaran"*).
   - Siapa yang boleh memanggil `invite-helpers`: **Pelapor tiket**, **PIC tiket saat ini**, atau **atasan dalam garis wewenang PIC**, selama tiket masih aktif (`OPEN`, `ACKNOWLEDGED`, `IN_PROGRESS`, `PAUSED`), kategori Non-Sensitif, dan jumlah rekan terundang `< 3`.
   - Tambahkan tombol 1 klik **`Salin Tautan Tiket`** pada kartu tiket di `Blocker Saya` (`/raise-blockers?tab=mine`) serta di header panel detail `Antrean Blocker` (`/blockers`), yang menyalin `${window.location.origin}/blockers?ticketId=${ticket.id}` dan memunculkan pesan *"Tautan tiket berhasil disalin."*
3. **Pencatatan Riwayat, Notifikasi, & Label di `Antrean Blocker`:**
   - **Riwayat tanpa kolom DB baru:** simpan baris penanda pada `support_contributions` dengan format:
     - `actionTaken`: `[HELP_INVITED:<targetUserId>:<targetFullName>] Diundang membantu oleh <actorName>`
     - `resultNote`: catatan singkat permintaan bantuan (atau keterangan standar permintaan bantuan sukarela)
     - `AuditLog`: `actionCode = 'BLOCKER_HELP_INVITED'`.
   - **Notifikasi langsung (`notifications`):**
     - `triggerType`: `'BLOCKER_HELP_INVITED'`
     - `title`: `[Permintaan Bantuan Kendala] <Judul Tiket>`
     - `message`: menjelaskan nama pengundang, judul kendala, catatan permintaan (bila ada), serta penegasan bahwa bantuan bersifat sukarela (bukan PIC utama, tanpa batas waktu/potongan poin) dan dapat ditindaklanjuti lewat tombol `Beri Bantuan`.
     - `actionUrl`: `'/blockers?ticketId=<blockerId>'` (langsung memilih dan membuka tiket tersebut saat diklik!).
   - **Tampilan di `BlockerQueueView.vue`:**
     - `getBlockerQueue` mengekstrak daftar `invitedHelpers: Array<{ userId, fullName, invitedByName, invitedAt, note }>` dan `isViewerInvitedHelper: boolean` dari baris `[HELP_INVITED:...]`.
     - Kartu tiket di daftar kiri menampilkan badge **`Diminta Membantu`** jika `isViewerInvitedHelper === true` dan tiket masih aktif.
     - Dropdown filter cakupan di toolbar `Antrean Blocker` ditambah pilihan **`Diminta Membantu`** (mendampingi `Semua Tiket`, `Ditugaskan ke Saya (PIC)`, dan `Laporan Saya`).
     - Panel informasi detail tiket menampilkan baris **`Rekan Diundang Membantu`** beserta nama rekan yang sudah diundang (`1/3`, `2/3`, atau `3/3`).

---

### Butir 2.4 — Penyelarasan Silang & Pengaman Wajib Terhadap Tahap 1 (`f4af412`)

Bagian ini mencatat **3 titik pertemuan kode** antara Tahap 1 (`f4af412`) dan Tahap 2 yang **wajib** diselaraskan agar tidak menimbulkan bug tersembunyi:

#### 1. Pengaman `reporterDecision` pada Baris Siklus Hidup `SupportContribution` (Sangat Penting!)
- **Temuan audit silang pada commit `f4af412`:**
  - Di `backend/src/daily/services/blocker.service.ts` baris `3527` (fungsi `respondToPicTransfer` cabang `ACCEPT` dari Tahap 1 `#4`), kolom `reporterDecision` saat ini tertulis `SupportReporterDecision.RESOLVE_AND_CLOSE`.
  - Di `backend/src/points/services/point-ledger-engine.service.ts` baris `2152` (`closedByPeerSupport`) dan baris `2457` (`SUPPORT_PAIR_4X`), mesin poin memeriksa `sc.reporterDecision === SupportReporterDecision.RESOLVE_AND_CLOSE` untuk mendeteksi apakah tiket ditutup lewat `Beri Bantuan` rekan (yang menyebabkan poin `BLOCKER_PIC` milik PIC dilewati agar tidak dobel!).
  - Jika baris `[PIC_TRANSFER_ACCEPTED:...]` memakai `RESOLVE_AND_CLOSE`, maka ketika PIC baru hasil pengalihan nantinya menyelesaikan tiket dan Pelapor menutup tiket, PIC baru tersebut akan kehilangan hak poin `BLOCKER_PIC`-nya karena dikira ditutup lewat `Beri Bantuan`!
- **Perbaikan wajib di Tahap 2 (sebelum push gabungan):**
  1. Pada `blocker.service.ts:3527` (`respondToPicTransfer` cabang `ACCEPT`) serta seluruh baris `[HELP_INVITED:...]`, **jangan** set `reporterDecision` ke `RESOLVE_AND_CLOSE` atau `ACCEPT_AS_SUPPORT` (biarkan nilai bawaan `PENDING`, karena status selesai/tidaknya baris siklus hidup sudah ditentukan oleh awalan `actionTaken` seperti `[PIC_TRANSFER_ACCEPTED:...]` vs `[PIC_TRANSFER_REQUEST:...]`).
  2. Di `point-ledger-engine.service.ts` (baik pada pengecekan `closedByPeerSupport` maupun penghitungan pasangan `SUPPORT_PAIR_4X`), tambahkan pengecualian tegas agar **mengabaikan seluruh baris siklus hidup sistem** (baris yang `actionTaken`-nya diawali `[PIC_TRANSFER`, `[HELP_INVITED`, `[TICKET_PAUSED]`, `[TICKET_RESUMED]`, `[SLA_MODE_CHANGED]`, `[SOLUSI PIC]`, `[RISIKO DITERIMA`, `[DITUTUP PELAPOR]`, `[DIBUKA KEMBALI`).
  3. Di `frontend/src/utils/blockerStatus.ts`, tambahkan tipe riwayat `HELP_INVITED` ke `BlockerHistoryEntryType` dan fungsi pemformatnya sehingga di `BlockerQueueView.vue` maupun `RaiseBlockerView.vue` baris `[HELP_INVITED:...]` tampil rapi sebagai catatan riwayat dan **tidak pernah** dianggap sebagai kiriman bantuan yang memunculkan tombol konfirmasi poin Pelapor.

#### 2. Interaksi Bersih antara `Undang Rekan Membantu` (Tahap 2) dan `Alihkan PIC` / `Edit Kategori` (Tahap 1 `#4` & DEC-016)
- **Jika rekan yang diundang membantu kemudian dijadikan PIC baru lewat `Alihkan PIC`:**
  - Begitu pengguna tersebut resmi menjadi `assignedOwnerId` (baik langsung oleh atasan maupun setelah `Terima Pengalihan`), `isViewerInvitedHelper` otomatis bernilai `false` untuknya karena ia sudah naik status menjadi **PIC utama** (melihat tombol kewenangan PIC, bukan label penolong sukarela).
- **Jika Pelapor mengedit tiket yang masih `OPEN` (`updateBlocker`) dan mengubah kategorinya dari Non-Sensitif menjadi Sensitif (`LEGAL`, `FINANCE`, `RESOURCE`, `APPROVAL`):**
  - Sistem otomatis menghapus baris `[HELP_INVITED:...]` pada tiket tersebut agar karyawan biasa yang sebelumnya diundang tidak lagi melihat tiket yang kini sudah berubah menjadi kategori Sensitif.

#### 3. Penyelarasan Kotak Pengingat di `EodOutcomeView.vue` & `OvertimeReportView.vue` (Beserta Unit Test)
- Di `EodOutcomeView.vue` (baris ~1387 & ~1706) dan `OvertimeReportView.vue` (baris ~1136), sebelumnya tautan `Buka Tiket di Antrean Blocker →` disembunyikan bagi `EMPLOYEE` karena `canOpenBlockerQueue` bernilai `false`.
- Setelah Tahap 2 membuka `/blockers` bagi seluruh karyawan aktif:
  - Tautan klik **`Buka Tiket di Antrean Blocker →`** (`/blockers?ticketId=...`) **selalu tampil** untuk semua karyawan operasional agar mereka bisa langsung membuka tiketnya dalam 1 klik.
  - Namun **kalimat pengingatnya wajib dibedakan antara PIC tiket vs Rekan Penolong** agar tidak menyesatkan staf non-PIC seolah ia punya tombol `Selesaikan`:
    - **Jika pengguna adalah PIC tiket (`isAssignedOwner`):**
      *"Pengerjaan harian ditandai selesai, namun tiket Blocker terkait masih terbuka. Kirim solusi resmi melalui tombol Selesaikan di Antrean Blocker agar Pelapor dapat menutup tiket."* + tautan `Buka Tiket di Antrean Blocker →`.
    - **Jika pengguna bukan PIC tiket (rekan yang membantu):**
      *"Pengerjaan harian ditandai selesai, namun tiket Blocker terkait masih terbuka. Catat kontribusi Anda melalui tombol Beri Bantuan di Antrean Blocker atau beri tahu PIC tiket terkait."* + tautan `Buka Tiket di Antrean Blocker →`.
  - Selaraskan assertion unit test lama di `frontend/src/router/navigation.spec.ts` (memastikan `EMPLOYEE` murni tetap hanya melihat grup `['Workspace']` yang kini memuat `/blockers`, tanpa membocorkan grup `Management`) dan `frontend/src/views/daily/EodOutcomeView.spec.ts` (baris ~1599–1622, memverifikasi perbedaan teks pengingat PIC vs Rekan Penolong yang sama-sama memiliki tautan `/blockers?ticketId=...`).

---

### Butir 2.5 — Kejelasan Pilihan Kelanjutan Tugas di `EOD Outcome` (`Lanjutkan (Besok / Lembur Hari Ini)`) & Filter `Tidak Dilanjutkan` di `Laporan Lembur`

#### Masalah Saat Ini
1. Secara aturan mesin belakang (`overtime-report.service.ts`), tugas `Sebagian` dan `Belum Selesai` dari `EOD Outcome` sudah bisa dilanjutkan lewat tab **`Laporan Lembur`** (dan otomatis hilang dari daftar lanjutan besok pagi bila tuntas saat lembur).
2. Namun di layar **`EOD Outcome`** (`EodOutcomeView.vue` baris ~1435 & ~1755), label bagian masih tertulis **`Keputusan Kelanjutan Tugas Besok *`** dengan pilihan **`Lanjutkan Besok (Tugas Berlanjut)`** dan **`Tidak Dilanjutkan`**, tanpa keterangan soal lembur. Akibatnya, karyawan yang berniat melemburkan tugasnya malam hari bisa bingung dan salah memilih **`Tidak Dilanjutkan`** (yang justru memaksa mengisi alasan berhenti dan memicu tanda sorotan `Tidak Dilanjutkan` pasca-cicilan ke atasan).
3. Di `overtime-report.service.ts` (`getContext` baris ~487–520 dan `createOvertimeReport` baris ~878–975), tugas yang pada `EOD Outcome` sudah dinyatakan **`Tidak Dilanjutkan` (`DO_NOT_CONTINUE`)** belum disaring keluar dari dropdown `Lanjutkan Tugas Hari Ini` dan belum ditolak saat pengiriman.

#### Keputusan Desain (Pilihan A — Tanpa Status Janji Lembur Semu & Tanpa Duplikasi Tombol)
- **Tetap 2 pilihan fakta (`CONTINUE` vs `DO_NOT_CONTINUE`), tidak menambah radio ke-3 `Lanjutkan Lewat Lembur`:**
  - Alasan: `EOD Outcome` melaporkan fakta akhir jam kantor, sedangkan lembur bersifat sukarela dan baru dilaporkan setelah benar-benar dikerjakan di `Laporan Lembur`. Dengan 2 pilihan fakta, karyawan aman dalam kedua kondisi (bila batal lembur otomatis lanjut besok tanpa status janggal di riwayat; bila jadi lembur mendadak langsung isi `Laporan Lembur` tanpa ragu atau Koreksi EOD; bila tuntas saat lembur otomatis hilang dari daftar besok pagi).
- **Tanpa menambah tombol pintasan ganda:**
  - Di `EodOutcomeView.vue`, tombol **`Ada lembur malam ini? Buka Laporan Lembur`** sudah tersedia di spanduk EOD terkunci (baris `1208`, `btn-eod-locked-open-overtime`) dan di panel sukses pasca-kirim (baris `2217`, `btn-eod-success-open-overtime`) khusus untuk `dayCategory === 'REGULAR_WORKDAY'`. Tombol tersebut dipertahankan apa adanya tanpa membuat tombol duplikat.

#### Spesifikasi Penerapan Konkret
1. **Frontend (`frontend/src/views/daily/EodOutcomeView.vue`):**
   - Tambahkan 1 helper tunggal `canContinueIntoOvertime(reason?: string | null): boolean`: bernilai `true` hanya jika `dayCategory.value === 'REGULAR_WORKDAY'` **dan** `reason !== 'MISSED_IN_PLANNING' && reason !== 'MORNING_CUTOFF_MISSED'`.
   - Terapkan secara konsisten pada slot **Komitmen Pagi** (baris ~1435) maupun slot **Pekerjaan Tambahan** (baris ~1755):
     - Judul bagian: **`Keputusan Kelanjutan Tugas *`** (saat `canContinueIntoOvertime` aktif) atau **`Keputusan Kelanjutan Tugas Besok *`** (saat non-lembur).
     - Label pilihan `CONTINUE`: **`Lanjutkan (Besok / Lembur Hari Ini)`** saat `canContinueIntoOvertime` aktif, atau tetap **`Lanjutkan Besok (Tugas Berlanjut)`** pada tugas lupa catat pagi (`MISSED_IN_PLANNING` / `MORNING_CUTOFF_MISSED`) dan hari non-kerja (`WEEKEND` / `HOLIDAY_*`).
     - Tampilkan 1 baris petunjuk singkat tepat di bawah tombol radio (khusus saat `canContinueIntoOvertime` aktif):
       > *"Jika ingin meneruskan tugas ini lewat lembur setelah jam kantor, pilih **Lanjutkan** lalu laporkan hasilnya di tab **Laporan Lembur**. Jika tuntas saat lembur, tugas otomatis tidak dibawa ke esok pagi."*
   - Perbarui `formatContinuationLabel` (baris ~282) untuk ringkasan EOD terkunci agar istilahnya selaras (`Dilanjutkan (Besok / Lembur)` untuk tugas yang sah dilemburkan pada `REGULAR_WORKDAY`, atau `Lanjutkan Besok (Tugas Berlanjut)` untuk lainnya).
2. **Backend (`backend/src/daily/services/overtime-report.service.ts`):**
   - Di `getContext` (`continuableTasks` untuk `commitments` dan `additionalWorks`): kecualikan item yang memiliki `continuation === ContinuationStatus.DO_NOT_CONTINUE`.
   - Di `createOvertimeReport` (cabang `CONTINUE_COMMITMENT` dan `CONTINUE_ADDITIONAL_WORK`): tolak dengan `400 VALIDATION_FAILED` apabila `src.continuation === ContinuationStatus.DO_NOT_CONTINUE`, dengan pesan:
     *"Tugas yang sudah dinyatakan Tidak Dilanjutkan pada Evaluasi Sore tidak dapat dilanjutkan sebagai Laporan Lembur."*
   - *(Catatan penting pengaman kompatibilitas: gunakan pengecekan eksplisit `=== ContinuationStatus.DO_NOT_CONTINUE`, bukan `!== ContinuationStatus.CONTINUE`, agar data lama atau mock unit test yang kolom `continuation`-nya `null`/`undefined` tetap berjalan normal.)*
3. **Unit Test (`overtime-report.service.spec.ts` & `EodOutcomeView.spec.ts`):**
   - Backend: pastikan tugas `PARTIALLY_COMPLETED`/`NOT_COMPLETED` dengan `continuation: ContinuationStatus.DO_NOT_CONTINUE` tidak muncul di `continuableTasks` dan ditolak di `createOvertimeReport`.
   - Frontend: pastikan pada `REGULAR_WORKDAY` muncul label `Lanjutkan (Besok / Lembur Hari Ini)` + petunjuk lembur, sedangkan pada `MISSED_IN_PLANNING` atau `HOLIDAY_OPTIONAL_WORK` label tetap `Lanjutkan Besok (Tugas Berlanjut)` tanpa petunjuk lembur.

---

### Butir 2.6 — Pengetatan Batas Susulan `Laporan Lembur` Kemarin s/d `09:30 WIB`, Pengingat di `Morning Commitment`, Pengaman Anti-Dobel Lintas Hari, & Tampilan Tanggal Bersih

#### Masalah Saat Ini
1. **Batas susulan terlalu longgar (`1 hari kerja penuh` s/d `23:59 WIB` besoknya):**
   - Di `backend/src/daily/services/overtime-report.service.ts` (`getContext` & `createOvertimeReport`), aturan `overtimeReportWindowWorkdays = 1` hanya menghitung selisih hari kerja tanpa batas jam pada hari kerja berikutnya. Akibatnya, karyawan masih bisa mengirim `Laporan Lembur` untuk tanggal kemarin sampai pukul `23:59 WIB` hari ini.
   - Setelah `Laporan Lembur` dipisah dari `Evaluasi Sore` (tidak lagi terkunci pukul `21:00 WIB`), karyawan yang lembur pukul `18:00–23:00 WIB` sebenarnya sudah bisa melapor langsung pada malam yang sama. Membiarkan tanggal kemarin terbuka seharian hingga malam keesokan harinya membuka peluang klaim lembur palsu (tugas dikerjakan pada jam kantor siang hari ini, lalu dilaporkan sebagai lembur malam kemarin) dan rawan bentrok dengan `Morning Commitment` hari ini.
2. **Belum ada pengingat pagi bagi karyawan yang memiliki tugas berlanjut dari kemarin:**
   - Karyawan yang semalam lembur larut malam atau melewati tengah malam dan baru sempat melapor esok paginya berisiko langsung membuka `1 Morning Commitment` dan menyalin tugas dari `Draf Tugas Berlanjut dari Kemarin`, lupa mengisi `Laporan Lembur` kemarin lebih dahulu.
3. **Belum ada pengaman anti-dobel lintas hari jika urutan pengisian terbalik:**
   - Di `overtime-report.service.ts`, jika suatu tugas kemarin (`22 Des`) sudah terlanjur disalin ke `Morning Commitment` hari ini (`23 Des` melalui `originCommitmentId` / `originAdditionalWorkId`), tugas tersebut masih tetap muncul di `Lanjutkan Tugas Hari Ini` tanggal `22 Des` dan bisa dilaporkan `Tuntas Selesai Penuh`, sehingga 1 tugas yang sama tercatat aktif di 2 tanggal sekaligus.
4. **Tombol tanggal kemarin yang `Belum siap` tetap tampil di `Langkah 1 — Pilih Tanggal Lembur`:**
   - Pada akun yang kemarin tidak memiliki `Evaluasi Sore` (misalnya baru mulai hari ini, kemarin cuti, atau sudah melewati batas waktu susulan), tombol `22 Des 2026 (Belum siap)` tetap tampil sejajar dengan hari ini di `OvertimeReportView.vue`, membingungkan pengguna.

#### Keputusan Desain Baku (Selaras dengan Butir 2.5)
1. **Utama — Lapor langsung di malam yang sama:** pada tanggal hari kerja berjalan (`workdaysPassed === 0`), `Laporan Lembur` tetap terbuka kapan saja setelah `Evaluasi Sore` dikirim (tidak ikut terkunci jam `21:00 WIB`).
2. **Batas susulan khusus lembur larut malam / melewati tengah malam — mengikuti batas kunci `Morning Commitment` (`timingConfig.morningLockCutoff`, bawaan `09:30 WIB`) pada hari kerja berikutnya:**
   - Saat `workdaysPassed === windowWorkdays` *(bawaan `1` = hari kerja berikutnya)*, pengiriman laporan lembur untuk tanggal kemarin **hanya diizinkan selama waktu Jakarta (`HH:mm`) belum melewati `morningLockCutoff` (`09:30 WIB`)**.
   - Jika kemarin adalah Jumat dan hari ini Sabtu/Minggu (`workdaysPassed === 0`), laporan lembur malam Jumat tetap terbuka sampai **Senin pukul `09:30 WIB`** (`workdaysPassed === 1`).
   - Karena mengikuti `timingConfig.morningLockCutoff`, bila HRGA membuka sementara batas jam pagi pada menu `Pengaturan Kebijakan` untuk keperluan khusus/pengujian, batas susulan lembur pagi ikut selaras otomatis.
3. **Pembedaan syarat yang tegas antara `Morning Commitment` vs `Laporan Lembur`:**
   - **Kotak pengingat di `Morning Commitment`:** hanya muncul sebelum batas jam pagi (`09:30 WIB`), selama `Morning Commitment` hari ini belum dikirim, **DAN** kemarin (Hari Kerja Normal) karyawan memiliki minimal 1 tugas berstatus **`Lanjutkan (Besok / Lembur Hari Ini)`** yang sah dilemburkan *(bukan `MISSED_IN_PLANNING` / `MORNING_CUTOFF_MISSED` dan belum dilaporkan lemburnya)*. Dengan demikian, karyawan yang kemarin semua tugasnya sudah `Selesai` tidak terganggu kotak pengingat yang tidak perlu.
   - **Pilihan tanggal kemarin di halaman `Laporan Lembur` sendiri:** tetap terbuka sampai `09:30 WIB` selama kemarin Hari Kerja Normal dan karyawan memiliki **`Evaluasi Sore` yang sah (atau `0 Komitmen` disetujui)** — termasuk bila kemarin semua tugasnya sudah `Selesai` — agar **`Tugas Lembur Baru / Darurat`** lewat tengah malam tetap dapat dilaporkan.
4. **Pengaman anti-dobel lintas hari:**
   - Tugas kemarin yang sudah terlanjur disalin menjadi komitmen pada `Morning Commitment` hari berikutnya (terdeteksi melalui `Commitment.originCommitmentId` atau `Commitment.originAdditionalWorkId` pada tanggal yang lebih baru) otomatis **dikeluarkan dari `continuableTasks`** dan **ditolak** pada `createOvertimeReport` (`CONTINUE_COMMITMENT` / `CONTINUE_ADDITIONAL_WORK`) untuk tanggal kemarin tersebut. *(Tugas kemarin lain yang tidak disalin ke komitmen hari ini, serta `Tugas Lembur Baru / Darurat`, tetap boleh dilaporkan sebelum `09:30 WIB`.)*
5. **Tampilan `Langkah 1 — Pilih Tanggal Lembur` yang bersih:**
   - Tanggal hari ini (`todayStr`) selalu ditampilkan (agar alasan bila hari ini belum siap tetap terbaca jelas).
   - Tanggal kemarin (`workDate < todayStr`) **hanya ditampilkan apabila berstatus `isEligible === true`** (masih dalam batas `09:30 WIB` dan memenuhi seluruh syarat `Evaluasi Sore` / bukan cuti / bukan hari libur). Jika sudah lewat `09:30 WIB` atau tidak memenuhi syarat, tombol tanggal kemarin tidak ditampilkan sama sekali.

#### Spesifikasi Penerapan Konkret (Tanpa Perubahan `schema.prisma`)
1. **Backend — `backend/src/daily/services/overtime-report.service.ts`:**
   - Tambahkan helper waktu Jakarta `HH:mm` (memanfaatkan `this.clockService.now()` dalam zona `Asia/Jakarta`) dan resolve `nextWorkdayCutoff = timingConfig.morningLockCutoff || '09:30'`.
   - Pada `getContext` dan `createOvertimeReport`:
     - Periksa `const isPastNextWorkdayCutoff = workdaysPassed === windowWorkdays && currentTimeStr > nextWorkdayCutoff;`.
     - Jika `workdaysPassed > windowWorkdays || isPastNextWorkdayCutoff`:
       - Di `createOvertimeReport`: tolak dengan `400 VALIDATION_FAILED`, pesan: *"Batas pengiriman susulan Laporan Lembur untuk tanggal ${workDateStr} sudah lewat (maksimal pukul ${nextWorkdayCutoff} WIB pada hari kerja berikutnya). Hubungi atasan untuk penyesuaian manual bila ada keadaan darurat."*
       - Di `getContext`: tandai tanggal tersebut tidak layak, dan **saring `availableDates` agar tanggal lampau (`ds < todayStr`) hanya disertakan apabila `d.isEligible === true`** *(kecuali bila `requestedWorkDate` secara eksplisit diminta lewat query, tetap kembalikan status tidak layaknya dengan alasan yang jelas agar tidak memunculkan error mentah)*.
   - **Anti-dobel lintas hari (`getContext` & `createOvertimeReport`):**
     - Cek tabel `commitments` (tanpa kolom DB baru) untuk `userId` yang sama pada `dailyRecord.workDate > selectedDateObj` dengan `originCommitmentId` atau `originAdditionalWorkId` merujuk ke tugas pada `selectedDateObj`.
     - Di `getContext`: kecualikan ID komitmen/pekerjaan tambahan yang sudah disalin ke komitmen hari lebih baru dari daftar `continuableTasks`.
     - Di `createOvertimeReport` (`CONTINUE_COMMITMENT` & `CONTINUE_ADDITIONAL_WORK`): tolak dengan `409 RESOURCE_CONFLICT` jika `sourceCommitmentId` atau `sourceAdditionalWorkId` sudah tercatat sebagai `originCommitmentId`/`originAdditionalWorkId` pada `Morning Commitment` hari lebih baru, dengan pesan: *"Tugas ini sudah disalin ke Morning Commitment hari berikutnya sehingga tidak dapat lagi dilaporkan sebagai lanjutan lembur tanggal ${workDateStr}."*
   - Kembalikan juga field `overtimeNextWorkdayCutoff: nextWorkdayCutoff` pada `pointSystem` di respons `getContext` agar label batas kirim di layar selalu sinkron.
2. **Backend — `backend/src/daily/services/daily.service.ts` (`getTodayState`):**
   - Hitung dan kembalikan ringkasan `previousWorkdayOvertimeReminder` (hanya saat `morningSubmittedAt === null` dan `currentTimeStr <= nextWorkdayCutoff` dan `prevWorkday` berjarak `<= windowWorkdays` hari kerja serta merupakan `REGULAR_WORKDAY`):
     - Hitung jumlah tugas dari `prevWorkday` (`commitments` & `additionalWorks`) yang berstatus `PARTIALLY_COMPLETED`/`NOT_COMPLETED`, tidak berstatus `DO_NOT_CONTINUE`, bukan `MISSED_IN_PLANNING`/`MORNING_CUTOFF_MISSED`, dan belum memiliki `overtimeReport` untuk tugas tersebut.
     - Jika jumlah `> 0`, kembalikan `{ eligible: true, workDate: prevWorkdayStr, cutoffTime: nextWorkdayCutoff, continuableCount }`; selain itu `null`.
3. **Frontend — `frontend/src/views/daily/MorningCommitmentView.vue`:**
   - Apabila `previousWorkdayOvertimeReminder?.eligible` bernilai `true` (sebelum batas jam pagi, `Morning Commitment` hari ini belum dikirim, dan ada tugas kemarin berstatus `Lanjutkan (Besok / Lembur Hari Ini)` yang sah dilemburkan), tampilkan 1 kotak pengingat ringkas (`data-testid="morning-overtime-reminder-banner"`) tepat di atas bagian **`Draf Tugas Berlanjut dari Kemarin`**:
     - Teks: *"Semalam melanjutkan salah satu tugas di bawah lewat lembur? Laporkan hasil lembur tanggal {{ formatDateWib(reminder.workDate) }} terlebih dahulu sebelum mengirim Morning Commitment (batas pukul {{ reminder.cutoffTime }} WIB) agar tugas yang sudah tuntas tidak ikut tersalin lagi."*
     - Tombol pintas (`data-testid="btn-open-prev-overtime"`): **`Isi Laporan Lembur Kemarin →`** menuju `/daily/overtime?workDate=${reminder.workDate}`.
   - Kotak ini tidak memblokir tombol kirim `Morning Commitment` bagi karyawan yang memang tidak lembur semalam.
4. **Frontend — `frontend/src/views/daily/OvertimeReportView.vue`:**
   - Impor `useRoute` dari `vue-router`: pada `onMounted`, baca `route.query.workDate` (jika berformat `YYYY-MM-DD`) dan teruskan ke `loadContext(initialWorkDate)` sehingga tombol pintas dari `Morning Commitment` langsung membuka tanggal kemarin (`22 Des`).
   - Perbarui badge kanan atas `Langkah 1` (`data-testid="overtime-window-badge"`) agar teksnya akurat dan langsung dipahami:
     - Jika `windowWorkdays === 1`: **`Batas kirim: Malam hari sama · Susulan maks. {{ pointSystem.overtimeNextWorkdayCutoff || '09:30' }} WIB besok`**
     - Jika `windowWorkdays > 1`: **`Batas kirim: Maks. {{ pointSystem.overtimeReportWindowWorkdays }} hari kerja berikutnya pukul {{ pointSystem.overtimeNextWorkdayCutoff || '09:30' }} WIB`**.
   - Jika `availableDates.length === 1` (hanya hari ini yang tampil karena tanggal kemarin sudah lewat `09:30 WIB` atau tidak memenuhi syarat), kartu `Langkah 1` tetap rapi menampilkan 1 tanggal hari ini tanpa chip kemarin bertuliskan `Belum siap`.
5. **Unit Test (`overtime-report.service.spec.ts`, `OvertimeReportView.spec.ts`, `MorningCommitmentView.spec.ts`):**
   - Backend (`overtime-report.service.spec.ts`):
     - Mengizinkan pengiriman laporan lembur kemarin saat `09:15 WIB` (`<= 09:30 WIB`) dan menolak saat `09:31 WIB` (`> 09:30 WIB`).
     - Menyembunyikan tanggal kemarin dari `availableDates` di `getContext` saat sudah lewat `09:30 WIB` atau saat kemarin tidak memiliki `Evaluasi Sore` (`Belum siap`).
     - Mengecualikan tugas kemarin dari `continuableTasks` dan menolak `createOvertimeReport` (`409`) apabila tugas tersebut sudah disalin ke `Morning Commitment` hari ini (`originCommitmentId` / `originAdditionalWorkId`).
     - Memastikan tugas `NEW_OVERTIME_TASK` tanggal kemarin tetap bisa dilaporkan sebelum `09:30 WIB` walaupun semua komitmen sore kemarin sudah `COMPLETED`.
   - Frontend (`MorningCommitmentView.spec.ts` & `OvertimeReportView.spec.ts`):
     - `MorningCommitmentView.spec.ts`: kotak pengingat `morning-overtime-reminder-banner` + tombol `btn-open-prev-overtime` (`/daily/overtime?workDate=...`) tampil saat `previousWorkdayOvertimeReminder.eligible = true`, dan tidak tampil saat `null`.
     - `OvertimeReportView.spec.ts`: membaca query `?workDate=2026-12-22` saat mount untuk memanggil `/daily/overtime/context?workDate=2026-12-22` dan menampilkan teks batas jam `09:30 WIB` pada `overtime-window-badge`.

---

### Butir 2.7 — Aturan Multi-Laporan pada `Laporan Lembur` di Tanggal Kerja Sama (`+5` Lembur Maks. 1x/Hari, Jam Beririsan Tidak Memblokir, & Tata Letak Layar Bersih)

#### Masalah Saat Ini
1. **Tambahan `+5 poin` lembur masih dihitung per laporan (`point-ledger-engine.service.ts:2977-2993`):**
   - Setiap kali karyawan mengirim laporan lembur pada tanggal yang sama (batas maksimal `5` laporan per tanggal kerja), sistem selalu membuat 1 entri `OVERTIME_BONUS` (`+5 poin`) baru dengan kunci `overtime:overtime_reports:${report.id}`.
   - Akibatnya, jika karyawan mengerjakan 3 tugas dalam 1 malam lembur, ia mengajukan `3 × +5 = +15 poin` lembur untuk malam yang sama, dan atasan harus menolak manual klaim `+5` kedua dan ketiga. Padahal hasil kerja tiap tugas sudah dihitung terpisah melalui poin dasar (`Low`/`Medium`/`High`/`Very High`) dan bonus prioritasnya.
2. **Kebutuhan kerja nyata lembur paralel & pelaporan sekaligus di akhir:**
   - Dalam 1 malam lembur penuh (misalnya pukul `17:30–00:00`), karyawan kerap mengerjakan lebih dari 1 tugas berbeda secara bergantian/paralel lalu baru melaporkannya satu per satu di akhir (pukul `00:00` atau besok pagi sebelum `09:30 WIB`).
   - Memaksa blokir keras saat jam antar-laporan beririsan justru mendorong karyawan mengarang pembagian jam buatan. Karena `+5` lembur dibatasi maksimal `1x` per hari kerja, jam beririsan tidak dapat menggandakan poin lembur — cukup diberi catatan info ringan pada layar pemeriksaan atasan agar konteksnya transparan.
3. **Tampilan setelah kirim laporan pertama terasa membingungkan (`OvertimeReportView.vue`):**
   - Begitu karyawan menekan `Kirim Laporan Lembur`, formulir kosong langsung tetap terbuka penuh di bagian atas, sementara daftar **`Laporan Lembur Terkirim`** berada di bawah. Secara visual terasa seperti kiriman belum tersimpan atau pengguna diminta mengisi ulang.

#### Keputusan Desain Baku
1. **Tetap izinkan lebih dari 1 laporan lembur di tanggal kerja sama** (maksimal `5` laporan untuk tugas berbeda; tugas yang sama tetap tidak bisa dikirim ulang).
2. **Jam lembur yang beririsan tetap diizinkan (tidak memblokir pengiriman):**
   - Validasi durasi per laporan tetap `15 menit – 12 jam`.
   - Karyawan tetap leluasa mengirim seluruh laporan lembur sekaligus di akhir malam (`00:00`) atau besok pagi sebelum batas susulan `09:30 WIB` sesuai jam kerja sebenarnya.
   - Jika rentang jam (`startTime`–`endTime`, termasuk lintas tengah malam) beririsan dengan laporan lembur lain milik karyawan yang sama pada tanggal yang sama, tampilkan **catatan info ringan** di **`Pemeriksaan Poin Tim`** agar atasan mengetahui pekerjaan dilakukan paralel/bergantian.
3. **Tambahan `+5 poin` lembur dibatasi maksimal 1 kali per hari kerja (tanpa perubahan `schema.prisma`):**
   - Laporan lembur pertama di suatu tanggal kerja membawa `overtimeApprovalStatus = PENDING` dan membuat 1 entri `+5 poin` (`OVERTIME_BONUS`).
   - Laporan lembur ke-2 dst. pada tanggal kerja yang sama (selama sudah ada laporan lain di tanggal tersebut dengan `overtimeApprovalStatus` berstatus `PENDING` atau `APPROVED`) diset **`overtimeApprovalStatus = NOT_REQUIRED`** dan **tidak membuat entri `OVERTIME_BONUS` lagi**.
   - Laporan ke-2 dst. tetap menghitung **poin dasar hasil kerja** dan **bonus prioritas** (jika tuntas tepat waktu) seperti biasa.
   - **Pengaman penghapusan laporan pertama:** jika karyawan menghapus sendiri laporan lembur pertama (selama belum diperiksa atasan) sementara masih ada laporan lembur lain di tanggal sama yang sebelumnya berstatus `overtimeApprovalStatus = NOT_REQUIRED`, sistem otomatis memindahkan hak klaim `+5` (`overtimeApprovalStatus = PENDING` + entri ledger `OVERTIME_BONUS` `+5`) ke laporan lembur terawal yang tersisa pada tanggal tersebut agar hak `1x/hari` tidak hilang.
   - **Pengaman penghapusan laporan ke-2 dst.:** laporan dengan `overtimeApprovalStatus = NOT_REQUIRED` tetap boleh dihapus sendiri oleh karyawan selama `weightApprovalStatus` belum `APPROVED` atau `REJECTED`.
4. **Tata letak layar `Laporan Lembur` yang lebih jelas pasca-kirim:**
   - Jika pada tanggal terpilih **belum ada** laporan terkirim (`submittedReports.length === 0`): tampilkan formulir pengisian langsung seperti biasa.
   - Jika pada tanggal terpilih **sudah ada `≥ 1`** laporan terkirim:
     - Tampilkan panel **`Laporan Lembur Terkirim (N)`** **di bagian atas** (tepat di bawah `Langkah 1 — Pilih Tanggal Lembur`) agar hasil kiriman langsung terlihat.
     - Bungkus formulir pengisian laporan tambahan di balik tombol **`+ Tambah Laporan Lembur Lain`** (tampil selama `submittedReports.length < 5` dan tanggal masih `isEligible`, serta dapat ditutup kembali lewat tombol **`Tutup Formulir`**; otomatis terlipat lagi setelah kirim berhasil).

#### Spesifikasi Penerapan Konkret (Tanpa Perubahan `schema.prisma`)
1. **Backend — `backend/src/daily/services/overtime-report.service.ts`:**
   - Di `getContext`:
     - Tambahkan field **`hasDailyOvertimeBonusClaimed: boolean`** bernilai `true` apabila pada `selectedWorkDate` sudah ada minimal 1 `overtimeReport` dengan `overtimeApprovalStatus` berstatus `PENDING` atau `APPROVED`.
   - Di `createOvertimeReport`:
     - Cek `const alreadyHasDailyOvertimeClaim = (record.overtimeReports || []).some((r: any) => r.overtimeApprovalStatus === PointApprovalStatus.PENDING || r.overtimeApprovalStatus === PointApprovalStatus.APPROVED);`.
     - Tetapkan `overtimeApprovalStatus = alreadyHasDailyOvertimeClaim ? PointApprovalStatus.NOT_REQUIRED : PointApprovalStatus.PENDING`.
   - Di `deleteOvertimeReport`:
     - Perbaiki kondisi `stillPending` agar mengizinkan hapus selama **kedua** status (`overtimeApprovalStatus` dan `weightApprovalStatus`) masih termasuk `[PointApprovalStatus.PENDING, PointApprovalStatus.NOT_REQUIRED]` (belum `APPROVED`/`REJECTED`).
     - Di dalam transaksi, apabila laporan yang dihapus sebelumnya memiliki `overtimeApprovalStatus === PointApprovalStatus.PENDING`, cari laporan lembur terawal yang tersisa pada `existing.dailyRecordId` dengan `overtimeApprovalStatus === PointApprovalStatus.NOT_REQUIRED`; jika ditemukan, ubah `overtimeApprovalStatus`-nya menjadi `PointApprovalStatus.PENDING` lalu panggil pembuatan/rekonsiliasi entri `OVERTIME_BONUS` `+5` untuk laporan pengganti tersebut.
2. **Backend — `backend/src/points/services/point-ledger-engine.service.ts` (`processOvertimeReportSubmitted`):**
   - Buat entri `OVERTIME_BONUS` (`+5`) **hanya** jika `report.overtimeApprovalStatus === PointApprovalStatus.PENDING` **dan** belum ada entri `OVERTIME_BONUS` aktif (`PENDING_MANAGER_REVIEW` atau `APPROVED`) milik `report.userId` pada `workDateStr` dari laporan lain.
   - Tambahkan helper/method aman `ensureDailyOvertimeBonusEntry(overtimeReportId)` (atau izinkan `processOvertimeReportSubmitted` dipanggil idempoten) untuk mendukung pemindahan otomatis `+5` saat laporan pertama dihapus.
3. **Backend — `backend/src/points/services/point-reviews.service.ts`:**
   - Pada pemetaan `overtime_reports` di `getPendingDailyReviewCards`:
     - Ubah `isOvertimeClaim` dari hardcoded `true` menjadi `ot.overtimeApprovalStatus !== PointApprovalStatus.NOT_REQUIRED` (sehingga laporan ke-2 dst. tidak memunculkan tombol setujui/tolak `+5` yang tidak relevan).
     - Tambahkan pengecekan irisan rentang waktu antar `overtimeReports` pada `rec.overtimeReports` di tanggal yang sama (menghitung menit mulai–selesai dengan dukungan lewat tengah malam `endMin <= startMin ? endMin + 1440 : endMin`), lalu kirimkan `hasOverlappingOvertimeHours: boolean` dan `overlappingOvertimeNote: string | null` (contoh: *"Jam lembur (18:00–21:00 WIB) beririsan dengan laporan lembur lain di tanggal yang sama (dikerjakan paralel/bergantian)."*).
     - Sertakan `overtimeBonusCoveredByOtherReport: ot.overtimeApprovalStatus === PointApprovalStatus.NOT_REQUIRED`.
4. **Frontend — `frontend/src/views/daily/OvertimeReportView.vue`:**
   - Tambahkan state `showAddForm = ref(true)` yang di-set `submittedReports.value.length === 0` setiap selesai `loadContext` (termasuk setelah kirim sukses).
   - Susun ulang tampilan saat `submittedReports.length > 0`:
     - Panel **`Laporan Lembur Terkirim ({{ submittedReports.length }})`** tampil lebih dulu di atas.
     - Tampilkan bar aksi tombol **`+ Tambah Laporan Lembur Lain`** (`data-testid="btn-toggle-add-overtime"`) jika `submittedReports.length < 5 && selectedDateStatus?.isEligible`; ketika diklik, tampilkan formulir `Langkah 2` dengan tombol **`Tutup Formulir`**.
   - Di dalam formulir, bila `hasDailyOvertimeBonusClaimed === true`, tampilkan kotak info singkat (`data-testid="ot-daily-bonus-already-claimed-info"`):
     *"Tambahan lembur +{{ pointSystem.overtimeBonusPoints }} poin untuk tanggal ini sudah tercatat pada laporan sebelumnya. Laporan tambahan ini tetap menghitung poin dasar hasil kerja dan bonus prioritas (bila tuntas), tanpa tambahan +{{ pointSystem.overtimeBonusPoints }} lembur berulang."*
   - Pada kartu `submittedReports`:
     - Jika `r.overtimeApprovalStatus === 'NOT_REQUIRED'`, tampilkan badge informatif **`Lembur: +{{ pointSystem.overtimeBonusPoints }} Tercakup di Laporan Lain`**.
     - Tombol **`Hapus`** tampil selama `r.overtimeApprovalStatus !== 'APPROVED' && r.overtimeApprovalStatus !== 'REJECTED' && r.weightApprovalStatus !== 'APPROVED' && r.weightApprovalStatus !== 'REJECTED'`.
5. **Frontend — `frontend/src/views/points/PointReviewsView.vue`:**
   - Jika `item.hasOverlappingOvertimeHours` bernilai `true`, tampilkan catatan info ringan (`data-testid="overtime-overlap-info"`): `{{ item.overlappingOvertimeNote }}`.
   - Jika `item.overtimeBonusCoveredByOtherReport` bernilai `true`, tampilkan label keterangan singkat bahwa tambahan `+5` lembur hari itu sudah tercakup di laporan lembur pertama (tanpa tombol setujui/tolak `+5`).
6. **Unit Test (`overtime-report.service.spec.ts`, `point-ledger-engine.service.spec.ts`, `point-reviews.service.spec.ts`, `OvertimeReportView.spec.ts`, `PointReviewsView.spec.ts`):**
   - Backend:
     - Laporan lembur ke-1 di tanggal sama mendapat `overtimeApprovalStatus = PENDING` + entri `OVERTIME_BONUS` (`+5`), sedangkan laporan ke-2 mendapat `overtimeApprovalStatus = NOT_REQUIRED` + `0` entri `OVERTIME_BONUS` baru (poin dasar/prioritas tetap tercatat).
     - Jam lembur beririsan pada 2 laporan di tanggal sama tetap diterima di `createOvertimeReport` dan memunculkan `hasOverlappingOvertimeHours: true` di `getPendingDailyReviewCards`.
     - Menghapus laporan ke-1 (saat masih `PENDING`) otomatis memindahkan `overtimeApprovalStatus = PENDING` + entri `+5` ke laporan ke-2 yang tersisa; laporan ke-2 dengan `overtimeApprovalStatus = NOT_REQUIRED` juga bisa dihapus sebelum diperiksa.
   - Frontend:
     - `OvertimeReportView.spec.ts`: saat `submittedReports.length >= 1`, kartu terkirim tampil dulu dan form terlipat di balik `btn-toggle-add-overtime`; saat dibuka ketika `hasDailyOvertimeBonusClaimed: true`, banner `ot-daily-bonus-already-claimed-info` tampil.
     - `PointReviewsView.spec.ts`: menampilkan `overtime-overlap-info` ketika `hasOverlappingOvertimeHours: true` dan tidak menampilkan tombol klaim `+5` saat `overtimeBonusCoveredByOtherReport: true`.

---

### Butir 2.8 — Perbaikan Jarak Tombol pada Spanduk Terkunci `EOD Outcome` & Penyeragaman `.submitted-banner-actions`

#### Masalah Saat Ini & Bukti Langsung
- Pada layar **`EOD Outcome`** (`frontend/src/views/daily/EodOutcomeView.vue`), ketika EOD sudah terkirim (`hasSubmittedEod`, baris `1204–1216`) maupun saat terkunci lewat jam batas (`isEodLocked`, baris `1231–1243`), tombol **`Ajukan Koreksi EOD`** dan **`Ada lembur malam ini? Buka Laporan Lembur`** terletak di dalam `<div class="submitted-banner-actions">`.
- Di CSS (`EodOutcomeView.vue` baris `2517–2519`), kelas `.submitted-banner-actions` hanya berisi `margin-top: 4px;` tanpa `display: flex`, `gap`, maupun `flex-wrap: wrap`.
- Akibatnya kedua tombol tampil sangat mepet (hanya berjarak spasi bawaan HTML ~3px secara horizontal, dan menempel `0px` secara vertikal saat turun baris pada layar sempit/ponsel). Sementara pada panel sukses pasca-kirim (`EodOutcomeView.vue` baris `2216`), spasi tombol sebelumnya dipasang secara darurat lewat `style="display: flex; gap: 0.75rem; flex-wrap: wrap;"` yang tidak konsisten dengan spanduk atas.
- Kelas `.submitted-banner-actions` yang sama juga ada pada `MorningCommitmentView.vue` (baris `2843`) dan `AdditionalWorkView.vue` (baris `2046`) dengan isi yang sama (`margin-top: 4px;` saja).

#### Spesifikasi Penerapan Konkret
1. **`frontend/src/views/daily/EodOutcomeView.vue`:**
   - Perbarui definisi CSS `.submitted-banner-actions` (baris ~2517) menjadi:
     ```css
     .submitted-banner-actions {
       display: flex;
       flex-wrap: wrap;
       align-items: center;
       gap: 10px;
       margin-top: 8px;
     }
     ```
   - Hapus atribut inline `style="display: flex; gap: 0.75rem; flex-wrap: wrap;"` pada `<div class="submitted-banner-actions">` di panel sukses pasca-kirim (baris ~2216) agar ketiga blok tombol spanduk (`hasSubmittedEod`, `isEodLocked`, dan `isSubmittedSuccess`) memakai 1 aturan CSS yang konsisten dan rapi di layar desktop maupun ponsel.
2. **Penyeragaman Preventif pada Halaman Harian Sejajar (`MorningCommitmentView.vue` baris ~2843 & `AdditionalWorkView.vue` baris ~2046):**
   - Terapkan properti `.submitted-banner-actions` yang sama (`display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 8px;`) agar seluruh tombol aksi di dalam spanduk halaman `My Today` memiliki jarak yang konsisten apabila sewaktu-waktu berisi lebih dari 1 tombol.

---

### Butir 2.9 — Penyederhanaan Label Mode Waktu pada Kartu `Blocker Saya` (Tampilkan Hanya Saat `Darurat 24/7`)

#### Masalah Saat Ini & Bukti Langsung
- Pada tab **`Blocker Saya`** (`frontend/src/views/blockers/RaiseBlockerView.vue` baris `2081–2092`), setiap kartu tiket non-darurat (`slaClockMode !== 'EMERGENCY_24_7'`) menampilkan label pill berwarna biru bertuliskan **`Jam Kerja`**.
- Karena hampir seluruh tiket harian memakai mode jam kerja standar (`09:00–17:00 WIB`, hitungan waktu berhenti sementara di luar jam kantor/hari libur), memunculkan label biru **`Jam Kerja`** pada setiap kartu justru menambah kepadatan visual di kanan atas kartu dan membuat pengguna bertanya-tanya apa arti tulisan *"Jam Kerja"* tersebut.
- Mode waktu pada kartu ringkas pelapor cukup disorot bila tiketnya bersifat **pengecualian khusus (`Darurat 24/7`)** dengan warna **merah** (`.sla-mode-pill.emergency`: latar `#FEE2E2`, teks `#991B1B`, garis tepi `#FCA5A5`), bukan warna biru.

#### Spesifikasi Penerapan Konkret
1. **`frontend/src/views/blockers/RaiseBlockerView.vue`:**
   - Hapus blok `<span v-else class="pill sla-mode-pill business">Jam Kerja</span>` (baris `2087–2092`) serta aturan CSS `.sla-mode-pill.business` yang tidak lagi terpakai (baris `3243–3247`).
   - Pertahankan **hanya** label merah **`Darurat 24/7`** (`v-if="b.slaClockMode === 'EMERGENCY_24_7'"`, `.sla-mode-pill.emergency` merah `#FEE2E2` / `#991B1B` / `#FCA5A5`) disertai atribut `title="Hitungan batas waktu berjalan nonstop 24 jam termasuk di luar jam kantor dan hari libur"` agar artinya langsung jelas saat kursor diarahkan.
   - *(Catatan: pada panel detail kanan **`Antrean Blocker`** di `BlockerQueueView.vue` baris `1768–1790`, keterangan lengkap `Jam Kerja (09:00–17:00 WIB)` dan `Jeda Luar Jam Kantor` tetap dipertahankan karena di layar tersebut PIC dan atasan perlu melihat jam operasional aktif dan dapat menggunakan tombol `Ubah Mode Waktu`.)*
2. **Unit Test (`frontend/src/views/blockers/RaiseBlockerView.spec.ts`):**
   - Tambahkan verifikasi bahwa pada tab **`Blocker Saya`**, kartu tiket dengan `slaClockMode: 'BUSINESS_HOURS'` **tidak** menampilkan label `Jam Kerja` (`.sla-mode-pill.business` tidak ada), sedangkan kartu tiket dengan `slaClockMode: 'EMERGENCY_24_7'` menampilkan label merah `.sla-mode-pill.emergency` bertuliskan **`Darurat 24/7`**.

---

### Butir 2.10 — Perbaikan Pemotongan Judul Blocker 50 Karakter & Duplikasi Subjudul pada Tiket Tanpa Format `[Judul] Deskripsi`

#### Masalah Saat Ini & Bukti Langsung
1. Di formulir **`Lapor Blocker`** (`RaiseBlockerView.vue`), pengguna mengisi 2 kolom: **`Judul Kendala *`** dan **`Deskripsi Kendala & Upaya Mandiri *`**, yang disimpan ke kolom `description` dalam format `[Judul] Deskripsi`.
2. Namun apabila terdapat tiket lama atau data awal yang kolom `description`-nya ditulis polos tanpa awalan `[...]` — seperti tiket contoh **`CI runner mengalami Out Of Memory (OOM) saat proses bundle minification`** di `backend/prisma/seed.ts` (baris `1209`, berbeda dari 6 tiket contoh lainnya yang memakai `[Judul] Deskripsi`) — fungsi `parseBlockerTextParts` di `frontend/src/utils/blockerStatus.ts` (baris `477–481`) mengembalikan:
   - `title: withoutExpectation.slice(0, 50)` → memotong mentah di huruf ke-50 tepat di tengah kata (`"CI runner mengalami Out Of Memory (OOM) saat prose"`),
   - `body: withoutExpectation` → mengulang kalimat utuh yang sama persis di bawah judul.
3. Akibatnya di tab **`Blocker Saya`** (`RaiseBlockerView.vue` baris `2099–2100`), judul tampil terpotong janggal dan teksnya muncul dua kali, serta di pemanggil lain (`BlockerDependencyPanel.vue:119`, `BlockerPauseModal.vue:59`, `RaiseBlockerView.vue:144` & `1901`) judul tiket tanpa `[...]` juga ikut terpotong di tengah kata.

#### Spesifikasi Penerapan Konkret
1. **`frontend/src/utils/blockerStatus.ts` (`parseBlockerTextParts`, baris `477–481`):**
   - Ubah cabang fallback untuk teks tanpa awalan `[...]` agar **tidak memotong 50 karakter** dan **tidak menduplikasi teks ke `body`**:
     ```ts
     return {
       title: withoutExpectation || 'Laporan Kendala',
       body: '',
       expectedHelp,
     };
     ```
2. **`frontend/src/views/blockers/RaiseBlockerView.vue`:**
   - Pada kartu **`Blocker Saya`** (baris `2100`): ubah `<p class="blocker-item-desc">{{ getTicketDescription(b) }}</p>` menjadi `<p v-if="getTicketDescription(b)" class="blocker-item-desc">{{ getTicketDescription(b) }}</p>` agar tidak menyisakan paragraf kosong bila `body` kosong.
   - Pada `openEditModal` (baris `1098–1110`): pastikan saat mengedit tiket lama tanpa `[...]` (`parts.body === ''`), `editDescription.value = parts.body || parts.title;` sehingga kolom wajib **`Deskripsi Kendala & Upaya Mandiri *`** di modal edit tetap terisi (tidak kosong).
3. **`frontend/src/views/blockers/BlockerQueueView.vue` (`parseTicketContent`, baris `540–558`):**
   - Sederhanakan agar langsung mengembalikan `parseBlockerTextParts(raw)` tanpa logika duplikat cabang `raw.startsWith('[')` karena `parseBlockerTextParts` kini sudah mengembalikan `title` utuh dan `body: ''` secara konsisten.
4. **`backend/prisma/seed.ts` (baris `1209` & `1625`):**
   - Seragamkan tiket contoh `CI runner OOM` agar memakai format `[Judul] Deskripsi` yang konsisten dengan 6 tiket contoh lainnya:
     `'[CI Runner Mengalami Out Of Memory (OOM) saat Build Frontend] Runner pipeline sering kehabisan memori saat proses bundle minification sehingga menghambat rilis modul navigasi responsif.'`
   - Selaraskan baris `updateMany` pada `seed.ts` (baris `1625`) agar mencocokkan teks deskripsi terbaru tersebut.
5. **Unit Test (`frontend/src/views/blockers/RaiseBlockerView.spec.ts`):**
   - Tambahkan pengujian bahwa tiket dengan `description` polos tanpa `[...]` sepanjang `> 50` karakter ditampilkan utuh di `.blocker-item-title` tanpa terpotong di huruf ke-50 dan tidak merender duplikat `.blocker-item-desc`, sementara tiket berformat `[Judul] Deskripsi` tetap memisahkan judul dan isi deskripsi dengan benar.

---

### Butir 2.11 — Perombakan UX Tab `Pemeriksaan Harian` (`/points/reviews`): Keterangan Mode Aktif & Label `Perlu dicek:`, Daftar Kiri + Detail Kanan, 1 Kartu Terpisah per Pengajuan, & Penghapusan Banner Aturan Anti-Poin Ganda Blocker

#### Masalah Saat Ini & Bukti Langsung (`PointReviewsView.vue` & `point-reviews.service.ts`)
1. **Tidak ada penjelasan alasan suatu item muncul & apa yang harus dicek atasan (`PointReviewsView.vue`):**
   - Pada mode aktif saat ini (`MODE_1_MANUAL`, sesuai kesepakatan Rapat Presentasi #3 sampai Mode 2 AI selesai di Fase 4), seluruh tugas harian masuk ke antrean `Pemeriksaan Poin Tim`.
   - Namun halaman tidak menjelaskan mode apa yang sedang berjalan, dan tiap kartu pengajuan tidak memberi tahu atasan **mengapa item itu muncul** atau **unsur apa yang perlu diperiksa** (apakah pemeriksaan bobot rutin Mode Manual, bobot `Very High`, klaim lembur, atau kuota `Prioritas Tinggi` terlampaui).
2. **Kotak banner info aturan anti-poin ganda Blocker berlebihan & tidak perlu bagi reviewer (`PointReviewsView.vue` baris `1035–1040`):**
   - Saat ini, setiap tugas yang menautkan Blocker selalu memunculkan kotak banner penuh bertuliskan: *"Tugas ini tertaut ke tiket Blocker. Sistem otomatis menerapkan aturan anti-poin dasar ganda (diambil nilai tertinggi) sambil tetap menjaga +5 Lembur/Tanggal Merah bila disetujui."*
   - Padahal perhitungan anti-poin ganda **sepenuhnya diurus otomatis oleh sistem** (reviewer tidak punya aksi atau keputusan apa pun terkait itu). Memunculkan kotak banner panjang seperti buku aturan pada setiap tugas — bahkan saat poin Blocker belum cair dan saat tugas tersebut bukan lembur/tanggal merah — justru membuat layar penuh dan membingungkan reviewer.
   - Satu-satunya kondisi ketika reviewer perlu tahu adalah **apabila poin Blocker sudah cair lebih dulu** sehingga estimasi poin dasar tugas harian tersebut otomatis berkurang atau menjadi `+0` (agar reviewer tidak mengira angka `+0` pada tugas `Selesai` adalah error).
3. **Batas antar pengajuan tugas sulit dilihat & terlihat campur aduk (`PointReviewsView.vue` baris `2008–2020`):**
   - Seluruh tugas milik 1 karyawan ditumpuk dalam 1 kotak putih panjang (`.review-card`) dan antar item (`.task-row`) hanya dipisahkan garis abu-abu tipis (`border-bottom: 1px solid #DCE7E2`).
   - Karena di dalam setiap tugas sudah terdapat kotak putih (`Bukti Pekerjaan`) dan kotak abu-abu (`1. Bobot Pekerjaan`), garis tipis 1px antar item tenggelam secara visual sehingga pengguna kesulitan melihat di mana satu pengajuan berakhir dan pengajuan berikutnya dimulai.
4. **Semua karyawan dijejer panjang ke bawah (`cards-stack`):**
   - Saat ada 2 karyawan saja, halaman sudah memanjang sangat jauh ke bawah. Jika seorang Head atau Direktur memiliki 5–12 karyawan yang menunggu pemeriksaan di hari yang sama, layar menjadi sangat panjang dan melelahkan untuk digulir.

#### Keputusan Desain (Selaras Rapat #3 & Siap Transisi ke Fase 4 AI)
- **Tetap mempertahankan perilaku Mode 1 (`MODE_1_MANUAL`)** sesuai kesepakatan Rapat Presentasi #3 untuk sementara hingga Fase 4 (`MODE_2_AI`) selesai dibangun, sehingga celah pemilihan bobot `High` harian tanpa AI tetap terjaga dan atasan dapat menyamakan standar divisi lewat `Revisi Bobot` + `Simpan ke Daftar Contoh Acuan Divisi`.
- **Menghilangkan kebingungan pengguna** dengan menampilkan keterangan mode aktif di bagian atas tab dan alasan pengecekan (`Perlu dicek: ...`) secara eksplisit pada setiap kartu pengajuan — struktur data `validationMode` dan `reviewReasons[]` ini langsung siap dipakai ulang saat Mode 2 AI aktif di Fase 4 nanti.

#### Spesifikasi Penerapan Konkret (Tanpa Perubahan `schema.prisma`)
1. **Backend — `backend/src/points/services/point-reviews.service.ts` (`getPendingDailyReviewCards`):**
   - Tambahkan `validationMode: pointCfg.validationMode || 'MODE_1_MANUAL'` pada respons `getPendingDailyReviewCards` (berdampingan dengan `cards`, `totalCards`, `totalPendingItems`, dan `policyTimeBonus`).
   - Pada setiap item di `buildItemPayload`, bangun array **`reviewReasons: string[]`** secara deterministik:
     - Jika `item.weightApprovalStatus === PointApprovalStatus.PENDING`:
       - Bila `(item.approvedWeight || item.weight) === WorkWeight.VERY_HIGH`: tambahkan `'Bobot Very High wajib diperiksa atasan'`.
       - Bila `entityType === 'additional_works' && item.priorityLevel === TaskPriorityLevel.HIGH && meta.exceededSelfHighQuota`: tambahkan `'Prioritas Tinggi melebihi kuota 2/hari mandiri'`.
       - Bila belum ada alasan khusus bobot (pada `MODE_1_MANUAL`): tambahkan `'Kesesuaian bobot harian (Mode Manual Atasan)'`.
     - Jika `item.overtimeApprovalStatus === PointApprovalStatus.PENDING`: tambahkan `` `Klaim Lembur (+${policyTimeBonus.overtimeBonusPoints} poin)` ``.
     - Jika `item.holidayApprovalStatus === PointApprovalStatus.PENDING`: tambahkan `` `Klaim Kerja Tanggal Merah (+${policyTimeBonus.holidayWorkBonusPoints} poin)` ``.
     - Jika `hasRecurringOvertimeWarning`: tambahkan `'Klaim lembur/tanggal merah berulang pada tugas berlanjut'`.
     - Cadangan jika kosong: `['Pemeriksaan pengajuan harian']`.
   - Untuk item yang memiliki `resolvingBlockerId` (`hasLinkedBlocker === true`), sertakan juga:
     - `linkedBlockerCode`: `#BLK-${String(resolvingBlockerId).slice(0, 6).toUpperCase()}`
     - `blockerPointsAlreadyEarned`: total poin dasar Blocker (`BLOCKER_PIC` / `BLOCKER_SUPPORT`, tidak termasuk bonus cepat tanggap/lintas divisi) yang sudah berstatus `APPROVED` milik karyawan tersebut untuk `resolvingBlockerId` (`0` apabila tiket Blocker belum selesai/cair).
2. **Frontend — Keterangan Mode Aktif & Label `Perlu dicek:` (`PointReviewsView.vue`):**
   - Simpan `activeValidationMode = ref<'MODE_1_MANUAL' | 'MODE_2_AI'>('MODE_1_MANUAL')` dari respons `/points/reviews/pending`.
   - Tampilkan 1 baris info ringkas (`data-testid="review-validation-mode-banner"`) di atas tata letak 2 kolom tab `Pemeriksaan Harian`:
     - Saat **`MODE_1_MANUAL`**: *"Mode aktif: **Pemeriksaan Manual Atasan** — seluruh pengajuan bobot pekerjaan dan klaim lembur/tanggal merah tim masuk ke antrean ini untuk disetujui atau disesuaikan bobotnya."*
     - Saat **`MODE_2_AI`**: *"Mode aktif: **Bantuan AI** — tugas biasa yang sesuai saran AI sudah otomatis sah; daftar di bawah hanya menampilkan pengajuan yang memerlukan pengecekan atasan."*
   - Pada setiap kartu pengajuan tugas, tampilkan baris ringkas **`Perlu dicek:`** (`data-testid="task-review-reasons-${item.entityId}"`) yang merender daftar `item.reviewReasons` dipisahkan titik tengah (`·`) — dengan fungsi cadangan aman di frontend apabila mock/data lama belum mengirim `reviewReasons` sehingga label tetap selalu terisi akurat.
3. **Frontend — Penghapusan Banner Panjang Anti-Poin Ganda Blocker (`PointReviewsView.vue`):**
   - **Hapus sepenuhnya** kotak banner `data-testid="k07-blocker-info"` dari `PointReviewsView.vue` (perhitungan tetap berjalan otomatis di mesin belakang tanpa membebani layar reviewer).
   - Sebagai konteks yang ringkas dan tidak mengganggu:
     - Pada deretan label pill atas kartu tugas (sejajar `Proyek WP-CORE`), tampilkan label kecil **`Blocker Dikerjakan: {{ item.linkedBlockerCode }}`** (`data-testid="review-blocker-pill"`, muncul jika `item.hasLinkedBlocker && item.linkedBlockerCode`).
     - **Hanya apabila `item.blockerPointsAlreadyEarned > 0`** (poin Blocker memang sudah cair lebih dulu dan otomatis memengaruhi estimasi poin tugas ini, mis. menjadi `+0` atau selisihnya), tampilkan 1 baris catatan faktual ringkas di dekat estimasi poin (`data-testid="blocker-points-adjusted-note"`):
       > *"Poin dasar otomatis disesuaikan sistem (karyawan sudah menerima +{{ item.blockerPointsAlreadyEarned }} poin dari penyelesaian {{ item.linkedBlockerCode }})."*
     - Apabila `item.blockerPointsAlreadyEarned === 0` (poin Blocker belum cair): **tidak tampil banner maupun catatan tambahan apa pun** — cukup label pill `Blocker Dikerjakan: #BLK-...` di baris atas.
4. **Frontend — Tata Letak 2 Kolom (Daftar Kiri + Detail Kanan) & 1 Kartu Mandiri per Pengajuan (`PointReviewsView.vue`):**
   - Tambahkan state `selectedDailyRecordId = ref<string | null>(null)` dan `selectedDailyCard = computed(...)`:
     - Otomatis memilih kartu pertama (`dailyCards.value[0].dailyRecordId`) saat data selesai dimuat, saat filter pencarian berubah, atau saat seluruh item pada karyawan yang sedang dipilih selesai disetujui sehingga kartu tersebut hilang dari daftar.
     - Jika karyawan yang sedang dipilih masih ada di daftar setelah persetujuan 1 item, pertahankan pilihan pada `selectedDailyRecordId` tersebut agar fokus pemeriksa tidak melompat.
   - **Struktur Kolom Kiri (`.daily-master-col`, lebar `320px`, `position: sticky; top: 16px` pada desktop `> 960px`, gulir internal bila daftar panjang):**
     - Memuat kotak pencarian (`Cari nama karyawan, jabatan, atau divisi...`) dan tombol `Cari` di bagian atas kolom kiri.
     - Menampilkan daftar kartu ringkas (`data-testid="daily-queue-item-${card.dailyRecordId}"`) per **(Karyawan + Tanggal Kerja)** berisi:
       - Nama lengkap karyawan, jabatan · divisi, dan tanggal (`Rab, 23 Des 2026`).
       - Ringkasan hitungan singkat dalam pill kecil: jumlah bobot menunggu (`5 Bobot`), jumlah klaim lembur/tanggal merah bila `> 0` (`1 Lembur`), serta tanda peringatan singkat bila ada lembur berulang atau kuota prioritas berlebih.
     - Item yang sedang dipilih diberi status aktif yang tegas (`background: #E6F4EE`, `border-color: #00674D`, garis aksen kiri hijau `3px`).
   - **Struktur Kolom Kanan (`.daily-detail-col`, `flex: 1; min-width: 0;`, membungkus `data-testid="daily-card-${selectedDailyCard.dailyRecordId}"`):**
     - **Header Ringkas Orang Terpilih (1 kotak tersendiri di bagian atas panel kanan):** Nama lengkap, Jabatan · Divisi · Tanggal, ringkasan menunggu, tombol **`Setujui Sekaligus Pengajuan Hari Ini`** (`data-testid="approve-all-btn-${selectedDailyCard.dailyRecordId}"`), serta spanduk `displaced-commitment-info` (bila ada).
     - **Daftar Pengajuan Tugas — 1 Kartu Mandiri per Item (`.task-cards-list`, `display: flex; flex-direction: column; gap: 14px;`):**
       - Setiap pengajuan tugas (`data-testid="task-item-${item.entityId}"`) dirender sebagai **kartu tersendiri yang terpisah tegas** di atas latar halaman (`background: #FFFFFF`, `border: 1px solid #C5D6CF`, `border-radius: 12px`, `padding: 16px 18px`, `box-shadow: 0 1px 3px rgba(14, 33, 27, 0.05)`), bukan lagi baris tipis di dalam 1 kotak besar.
       - Bagian paling atas tiap kartu menampilkan penanda urutan jelas **`Pengajuan {{ idx + 1 }} dari {{ selectedDailyCard.items.length }}`** (`data-testid="task-order-badge-${item.entityId}"`) di samping label jenis tugas (`Komitmen Pagi #1`, `Pekerjaan Tambahan`, `Laporan Lembur`), status hasil, prioritas, proyek, dan pemberi tugas.
       - Di dalam kartu tersusun rapi dari atas ke bawah: judul & catatan hasil → baris **`Perlu dicek:`** → spanduk peringatan (lembur berulang, kuota prioritas berlebih + tombol `Turunkan ke Normal`, jam lembur beririsan) → `Bukti Pekerjaan` → kotak keputusan `1. Bobot Pekerjaan` (beserta catatan 1 baris `blocker-points-adjusted-note` khusus jika `blockerPointsAlreadyEarned > 0`) & `2. Klaim Lembur/Tanggal Merah`.
   - **Lebar Container & Responsivitas:**
     - Lebarkan `.page-content` menjadi `max-width: 1280px` agar tata letak 2 kolom (`320px` + detail kanan dengan `Bukti Pekerjaan` berdampingan) tetap lega dan nyaman dibaca di layar laptop/desktop.
     - Pada layar `≤ 960px`, grid `.daily-split-layout` otomatis berubah menjadi **1 kolom** (daftar ringkas karyawan di atas dengan tinggi terbatas dan gulir rapi, lalu panel kartu detail orang terpilih tepat di bawahnya).
5. **Unit Test (`point-reviews.service.spec.ts` & `PointReviewsView.spec.ts`):**
   - Backend (`point-reviews.service.spec.ts`): memverifikasi `getPendingDailyReviewCards` mengembalikan `validationMode`, `reviewReasons` yang akurat (untuk tugas rutin Mode 1, tugas `VERY_HIGH`, `exceededSelfHighQuota`, dan `Klaim Lembur`), serta `linkedBlockerCode` dan `blockerPointsAlreadyEarned` (`0` saat belum cair vs `> 0` saat poin Blocker sudah disetujui).
   - Frontend (`PointReviewsView.spec.ts`):
     - Memastikan spanduk mode aktif (`review-validation-mode-banner`) tampil sesuai `validationMode` (`MODE_1_MANUAL` vs `MODE_2_AI`).
     - Memastikan ketika ada 2 karyawan di daftar `Pemeriksaan Harian`, kolom kiri menampilkan keduanya (`daily-queue-item-...`), kolom kanan secara bawaan hanya menampilkan detail karyawan pertama, dan mengklik karyawan kedua di kolom kiri langsung mengganti panel kanan menjadi kartu pengajuan milik karyawan kedua.
     - Memastikan setiap pengajuan tampil dengan penanda urutan `Pengajuan 1 dari N` (`task-order-badge-...`) dan baris `Perlu dicek:` (`task-review-reasons-...`).
     - Memastikan kotak banner lama `k07-blocker-info` **sudah tidak ada**, label ringkas `review-blocker-pill` (`Blocker Dikerjakan: #BLK-...`) tampil saat `hasLinkedBlocker: true`, dan catatan 1 baris `blocker-points-adjusted-note` **hanya tampil** saat `blockerPointsAlreadyEarned > 0` (tidak tampil saat `0`).

---

### Butir 2.12 — Perbaikan Posisi & Syarat Tampil Catatan `Tugas Tertahan Blocker` pada `Rapor Poin Saya` (`MyPointsView.vue`) dan `Rekap Poin Tim` (`TeamPointsRecapView.vue`)

#### Masalah Saat Ini & Bukti Langsung
1. **Posisi tulisan mepet tepi kiri dan tepi bawah kartu (`MyPointsView.vue` baris `597–611`):**
   - Pada halaman **`Rapor Poin Saya`** (`/points/me`), kotak `.panel.target-panel` (`Rincian Target Poin Bulan YYYY-MM`) tidak memiliki ruang pinggir (`padding`) sendiri; ruang pinggir `14px 18px` hanya terpasang pada bagian judul (`.panel-head`) dan kotak rincian angka (`.target-stats-grid`).
   - Elemen `<p class="blocked-tasks-note" data-testid="my-points-blocked-tasks-note">` diletakkan langsung di dalam `.panel.target-panel` **di luar `.target-stats-grid`** dengan atribut inline `style="margin: 0.75rem 0 0; font-size: 0.8125rem; color: var(--color-text-secondary, #5B6B65);"` tanpa ruang pinggir kiri, kanan, maupun bawah.
   - Akibatnya tulisan *"3 tugas tertahan Blocker bulan ini (bebas pengurangan keterlambatan selama tertahan Blocker aktif)."* menempel langsung ke garis pinggir kiri dan garis tepi bawah kotak kartu, tidak sejajar dengan 6 kotak angka target di atasnya.
2. **Kesalahan syarat tampil keterangan `(Y hari kerja terdampak)` di `MyPointsView.vue` (baris `604`) dan `TeamPointsRecapView.vue` (baris `678`):**
   - Pada kedua halaman, syarat untuk menampilkan jumlah hari kerja terdampak saat ini tertulis:
     - `MyPointsView.vue:604`: `v-if="(report.targetDetails.blockedWorkdaysCount ?? 0) > (report.targetDetails.blockedTasksCount ?? 0)"`
     - `TeamPointsRecapView.vue:678`: `v-if="(row.blockedWorkdaysCount ?? 0) > (row.blockedTasksCount ?? 0)"`
   - Syarat tersebut keliru secara logika: apabila karyawan memiliki **3 tugas tertahan Blocker pada 1 hari kerja yang sama** (`blockedTasksCount = 3`, `blockedWorkdaysCount = 1`) — atau **1 tugas tertahan pada 1 hari kerja** (`1` dan `1`) — perbandingan `1 > 3` maupun `1 > 1` bernilai salah, sehingga keterangan **`(1 hari kerja terdampak)`** tidak ikut tampil.
   - Padahal informasi jumlah hari kerja terdampak penting ditampilkan secara konsisten di `Rapor Poin Saya`, `Rekap Poin Tim`, dan berkas ekspor CSV (`Hari Kerja Terdampak Blocker`) agar karyawan dan atasan langsung melihat berapa hari kerja yang terganggu hambatan Blocker.

#### Spesifikasi Penerapan Konkret (Tanpa Perubahan `schema.prisma` & Tanpa Perubahan Backend)
1. **`frontend/src/views/points/MyPointsView.vue`:**
   - Hapus atribut inline `style="..."` pada `<p class="blocked-tasks-note" data-testid="my-points-blocked-tasks-note">` (baris `597–611`) dan pindahkan ke aturan CSS `<style scoped>` agar sejajar persis `18px` kiri–kanan dengan `.panel-head` dan `.target-stats-grid`, memiliki pemisah rapi, serta memiliki ruang bawah yang cukup:
     ```css
     .blocked-tasks-note {
       margin: 0;
       padding: 10px 18px 14px;
       border-top: 1px solid var(--color-border-subtle, #DCE7E2);
       background: var(--color-surface-subtle, #EFF5F2);
       font-size: 12.5px;
       line-height: 1.45;
       color: var(--color-text-secondary, #5C6E68);
     }
     ```
   - Perbaiki kondisi `v-if` pada baris `604` dari `(report.targetDetails.blockedWorkdaysCount ?? 0) > (report.targetDetails.blockedTasksCount ?? 0)` menjadi **`(report.targetDetails.blockedWorkdaysCount ?? 0) > 0`** sehingga tampilan selama ada hari kerja terdampak selalu berbunyi lengkap:
     `{{ report.targetDetails.blockedTasksCount }} tugas tertahan Blocker ({{ report.targetDetails.blockedWorkdaysCount }} hari kerja terdampak) bulan ini (bebas pengurangan keterlambatan selama tertahan Blocker aktif).`
     *(Cabang `v-else` tetap dipertahankan sebagai cadangan aman bila respons lama tidak mengirim `blockedWorkdaysCount`.)*
2. **`frontend/src/views/points/TeamPointsRecapView.vue`:**
   - Perbaiki kondisi `v-if` pada baris `678` dari `(row.blockedWorkdaysCount ?? 0) > (row.blockedTasksCount ?? 0)` menjadi **`(row.blockedWorkdaysCount ?? 0) > 0`** agar keterangan `{{ row.blockedTasksCount }} tugas tertahan Blocker ({{ row.blockedWorkdaysCount }} hari kerja terdampak) bulan ini` pada baris karyawan selalu konsisten dengan `Rapor Poin Saya` dan kolom ekspor CSV.
3. **Unit Test (`frontend/src/views/points/MyPointsView.spec.ts` & `frontend/src/views/points/TeamPointsRecapView.spec.ts`):**
   - Verifikasi saat `blockedTasksCount: 3` dan `blockedWorkdaysCount: 1`:
     - Di `MyPointsView.vue`: elemen `[data-testid="my-points-blocked-tasks-note"]` tidak lagi memakai inline `style` mepet pinggir dan menampilkan teks utuh **`3 tugas tertahan Blocker (1 hari kerja terdampak) bulan ini (bebas pengurangan keterlambatan selama tertahan Blocker aktif).`**
     - Di `TeamPointsRecapView.vue`: elemen `[data-testid="recap-blocked-tasks-note"]` menampilkan teks utuh **`3 tugas tertahan Blocker (1 hari kerja terdampak) bulan ini`**.
   - Verifikasi saat `blockedTasksCount: 0`, elemen catatan tidak dirender pada kedua halaman.

---

### Butir 2.13 — Perbaikan Tombol Aksi Kolom `AKSI` di Tabel `Rekap Poin Tim` (`TeamPointsRecapView.vue`) agar Tetap 1 Baris

#### Masalah Saat Ini & Bukti Langsung
- Pada halaman **`Rekap Poin Tim`** (`/points/team-recap`, `frontend/src/views/points/TeamPointsRecapView.vue` baris `723–733`), tombol penyesuaian poin di kolom `AKSI` terpecah menjadi **2 baris** (`+` di baris atas dan `Penyesuaian` di baris bawah) pada ukuran layar laptop/desktop.
- Penyebabnya:
  1. Aturan CSS `.btn` (`TeamPointsRecapView.vue` baris `1288–1298`) dan `.btn-xs` (baris `1305–1308`) belum memiliki `white-space: nowrap;`.
  2. Sel kolom `AKSI` (`<td v-if="canOpenAnyAdjustment" class="no-print">`, baris `723`) juga belum memiliki `white-space: nowrap;`, sehingga saat tabel membagi lebar kolom secara otomatis, teks tombol dipatahkan tepat di spasi antar kata.

#### Spesifikasi Penerapan Konkret (Tanpa Perubahan `schema.prisma`)
1. **`frontend/src/views/points/TeamPointsRecapView.vue`:**
   - Tambahkan `white-space: nowrap;` pada aturan CSS `.btn` (baris `1288–1298`) agar teks seluruh tombol di halaman ini (**`Sesuaikan Poin`** sesuai Butir `2.14`, `Tutup Buku Akhir Bulan`, `Ekspor CSV`, `Ekspor PDF`, `Muat Ulang`) selalu rapi dalam **1 baris**.
   - Tambahkan kelas `.action-cell` pada `<th>` dan `<td>` kolom `AKSI` (`white-space: nowrap; width: 1%;`) agar kolom `AKSI` tidak memaksa pematahan baris pada tombol aksi.

---

### Butir 2.14 — Perombakan Menyeluruh Konsep `Penyesuaian Poin` Menjadi 4 Jenis Terikat Objek Nyata & Skala Performa Baku

#### Akar Tujuan Asli (Catatan Presentasi #1 s.d. #3 & Diskusi Keadilan Blocker)
Fitur penyesuaian poin oleh atasan diminta pimpinan sejak rapat pertama dengan 4 kebutuhan nyata yang tegas:
1. **Merevisi atau mengganti poin suatu pekerjaan** apabila kenyataan beban kerja atau kualitas hasilnya berbeda dari yang dilaporkan karyawan *(Presentasi #3 catatan #6 & Presentasi #1 catatan Harry #18)*.
2. **Menambahkan poin secara manual berdasarkan skala performa karyawan** untuk kualitas kerja, kontribusi proyek, atau inisiatif nyata yang tidak cukup terwakili oleh bobot tugas harian saja *(Presentasi #1 catatan Redo & catatan Harry #18)*.
3. **Mengoreksi catatan pemberian atau pengurangan poin yang keliru** agar rapor performa benar-benar adil dan dapat dipertanggungjawabkan *(Presentasi #1 catatan Harry #16 & #18)*.
4. **Memberi kompensasi hambatan Blocker di luar kendali** ketika karyawan bekerja jujur namun target bulanannya tergerus karena terus tertahan kendala pihak lain/eksternal *(Diskusi 21/12/2026 — `DEC-020`)*.

#### Masalah pada Konsep Modal `+ Penyesuaian` Saat Ini (`TeamPointsRecapView.vue` & `team-points-recap.service.ts`)
1. **Tidak terikat ke objek kejadian mana pun (`sourceEntityType: 'users'`):** angka `+` atau `-` hanya ditempel ke akun karyawan tanpa menunjuk tugas mana, proyek mana, tiket Blocker mana, atau catatan poin mana yang diubah.
2. **Revisi pekerjaan yang sudah disetujui belum punya pintu di layar:** di `Pemeriksaan Poin Tim`, atasan hanya bisa mengubah bobot *sebelum* tugas disetujui; setelah disetujui, tidak ada cara merevisi bobot maupun menilai ulang kualitas hasil tugas tersebut langsung dari kartu tugas beserta bukti *Before–After*-nya.
3. **Tidak ada patokan skala nilai:** kolom ketik bebas (`-30` s.d. `+30`) membuka subjektivitas tinggi antar atasan tanpa standar skala performa yang dapat dipertanggungjawabkan.
4. **Celah pemotongan poin minus bebas di luar aturan:** Supervisor maupun Project Manager dapat mengetik angka minus pada kategori apa pun (bahkan *Kontribusi Khusus*), bertentangan dengan Proposal v2.0 Bagian 6.A di mana wewenang PM adalah tambahan kontribusi proyek (`maks. +20`) dan pelanggaran berat hanya ditetapkan oleh Head Divisi / Direktur.
5. **Belum ada batas akumulasi bulanan, validasi tanggal masa depan, maupun kepatuhan penuh Tutup Buku** untuk penyesuaian manual, serta `PROJECT_CONTRIBUTION` dan `CORRECTION_REVERSAL` belum ikut dimasukkan ke syarat pengajuan Klarifikasi 2 hari kerja di `my-points.service.ts`.

#### Keputusan Desain Baku — 4 Jenis Penyesuaian Poin yang Jelas Dasar & Objeknya (Disetujui Harry 26/12/2026)

| Jenis | Kode Mode (`adjustmentMode`) | Objek Nyata yang Wajib Dipilih | Aturan Nilai & Arah | Wewenang |
|---|---|---|---|---|
| **Jenis 1A — Revisi Bobot / Klaim Tugas** | `TASK_WEIGHT_OR_CLAIM_REVISION` | 1 tugas nyata karyawan (`commitments`, `additional_works`, atau `overtime_reports`) yang sudah disetujui pada bulan terkait | **Dihitung otomatis oleh sistem (`+` atau `-`)** dari perubahan bobot (`Low / Medium / High / Very High`) dan/atau perubahan keputusan klaim Lembur/Tanggal Merah (termasuk selisih Bonus Prioritas Tinggi & cicilan `Sebagian` dalam rantai tugas). | Atasan Langsung (`Supervisor`), Head Divisi, Reviewer Sementara aktif, Direktur |
| **Jenis 1B — Penyesuaian Kualitas Hasil pada Tugas Tertentu** | `TASK_QUALITY_ADJUSTMENT` | 1 tugas nyata karyawan (`commitments`, `additional_works`, atau `overtime_reports`) yang sudah disetujui pada bulan terkait *(bobot tugas **tidak berubah** agar data beban kerja divisi tetap jujur)* | **Skala kelipatan 5:**<br>• Penambahan kualitas unggul: **`+5` / `+10` / `+15`**.<br>• Pengurangan kualitas buruk / perlu kerja ulang: **`-5` / `-10` / ...** dengan batas **tidak pernah melebihi total poin yang pernah diterima dari tugas tersebut**.<br>• **Wajib menulis alasan dan penjelasan konkret min. 15 karakter** (tampil ke karyawan & tercatat permanen). | Atasan Langsung (`Supervisor`), Head Divisi, Reviewer Sementara aktif, Direktur |
| **Jenis 2A — Penambahan Poin Skala Performa** | `PERFORMANCE_SCALE_BONUS` | Kegiatan / periode kontribusi performa nyata *(opsional menautkan `Proyek Aktif`)* + catatan alasan konkret min. 15 karakter | **Terkunci positif (`+`), Skala Performa Baku kelipatan 5:**<br>• Skala 1 (Baik / Tambahan Terbatas): **`+5`**<br>• Skala 2 (Menonjol): **`+10`**<br>• Skala 3 (Berdampak Besar): **`+15`**<br>• Skala 4 (Sangat Menonjol): **`+20`**<br>• Skala 5 (Luar Biasa — Head/Direktur): **`+25` / `+30`**<br>*(Direktur boleh memberi `> +30` kelipatan 5 bila ada pencapaian strategis khusus).* | Atasan Langsung (`Supervisor` maks. `+20`), Head Divisi (maks. `+30`), Direktur (tanpa batas kaku) |
| **Jenis 2B — Apresiasi Kontribusi Proyek (PM)** | `PROJECT_CONTRIBUTION` | **Wajib memilih 1 `Proyek Aktif`** yang dipimpin PM tersebut + catatan alasan konkret min. 15 karakter | **Terkunci positif (`+`), Skala Performa Baku kelipatan 5:** **`+5` / `+10` / `+15` / `+20`** *(tidak boleh nilai minus)*. | Project Manager proyek aktif (`maks. +20`), Direktur |
| **Jenis 3 — Kompensasi Hambatan Blocker di Luar Kendali** | `BLOCKER_IMPACT_COMPENSATION` | **Wajib memilih 1 Tiket Blocker nyata** (`blocker_tickets`) yang tercatat menahan pekerjaan karyawan tersebut pada bulan berjalan *(anti-dobel: 1 tiket Blocker yang sama hanya boleh dikompensasi 1x untuk karyawan yang sama pada bulan yang sama)* | **Terkunci positif (`+`), Skala Baku kelipatan 5:**<br>• Hambatan ringan (1 hari kerja / 1–2 tugas): **`+5` / `+10`**<br>• Hambatan sedang (2–3 hari kerja / beberapa tugas): **`+15` / `+20`**<br>• Hambatan berat (> 3 hari kerja — Head/Direktur): **`+25` / `+30`** | Atasan Langsung (`Supervisor` maks. `+20`), Head Divisi (maks. `+30`), Direktur |
| **Jenis 4 — Pembatalan Catatan Poin / Pengurangan yang Keliru** | `REVERSAL_WRONG_ENTRY` | **Wajib memilih 1 baris Catatan Poin nyata** (`point_ledger_entries`) milik karyawan tersebut pada bulan terkait yang berstatus `APPROVED` dan belum pernah dibatalkan | **Dihitung otomatis 1:1 oleh sistem** sebesar nilai kebalikan catatan asal (mis. `-10` → `+10`; `+20` → `-20`), menautkan `reversedEntryId`, dan menolak pembatalan ganda. | Head Divisi (semua catatan poin divisinya), Direktur (lintas divisi), HRGA (**khusus** pembatalan pengurangan kepatuhan `PENALTY_NOSUB` bila ada bukti cuti/dispensasi/kendala sah) |

#### Aturan Pengaman Wajib yang Berlaku di Seluruh Jalur
1. **Penghapusan Pemotongan Poin Bebas Tanpa Objek:** pengurangan poin (`-`) oleh atasan hanya dapat terjadi melalui: (a) **Jenis 1A/1B** pada tugas nyata, (b) **Jenis 4** pembatalan catatan pemberian poin yang keliru, atau (c) **Pelanggaran Integritas Resmi** di halaman `Pemeriksaan Poin Tim` (`-25`, `-50`, batal + `-20`).
2. **Batas Akumulasi Penambahan Bulanan per Karyawan (Khusus Jenis 2 + Jenis 3):**
   - Total gabungan Jenis `2A + 2B + 3` yang diterima 1 karyawan dalam 1 bulan dibatasi agar tidak dipakai mengatrol karyawan yang jarang bekerja:
     - Diberikan oleh `Supervisor`: maks. **`+40 poin / bulan`** per karyawan.
     - Diberikan oleh `Head Divisi`: maks. **`+50 poin / bulan`** per karyawan.
     - Diberikan oleh `Project Manager`: maks. **`+30 poin / bulan`** per karyawan.
     - Diberikan oleh `Direktur`: tanpa batas kaku.
   - Nilai batas bulanan ini disimpan dengan nilai bawaan pada konfigurasi kebijakan `POINT_SYSTEM` (`policy.constants.ts`) sehingga dapat disesuaikan di menu `Pengaturan Kebijakan`.
3. **Validasi Tanggal Kejadian Ketat:** `workDate` wajib berada di antara `pointsEffectiveStartDate` s.d. **hari ini** (waktu Jakarta) — dilarang mengisi tanggal masa depan atau tanggal sebelum Sistem Poin berlaku.
4. **Kepatuhan Tutup Buku Akhir Bulan (`MonthlyPointClosing`):**
   - Jika `periodMonth` dari objek yang dipilih sudah berstatus **Terkunci (`Tutup Buku`)**:
     - **Jenis 2A, 2B, dan 3** untuk bulan terkunci **ditolak** (tidak boleh menambah poin performa/kompensasi mundur ke bulan yang sudah dikunci).
     - **Jenis 1A, 1B, dan 4** yang baru diputuskan setelah tutup buku **tetap diizinkan**, tetapi entri selisih/pembatalannya otomatis dicatat pada **`periodMonth` bulan berjalan saat ini** dengan keterangan jelas merujuk bulan/tanggal objek asalnya (sesuai aturan Bagian 2.C Proposal v2.0).
5. **Anti-Self-Adjustment, Wajib Alasan Min. 15 Karakter, & Hak Klarifikasi 2 Hari Kerja:**
   - Dilarang menyesuaikan poin diri sendiri; rekan sejawat & bawahan tetap dilarang.
   - Setiap penyesuaian (termasuk Jenis 1A, 1B, 2A, 2B, 3, dan 4) wajib mengisi catatan alasan permanen minimal 15 karakter, langsung mengirim notifikasi otomatis yang menyebut **objek dasarnya secara spesifik** (judul tugas / kode proyek / kode tiket Blocker / catatan poin yang dibatalkan), dan **seluruhnya** memenuhi syarat pengajuan **Klarifikasi dalam 2 hari kerja** di `Rapor Poin Saya`.

#### Spesifikasi Penerapan Teknis Konkret (Tanpa Perubahan `schema.prisma`)
1. **Backend — `backend/src/policy/policy.constants.ts`:**
   - Tambahkan parameter bawaan batas akumulasi bulanan pada `DEFAULT_POINT_SYSTEM_CONFIG`: `monthlySupervisorBonusCap: 40`, `monthlyHeadBonusCap: 50`, `monthlyPmBonusCap: 30` (dengan cadangan aman bila versi kebijakan lama di database belum memiliki field tersebut).
2. **Backend — `backend/src/points/dto/team-points-recap.dto.ts`:**
   - Perluas `CreateManualPointAdjustmentDto` untuk mendukung `adjustmentMode`:
     - `'TASK_WEIGHT_OR_CLAIM_REVISION' | 'TASK_QUALITY_ADJUSTMENT' | 'PERFORMANCE_SCALE_BONUS' | 'PROJECT_CONTRIBUTION' | 'BLOCKER_IMPACT_COMPENSATION' | 'REVERSAL_WRONG_ENTRY'`
     - Field objek opsional sesuai mode: `sourceEntityType?: 'commitments' | 'additional_works' | 'overtime_reports'`, `sourceEntityId?: string`, `revisedWeight?: WorkWeight`, `timeBonusDecision?: 'APPROVE' | 'REJECT'`, `blockerId?: string`, `targetLedgerEntryId?: string`, `projectCode?: string`, `pointsDelta?: number` (opsional untuk mode otomatis `1A` dan `4`, wajib kelipatan 5 untuk `1B`, `2A`, `2B`, `3`), `workDate?: string`, dan `reasonNote` (wajib min. 15 karakter).
3. **Backend — `backend/src/points/controllers/team-points-recap.controller.ts` & `backend/src/points/services/team-points-recap.service.ts`:**
   - Tambahkan endpoint **`GET /points/team-recap/adjustment-context`** (`?targetUserId=...&periodMonth=...`) yang memverifikasi cakupan wewenang pembuka lalu mengembalikan:
     - `allowedModes`: daftar `adjustmentMode` yang diizinkan untuk peran pembuka (mis. PM hanya `['PROJECT_CONTRIBUTION']`; HRGA non-Direktur hanya `['REVERSAL_WRONG_ENTRY']` khusus `PENALTY_NOSUB`; Supervisor `['TASK_WEIGHT_OR_CLAIM_REVISION', 'TASK_QUALITY_ADJUSTMENT', 'PERFORMANCE_SCALE_BONUS', 'BLOCKER_IMPACT_COMPENSATION']`; Head & Direktur seluruh jalur sesuai cakupan).
     - `isPeriodClosed`: status tutup buku `periodMonth` terpilih + `currentOpenPeriodMonth`.
     - `monthlyBonusBudget`: `{ usedThisMonth, cap, remaining }` untuk gabungan Jenis 2 + 3 dari pembuka kepada karyawan tersebut pada bulan berjalan.
     - `approvedTasks`: daftar tugas karyawan pada `periodMonth` (`commitments`, `additional_works`, `overtime_reports`) yang sudah diperiksa/disetujui lengkap dengan `entityType`, `entityId`, `workDate`, `title`, `outcome`, `currentWeight`, `priorityLevel`, `hasTimeBonusClaim`, `timeBonusApprovalStatus`, `totalEarnedPointsForTask` (untuk batas potongan Jenis 1B), dan `evidencesCount`.
     - `hinderingBlockers`: daftar tiket Blocker nyata pada `periodMonth` yang tertaut sebagai penghambat tugas karyawan tersebut (`blockerId`, `blockerCode`, `title`, `severity`, `status`, `impactedTasksCount`, `alreadyCompensated: boolean`).
     - `reversibleEntries`: daftar catatan poin karyawan pada `periodMonth` yang berstatus `APPROVED` dan belum pernah dibatalkan (`entryId`, `workDate`, `sourceType`, `pointsDelta`, `reasonNote`, `projectCode`, `alreadyReversed: boolean`) — disaring khusus `PENALTY_NOSUB` apabila pembuka adalah HRGA non-Direktur.
     - `ledProjects`: daftar proyek aktif yang dipimpin (khusus PM & Direktur).
   - Perbarui **`createManualPointAdjustment`** (`POST /points/team-recap/adjustments`) untuk memproses ke-6 `adjustmentMode` di atas secara tegas:
     - **`TASK_WEIGHT_OR_CLAIM_REVISION` (Jenis 1A):** validasi kepemilikan tugas & cakupan atasan, perbarui `approvedWeight` / `overtimeApprovalStatus` / `holidayApprovalStatus` pada entitas tugas, lalu panggil rekonsiliasi otomatis pada `PointLedgerEngineService` (`reconcilePostApprovalTaskRevision`) untuk menghitung selisih `+`/`-` (`sourceType: CORRECTION_REVERSAL`, `sourceEntityType: entityType`, `sourceEntityId: entityId`, `reversedEntryId`, atau `periodMonth` bulan berjalan bila bulan asal sudah tutup buku).
     - **`TASK_QUALITY_ADJUSTMENT` (Jenis 1B):** validasi `pointsDelta !== 0`, kelipatan 5, positif maks. `+15`, negatif tidak melebihi `-totalEarnedPointsForTask` (tidak pernah memotong melebihi poin tugas itu sendiri), simpan di `point_ledger_entries` dengan `sourceType: MANUAL_ADJUSTMENT`, `sourceEntityType: entityType`, `sourceEntityId: entityId`, `reasonCategory: 'TASK_QUALITY_ADJUSTMENT'`, `reasonNote` memuat judul tugas + alasan wajib atasan.
     - **`PERFORMANCE_SCALE_BONUS` (Jenis 2A) & `PROJECT_CONTRIBUTION` (Jenis 2B):** tolak `pointsDelta <= 0` atau bukan kelipatan 5, cek batas per kejadian & batas akumulasi bulanan (`monthlyBonusBudget`), tolak bila bulan terkunci; untuk `2B` wajib `projectCode` proyek aktif yang dipimpin PM dan `sourceEntityType: 'projects'`, untuk `2A` `sourceEntityType: projectCode ? 'projects' : 'performance_reviews'`, `sourceEntityId: targetUserId` (atau ID proyek bila ada).
     - **`BLOCKER_IMPACT_COMPENSATION` (Jenis 3):** wajib `blockerId` yang valid & tercatat menghambat tugas karyawan pada bulan tersebut, tolak bila `pointsDelta <= 0` atau bukan kelipatan 5 atau bulan terkunci, tolak `409` bila tiket Blocker tersebut sudah pernah dikompensasi untuk karyawan yang sama pada bulan yang sama (`idempotencyKey: blocker-comp:${targetUserId}:${blockerId}:${periodMonth}`), cek batas per kejadian & akumulasi bulanan, simpan dengan `sourceType: MANUAL_ADJUSTMENT`, `sourceEntityType: 'blocker_tickets'`, `sourceEntityId: blockerId`, `reasonCategory: 'BLOCKER_IMPACT_COMPENSATION'`.
     - **`REVERSAL_WRONG_ENTRY` (Jenis 4):** wajib `targetLedgerEntryId` milik `targetUserId` berstatus `APPROVED` yang belum pernah dibatalkan (`alreadyReversed === false`); bila pembuka adalah HRGA non-Direktur, wajib `target.sourceType === PointSourceType.PENALTY_NOSUB`; hitung `reversalDelta = -target.pointsDelta` secara otomatis lewat `PointLedgerEngineService.reverseLedgerEntrySafely` (menulis `CORRECTION_REVERSAL` dengan `reversedEntryId = target.id`, `sourceEntityType = target.sourceEntityType`, `sourceEntityId = target.sourceEntityId`, dan menempatkan `periodMonth` ke bulan berjalan bila bulan asal sudah tutup buku).
4. **Backend — `backend/src/points/controllers/point-reviews.controller.ts` & `backend/src/points/services/point-reviews.service.ts`:**
   - Tambahkan endpoint **`GET /points/reviews/reviewed`** (`?periodMonth=...&division=...&search=...`) yang mengembalikan kartu tugas harian bulan terpilih yang sudah berstatus diperiksa (`APPROVED` / `REVISED` / `REJECTED`) dalam cakupan atasan, lengkap dengan bukti *Before–After*, bobot akhir, status klaim waktu, dan `totalEarnedPointsForTask`, sehingga atasan bisa langsung melakukan **Revisi / Koreksi Poin Tugas (Jenis 1A & 1B)** dari halaman `Pemeriksaan Poin Tim`.
5. **Backend — `backend/src/points/services/my-points.service.ts`:**
   - Tambahkan `PointSourceType.PROJECT_CONTRIBUTION` dan `PointSourceType.CORRECTION_REVERSAL` ke dalam `isDisputableEntry` agar seluruh hasil penyesuaian di ke-4 jalur (termasuk apresiasi proyek PM dan koreksi/pembatalan) dapat diajukan Klarifikasi dalam 2 hari kerja.
   - Lengkapi setiap item riwayat poin dengan label objek dasar yang jelas (`objectContextLabel`: judul tugas / kode proyek / kode Blocker / rujukan catatan asal) agar tampil transparan di `Rapor Poin Saya`.
6. **Frontend — `frontend/src/views/points/TeamPointsRecapView.vue`:**
   - Ubah tombol kolom `AKSI` menjadi **`Sesuaikan Poin`** (1 baris rapi, selaras Butir `2.13`) — juga tampil untuk HRGA ketika berada pada cakupan pembatalan pengurangan kepatuhan (`REVERSAL_WRONG_ENTRY`).
   - Rombak modal **`Penyesuaian Poin`** menjadi alur 4 langkah yang jelas, bersih, dan konsisten dengan desain aplikasi:
     - **Langkah 1 — Pilih Tujuan Penyesuaian:** pilihan kartu/dropdown sesuai `allowedModes` (hanya muncul yang menjadi wewenang pembuka).
     - **Langkah 2 — Pilih Objek Nyata:** memuat langsung daftar Tugas disetujui (Jenis 1A/1B) / Proyek Aktif (Jenis 2B, opsional 2A) / Tiket Blocker penghambat dengan status sudah/belum dikompensasi (Jenis 3) / Catatan Poin bulan ini (Jenis 4) dari endpoint `adjustment-context`.
     - **Langkah 3 — Tentukan Perubahan / Skala Nilai:**
       - Jenis `1A`: pemilih bobot baru (`Low / Medium / High / Very High`) & status klaim waktu + **kotak pratinjau selisih poin otomatis** sebelum disimpan.
       - Jenis `1B`: pemilih arah (`Tambah Kualitas Unggul` `+5/+10/+15` vs `Kurangi Kualitas / Kerja Ulang` kelipatan `-5` otomatis dibatasi maks. `-totalEarnedPointsForTask`).
       - Jenis `2A`, `2B`, `3`: pemilih **Skala Baku kelipatan 5** lengkap dengan keterangan singkat tiap tingkat skala dan sisa batas akumulasi bulanan pembuka.
       - Jenis `4`: tampilkan ringkasan catatan asal & angka pengembalian otomatis (`-10 → +10` atau `+20 → -20`) tanpa input angka ketik bebas.
     - **Langkah 4 — Catatan Alasan & Penjelasan Permanen (Wajib min. 15 karakter)** → tombol `Simpan Penyesuaian Poin`.
7. **Frontend — `frontend/src/views/points/PointReviewsView.vue`:**
   - Pada tab `Pemeriksaan Harian`, tambahkan pemilih tampilan status yang ringkas: **`Menunggu Pemeriksaan`** (bawaan) dan **`Sudah Diperiksa (Bulan Ini)`** (memanggil `/points/reviews/reviewed`).
   - Pada setiap kartu tugas di tampilan **`Sudah Diperiksa (Bulan Ini)`**, tampilkan tombol **`Revisi / Koreksi Poin Tugas`** yang membuka modal Jenis 1A (`Revisi Bobot / Klaim`) atau Jenis 1B (`Penyesuaian Kualitas Hasil Tugas`) tepat untuk tugas tersebut sambil menampilkan bukti *Before–After*-nya.
8. **Frontend — `frontend/src/views/points/MyPointsView.vue`:**
   - Tampilkan label objek dasar (`objectContextLabel`) pada setiap baris penyesuaian/revisi/pembatalan di `Riwayat Catatan Poin`, sehingga karyawan langsung melihat tugas, proyek, tiket Blocker, atau catatan asal mana yang disesuaikan beserta alasan tertulis atasannya.
9. **Unit Test Lengkap:**
   - Backend (`team-points-recap.service.spec.ts`, `point-reviews.service.spec.ts`, `my-points.service.spec.ts`): uji seluruh 6 `adjustmentMode` (1A hitung selisih otomatis, 1B batas potongan tidak melebihi poin tugas + wajib alasan min. 15 karakter, 2A/2B terkunci `+` kelipatan 5 + batas akumulasi bulanan + PM wajib proyek aktif & tolak minus, 3 wajib Blocker penghambat + anti-dobel per tiket/bulan, 4 pembatalan otomatis 1:1 + tolak batal ganda + HRGA hanya `PENALTY_NOSUB`, penolakan tanggal masa depan, kepatuhan Tutup Buku bulan terkunci, endpoint `GET /points/reviews/reviewed`, dan `canDispute` pada `PROJECT_CONTRIBUTION` & `CORRECTION_REVERSAL`).
   - Frontend (`TeamPointsRecapView.spec.ts`, `PointReviewsView.spec.ts`, `MyPointsView.spec.ts`): uji alur 4 langkah modal `Sesuaikan Poin` per peran (Supervisor/Head/PM/HRGA), pratinjau otomatis Jenis 1A & 4, pemilih skala baku kelipatan 5 pada Jenis 1B/2/3, filter `Sudah Diperiksa (Bulan Ini)` + tombol `Revisi / Koreksi Poin Tugas` di `PointReviewsView`, dan tampilan konteks objek dasar di `MyPointsView`.

---

### Butir 2.15 — Pembersihan Total Istilah `"Transaksi"` di Seluruh Tampilan & Pesan Modul Sistem Poin

#### Masalah Saat Ini & Bukti Langsung
- WorkPulse adalah sistem akuntabilitas kerja dan penilaian performa karyawan, bukan sistem keuangan atau jual-beli.
- Namun hasil pengecekan langsung di kode frontend menemukan kata **`Transaksi`** masih tampil di layar pengguna:
  1. `frontend/src/views/points/MyPointsView.vue`:
     - Baris `620`: `<h2>Riwayat Transaksi Poin (...)</h2>`
     - Baris `622`: `...sejak transaksi dicatat.`
     - Baris `668`: `Belum ada catatan transaksi poin pada filter dan bulan ini.`
  2. `frontend/src/views/points/PointReviewsView.vue`:
     - Baris `1461`: `Transaksi: {{ ... }} Poin`

#### Spesifikasi Penerapan Konkret (Tanpa Perubahan `schema.prisma`)
1. **`frontend/src/views/points/MyPointsView.vue`:**
   - `Riwayat Transaksi Poin` → **`Riwayat Catatan Poin`**
   - `...sejak transaksi dicatat.` → **`...sejak catatan poin dibuat.`**
   - `Belum ada catatan transaksi poin pada filter dan bulan ini.` → **`Belum ada catatan poin pada filter dan bulan ini.`**
2. **`frontend/src/views/points/PointReviewsView.vue`:**
   - `Transaksi: {{ ... }} Poin` → **`Catatan Poin: {{ ... }} Poin`**
3. **Audit Menyeluruh Modul `points/` (Frontend & Backend):**
   - Periksa seluruh string teks tampilan di `frontend/src/views/points/*.vue` serta seluruh pesan respons/notifikasi/error di `backend/src/points/**/*.ts` agar **0 kemunculan** kata *"transaksi"* yang terlihat oleh pengguna (ganti dengan *"catatan poin"*, *"pemberian poin"*, atau *"pengurangan poin"* sesuai konteksnya).
4. **Unit Test (`MyPointsView.spec.ts` & `PointReviewsView.spec.ts`):**
   - Perbarui assertion label bila ada yang masih merujuk teks lama dan pastikan teks layar menampilkan `Riwayat Catatan Poin` / `Catatan Poin` (bebas kata `Transaksi`).

---

## 5. Urutan Eksekusi Satu per Satu (15 Siklus Mandiri) & Tabel Pelacakan DoD

Urutan 15 siklus di bawah ini disusun berdasarkan **ketergantungan teknis yang bersih** agar setiap butir dapat dikerjakan **satu per satu secara mandiri** dan setelah **setiap 1 siklus selesai**, seluruh unit test serta build backend & frontend selalu berada dalam kondisi **100% lulus (`0` error)**:

- **Mengapa Butir `2.4` (Pengaman Fondasi Silang Tahap 1) diletakkan di Siklus 1?** Karena `2.4` memperbaiki langsung `reporterDecision` pada `respondToPicTransfer` dari commit `f4af412` dan memasang penyaring baris siklus hidup di `point-ledger-engine.service.ts`, sehingga fondasinya langsung aman sebelum `2.1`–`2.3` menambahkan visibilitas baru dan `[HELP_INVITED:...]`. *(Penyesuaian teks pengingat `EOD`/`Lembur` pada `2.4` poin 3 ikut diselesaikan tepat saat `/blockers` dibuka untuk `EMPLOYEE` di Siklus 3 / Butir `2.2`, dan interaksi `[HELP_INVITED:...]` dengan `Alihkan PIC`/edit kategori ikut dikunci di Siklus 4 / Butir `2.3`).*

| Siklus | Butir | Fokus Pengerjaan Tunggal (Hulu ke Hilir + Unit Test + Build) | Titik Perhatian Khusus terhadap Tahap 1 (`f4af412`) | Status DoD |
|---|---|---|---|---|
| **Siklus 1** | **Butir `2.4` *(Fondasi)*** | Perbaikan `reporterDecision` (`PENDING`) pada `respondToPicTransfer` (`blocker.service.ts`) & pengaman pengabaian seluruh baris siklus hidup sistem pada `closedByPeerSupport` dan `SUPPORT_PAIR_4X` (`point-ledger-engine.service.ts`) + unit test | Memperbaiki langsung celah pada `Alihkan PIC` Tahap 1 `#4` agar PIC baru tidak kehilangan poin `BLOCKER_PIC` | `SELESAI & TERUJI (68/68)` |
| **Siklus 2** | **Butir `2.1`** | Konstanta tunggal `SENSITIVE_BLOCKER_TYPES` & saringan 2 mode (`COLLABORATION_QUEUE` vs `STRICT_MANAGEMENT_AGING`) secara seragam di `blocker.service.ts`, `daily.service.ts`, `overtime-report.service.ts`, `blocker-dependency-sla.service.ts`, & `blockerStatus.ts` + unit test | Wajib tetap mengizinkan calon PIC aktif pada `pendingPicTransfer` (Tahap 1 `#4`) melihat tiket meskipun berkategori Sensitif | `SELESAI & TERUJI (126/126)` |
| **Siklus 3** | **Butir `2.2` *(+ `2.4.3`)*** | Pembukaan akses `/blockers` untuk seluruh peran aktif (`EMPLOYEE` di grup `Workspace` tanpa duplikasi di `Management`), penguncian tombol khusus PIC di `BlockerQueueView.vue` & guard `addDependency`/`removeDependency`, sinkronisasi `allowAssignedBlockerPic` khusus di `/blockers/aging`, serta pembedaan teks pengingat Blocker PIC vs Penolong di `EodOutcomeView.vue` & `OvertimeReportView.vue` + unit test | Menyembunyikan tombol `Alihkan PIC` Tahap 1 `#4` dari staf non-PIC, tetapi tetap memunculkan `Terima/Tolak Pengalihan` bagi calon PIC tujuan; menjaga `hasAssignedBlockers` tetap aktif untuk `/blockers/aging` | `SELESAI & TERUJI (77/77)` |
| **Siklus 4** | **Butir `2.3` *(+ `2.4.2`)*** | Fitur `Undang Rekan Membantu` (maks. 3 orang, khusus Non-Sensitif, bebas cuti, `[HELP_INVITED:...]`, notifikasi `BLOCKER_HELP_INVITED`, badge & filter `Diminta Membantu`) + tombol 1 klik `Salin Tautan Tiket` di `RaiseBlockerView.vue` & `BlockerQueueView.vue` + pembersihan saat edit kategori ke Sensitif + unit test | Jika rekan terundang diangkat menjadi PIC utama lewat `Alihkan PIC` Tahap 1 `#4`, `isViewerInvitedHelper` otomatis gugur menjadi `false` | `SELESAI & TERUJI (84/84)` |
| **Siklus 5** | **Butir `2.5`** | Kejelasan label kelanjutan tugas `Lanjutkan (Besok / Lembur Hari Ini)` + petunjuk 1 baris di `EodOutcomeView.vue` & penyaringan/penolakan tugas `DO_NOT_CONTINUE` di `overtime-report.service.ts` + unit test | Tidak menambah radio ke-3 atau tombol duplikat; kompatibel dengan data lama yang `continuation`-nya `null` | `SELESAI & TERUJI (38/38)` |
| **Siklus 6** | **Butir `2.6`** | Pengetatan batas susulan `Laporan Lembur` kemarin s/d `09:30 WIB` (`morningLockCutoff`), pengaman anti-dobel lintas hari (`originCommitmentId`/`originAdditionalWorkId`), penyembunyian tanggal kemarin yang `Belum siap`, pembaca `?workDate=` di `OvertimeReportView.vue`, & spanduk pengingat pagi di `MorningCommitmentView.vue` + unit test | Menjaga utuh baris konteks 2 kolom (tanpa `Tautan Referensi`) & *hover* oranye pada `MorningCommitmentView.vue` & `OvertimeReportView.vue` (Tahap 1 `#5`, `#6`) | `SELESAI & TERUJI (105/105)` |
| **Siklus 7** | **Butir `2.7`** | Aturan multi-laporan `Laporan Lembur` di tanggal sama (`+5` maks. 1x/hari lewat `overtimeApprovalStatus = NOT_REQUIRED` pada laporan ke-2+, promosi otomatis saat laporan ke-1 dihapus, catatan info jam beririsan di `point-reviews.service.ts`, serta tata letak `Laporan Lembur Terkirim` di atas + form terlipat `+ Tambah Laporan Lembur Lain`) + unit test | Wajib menjaga utuh 100% fitur `Penugasan Baru dari Atasan` (`assignedByUserId` + dropdown `Ditugaskan Oleh *` + label pada kartu terkirim) dari Tahap 1 `#7` saat merombak tata letak `OvertimeReportView.vue` | `SELESAI & TERUJI (57/57)` |
| **Siklus 8** | **Butir `2.8`** | Perbaikan jarak tombol pada spanduk terkunci `EOD Outcome` (`.submitted-banner-actions` dengan `flex + wrap + gap: 10px` tanpa inline style) & penyeragaman di `MorningCommitmentView.vue` serta `AdditionalWorkView.vue` | Menjaga utuh seluruh perubahan `AdditionalWorkView.vue` dari Tahap 1 (`#1`, `#3`, `#5`, `#6`) | `SELESAI & TERUJI (71/71)` |
| **Siklus 9** | **Butir `2.9`** | Penghapusan label biru `Jam Kerja` pada kartu tab `Blocker Saya` (`RaiseBlockerView.vue`), menyisakan hanya label merah `Darurat 24/7` khusus `EMERGENCY_24_7` lengkap dengan tooltip + unit test | Tidak mengubah informasi jam operasional pada panel detail kanan `BlockerQueueView.vue` | `SELESAI & TERUJI (23/23)` |
| **Siklus 10** | **Butir `2.10`** | Perbaikan `parseBlockerTextParts` (`blockerStatus.ts`) agar tidak memotong 50 huruf di tengah kata & tidak menduplikasi subjudul pada tiket tanpa `[Judul]`, perapian `RaiseBlockerView.vue` & `BlockerQueueView.vue`, serta penyeragaman format tiket contoh `CI runner OOM` di `seed.ts` + unit test | Menjaga seluruh pemformat baris riwayat `PIC_TRANSFER_*` (Tahap 1 `#4`) dan `HELP_INVITED` (`2.3`) di `blockerStatus.ts` tetap utuh | `SELESAI & TERUJI (40/40)` |
| **Siklus 11** | **Butir `2.11`** | Perombakan UX Tab `Pemeriksaan Harian` (`/points/reviews`): spanduk mode aktif, baris `Perlu dicek:` (`reviewReasons[]`), tata letak 2 kolom Daftar Karyawan Kiri + Detail Kanan, 1 kartu mandiri per pengajuan (`Pengajuan X dari Y`), & penghapusan banner panjang `k07-blocker-info` (diganti pill kode Blocker + catatan 1 baris hanya jika `blockerPointsAlreadyEarned > 0`) + unit test | **Wajib membawa utuh 3 elemen Tahap 1 di `PointReviewsView.vue`:** (1) `displaced-commitment-info` (`#2`), (2) spanduk `exceededSelfHighQuota` + tombol 1 klik `Turunkan ke Normal` (`#3`), dan (3) label `Ditugaskan oleh` pada kartu lembur (`#7`), serta info jam beririsan dari Siklus 7 | `SELESAI & TERUJI (14/14)` |
| **Siklus 12** | **Butir `2.12`** | Perbaikan posisi CSS `.blocked-tasks-note` (`padding: 10px 18px 14px`) di `MyPointsView.vue` & perbaikan syarat tampil `(Y hari kerja terdampak)` menjadi `blockedWorkdaysCount > 0` di `MyPointsView.vue` dan `TeamPointsRecapView.vue` + unit test | Konsisten penuh dengan kolom CSV `Hari Kerja Terdampak Blocker` | `SELESAI & TERUJI (5/5)` |
| **Siklus 13** | **Butir `2.13`** | Perbaikan CSS `white-space: nowrap` pada `.btn` dan `.action-cell` kolom `AKSI` di `TeamPointsRecapView.vue` agar seluruh tombol selalu tampil rapi dalam 1 baris | Langsung siap menyatu dengan tombol `Sesuaikan Poin` pada Siklus 14 | `SELESAI & TERUJI (3/3)` |
| **Siklus 14** | **Butir `2.14`** | Perombakan menyeluruh `Penyesuaian Poin` menjadi **4 Jenis Terikat Objek Nyata & Skala Performa Baku** (`1A` Revisi Bobot/Klaim otomatis, `1B` Kualitas Hasil Tugas + wajib alasan, `2A/2B` Skala Performa & Kontribusi Proyek terkunci `+`, `3` Kompensasi Blocker nyata terkunci `+` anti-dobel, `4` Pembatalan Catatan Poin otomatis 1:1), batas akumulasi bulanan, tampilan `Sudah Diperiksa (Bulan Ini)` di `PointReviewsView.vue`, modal 4 langkah di `TeamPointsRecapView.vue`, & label konteks objek + `canDispute` penuh di `MyPointsView.vue` + unit test | Rekonsiliasi revisi tugas pasca-persetujuan (`1A`) di `point-ledger-engine.service.ts` **wajib tetap menghormati aturan kelonggaran `+1 hari` Bonus Prioritas Tinggi** bagi komitmen pagi yang tergeser (Tahap 1 `#2`) | `SELESAI & TERUJI (55/55)` |
| **Siklus 15** | **Butir `2.15` *(+ Final Gate)*** | Pembersihan total kata `"Transaksi"` menjadi `Riwayat Catatan Poin` / `Catatan Poin` di `MyPointsView.vue`, `PointReviewsView.vue`, dan audit menyeluruh seluruh teks tampilan/pesan modul `points/` + unit test + **eksekusi penuh 4 perintah Quality Gate (`test:backend`, `build:backend`, `test:frontend`, `build:frontend`)** | Memastikan 0 kemunculan kata `"Transaksi"` di seluruh layar & pesan poin yang baru maupun lama sebelum commit & push gabungan Tahap 1 + Tahap 2 | `SELESAI & TERUJI (4/4 GATE HIJAU)` |
