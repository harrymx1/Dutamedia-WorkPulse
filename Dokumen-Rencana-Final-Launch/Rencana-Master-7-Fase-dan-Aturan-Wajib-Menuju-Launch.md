# Rencana Master 7 Fase & Aturan Wajib Pengerjaan Menuju *Launch* Resmi — Dutamedia WorkPulse

**Nama Proyek:** Dutamedia WorkPulse — Sistem Akuntabilitas Kerja Harian, Penanganan Kendala (*Blocker*), & Sistem Poin Performa  
**Organisasi:** **CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)** *(diselaraskan resmi di Fase 7 dari nama draf awal `PT Dutamedia Mandiri Pratama`)*  
**Tanggal Pengesahan Rencana:** 14 Desember 2026  
**Sumber Acuan:** Masukan Rapat Presentasi #3 (11/12/2026 — 12 Poin), Hasil Audit Kode Kelayakan Produksi (5 Syarat *Launch*), serta Keputusan Analisis Kombinasi Kejadian bersama Harry (14/12/2026 — 10 Kombinasi)  
**Status Dokumen:** **DOKUMEN ACUAN RESMI & WAJIB DIPATUHI PENUH DI SETIAP FASE SAMPAI *LAUNCH***

---

## 1. Dasbor Pelacakan Kemajuan 7 Fase

| Fase | Fokus Utama | Cakupan Item | Ketergantungan Luar | Status | Commit & Bukti Uji |
|---|---|---|---|---|---|
| **Fase 1** | Pembersihan Kode Contoh, Reset Kata Sandi, Batas Komitmen per Divisi, Pemeriksaan `0 Komitmen`, Aturan Tanggal Merah / Sabtu–Minggu, & Penyempurnaan Pengelolaan Proyek | `R-01`, `R-04`, `L-01`, `L-02`, `K-03B`, `K-04`, `K-10`, `P-1.6` | **Tidak ada** *(langsung siap dikerjakan)* | `SELESAI & DITERIMA (Uji 1–5 Lulus)` | **1.1–1.5 (`3191b09`, `ceae7f0`, `9483b10`, `c9ebaba`, `9a9b924`)** + **1.6 Hasil Uji Langsung (`36568ad`, `f1481aa`, `737d014`, `6ffb20d`, `b3f7728`, `6205b07`, `de799ac`, `93f7373`, `0f2f323`, `a161c7d`, `7b57e61`, `e5bf2d6`, `41e51d4`):** pemisahan penuh 7 kategori kebijakan (`HOLIDAY_WORK_POLICY` & `COMMITMENT_QUOTA`), notifikasi tepat sasaran per divisi/kelompok, pilihan `Bimbingan` vs `Tindakan Korektif` & 5 kartu di Antrean Kepatuhan + tombol `Buka Antrean Kepatuhan`, pencatatan `DEC-018` (`LATE` mutlak buka ulang `0 Komitmen`), perapian urutan 1–7 Kebijakan & `Daftar Hari Libur Kantor`, serta perbaikan margin & `WIB` dobel di `PulseDashboardView`; seluruh Uji 1–5 lulus penuh |
| **Fase 2** | Pembaruan Dokumen Resmi Aturan Sistem Poin ke Versi Final Hasil Rapat (**v2.0** — MD & PDF) | `R-04` s.d. `R-11`, `K-01` s.d. `K-10` | **Tidak ada** *(langsung siap dikerjakan)* | `SELESAI & TERUJI` | Pembaruan penuh `Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.md` ke **v2.0** + 3 perbaikan hasil audit independen (rumus matematis target bulanan acuan 20 hari `Hari Kerja Aktif × (Target Standar ÷ 20)` agar libur nasional mengurangi target setara, validasi `isHolidayWorkClaim` pada `overtimeWorkDate \|\| workDate` untuk `K-09` & status langsung `APPROVED` untuk entri `BLOCKER_PIC` di Bagian 10, serta pembersihan total istilah kode/teknis di Bagian 1–9: `0` temuan skrip audit) + rebuild `Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.pdf` (**14 halaman**, ASCII85 UTF-8-safe, `0` `**` mentah, tabel ringkas utuh tidak terpotong antar halaman, diverifikasi visual via Windows WinRT PDF) |
| **Fase 3** | Pembangunan Kode Sistem Poin Performa + Tabel 10 Contoh per Bobot per Divisi + **Mode 1 (Persetujuan & Revisi Atasan — Siap *Launch*)** *(3.1 s.d. 3.6)* | `R-05` s.d. `R-11` (Mode 1), `K-01` s.d. `K-07`, `K-09` | **Tidak ada** *(langsung siap dikerjakan)* | `SELESAI & DITERIMA (Uji 1–10 + Uji Penutup Lulus)` | **Sub-Fase 3.1–3.6 + Perbaikan Tahap 1 (7 butir) + Perbaikan Tahap 2 (15 butir) + Perbaikan Hasil Uji Langsung (`f4af412` s.d. `6d4dce5`):** seluruh Uji 1–10 dan Uji Penutup (`P1A`–`P5` & uji ulang `R1`–`R4`) lulus penuh dan terkonfirmasi pada basis data live Supabase. |
| **Fase 4** | Pembangunan Modul Rekomendasi Bobot dengan AI API (**Mode 2** — Bebas Ganti Penyedia AI + Uji Akurasi di Belakang Layar + Peralihan Otomatis ke Mode 1) | `R-08`, `R-09` (Mode 2), `K-08` | Kode siap produksi; aktivasi live mengikuti 4 syarat operasional di checklist pra-produksi | `SELESAI & TERUJI (Uji 1–9 Lulus)` | **Siklus 4.1–4.7 (`6108968`)** + perbaikan uji live (`83ff4f0`, `601b391`, `5a4e6aa`, `72efb17`, `b9a8a99`, `f956842`, `dce850f`, `bec8233`): Uji Akurasi Jujur Engineering `88%` (`2/2` kabur `40%`, `1,4 dtk`), *Shadow Mode*, *Mode 2*, anti-prompt injection, anti-ubah teks, *Circuit Breaker*, proteksi hapus kunci, & pembersihan akhir lulus; server kembali bersih di Mode 1 (`Belum Diatur`). Catatan wajib Fase 5 & 7: `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md` |
| **Fase 5** | Pemindahan Penyimpanan Berkas Bukti ke Penyimpanan File (*Object Storage*) & Penguatan Keamanan/Kestabilan Server Produksi 24 Jam | `L-03`, `L-04` | Bucket penyimpanan file & server aktif 24 jam untuk *Go-Live* | `SELESAI & TERUJI (T-01 s.d. T-13 + Docker Build Lulus)` | **Siklus 5.1–5.5 (`6f28464`)** + dukungan kunci `sb_secret_...` & sinkronisasi deploy (`dbdb3ce`, `5d8bc9e`) + anti-cache berkas privat & log CORS bersih (`8b1c381`) + penuntasan paket produksi Docker (`prisma` di `dependencies`, `.dockerignore` root, cadangan `docker exec` pada `backup-db.ps1`): `61/61` file uji backend (`547/547` tes), `51/51` file uji frontend (`399/399` tes), `13/13` uji live `T-01`–`T-13` lulus penuh, serta `docker compose config`, build nyata Docker `frontend` & `backend`, dan uji offline `npx prisma` (`--network=none`, user non-root `node`) lulus 100%. Panduan produksi: `Panduan-Operasi-Server-Produksi-dan-Backup-WorkPulse.md` |
| **Fase 6** | Integrasi Koneksi Telegram Bot & Email (SMTP / HTTP API), Pengiriman Undangan ke Email Pribadi, Reset Kata Sandi, Peringatan Kritis, & Pengingat Harian | `R-02`, `L-02` (kirim otomatis) | Token Bot Telegram & kredensial Email kantor (dapat diganti kapan saja di `/admin/notifications`) | `SELESAI & TERUJI (U6-A1–A8 & U6-B1–B9 Lulus)` | **Siklus 6.1–6.7 (`f1e470c`):** 2 migrasi DB non-destruktif (`TELEGRAM`, `personalEmail`, `telegramChatId`, `notification_channel_configs`, `telegram_link_tokens`), 3 adapter Email (`SMTP`/`Brevo API`/`Resend API`) + `TelegramBotClient`, enkripsi `AES-256-GCM`, anti-SSRF, webhook aman, cron pengingat harian `daily_reminder_5m`, pembersihan total `Browser Push` dummy, layar `/admin/notifications` 3 tab + 2 tingkat RBAC, koneksi Telegram 1 klik di `/profile`, dan undangan ke Email Pribadi + status pengiriman nyata di `/admin/users` & `/admin/invitations`. Lulus penuh: `71/71` berkas uji backend (`579/579` tes), `51/51` berkas uji frontend (`400/400` tes), `build` backend & frontend `0` galat, serta seluruh uji live Render + Vercel + Supabase (**Kelompok A `U6-A1`–`U6-A8`** & **Kelompok B `U6-B1`–`U6-B9`**) lulus 100% tanpa bocoran rahasia/token. Rincian: `Rencana-dan-Persiapan-Matang-Fase-6-Integrasi-Telegram-dan-Email-SMTP.md` |
| **Fase 7** | Pemasukan Data Asli Perusahaan dari Excel HR, Pembuatan Diagram Teknis (DFD/ERD), Infografis Pengguna, Buku Panduan Terbarui, & Uji Nyata Pra-*Launch* | `R-03`, `R-12`, `L-05` | File Excel data asli HR selesai diisi & contoh tugas per bobot dari tiap Kepala Divisi *(100% terpenuhi)* | `SELESAI & TERUJI (SIAP DEPLOY SERVER KANTOR & GO-LIVE)` | **Siklus 7.1–7.7 (`e9edcfb`, `a20bb1a`, `4eb510a`, `37c3b7e`, `05e8e31`, `1b81bd4`, `64822bc`):** 2 migrasi DB aktif (`PROBATION` & 7 divisi resmi + `Management`), perluasan `Reviewer Sementara` (`Adi Setiawan` → `Delivery`) & isolasi rekan sejajar `Sales` (`Hari Wibowo` vs `Fatchur Rozi`), skrip `seed-production-company.ts` (30 akun asli: 3 inti `ACTIVE` + 27 `INVITED`, 11 PIC kategori termasuk `FINANCE` → `Lisa`, 17 hari libur nasional 2027, 109 contoh bobot `8/8 Siap`, & kategori dispensasi `Libur Pengganti Jadwal Shift`), pembaruan keamanan dependensi (`multer 2.5.0`, `cross-spawn 7.1.2`, `semver 7.8.6`), serta paket dokumentasi final `Dokumen-Final-Launch-WorkPulse/` (4 Diagram Teknis 39 tabel, 2 Infografis PNG/PDF, 2 Buku Panduan Manual MD/PDF lengkap dengan 12 tangkapan layar aplikasi nyata terbaru, Panduan Simulasi 12 Skenario, & Checklist *Cutover*). Lulus penuh pasca-`64822bc`: **`72/72`** berkas uji backend (**`595/595`** tes), **`51/51`** berkas uji frontend (**`402/402`** tes), `build` backend & frontend `0` galat, 12 skenario simulasi live + 5 perbaikan temuan QA + Uji Akhir 2 Menit (undangan Brevo nyata ke `ryyphalosa@gmail.com`, aktivasi, & koneksi 1 klik Telegram di ponsel) lulus 100% dan telah direset bersih kembali. *Catatan lanjutan: penyerahan ke repo perusahaan, deploy server kantor `https://workpulse.dutamedia.com`, Grand Final Manual Test, perekaman 2 Video Demo & Sosialisasi, serta pengiriman undangan Go-Live resmi masuk rangkaian Tahap 3–8 pasca-Fase 7.* |

---

## 2. Matriks Pelacakan Penuh (*Zero-Gap Traceability*)

### A. Pemetaan 12 Poin Masukan Rapat (11 Desember 2026)

| Kode | Isi Masukan Rapat | Keputusan Final | Masuk ke |
|---|---|---|---|
| **`R-01`** | Jumlah minimal dan maksimal `Daily Commitment` disesuaikan dengan masing-masing divisi (*configurable*) | Diatur per divisi di menu `Kebijakan` (menggantikan batas tetap `3` di kode). Opsi `0 Komitmen` tetap dibuka dengan aturan universal wajib alasan & wajib diperiksa atasan (`K-04`). | **Fase 1** |
| **`R-02`** | Pemberian token aktivasi akun disambungkan ke koneksi Telegram / Email | Dibangun bersama modul pengiriman reset kata sandi dan notifikasi luar pada tahap integrasi Telegram & Email menjelang akhir. | **Fase 6** |
| **`R-03`** | Mengganti seluruh nama, email, divisi, dan jabatan *dummy* dengan data asli perusahaan | Data sedang dikumpulkan lewat `Formulir-Data-Perusahaan-Divisi-dan-Karyawan-v2.xlsx`; kode dibersihkan dari data contoh di Fase 1 dan data asli dimasukkan penuh di Fase 7. | **Fase 1 & Fase 7** |
| **`R-04`** | Opsi tetap bisa mengisi `Daily Commitment` di tanggal merah + pengaturan bagian/peran/orang/divisi yang diwajarkan masuk di hari libur vs Sabtu & Minggu | Dibuka pengaturan fleksibel (per Divisi, Peran, atau Individu) di menu `Kebijakan`, tombol tetap isi di tanggal merah untuk karyawan biasa, jam batas pagi terpisah yang *configurable*, serta Sabtu/Minggu boleh isi tanpa wajib lapor. | **Fase 1 & Fase 3** |
| **`R-05`** | Karyawan boleh langsung lembur tanpa izin awal, tetapi poin tambahan lemburnya wajib dicek & disetujui atasan dulu baru masuk ke akun | Centang `Klaim Lembur` langsung tersedia; poin dasar tugas berjalan sesuai aturan, sedangkan poin tambahan lembur (`+5`, *configurable*) berstatus `Menunggu Persetujuan Atasan` sampai disetujui. | **Fase 2 & Fase 3** |
| **`R-06`** | Poin / ukuran bobot pekerjaan dapat direvisi atau diganti oleh atasan (naik atau turun) bila tidak sesuai kenyataan | Atasan dapat mengubah ukuran bobot disertai alasan singkat; sistem otomatis menghitung ulang selisih poin dasar, bonus prioritas, dan selisih cicilan `Carry-Over`. | **Fase 2 & Fase 3** |
| **`R-07`** | Mengganti istilah ukuran bobot poin yang lebih sesuai pengganti `S / M / L / XL` | Dikunci murni: **`Low`**, **`Medium`**, **`High`**, **`Very High`** *(tanpa tambahan kata Ringan/Sedang/Berat/Sangat Berat)*. | **Fase 2, Fase 3, & Fase 4** |
| **`R-08`** | Tabel sampel contoh pekerjaan untuk masing-masing divisi/peran pada setiap ukuran bobot (misal ±10 contoh pekerjaan per bobot) | Dibuat tabel master `work_weight_examples` di database & menu `Kebijakan` (mendukung ±10 contoh × 4 ukuran = ±40 contoh per divisi/peran), tampil di samping formulir karyawan & menjadi acuan langsung AI. | **Fase 2, Fase 3, Fase 4, & Fase 7** |
| **`R-09`** | Dua pilihan validasi bobot selain tabel contoh: **(1)** Atasan wajib cek/approve/revisi setiap bobot (*backup* saat *launch*), atau **(2)** Rekomendasi AI API (Gemini Flash / DeepSeek) berbasis sampel contoh sehingga hanya yang memilih berbeda dari rekomendasi AI yang butuh approval atasan | Dibangun keduanya dalam **1 sistem 2 Mode**: **Mode 1** selesai penuh di Fase 3 sebagai *backup* resmi siap *launch* (dilengkapi tombol setujui cepat 1 klik), dan **Mode 2 (AI)** dibangun di Fase 4 dengan peralihan otomatis ke Mode 1 bila API belum aktif atau gangguan. | **Fase 2, Fase 3, & Fase 4** |
| **`R-10`** | Ketika ada libur nasional maka target poin bulanan disesuaikan (sesuai hari kerja, bukan libur) | Target poin bulanan otomatis dihitung proporsional terhadap hari kerja aktif (Senin–Jumat dikurangi Tanggal Merah Nasional, Cuti Resmi, & Dispensasi Resmi) secara setara untuk seluruh karyawan. | **Fase 2 & Fase 3** |
| **`R-11`** | Daftar hari libur dipakai mengkalkulasi target bulanan & tambahan poin kerja tanggal merah, kecuali Sabtu/Minggu dan kecuali orang/peran/divisi yang diwajarkan masuk tanggal merah | Sabtu/Minggu = `0` bonus libur; Kelompok Diwajarkan Masuk Tanggal Merah = `0` bonus libur (tetap dapat poin dasar & target bulanan tetap dikurangi tanggal merah); Karyawan Biasa masuk Tanggal Merah = dapat tambahan poin tanggal merah (`+5`, *configurable*) setelah disetujui atasan. | **Fase 2 & Fase 3** |
| **`R-12`** | Sebelum *launch* & sosialisasi: buat *Data Flow Diagram* / diagram teknis, infografis visual bagi pengguna baru, serta kelengkapan Buku Panduan Pengguna | Dibuat lengkap pada Fase 7 setelah seluruh tampilan dan aturan Fase 1–6 selesai sehingga 100% akurat sesuai aplikasi akhir. | **Fase 7** |

---

### B. Pemetaan 5 Syarat Wajib Kelayakan Produksi (*Launch Readiness*)

| Kode | Temuan Audit Kode / Syarat Produksi | Bukti Lokasi di Kode Saat Ini | Solusi Wajib | Masuk ke |
|---|---|---|---|---|
| **`L-01`** | Data contoh (*dummy*) masih tertanam langsung di kode produksi | • `defaultProjects` (`PRJ-PORTAL`, `PRJ-CORE`, `PRJ-MOBILE`) di `daily.service.ts`, `dashboard.service.ts`, `RaiseBlockerView.vue`, `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `PulseDashboardView.vue`<br>• `ensureSeedEvents()` (`Siti Rahma`) di `compliance.service.ts`<br>• Cek email `admin@dutamedia.com` / `direktur@dutamedia.com` / `hrga@dutamedia.com` di `policy.service.ts`, `policy-owner-sync.util.ts`, `temporary-reviewer.service.ts`, `TempReviewerView.vue` | Hapus seluruh *fallback* proyek & email contoh dari kode produksi; murni baca tabel database & peran (`CanonicalRole`). | **Fase 1** |
| **`L-02`** | Belum ada fitur **Lupa Kata Sandi / Reset Kata Sandi** | `auth.controller.ts` & `admin-users.controller.ts` baru memiliki `activate` dan `change-password` (wajib tahu sandi lama). | Tambah fitur **Reset Kata Sandi oleh Admin/HRGA** (terbitkan token 72 jam + cabut sesi lama) & halaman `/reset-password`; di Fase 6 disambung kirim otomatis ke Telegram/Email. | **Fase 1 & Fase 6** |
| **`L-03`** | File foto/dokumen bukti disimpan sebagai biner (`Bytes`) di dalam tabel PostgreSQL | `schema.prisma` model `WorkEvidence` kolom `fileData Bytes?` (berisiko memenuhi batas kapasitas database). | Pindahkan penyimpanan berkas bukti ke penyimpanan file khusus (*Object Storage* Supabase Storage / S3 / disk server) dan simpan metadata/path di PostgreSQL. | **Fase 5** |
| **`L-04`** | Backend masih berjalan di server gratis yang berhenti saat tidak diakses 15 menit & `CORS` masih membuka `*.vercel.app` | `main.ts` baris 56 (`origin.endsWith('.vercel.app')`); worker eskalasi 5 menit ikut berhenti saat server gratis mati sementara. | Kunci `CORS` produksi hanya ke domain resmi perusahaan, siapkan konfigurasi server aktif 24 jam penuh, rotasi kunci rahasia, & jadwal *backup* database harian. | **Fase 5** |
| **`L-05`** | Uji operasional menyeluruh dengan struktur organisasi & skenario nyata kantor | Saat ini pengujian masih memakai 25 akun contoh. | Jalankan simulasi nyata lintas divisi setelah data asli HRGA diimpor sebelum undangan resmi disebar ke seluruh karyawan. | **Fase 7** |

---

### C. Pemetaan 10 Aturan Penanganan Kombinasi Kejadian Lapangan

| Kode | Kombinasi Kejadian yang Ditangani | Inti Keputusan & Solusi Sistem | Masuk ke |
|---|---|---|---|
| **`K-01`** | Karyawan dalam 1 hari memicu beberapa persetujuan sekaligus (bobot tugas + kerja tanggal merah / lembur) | **1 notifikasi gabungan per karyawan saat `Evaluasi Sore` terkirim**, tetapi di dalam layar pemeriksaan atasan **tombol keputusannya tetap terpisah per unsur** (`Bobot` vs `Tambahan Lembur/Tanggal Merah`). Khusus `0 Komitmen` tetap dikirim langsung saat pagi. | **Fase 1 & Fase 3** |
| **`K-02`** | Tugas memiliki `Bobot` + `Prioritas Tinggi` + `Lembur / Tanggal Merah`, lalu sebagian direvisi atau ditolak atasan | Bonus `Prioritas Tinggi` otomatis mengikuti bobot final keputusan atasan; penolakan Lembur/Tanggal Merah hanya mengubah tambahan `+5` menjadi `0` tanpa menghapus poin dasar; di Tanggal Merah sistem hanya menampilkan 1 jenis klaim tambahan waktu (anti-dobel dengan lembur). | **Fase 3** |
| **`K-03`** | Tugas berlanjut (`Carry-Over` / `Sebagian`) bertemu revisi bobot atasan di hari berikutnya, lompatan akhir pekan/libur, atau klaim lembur berulang | **(A)** Bobot mengikat 1 rantai tugas dan otomatis menghitung selisih dari cicilan poin yang sudah cair; **(B)** Libur/akhir pekan tidak menambah hari keterlambatan tetapi tugas Sabtu/Libur berstatus `Lanjutkan Besok` tetap ditarik Senin; **(C)** Tampil peringatan di layar atasan jika tugas lanjutan yang sama sudah pernah disetujui lembur sebelumnya. | **Fase 1 & Fase 3** |
| **`K-04`** | Pagi `0 Komitmen`, lalu siang hari muncul `Pekerjaan Tambahan` mendadak ATAU pagi itu juga `0 Komitmen` ditolak atasan | Tab `Pekerjaan Tambahan` tetap terbuka walau pagi `0 Komitmen` (jika ada tugas tambahan, sore wajib EOD). Saat menolak `0 Komitmen` di hari yang sama, atasan punya 2 pilihan: **`Tolak & Minta Isi Komitmen Sekarang`** (buka kunci 60 menit, status `Terlambat`) atau **`Tolak sebagai Pelanggaran`** (pengurangan poin + Kepatuhan + Coaching). | **Fase 1 & Fase 3** |
| **`K-05`** | Karyawan mengajukan `Koreksi Laporan` setelah atasan sudah menyetujui atau merevisi poin | Koreksi Minor (ejaan teks) tidak mengubah keputusan poin; Koreksi Material langsung menyertakan konfirmasi/penyesuaian bobot di layar `Review Koreksi` dan otomatis menghitung selisih poin (`+` / `-`). | **Fase 3** |
| **`K-06`** | Atasan langsung sedang cuti, lupa memeriksa berhari-hari, atau mendekati `Tutup Buku Akhir Bulan` | Saat cuti otomatis dialihkan ke `Reviewer Sementara` atau naik ke atasan tingkat atasnya (`Head → Direktur`); pengingat otomatis di Hari Kerja ke-2 dan eskalasi ke Head/HRGA di Hari Kerja ke-4; `Tutup Buku` menahan penguncian & memperingatkan Head/Direktur bila masih ada item bawahan yang belum diputuskan. | **Fase 1 & Fase 3** |
| **`K-07`** | Tugas ditautkan ke tiket `Blocker` sekaligus dikerjakan Lembur / di Tanggal Merah | Poin dasar diambil salah satu yang tertinggi (anti-poin dasar ganda), tetapi tambahan `+5` Lembur / Tanggal Merah yang disetujui atasan **tetap ditambahkan** di atasnya. | **Fase 3** |
| **`K-08`** | Karyawan merangkai kalimat tugas agar AI memberi rekomendasi `High / Very High` supaya lolos tanpa cek atasan di Mode 2 | Tiga pengaman tetap aktif di Mode 2: **(1)** `Very High` selalu wajib disetujui atasan walau cocok dengan AI; **(2)** Pola bobot tinggi tidak wajar (`≥ 2` tugas `High` baru/hari atau `> 60%` `High+Very High`/minggu) tetap wajib dicek atasan; **(3)** Atasan tetap bisa merevisi bobot dari `Detail Output` setelah melihat bukti foto *Before–After*. | **Fase 4** |
| **`K-09`** | Lembur malam hari kerja melewati pukul `21:00 WIB` dan menyeberang ke Tanggal Merah / akhir pekan | Pekerjaan lembur susulan wajib mengisi **`Tanggal Aktual Pengerjaan`**; jenis klaim tambahan mengikuti tanggal aktual dimulainya pekerjaan tersebut dan ditampilkan jelas ke atasan. | **Fase 3** |
| **`K-10`** | Admin mengubah batas minimal/maksimal komitmen divisi atau kebijakan jam di tengah hari setelah karyawan sudah mengirim laporan pagi | Setiap laporan yang sudah terkirim menyimpan aturan saat dikirim (`policySnapshot`) sehingga tetap sah; aturan baru berlaku untuk pengiriman berikutnya / hari berikutnya. | **Fase 1** |

---

## 3. Aturan Wajib Bahasa, Disiplin Eksekusi, & Standar Kualitas

Seluruh ketentuan di Bagian 3 ini **wajib dipatuhi tanpa pengecualian** pada setiap diskusi, penulisan teks antarmuka aplikasi, pesan error, dokumen, maupun penulisan kode dari Fase 1 sampai Fase 7.

### A. Aturan Bahasa & Empati Pengguna
1. **Bahasa Indonesia yang simpel, langsung, harfiah (makna sebenarnya), konkret, dan tidak berbelit-belit.**
2. **Dilarang keras memakai kata konotatif, kiasan, atau perumpamaan (analogi)** — baik saat berdiskusi dengan Harry, di dalam dokumen, maupun di teks layar aplikasi. Gunakan nama menu, nama tombol, angka, dan kejadian kerja nyata apa adanya.
3. **Dilarang menampilkan kode teknis mentah di layar pengguna** (seperti `PARTIALLY_COMPLETED`, `BUSINESS_HOURS`, `PENDING_APPROVAL`, `NaN`, `null`, atau `undefined`). Seluruh label layar wajib memakai bahasa kerja kantor sehari-hari yang langsung dipahami karyawan non-IT, kecuali 4 nama ukuran bobot yang memang ditetapkan resmi: **`Low`**, **`Medium`**, **`High`**, **`Very High`**.
4. **Mulai penjelasan dari kesimpulan / jawaban utama dulu**, baru diikuti alasan dan rincian langkah secara runtut.

### B. Disiplin Pengerjaan Bertahap & Persetujuan Perubahan
1. Pengerjaan dilakukan **1 Fase demi 1 Fase secara berurutan (`Fase 1 → Fase 7`)**. Dilarang melompati fase atau mencampur kode fase berikutnya sebelum fase berjalan lulus pengujian 100%.
2. Jika di tengah pengerjaan suatu fase ditemukan kondisi baru yang mengharuskan penyesuaian aturan bisnis di luar dokumen ini, **wajib didiskusikan dan disetujui Harry terlebih dahulu** sebelum diubah.
3. **4 berkas UAT lama yang terproteksi dilarang disentuh, diubah, atau ikut di-*commit***:
   - `UAT-Manual-Test-Cases.md`
   - `UAT/UAT-Execution-Checklist.md`
   - `UAT/UAT-Execution-Log.csv`
   - `UAT/UAT-Manual-Test-Cases.md`

### C. Tujuh Langkah Wajib (*SOP Eksekusi*) di Setiap Fase
1. **Langkah 1 — Audit Konteks Kode Nyata:** Baca langsung `schema.prisma`, service, controller, DTO, komponen Vue, dan file unit test yang terdampak. Dilarang menebak nama field atau perilaku fungsi.
2. **Langkah 2 — Migrasi Database Non-Destruktif *(bila ada perubahan skema)*:** Pastikan migrasi SQL aman terhadap data yang sudah ada (*default value* / *backfill* lengkap), tidak melanggar trigger PostgreSQL, lalu jalankan `npx prisma migrate deploy` dan `npx prisma generate`.
3. **Langkah 3 — Implementasi Backend & Unit Test:** Bangun validasi input, logika bisnis, perlindungan hak akses (`RBAC`), pencatatan `AuditLog`, serta unit test lengkap untuk skenario normal maupun kondisi batas (*edge cases*).
4. **Langkah 4 — Implementasi Frontend & Unit Test:** Bangun tampilan Vue yang bersih, responsif di layar laptop maupun ponsel, bebas teks terpotong, beserta unit test komponennya.
5. **Langkah 5 — Pemeriksaan Kualitas Otomatis (*Quality Gate* Wajib 100% Lulus):**
   - `npm run test:backend` → 100% lulus (`0` gagal)
   - `npm run build:backend` → `0` error TypeScript
   - `npm run test:frontend` → 100% lulus (`0` gagal)
   - `npm run build:frontend` → `0` error TypeScript / Vite
6. **Langkah 6 — Verifikasi Visual & Fungsional Nyata di Browser:** Uji langsung seluruh alur fitur baru dan kombinasi kejadiannya di browser untuk memastikan tidak ada cacat tampilan, error konsol, atau regresi pada fitur lama.
7. **Langkah 7 — Pembaruan Status Dokumen & Laporan Ringkas ke Harry:** Perbarui status fase pada tabel Bagian 1 dokumen ini menjadi `SELESAI & TERUJI`, lalu laporkan hasilnya kepada Harry untuk persetujuan commit/push dan lanjut ke fase berikutnya.

### D. Enam Aturan Inti Sistem Lama yang Wajib Tetap Terjaga
1. **Eskalasi Cuti Vertikal (`DEC-014`):** Saat penanggung jawab atau pemeriksa sedang tercatat Cuti Resmi aktif, tugas/persetujuan tidak boleh turun ke rekan sejawat atau bawahan tanpa mandat — wajib beralih ke `Reviewer Sementara` aktif atau naik vertikal ke atasan langsungnya (`N+1 → Head → Direktur`).
2. **Penanggung Jawab Kategori (`DEC-017`):** Pengarahan 16 kategori kendala ke spesialis tetap berjalan lewat `blocker_category_owners` dan penanda `isCategoryOwner`.
3. **Isolasi Hak Akses Divisi (`RBAC`):** Kepala Divisi (`HEAD`) hanya dapat melihat dan menyetujui data anggota divisinya sendiri; `CEO_MANAGEMENT`, `SYSTEM_ADMIN`, dan pemegang `Pengecualian Permanen` selalu bebas dari kewajiban laporan harian dan daftar `Belum Submit`.
4. **Zona Waktu Tunggal `Asia/Jakarta` (`WIB`):** Seluruh penentuan tanggal kerja (`workDate`), jam batas pagi/sore, perhitungan hari libur, dan penutupan buku bulanan wajib memakai zona waktu `Asia/Jakarta` (`UTC+07:00`) secara konsisten.
5. **Pemisahan Catatan Sistem vs Bantuan Rekan:** Log sistem pada tiket kendala (`[SLA_MODE_CHANGED]`, `[TIKET_DIJEDA]`) tidak boleh pernah terhitung sebagai kontribusi bantuan rekan kerja.
6. **Trigger Anti-Backdating Database (`trg_no_backdating`):** Tetap aktif menjaga keutuhan tanggal catatan akuntabilitas; pencatatan lembur lintas tengah malam diselesaikan melalui kolom terpisah `overtimeWorkDate` (tanggal aktual pelaksanaan) pada laporan hari kerja pencatatan, bukan dengan memanipulasi `workDate` masa lalu.

---

## 4. Rujukan Aturan Bisnis Baru yang Sudah Dikunci

### A. Tabel Perbandingan Resmi 4 Kondisi Hari Kerja

| Kondisi Hari & Kelompok Karyawan | Pengaruh ke Target Poin Bulanan | Jika Tidak Mengisi Laporan Hari Itu | Batas Jam `Komitmen Pagi` (*Configurable*) | Poin Dasar Tugas jika Bekerja & Selesai | Poin Tambahan Hari Libur |
|---|---|---|---|---|---|
| **1. Hari Kerja Normal** *(Senin–Jumat bukan Tanggal Merah)* | Dihitung sebagai hari kerja aktif | Terhitung **`Tidak Lapor`** (masuk Kepatuhan & pengurangan poin sesuai aturan) | Bawaan: Tepat Waktu `09:00` · Kunci `09:30 WIB` | **Dapat penuh** (`Low +5`, `Medium +10`, `High +20`, `Very High +30`) | Tidak berlaku *(adanya Klaim Lembur `+5` jika bekerja di luar jam kerja & disetujui atasan)* |
| **2. Hari Sabtu & Minggu** *(Semua Karyawan — Bukan Tanggal Merah)* | **Tidak** menambah target bulanan | **Aman** (`0` pelanggaran, tidak masuk `Belum Submit`) | Bawaan: Longgar s.d. batas kunci sore `21:00 WIB` *(bisa diubah di Kebijakan)* | **Dapat penuh** *(boleh masuk & isi kegiatan harian biasa)* | **`+0`** *(tidak ada tambahan poin libur)* |
| **3. Tanggal Merah Resmi — Kelompok Diwajarkan Masuk** *(Divisi / Peran / Individu yang terdaftar)* | Tanggal merah **tetap mengurangi target bulanan** setara karyawan lain | **Aman** (`0` penalti otomatis bila hari itu sedang tidak bertugas) | Bawaan tersendiri: **`12:00 WIB`** *(bisa diubah di Kebijakan)* | **Dapat penuh** | **`+0`** *(tidak dapat tambahan poin tanggal merah)* |
| **4. Tanggal Merah Resmi — Karyawan Biasa** *(Tidak termasuk kelompok diwajarkan masuk)* | Tanggal merah **mengurangi target bulanan** | **Aman** (`0` pelanggaran, tampil info hari libur resmi) | Bawaan: Longgar s.d. batas kunci sore `21:00 WIB` *(setelah klik tombol `Tetap Isi di Hari Libur`)* | **Dapat penuh** | **Dapat `+5` / tugas (*configurable*)** setelah **disetujui atasan** *(tidak dobel dengan lembur)* |

### B. Ringkasan Angka Dasar Sistem Poin (Seluruhnya *Configurable* di Menu `Kebijakan`)
- **4 Ukuran Bobot Pekerjaan (Poin Dasar `Selesai`):**
  - **`Low`** = **`+5`** *(cicilan `Sebagian` maks: `2 + 3 = 5`)*
  - **`Medium`** = **`+10`** *(cicilan `Sebagian` maks: `3 + 3 + 4 = 10`)*
  - **`High`** = **`+20`** *(cicilan `Sebagian` maks: `6 + 6 + 8 = 20`)*
  - **`Very High`** = **`+30`** *(cicilan `Sebagian` maks: `9 + 9 + 12 = 30`)*
- **Bonus Prioritas Tinggi** *(mengikuti bobot final setelah verifikasi/revisi atasan)*: `+5` untuk `Low / Medium` (tuntas di hari yang sama), `+10` untuk `High / Very High` (tuntas maks. 2 hari kerja atau tertahan Blocker aktif sah).
- **Tambahan Waktu di Luar Hari/Jam Normal** *(hanya boleh salah satu per tugas, wajib **disetujui atasan** sebelum masuk ke saldo poin)*:
  - **Tambahan Lembur (Hari Kerja di luar jam operasional):** bawaan **`+5 poin` / tugas** (*configurable*).
  - **Tambahan Kerja Tanggal Merah (Khusus Karyawan Biasa di `CompanyHoliday`):** bawaan **`+5 poin` / tugas** (*configurable* pada kolom terpisah dari lembur).

---

## 5. Spesifikasi Rinci Pengerjaan per Fase (Fase 1 s.d. Fase 7)

---

### FASE 1 — Pembersihan Kode Contoh, Reset Kata Sandi, Batas Komitmen per Divisi, Pemeriksaan `0 Komitmen`, & Aturan Tanggal Merah / Akhir Pekan

#### 1.1. Pembersihan Data Contoh di Kode Produksi (`L-01`)
- **`daily.service.ts` & `dashboard.service.ts`:** Hapus array `defaultProjects` (`PRJ-PORTAL`, `PRJ-CORE`, `PRJ-MOBILE`). Daftar `availableProjects` murni berasal dari `projectAuthorityMapping` aktif di database (jika belum ada proyek di database, kembalikan array kosong `[]` dengan rapi).
- **`RaiseBlockerView.vue`, `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `PulseDashboardView.vue`:** Hapus seluruh daftar proyek *hardcoded* `PRJ-PORTAL` dkk.; ambil daftar proyek aktif dari endpoint backend sehingga 100% dinamis.
- **`compliance.service.ts`:** Hapus fungsi `ensureSeedEvents()` yang menyisipkan `Siti Rahma` / `Nadia` secara diam-diam, dan ganti pencarian `hrga@dutamedia.com` menjadi pencarian user aktif berperannya `CanonicalRole.HRGA` atau `SYSTEM_ADMIN`.
- **`policy.service.ts`, `policy-owner-sync.util.ts`, `temporary-reviewer.service.ts`, `TempReviewerView.vue`:** Ganti seluruh pengecekan string email `admin@dutamedia.com`, `direktur@dutamedia.com`, `hrga@dutamedia.com` menjadi pengecekan `role` (`SYSTEM_ADMIN`, `CEO_MANAGEMENT`, `HRGA`). *(Data contoh tetap hanya berada di dalam file seeder `prisma/seed.ts` dan `prisma/seed-takeover-demo.ts`, tidak pernah di kode aplikasi produksi).*

#### 1.2. Fitur Reset Kata Sandi oleh Admin & HRGA (`L-02`)
- **Database (`schema.prisma`):** Tambahkan tabel `password_reset_tokens` (atau perluas mekanisme token aman 64 karakter di-hash SHA-256 dengan masa berlaku 72 jam, `usedAt`, `revokedAt`, `createdByUserId`).
- **Backend (`AdminUsersController`, `AuthController`, `AuthService`):**
  - `POST /api/v1/admin/users/:userId/reset-password` (khusus `SYSTEM_ADMIN`, `HRGA`, `CEO_MANAGEMENT`): mencabut token reset lama yang belum terpakai, memutus seluruh sesi login aktif pengguna tersebut, mencatat `AuditLog`, dan mengembalikan tautan/token reset sekali pakai.
  - `GET /api/v1/auth/reset-password-preview?token=...` & `POST /api/v1/auth/reset-password` (publik, ber-rate-limit): memvalidasi token aktif dan menyimpan hash kata sandi baru Argon2id.
- **Frontend:**
  - Tombol **`Reset Kata Sandi`** pada baris pengguna aktif di `/admin/users` lengkap dengan modal salin token/tautan reset.
  - Halaman publik `/reset-password` serta keterangan bantuan *"Lupa Kata Sandi? Hubungi HRGA / Admin untuk mendapatkan tautan atur ulang kata sandi"* pada halaman `/login`.

#### 1.3. Batas Minimal & Maksimal `Daily Commitment` per Divisi (`R-01`, `K-10`)
- **Kebijakan (`PolicyCategory.COMMITMENT_QUOTA` — dipisahkan mandiri dari `COMPLIANCE_THRESHOLD`):**
  - Menyimpan objek `divisionCommitmentLimits: Record<string, { minCommitmentsPerDay: number; maxCommitmentsPerDay: number }>` dengan nilai bawaan `{ minCommitmentsPerDay: 1, maxCommitmentsPerDay: 3 }` untuk seluruh divisi (rentang yang diizinkan: `min` `1–10`, `max` `1–10`, `min <= max`).
- **Backend (`DailyService` & `PolicyService`):**
  - `GET /api/daily/today` mengirimkan `commitmentLimits: { min, max, division }` sesuai divisi aktif pengguna hari itu (membaca `COMMITMENT_QUOTA` dengan cadangan otomatis ke `COMPLIANCE_THRESHOLD` untuk data lama).
  - `POST /api/daily/morning` memvalidasi: jika bukan `0 Komitmen`, maka `commitments.length` wajib berada di antara `min` s.d. `max` divisi pengguna, lalu menyimpan `commitmentLimits` tersebut ke dalam `policySnapshot`.
- **Frontend (`PolicySettingsView.vue` & `MorningCommitmentView.vue`):**
  - Tombol **`Ubah Batas Komitmen`** di kartu Bagian 4 langsung membuka formulir khusus `Batas Komitmen Harian per Divisi` (`COMMITMENT_QUOTA`) tanpa tercampur pengaturan `Carry-Over`.
  - Formulir `MorningCommitmentView.vue` menyesuaikan jumlah slot awal (= `min`) dan batas tombol `+ Tambah Komitmen` (= `max`) secara dinamis sesuai divisi pengguna.

#### 1.4. Pemeriksaan `0 Komitmen` oleh Atasan (`R-01`, `K-04`, `K-06`)
- **Database (`schema.prisma`):**
  - Tambahkan kolom status pemeriksaan `0 Komitmen` pada `DailyAccountabilityRecord`: `zeroCommitmentReviewStatus` (`PENDING` / `APPROVED` / `REJECTED_REOPENED` / `REJECTED_VIOLATION`), `zeroCommitmentReviewedById`, `zeroCommitmentReviewedAt`, `zeroCommitmentReviewNote`, serta `morningReopenedUntil` (`Timestamptz?` untuk pembukaan kunci sementara 60 menit).
- **Backend (`DailyService`, `DashboardService`):**
  - Saat karyawan mengirim `0 Komitmen`: status otomatis `PENDING`, kirim notifikasi pagi itu juga ke atasan langsung (atau `Reviewer Sementara` / atasan N+1 jika atasan sedang cuti resmi).
  - Endpoint keputusan atasan `POST /api/daily/records/:id/review-zero-commitment`:
    1. `APPROVE`: sah, karyawan tidak wajib kirim `Evaluasi Sore` kosong hari itu (kecuali ia menambahkan `Pekerjaan Tambahan` siang hari).
    2. `REJECT_AND_REOPEN`: hanya berlaku di hari yang sama sebelum batas kunci sore; membuka kunci pengisian `Komitmen Pagi` karyawan selama 60 menit (`morningReopenedUntil = now + 60 menit`), mengirim notifikasi ke karyawan untuk segera mengisi komitmen, dan saat dikirim status waktunya dicatat `LATE`.
    3. `REJECT_AS_VIOLATION`: mencatat peristiwa pelanggaran di `ComplianceEvent` (`NO_SUBMISSION`), mengirim notifikasi ke karyawan & HRGA, serta menyiapkan pemicu pengurangan poin untuk Fase 3.
  - Pastikan `POST /api/daily/additional-work` tetap mengizinkan penambahan `Pekerjaan Tambahan` meskipun rekaman pagi hari itu awalnya `0 Komitmen`.
- **Frontend (`PulseDashboardView.vue` & `MorningCommitmentView.vue`):**
  - Kartu/baris persetujuan cepat `0 Komitmen` di `Pulse Dashboard` atasan dengan ke-3 tombol keputusan.
  - Status `0 Komitmen` (`Menunggu Pemeriksaan Atasan` / `Disetujui Atasan` / `Diminta Mengisi Komitmen Ulang` / `Ditolak sebagai Pelanggaran`) tampil jelas di `My Today` karyawan.

#### 1.5. Pengaturan Tanggal Merah, Akhir Pekan, & Kelompok Diwajarkan Masuk Tanggal Merah (`R-04`, `K-03B`)
- **Database & Kebijakan:**
  - Menggunakan kategori kebijakan mandiri `PolicyCategory.HOLIDAY_WORK_POLICY` (dipisahkan dari `CHECKIN_TIMING` agar jam harian biasa tidak tercampur dengan jadwal hari libur), memuat parameter *configurable*:
    - `holidayExpectedMorningOnTimeCutoff` (bawaan `"12:00"`), `holidayExpectedMorningLockCutoff` (bawaan `"12:30"`),
    - `optionalWorkdayMorningLockCutoff` (bawaan `"21:00"` — mengikuti jam kunci sore untuk Sabtu/Minggu dan karyawan biasa yang masuk sukarela di Tanggal Merah).
    - `holidayWorkExpectations`: daftar `divisions` (`CanonicalFunction[]`), `roles` (`CanonicalRole[]`), dan `userIds` (`string[]`), plus *override* opsional per baris `CompanyHoliday`.
- **Backend (`DailyService`, `WorkdayService`, `DashboardService`, `ReportsService`):**
  - `GET /api/daily/today` mengembalikan konteks kalender hari ini: `dayCategory` (`REGULAR_WORKDAY` | `WEEKEND` | `HOLIDAY_EXPECTED_WORK` | `HOLIDAY_OPTIONAL_WORK`), `holidayName`, serta batas jam pagi/sore yang berlaku untuk kategori hari tersebut.
  - Pada `WEEKEND` dan `HOLIDAY_OPTIONAL_WORK` (maupun `HOLIDAY_EXPECTED_WORK` yang tidak sedang bertugas): pengguna **tidak pernah** dimasukkan ke daftar `Belum Submit` atau peristiwa pelanggaran `NO_SUBMISSION`.
  - Perbarui `WorkdayService.getPreviousWorkday`: cari rekaman harian terakhir pengguna; jika pengguna memiliki rekaman kerja pada hari Sabtu/Minggu/Tanggal Merah di antara hari kerja terakhir dan hari ini yang memuat tugas `continuation = CONTINUE`, tarik draf `Carry-Over` tersebut agar tidak terlewat di hari Senin, sementara hari libur/akhir pekan kosong tidak pernah menambah `carryOverDaysCount`.
- **Frontend (`PolicySettingsView.vue` & `MorningCommitmentView.vue`):**
  - Pengaturan jam batas pagi khusus Tanggal Merah / Akhir Pekan dan pemilih **Divisi / Peran / Nama Karyawan yang Diwajarkan Masuk Tanggal Merah** di `/admin/policies`.
  - Tampilan ramah di `MorningCommitmentView.vue`:
    - Pada Tanggal Merah bagi karyawan biasa: tampil kartu pemberitahuan *"Hari Ini Tanggal Merah Resmi ([Nama Libur]) — Anda tidak wajib mengisi laporan harian"* disertai tombol **`Tetap Isi Komitmen Kerja di Hari Libur`**.
    - Pada Sabtu/Minggu: tampil penanda *"Akhir Pekan (Sabtu/Minggu) — Tidak wajib lapor, namun formulir tetap terbuka jika Anda bekerja hari ini"*.

#### 1.6. Penyesuaian & Penyempurnaan Selama Pengerjaan Fase 1 — Pengelolaan Proyek & Penanggung Jawab (Hasil Uji Coba Langsung)
*(Tambahan penyesuaian yang disepakati bersama Harry pada 15 Desember 2026 saat pengujian Fase 1.1 pada menu `Administration → Struktur Organisasi → Kewenangan Proyek`)*:
- **Database (`schema.prisma` & migrasi `20261215093000_project_involved_functions`):**
  - Menambahkan kolom `involved_functions` (`canonical_function_enum[]`) pada `project_authority_mappings` dengan pengisian otomatis (*backfill*) dari `involved_function` yang sudah ada agar setiap proyek dapat melibatkan 1 atau lebih divisi secara setara tanpa membedakan "divisi utama".
- **Backend (`ProjectAuthorityService`, `ProjectAuthorityController`, `BlockerService`, `DashboardService`):**
  - Menambahkan endpoint `PATCH /api/v1/admin/project-authorities/:id` untuk mengubah data proyek yang sedang aktif (mengubah nama/divisi memperbarui baris aktif, sedangkan pergantian `Project Manager` / `Pengarah Proyek` pada tanggal efektif baru otomatis menutup versi lama dan membuat versi baru agar histori tetap terjaga).
  - Menolak pembuatan proyek baru jika `projectCode` masih digunakan oleh proyek aktif lain (`409 Conflict`), serta mendukung pengisian otomatis `projectCode` jika dikosongkan.
  - Kolom `assignmentReason` dibuat opsional: saat tambah proyek baru otomatis diisi `"Penambahan proyek baru"`, saat ubah proyek otomatis diisi ringkasan perubahan bila dikosongkan; seluruh aksi tambah, ubah, dan tutup proyek dicatat ke `audit_logs` lengkap dengan data sebelum dan sesudah.
  - Seluruh akses `Antrean Blocker` Kepala Divisi/Reviewer Sementara, `Pulse Dashboard` Project Manager, dan `Radar Risiko Proyek` membaca daftar penuh `involvedFunctions`. Jalur cadangan eskalasi saat PM cuti mengikuti divisi aktual PM (lalu naik ke Direktur), bukan bergantung pada satu "divisi utama".
- **Frontend (`OrgMappingView.vue`):**
  - Tombol **`Ubah`** pada setiap baris proyek aktif di tabel (di samping **`Tutup Wewenang`**), kolom **`MASA BERLAKU`** dibuat ringkas 2 baris sehingga seluruh 6 kolom muat penuh di layar laptop tanpa perlu geser kanan-kiri.
  - Saat menambah proyek baru: kolom **`Kode Proyek`** terisi otomatis mengikuti ketikan **`Nama Proyek`** (tetap bisa diedit manual) dan dikunci saat mode Ubah; kolom **`Alasan Penunjukan`** dihapus dari form Tambah Baru dan tampil sebagai **`Catatan / Alasan Perubahan (Opsional)`** pada form Ubah.
  - Label **`Escalation Reviewer`** diganti menjadi **`Pengarah Proyek`** disertai penjelasan singkat fungsinya; label **`Fungsi Terlibat`** (dropdown tunggal) diganti menjadi kotak centang **`Divisi Terlibat`** (minimal 1, boleh lebih dari 1, tampil lengkap di tabel proyek).
- **Penyempurnaan Reset Kata Sandi (`LoginView.vue`, `ResetPasswordView.vue`, `AdminUsersView.vue`):**
  - Tautan **`Lupa kata sandi?`** di halaman Masuk Sistem menampilkan kotak panduan singkat menghubungi HRGA/Admin (tidak lagi mengubah tab **`Aktivasi Akun`**).
  - Halaman `/reset-password` dibuka murni melalui tautan langsung dari HRGA/Admin (tanpa kolom input manual kode token 64 karakter), dan gaya huruf seluruh input/placeholder diseragamkan di `main.css`.
  - Modal penerbitan reset di `/admin/users` menampilkan 1 kotak **`Tautan Atur Ulang Kata Sandi`** saja, otomatis tersalin ke clipboard, mencegah tutup tak sengaja saat klik di luar kotak atau belum disalin, serta menyediakan tombol 1 klik **`Buat Tautan Baru`** bila tautan lama lupa disalin.
- **Pemisahan Penuh 7 Kategori Kebijakan Mandiri (`schema.prisma`, migrasi `20261215105000_separate_commitment_quota_and_holiday_policy`, `PolicyService`, `DailyService`, `PolicySettingsView.vue`):**
  - Menambahkan 2 kategori kebijakan resmi baru di `PolicyCategory`: **`HOLIDAY_WORK_POLICY`** (*Jadwal Tanggal Merah & Akhir Pekan*) dan **`COMMITMENT_QUOTA`** (*Batas Komitmen Harian per Divisi*), sehingga total terdapat 7 kategori kebijakan yang terpisah rapi baik di kartu tampilan, tombol ubah masing-masing kartu, form modal edit, daftar Pemilik Kebijakan, maupun filter Jejak Audit Perubahan Kebijakan.
  - Pemilik kebijakan awal (`Direktur`, `Admin`, `HRGA`) disinkronkan otomatis untuk ke-7 kategori di `seed.ts`, `policy-owner-sync.util.ts`, dan basis data aktif.

---

### FASE 2 — Pembaruan Dokumen Resmi Aturan Sistem Poin ke Versi Final Hasil Rapat (v2.0)

1. Memperbarui penuh `Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.md` ke **Versi 2.0** sesuai seluruh keputusan di Bagian 2 & Bagian 4 dokumen ini:
   - Mengganti seluruh `Ringan (S) / Sedang (M) / Berat (L) / Sangat Berat (XL)` menjadi murni **`Low` / `Medium` / `High` / `Very High`**.
   - Memperbarui ketentuan sampel contoh pekerjaan menjadi **±10 contoh per tingkat bobot per divisi/peran**.
   - Memasukkan tabel resmi 4 kondisi hari kerja (Hari Biasa, Sabtu–Minggu, Tanggal Merah Kelompok Diwajarkan Masuk, Tanggal Merah Karyawan Biasa), penyesuaian target bulanan saat libur nasional, wajib approval atasan untuk tambahan lembur & tambahan tanggal merah, wewenang revisi bobot atasan, skema **Mode 1 (*Backup* Wajib Approval Atasan)** vs **Mode 2 (Rekomendasi AI API)**, serta seluruh **10 aturan kombinasi kejadian (`K-01` s.d. `K-10`)**.
2. Menghasilkan ulang `Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.pdf` (menggunakan encoding stream ASCII85 yang tahan korupsi UTF-8) dan memverifikasi visual seluruh halamannya lewat mesin render PDF Windows.

---

### FASE 3 — Pembangunan Kode Sistem Poin Performa + Tabel 10 Contoh Divisi + Mode 1 (Persetujuan & Revisi Atasan Siap *Launch*) *(STATUS: SELESAI & TERUJI)*

#### Delapan Keputusan Arsitektur & Alur Layar Fase 3 yang Dikunci (16 Desember 2026)
1. **Pemisahan Kartu ke-8 Kebijakan (`POINT_SYSTEM`) dari Halaman `Contoh Bobot Pekerjaan Divisi` (`/point-examples`):**
   - Di `/admin/policies`, Kartu ke-8 (**`8. Aturan Angka & Mode Sistem Poin Performa`**) khusus mengatur seluruh angka poin, target bulanan, batas penalti, tanggal mulai berlaku, dan pilihan Mode 1 / Mode 2.
   - Pengelolaan `±10 contoh pekerjaan per bobot` dipisah ke halaman mandiri **`Contoh Bobot Pekerjaan`** (`/point-examples`), terbuka bagi `SYSTEM_ADMIN`, `CEO_MANAGEMENT`, `HRGA` (semua 10 divisi) serta `HEAD` (khusus melihat dan mengubah contoh divisinya sendiri).
2. **Penempatan Menu Baru di Sidebar (Menjaga `Administration` Khusus `ADMIN_LEVEL`):**
   - Grup **Workspace**: **`Rapor Poin Saya`** (`/points/me`).
   - Grup **Management**: **`Contoh Bobot Pekerjaan`** (`/point-examples` — `SYSTEM_ADMIN`, `CEO_MANAGEMENT`, `HEAD`, `HRGA`), **`Pemeriksaan Poin Tim`** (`/points/reviews`), dan **`Rekap Poin Tim`** (`/points/team-recap`).
   - Di `Pulse Dashboard` hanya ditampilkan kotak ringkas pengingat jumlah pengajuan poin yang menunggu pemeriksaan menuju `/points/reviews`.
3. **Pemeriksa Tunggal Kartu Poin Harian (Atasan Langsung vs Project Manager):**
   - Pemeriksa utama kartu poin harian & klaim Lembur/Tanggal Merah adalah **Atasan Langsung Organisasi** karyawan (`directManagerId`, dengan pengalihan otomatis ke `Reviewer Sementara` atau naik vertikal `Head → Direktur` saat cuti sesuai `DEC-014`).
   - **Project Manager** tetap melihat tugas terkait proyeknya dan memiliki tombol **`Penyesuaian Poin Kontribusi Proyek`** (`maks. ±20 poin`) atau mengusulkan catatan ke Head Divisi tanpa memecah antrean persetujuan harian utama.
4. **Kolom `Kelompok Target Poin` (`PointTargetTier`) pada Penugasan Karyawan:**
   - Tambahkan enum `PointTargetTier` (`JUNIOR_INTERN` `350`, `STAFF_SENIOR` `500`, `LEAD_MANAGEMENT` `500`, `EXEMPT`) pada `OrganizationalAssignment` lengkap dengan pilihan bawaan otomatis (Intern → `JUNIOR_INTERN`, Supervisor/Head/PM → `LEAD_MANAGEMENT`, CEO/Admin → `EXEMPT`, lainnya → `STAFF_SENIOR`) dan ditampilkan menyatu di kolom `JABATAN & PERAN` pada `/admin/organization`.
5. **Tempat Pengisian Bobot, Prioritas, Klaim Lembur/Tanggal Merah, & Tautan Blocker:**
   - Pilihan `Bobot` (`Low / Medium / High / Very High`) dan `Prioritas` (`Normal / Prioritas Tinggi`) dipilih saat mengisi `Komitmen Pagi` maupun `Pekerjaan Tambahan`.
   - Centang **`Klaim Lembur`** (atau **`Klaim Kerja Tanggal Merah`** khusus Karyawan Biasa di tanggal merah) tersedia di `Pekerjaan Tambahan` **dan** di `Evaluasi Sore` (untuk `Komitmen Pagi` yang dituntaskan lembur).
   - Tambahkan kolom `linkedBlockerId` pada `AdditionalWork` agar aturan anti-poin dasar ganda `Blocker` (`K-07`) bekerja penuh untuk tugas pagi maupun tambahan.
6. **Tugas Berpoin `0` di Mode 1 (`Belum Selesai` / `Dibatalkan` Tanpa Cicilan):**
   - Pada Mode 1, tugas yang hari itu menghasilkan `0 poin` (`Belum Selesai` atau `Dibatalkan` tanpa cicilan `Sebagian` sebelumnya) berstatus `weightApprovalStatus = NOT_REQUIRED` agar tidak membebani antrean atasan — kecuali bila memicu peringatan pembatalan pasca-`Sebagian` atau `Indikasi Risiko Disembunyikan`.
   - Pengajuan berpoin `> 0` yang masih menunggu keputusan atasan tampil di kotak **`Menunggu Persetujuan Atasan`** pada rapor karyawan.
7. **Aturan Tepat `Tidak Lapor` Harian (`00:15 WIB`) & Tanggal Mulai Berlaku:**
   - Kosong `Komitmen Pagi` dan `Evaluasi Sore` seharian = pelanggaran seharian (`-10` mulai kejadian ke-2); ada pagi/tugas tambahan tapi tanpa `Evaluasi Sore`, atau pagi kosong lalu lapor lewat alasan *Komitmen Pagi Terlewat* = kosong 1 sesi (`-5` mulai kejadian ke-2); kejadian ke-1 = `0` (pengingat).
   - Gunakan parameter `pointsEffectiveStartDate` agar data histori lama sebelum Sistem Poin diaktifkan tidak terkena pengurangan poin mundur.
8. **Penempatan 5 Aksi Khusus:**
   - Peringatan `Indikasi Risiko Disembunyikan` (`-25` / ajukan `-50` / `Tutup Peringatan Wajar`) & penalti `-20` tampil di **`Pemeriksaan Poin Tim`** (`HEAD`); keputusan akhir `-50` di tab **`Menunggu Keputusan Direktur`** pada **`Pemeriksaan Poin Tim`** Direktur; pengajuan **`Klarifikasi / Banding (2 Hari Kerja)`** dari baris transaksi di **`Rapor Poin Saya`** dan diperiksa di tab **`Klarifikasi & Banding Poin`** pada **`Pemeriksaan Poin Tim`**; serta **`+ Penyesuaian Poin Manual`** (`±30 / ±20`) & **`Tutup Buku Akhir Bulan`** di **`Rekap Poin Tim`**.

#### Rincian 6 Sub-Fase Berurutan (3.1 → 3.6)
- **Fase 3.1 — Fondasi Skema Database, Kebijakan ke-8 (`POINT_SYSTEM`), `Kelompok Target Poin`, & Halaman `Contoh Bobot Pekerjaan Divisi` (`/point-examples`) *(STATUS: SELESAI & TERUJI)*:**
  1. Migrasi DB non-destruktif (`PolicyCategory.POINT_SYSTEM`, enum & tabel `work_weight_examples`, `point_ledger_entries`, `point_disputes`, `point_integrity_alerts`, `monthly_point_closings`, serta kolom baru di `OrganizationalAssignment`, `Commitment`, `AdditionalWork`, dan `SupportContribution`).
  2. Pengaturan Kebijakan ke-8 (`POINT_SYSTEM`) beserta validasi angka/cicilan, sinkronisasi 8 pemilik kebijakan, & kartu ke-8 + form di `/admin/policies`.
  3. Kelompok target poin ditentukan otomatis di belakang layar dari kombinasi Peran, Status Karyawan, dan Nama Jabatan *(tanpa pilihan atau tulisan poin di halaman Struktur Organisasi `/admin/organization` — dicatat di `DEC-019`)*.
  4. Backend `PointsModule` (`WorkWeightExamplesService` + `WorkWeightExamplesController`) dan halaman `/point-examples` (`WorkWeightExamplesView.vue`) dengan isolasi divisi untuk `HEAD` dan akses penuh untuk `ADMIN_LEVEL`.
- **Fase 3.2 — Pembaruan Formulir Harian (`Komitmen Pagi`, `Pekerjaan Tambahan` + Tautan Blocker, `Evaluasi Sore` + Klaim Lembur/Tanggal Merah, & Panel Contoh Divisi) *(STATUS: SELESAI & TERUJI)*:**
  - Formulir harian karyawan dilengkapi pemilih bobot, prioritas, panel langsung **Contoh Pekerjaan Divisi Anda**, klaim Lembur/Tanggal Merah saling eksklusif (`K-02`, `K-09`), dan penautan tiket Blocker di `Pekerjaan Tambahan` (`K-07`).
- **Fase 3.3 — Mesin Hitung Poin Otomatis & Penjadwal Harian (`00:15 WIB`) *(STATUS: SELESAI & TERUJI)*:**
  - Seluruh kalkulasi 4 Sumber `+` dan 5 Pengurangan `-`, rekonsiliasi cicilan `Sebagian` saat revisi bobot `Carry-Over` (`K-03A`), anti-dobel `Blocker` (`K-07`), koneksi `0 Komitmen` (`REJECTED_VIOLATION`), penyesuaian poin di `Review Koreksi` (`K-05`), kalkulator Target Bulanan Dinamis `Hari Kerja Aktif × (Target Standar ÷ 20)` (`R-10`, `R-11`), serta penjadwal `00:15 WIB` untuk pencairan Blocker 2 hari kerja, pengingat/eskalasi `K-06`, deteksi `Tidak Lapor` & `Indikasi Risiko Disembunyikan`.
- **Fase 3.4 — Halaman `Pemeriksaan Poin Tim` Atasan (`/points/reviews` — Mode 1) *(STATUS: SELESAI & TERUJI)*:**
  - 1 notifikasi gabungan per karyawan saat `Evaluasi Sore` (`K-01`), 1 kartu per karyawan lengkap dengan bukti *Before–After*, tombol terpisah Bobot vs Lembur/Tanggal Merah (`K-02`), tombol **`Setujui Sekaligus Pengajuan Hari Ini`**, revisi bobot + simpan ke contoh divisi, peringatan lembur berulang `Carry-Over` (`K-03C`), penanganan `PointIntegrityAlert` (`-25` / `-20`), tab **`Menunggu Keputusan Direktur`** (`-50`), & tab **`Klarifikasi & Banding Poin`**.
- **Fase 3.5 — Halaman `Rapor Poin Saya` Karyawan (`/points/me`) & Alur `Klarifikasi / Banding (2 Hari Kerja)` *(STATUS: SELESAI & TERUJI)*:**
  - Tampilan 3 angka rapor bulanan, poin `Menunggu Persetujuan Atasan`, rincian riwayat transaksi `+` / `-`, formulir pengajuan Klarifikasi/Banding 2 hari kerja berbukti, & eskalasi ke N+2/HRGA.
- **Fase 3.6 — Halaman `Rekap Poin & Beban Kerja Tim` (`/points/team-recap`), Penyesuaian Manual (`±30 / ±20`), `Tutup Buku Akhir Bulan`, & Ekspor CSV/PDF *(STATUS: SELESAI & TERUJI)*:**
  - Tabel rekap alfabetis per nama/divisi tanpa peringkat adu skor (`#1, #2, #3`), kolom komposisi bobot `Low/Medium/High/Very High`, modal `+ Penyesuaian Poin Manual` (termasuk `±20` kontribusi proyek oleh PM), penguncian tutup buku bulanan (`K-06`), dan ekspor CSV/PDF.

#### Catatan Perbaikan Hasil Pemeriksaan Menyeluruh Fase 3 (20 Desember 2026)
Menindaklanjuti pemeriksaan menyeluruh bersama Harry (`DEC-019`), dilakukan 10 perbaikan berikut:
1. **Halaman Struktur Organisasi bersih dari urusan poin (`/admin/organization`):** menghapus teks kelompok target poin dari kolom Jabatan & Peran serta menghapus dropdown `Kelompok Target Poin Bulanan` dari formulir `+ Atur Penugasan Baru`, termasuk menghapus berkas `frontend/src/utils/pointTargetTier.ts`.
2. **Penentuan kelompok target poin 100% otomatis di belakang layar:** perbaikan `resolveDefaultPointTargetTier(role, employmentStatus, jobTitle)` (urutan: Direktur/Admin Sistem → dikecualikan; status Magang → Magang/Junior; Supervisor/Project Manager/Head → Lead/Manager/Head/PM; nama jabatan mengandung `Junior`/`Jr`/`Trainee`/`Magang`/`Intern` → Magang/Junior; selain itu → Staf/Senior/Spesialis). Dipakai langsung oleh penghitung target, mesin poin, penjadwal harian, `OrganizationService`, dan pembuatan penugasan awal lewat Undangan Karyawan (`admin-users.service.ts`) sehingga karyawan baru dari undangan tidak lagi otomatis diberi target 500.
3. **Tombol `Tutup Buku Akhir Bulan` dibatasi hanya untuk bulan lalu yang tertahan:** backend menolak penguncian untuk bulan berjalan atau sebelum tanggal Hari Kerja ke-N bulan berikutnya, dan frontend hanya menampilkan tombol saat bulan tersebut sudah melewati jadwal penguncian otomatis tetapi belum terkunci.
4. **Pilihan `Mode 2 — Rekomendasi Layanan AI` dikunci sementara:** dinonaktifkan di menu Kebijakan dan ditolak oleh backend dengan pesan jelas hingga modul AI Fase 4 selesai dibangun.
5. **Validasi revisi bobot pada Koreksi Komitmen Pagi:** pilihan `Revisi Bobot Tugas` hanya tampil dan hanya diterima backend untuk tugas yang sudah memiliki hasil `Evaluasi Sore` (`Selesai` atau `Selesai Sebagian`), serta angka poin opsi mengikuti Kebijakan aktif.
6. **Pencatatan kegagalan hitung ulang poin pasca-koreksi:** kegagalan rekonsiliasi poin dicatat ke log server dan riwayat perubahan (`POINT_CORRECTION_RECONCILE_FAILED`) agar tidak hilang diam-diam.
7. **Penghapusan angka mati pada nama kelompok target poin:** label menjadi `Magang / Junior`, `Staf / Senior / Spesialis`, `Lead / Manager / Head / PM`, dan `Dikecualikan Target Poin` tanpa `(350 poin)` / `(500 poin)`.
8. **Angka tambahan poin waktu kerja di `Pemeriksaan Poin Tim` mengikuti Kebijakan aktif:** tombol dan lencana persetujuan tidak lagi menulis angka `+5` secara tetap.
9. **Perapian singkatan di `Rekap Poin Tim`:** `Med` → `Medium`, `VH` → `Very High`, `L / M / H / VH` → `Low / Medium / High / Very High`, dan `hr aktif` → `hari aktif`.
10. **Perapian nama menu samping:** `Contoh Bobot Pekerjaan` diubah menjadi **`Contoh Bobot Tugas`** agar tidak terpotong di panel samping.

**3 Keputusan Harry yang Mengikat (`DEC-019`):**
- Kelompok target poin ditentukan otomatis dari kombinasi Peran, Status Karyawan, dan Nama Jabatan tanpa isian baru di Struktur Organisasi.
- Hak akses `Admin Sistem` ke `Rekap Poin Tim` dan `Tutup Buku Akhir Bulan` **tetap dipertahankan** untuk saat ini.
- Tombol `Tutup Buku Akhir Bulan` hanya dipakai untuk bulan lalu yang penguncian otomatisnya tertahan.

#### Pemisahan `Laporan Lembur` dari `Evaluasi Sore` & 4 Penyempurnaan Keadilan Blocker (21 Desember 2026 — `DEC-020`)
1. **Menu dan formulir terpisah `Laporan Lembur` (`/daily/overtime`, Tab ke-4 di `My Today`):**
   - `Evaluasi Sore` (`/daily/eod`) dan `Pekerjaan Tambahan` (`/daily/additional-work`) tidak lagi memuat centang `Klaim Lembur` maupun kolom tanggal susulan lembur. `Klaim Kerja Tanggal Merah` tetap tersedia khusus karyawan biasa pada hari libur resmi opsional.
   - **Batas waktu (Keputusan 1A):** `Laporan Lembur` tidak terikat jam kunci `21:00 WIB` Evaluasi Sore dan dapat dikirim sampai `overtimeReportWindowWorkdays` hari kerja berikutnya (nilai awal `1` hari kerja, dapat diubah `1–5` di menu `Kebijakan`).
   - **Syarat wajib (Keputusan 2A):** hanya dapat diisi untuk tanggal kerja yang sudah memiliki `Evaluasi Sore` terkirim atau `0 Komitmen` yang sudah disetujui.
   - **Cakupan hari (Keputusan 3A):** hanya untuk **Hari Kerja Normal** (Senin–Jumat bukan tanggal merah). Akhir pekan, tanggal merah, cuti resmi, dan dispensasi resmi ditolak.
   - Mendukung 3 jenis laporan (`Lanjutan Komitmen Pagi`, `Lanjutan Pekerjaan Tambahan`, dan `Tugas Baru Lembur` termasuk `Perbaikan Error / Bug Kritis` otomatis `Prioritas Tinggi`) dengan 3 pilihan hasil (`Selesai`, `Progres Tambahan`, `Belum Tuntas`), bukti *After* wajib, dan pemeriksaan bobot serta tambahan lembur terpisah di `Pemeriksaan Poin Tim`.
2. **Disiplin Harian `+2` Murni:**
   - Bonus `Disiplin Harian (+2)` hanya diberikan pada Hari Kerja Normal saat karyawan mencatat minimal 1 tugas serta mengirim `Komitmen Pagi` dan `Evaluasi Sore` tepat waktu. Pengecualian lembur dihapus karena lembur dilaporkan terpisah di `Laporan Lembur`.
3. **4 Penyempurnaan Keadilan & Kejelasan Blocker:**
   - Menampilkan jumlah tugas tertahan Blocker bulan ini (`blockedTasksCount`) sebagai keterangan ringkas di `Rekap Poin Tim` (termasuk kolom CSV `Tugas Tertahan Blocker`) dan di `Rapor Poin Saya`.
   - Menambahkan alasan `Kompensasi Hambatan Blocker di Luar Kendali` (`BLOCKER_IMPACT_COMPENSATION`) pada modal `+ Penyesuaian Poin Manual` di `Rekap Poin Tim`.
   - Menambahkan kategori `Gangguan Operasional / Hambatan Kerja Penuh` pada pilihan dan penyaring halaman `Manajemen Dispensasi` HRGA.
   - Menambahkan 1 baris keterangan panduan di bawah pilihan Blocker pada `Komitmen Pagi`, `Pekerjaan Tambahan`, dan `Laporan Lembur` agar pemakaian tautan Blocker tidak tertukar dengan proses penanganan di `Antrean Blocker`.

---

### FASE 4 — Modul Rekomendasi Bobot Pekerjaan Berbasis AI API (Mode 2 — Gemini Flash / DeepSeek)

1. **Backend (`AiWeightRecommendationService`):**
   - Mendukung konfigurasi `AI_PROVIDER` (`gemini` | `deepseek`) dan `AI_API_KEY` melalui variabel lingkungan server.
   - Menyusun konteks terstruktur yang memuat: Divisi, Jabatan, Deskripsi Tugas, serta seluruh sampel contoh aktif divisi tersebut dari `work_weight_examples` (`Low / Medium / High / Very High`).
   - Pemanggilan HTTP berbatas waktu 5 detik, `temperature = 0`, validasi JSON keluaran (`recommendedWeight`, `confidence`, `reason`), penyimpanan cache 24 jam berbasis hash `(divisi + jabatan + teks tugas)`, dan batas pemakaian harian wajar per pengguna.
   - **Peralihan Cadangan Otomatis (*Auto-Fallback*):** bila `AI_API_KEY` kosong, kuota habis, atau koneksi gagal, kembalikan status `FALLBACK_MANUAL` secara halus sehingga tugas diproses memakai Mode 1 tanpa menggagalkan pengiriman karyawan.
2. **Aturan Persetujuan Cerdas di Mode 2 (`R-09`, `K-08`):**
   - Saat Mode 2 diaktifkan di menu `Kebijakan`, bobot tugas otomatis disahkan saat EOD **hanya jika**: `pilihan karyawan == rekomendasi AI` **DAN** `confidence >= 75` **DAN** `bobot != VERY_HIGH` **DAN** tidak melanggar ambang pola bobot tinggi tidak wajar (`≥ 2` `High` baru/hari atau `> 60%` `High+Very High`/minggu).
   - Di luar syarat tersebut (terutama bila karyawan memilih berbeda dari rekomendasi AI), bobot tugas masuk antrean `Pemeriksaan Poin Tim` atasan lengkap dengan label pembanding `Pilihan Karyawan` vs `Rekomendasi AI + Alasan`.
   - Pada saat atasan merevisi bobot tugas di `Pemeriksaan Poin Tim`, tersedia kotak centang opsional **`Simpan ke Daftar Contoh Acuan Divisi`** agar standar nyata atasan langsung memperkaya referensi AI berikutnya.
   - **Catatan wajib pembukaan kembali:** saat modul AI Fase 4 selesai dibangun dan teruji, pembatasan sementara pilihan **`Mode 2 — Rekomendasi Layanan AI`** pada `PolicySettingsView.vue` dan validasi `PolicyService` dibuka kembali disertai peralihan otomatis ke Mode 1 bila layanan AI belum aktif atau sedang gangguan.

---

### FASE 5 — Pemindahan Penyimpanan Berkas Bukti & Penguatan Server Produksi 24 Jam

1. **Penyimpanan Berkas Bukti ke *Object Storage* (`L-03`):**
   - Tambahkan kolom `storageKey` / `storageProvider` pada `WorkEvidence` (tetap bisa membaca `fileData` lama agar tidak ada data rusak).
   - Simpan unggahan bukti baru ke bucket penyimpanan file (Supabase Storage S3/REST API atau direktori volume persisten server yang dikonfigurasi lewat `.env`), lengkap dengan validasi tipe berkas, ukuran maks. 5 MB, dan pengunduhan terotentikasi sesuai cakupan `RBAC`.
2. **Pengamanan Konfigurasi Produksi (`L-04`):**
   - Perketat `CORS` di `backend/src/main.ts` agar saat `ALLOW_VERCEL_WILDCARD` tidak diaktifkan di produksi resmi, hanya origin yang terdaftar di `FRONTEND_URL` yang diizinkan.
   - Siapkan skrip pemeriksaan kesehatan server (*healthcheck*), konfigurasi server aktif 24 jam (tanpa berhenti sementara otomatis setelah 15 menit tidak diakses), dan panduan/skrip *backup* PostgreSQL terjadwal.

---

### FASE 6 — Integrasi Koneksi Telegram Bot & Email SMTP (`R-02`, `L-02`)

1. **Database & Konfigurasi Pengguna:**
   - Tambah `TELEGRAM` pada `NotificationChannel` serta kolom `telegramChatId` / `telegramUsername` pada `User` (dapat diisi saat impor HR, dari `/admin/users`, atau dari `/profile`).
2. **Layanan Pengirim Luar (`TelegramNotifierService` & `EmailNotifierService`):**
   - Pengiriman *non-blocking* (batas waktu 5 detik, karakter HTML di-*escape* aman, pencatatan status `SENT / FAILED` di tabel `Notification`).
   - **Pengiriman Otomatis Token Aktivasi Akun Baru & Token Reset Kata Sandi (`R-02`, `L-02`)** langsung ke Email dan/atau Telegram pengguna begitu diterbitkan HRGA/Admin.
   - **Peringatan Kritis & Operasional:** tiket `Blocker Critical/High` & `Darurat 24/7`, eskalasi otomatis tiket macet, pengajuan `0 Komitmen` pagi, ringkasan sore pengajuan poin/lembur/tanggal merah yang menunggu persetujuan atasan, serta *scheduled job* pengingat pagi & sore bagi karyawan wajib lapor yang belum mengisi menjelang jam batas.
3. **Antarmuka `/admin/notifications`:**
   - Status koneksi nyata Telegram Bot & SMTP serta pengujian kirim langsung ke akun tujuan.

---

### FASE 7 — Data Asli Perusahaan, Diagram Teknis, Infografis, Buku Panduan, & Uji Nyata Pra-*Launch* (`R-03`, `R-12`, `L-05`)

1. **Penyesuaian Identitas Perusahaan, Divisi Asli, & Impor Data Master HR (`R-03`):**
   - Menyesuaikan nama perusahaan, logo, jam operasional, serta daftar divisi sistem sesuai isian final `Formulir-Data-Perusahaan-Divisi-dan-Karyawan-v2.xlsx`.
   - Skrip pembersihan aman seluruh data contoh & skrip impor tervalidasi untuk memasukkan seluruh karyawan tetap/kontrak/magang asli, struktur atasan langsung, proyek aktif, PIC 16 kategori kendala, kalender tanggal merah kantor, kelompok diwajarkan masuk tanggal merah, serta ±10 contoh pekerjaan per bobot untuk tiap divisi.
2. **Paket Diagram Teknis, Infografis Visual Pengguna Baru, & Buku Panduan Terbarui (`R-12`):**
   - **Dokumen Diagram Teknis:** *Data Flow Diagram* (DFD Level 0 & Level 1), Diagram Arsitektur Produksi, ERD Database Lengkap, dan Diagram Alur Persetujuan Sistem Poin (Mode 1 & Mode 2).
   - **Infografis Visual Sosialisasi:** panduan visual ringkas langkah pemakaian harian untuk karyawan baru & atasan.
   - **Pembaruan Buku Panduan Manual — 2 Versi Terpisah (`.md` & `.pdf`):** mencerminkan 100% fitur akhir Fase 1–6, didiskusikan dan dirancang strukturnya bersama Harry sebelum ditulis ulang agar lengkap, rapi, detail, sistematis, dan mudah dipahami:
     - **Versi 1 — Panduan Manual Seluruh Karyawan (Tetap, Kontrak, & Magang):** memuat langkah penggunaan harian + aturan-aturan penting yang wajib diketahui seluruh karyawan agar tidak bingung saat bekerja (batas waktu, syarat bukti *Before–After*, cara melaporkan kendala & `Beri Bantuan`, cara klaim `Laporan Lembur`, **aturan kerja akhir pekan & lewat `21:00 WIB`** — Sabtu/Minggu tidak memakai `Laporan Lembur` melainkan dicatat lewat `Morning Commitment`/`Additional Work` + `EOD Outcome` maks. `21:00 WIB` dan tetap mendapat poin dasar penuh `Low / Medium / High / Very High` + Bonus Prioritas Tinggi tanpa menambah target bulanan; bila terpaksa bekerja lewat `21:00 WIB` di Sabtu/Minggu malam, dicatat pada hari kerja berikutnya/Senin lewat `Morning Commitment` atau `Additional Work` [pilih `Perbaikan Error / Bug Kritis` jika darurat] beserta keterangan waktu pengerjaan dan bukti *Before–After* — perlindungan poin saat tertahan Blocker, hak klarifikasi 2 hari kerja, **cara membaca 2 tanggal pada `Riwayat Catatan Poin`** saat hari kerja yang dinilai berbeda dengan hari pencatatan — tanggal pertama adalah hari kerja yang dinilai, sedangkan keterangan `dicatat ... WIB` adalah waktu catatan masuk ke sistem sekaligus patokan batas 2 hari kerja untuk `Ajukan Klarifikasi` — serta **aturan & 2 cara resmi melibatkan karyawan magang pada penanganan Blocker**: (a) melalui `Undang Rekan Bantu` → `Beri Bantuan` agar magang tetap mendapat poin tanpa ancaman potongan batas waktu sementara PIC tetap mengawasi, dan (b) melalui penugasan harian `Morning Commitment` / `Additional Work` yang ditautkan ke `Blocker yang Dikerjakan`).
     - **Versi 2 — Panduan Manual Khusus Atasan, HRGA, & Petinggi/Stakeholder:** selain panduan fitur pengawasan, persetujuan, dan pengaturan `Kebijakan`, **wajib memuat penjelasan alasan dan latar belakang di balik penerapan setiap aturan utama sistem** agar pimpinan dan stakeholder memahami tujuannya serta dapat mengevaluasi atau menyesuaikan kebijakan di kemudian hari *(antara lain: alasan karyawan magang dilarang menjadi PIC Blocker/peran otoritas namun diizinkan membantu lewat `Beri Bantuan` & tugas harian; alasan pembatasan penerima notifikasi Edit/Hapus tiket agar kotak masuk tidak membludak; alasan `Laporan Lembur` dipisah dari `EOD Outcome`; alasan Sabtu/Minggu tidak memakai tambahan `+5` `Laporan Lembur` agar tidak mendorong penundaan tugas hari Jumat ke akhir pekan dan karena akhir pekan tidak menambah target bulanan sehingga poinnya sudah menjadi tambahan murni, ditambah aturan pencatatan kerja malam `> 21:00 WIB` pada hari kerja berikutnya; alasan fitur `Sesuaikan Poin` wajib terikat objek & berkuota; alasan anti-poin ganda Blocker mengambil nilai tertinggi; alasan tampilan 2 tanggal di `Riwayat Catatan Poin` saat hari kerja berbeda dengan hari pencatatan agar fakta waktu akurat dan batas 2 hari kerja klarifikasi tetap adil saat atasan mengoreksi di hari berikutnya; serta alasan aturan-aturan inti lainnya dari Fase 1–6)*.
     - **Dokumen Dasar & Referensi yang Sudah Tersedia untuk Dibaca Ulang di Fase 7:**
       - Versi awal Buku Panduan & daftar gambar: `UAT/Buku-Panduan-Pengguna-Karyawan-dan-Magang.md`, `UAT/Buku-Panduan-Pimpinan-HRGA-dan-Admin.md`, `UAT/Daftar-Pengambilan-Gambar-Buku-Panduan.md`.
       - Sumber konsep, aturan, & alasan keputusan sistem: `Dokumen-Perancangan-untuk-Pengerjaan-Baru/Panduan-Konseptual-Komitmen-Pagi-vs-Blocker.md`, `Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.md`, `Dokumen-Rencana-Final-Launch/Daftar-Perbaikan-Pasca-Uji-Fase-3.md`, `Dokumen-Rencana-Final-Launch/Daftar-Perbaikan-Tahap-2-Pasca-Uji-Fase-3.md`, dan `Panduan-Serah-Terima/Dokumen-Serah-Terima-Proyek-WorkPulse.md`.
3. **Simulasi Uji Nyata Pra-*Launch* (`L-05`):**
   - Pengujian menyeluruh 1 putaran penuh menggunakan struktur organisasi asli perusahaan sebelum pembagian undangan aktivasi resmi (*Go-Live*).
