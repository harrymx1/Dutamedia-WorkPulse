# WorkPulse — Master Decision Log & Architectural Rulings

> **Sistem:** WorkPulse (Daily Accountability & Blocker Log System)  
> **Organisasi:** PT Dutamedia Mandiri Pratama  
> **Acceptance Owner:** Harry  
> **Tanggal Mulai:** 30 Oktober 2026  
> **Tujuan:** Sumber kebenaran tunggal (*Single Source of Truth*) pencatatan seluruh keputusan strategis, arsitektural, dan tata kelola pengujian yang ditetapkan oleh Acceptance Owner.

---

## DAFTAR KEPUTUSAN FORMAL ACCEPTANCE OWNER

### [DEC-001-UAT] Penangguhan Sementara Manual UAT untuk Penerapan Controlled Lifecycle
- **Decision ID:** `DEC-001-UAT`
- **Tanggal:** 30/10/2026 — 15:20 WIB
- **Pengambil Keputusan (Decision Maker):** Harry (Acceptance Owner)
- **Konteks:** Manual UAT telah berjalan hingga Kelompok 8 (`TC-BLKR-001` Langkah 16). Terkumpul 2 defect resmi (`DEF-001`, `DEF-002`) dan 44 kandidat perbaikan (`IMP-001` s.d. `IMP-044`).
- **Opsi yang Dipertimbangkan:**
  1. *Opsi 1:* Melanjutkan UAT manual hingga selesai tanpa memperbaiki bug dan feedback UI/UX di tengah jalan.
  2. *Opsi 2:* Menangguhkan sementara UAT, mengamankan seluruh baseline di GitHub, merekonsiliasi temuan, menyusun rencana perbaikan produk, memperbarui paket UAT, melakukan verifikasi teknis, lalu melanjutkan UAT secara terstruktur (*Controlled Lifecycle*).
- **Keputusan:** Memilih **Opsi 2**. Menerbitkan Master Directive pelaksanaan *Controlled UAT Lifecycle & Continuous Improvement*.
- **Alasan (Rationale):** Menjaga integritas data pengujian, mencegah penumpukan gap antara dokumen dan aplikasi riil, serta memastikan kualitas rilis WorkPulse memenuhi standar tertinggi sebelum diluncurkan ke seluruh karyawan.
- **Dampak (Impact):** Status UAT beralih menjadi `SUSPENDED` pada checkpoint `TC-BLKR-001`. Pengujian manual dijeda hingga Phase 0–6 diselesaikan dan disetujui Harry.
- **Fase / Temuan Terkait:** Seluruh Fase Lifecycle, `DEF-001` s.d. `DEF-002`, `IMP-001` s.d. `IMP-044`.
- **Tindak Lanjut:** Melaksanakan Phase -1 (Pengamanan Baseline GitHub) dan menyusun Master Plan sebelum meminta persetujuan untuk memasuki Phase 0.

---

### [DEC-002-UAT] Rekomendasi Teknis Baseline Checkpoint `c9fb597` & Dokumen Governance (`5af797c`, `fbccbf0`)
- **Decision ID:** `DEC-002-UAT`
- **Tanggal:** 30/10/2026 — 15:27 WIB
- **Pemberi Mandat:** Harry (Acceptance Owner)
- **Pelaksana Teknis:** Co-Pilot
- **Status Persetujuan Hasil:** Menunggu peninjauan Acceptance Owner
- **Konteks:** Pelaksanaan mandat Phase -1 untuk mengamankan 18 file artefak UAT pra-lifecycle ke repository GitHub serta menyusun kerangka kerja tata kelola Master Plan.
- **Opsi yang Dipertimbangkan:**
  1. Commit massal seluruh folder termasuk scratch files lokal.
  2. Explicit Staging Control (hanya men-stage artefak UAT resmi, mengecualikan scratch archive lokal dan file konfigurasi rahasia).
- **Tindakan Teknis yang Diambil:** Menerapkan **Explicit Staging Control**. Commit `c9fb597` mengamankan 18 file UAT, commit `5af797c` menyimpan deliverable `Repository-Baseline-Record.md`, dan commit `fbccbf0` menyimpan 5 master register & management plan.
- **Status Validasi:** Diserahkan kepada Acceptance Owner untuk audit lanjutan melalui `Post-Baseline-Verification-Report.md` (Catatan: Atribusi formal disempurnakan melalui koreksi `VERIF-FIND-004`).
- **Alasan:** Memastikan integritas working tree, isolasi file non-produksi, dan penyediaan kerangka tata kelola lengkap sebelum eksekusi lanjutan.
- **Fase Terkait:** Phase -1 (Subphase -1.1 s.d. -1.6) & Step 3 Governance Setup.

---

### [DEC-003-UAT] Otorisasi Koreksi Tata Kelola & Penanganan Mitigasi Keamanan
- **Decision ID:** `DEC-003-UAT`
- **Tanggal:** 30/10/2026 — 15:47 WIB
- **Pengambil Keputusan:** Harry (Acceptance Owner)
- **Konteks:** Peninjauan terhadap *Post-Baseline Governance Verification Report* yang mengidentifikasi temuan keamanan kritis (`VERIF-FIND-001`) dan 7 temuan tata kelola (`VERIF-FIND-002` s.d. `VERIF-FIND-008`).
- **Keputusan Strategis:**
  1. **Mitigasi Keamanan (`VERIF-FIND-001`):** Penanganan perubahan visibilitas repository (menjadi Private) dan rotasi kredensial demo diambil alih langsung oleh Acceptance Owner. Co-Pilot diinstruksikan melakukan verifikasi ulang setelah tindakan dinyatakan selesai. Status finding keamanan tetap OPEN sampai seluruh mitigasi terverifikasi.
  2. **Koreksi Tata Kelola (`VERIF-FIND-002` s.d. `VERIF-FIND-008`):** Memberikan otorisasi penuh kepada Co-Pilot untuk:
     - Menegaskan 44 improvement sebagai candidate scope (bukan scope aktif siklus sebelum Phase 2).
     - Memisahkan Application Release Version (`v1.0.0-rcX`) dan UAT Package Version (`v1.X.X-uat-pkg`).
     - Menyesuaikan klausul atribusi keputusan pada `DEC-002-UAT`.
     - Memperbarui `Repository-Baseline-Record.md` dan `UAT-Phase-Register.csv` dengan silsilah commit lengkap (`c9fb597`, `5af797c`, `fbccbf0`).
     - Mengategorikan seluruh perubahan governance sebagai `Governance Documentation` pada Change Register.
     - Menambahkan *Acceptance Owner Formal Waiver Protocol* pada exit criteria Phase 5.
     - Memperjelas exit criteria Phase 0 berfokus pada penguncian checkpoint, bukan penyelesaian test case.
     - Melengkapi rincian deliverables Phase 4 dan Phase 7 sesuai Master Directive.
  3. **Penegakan Change Control:** Tidak ada perubahan kode aplikasi, tidak ada modifikasi DB/seeder, dan tidak ada Git history rewriting.
- **Dampak:** Kerangka kerja tata kelola selaras 100% dengan prinsip akuntabilitas dan kontrol ketat Acceptance Owner.
- **Tindak Lanjut:** Memperbarui seluruh artefak governance terkait, memvalidasi status setiap finding, dan menyajikan laporan final untuk gerbang evaluasi Phase -1.

---

### [DEC-004-UAT] Pelaksanaan & Penguncian Checkpoint Phase 0 (UAT Suspension & Execution Preservation)
- **Decision ID:** `DEC-004-UAT`
- **Tanggal:** 30/10/2026 — 17:15 WIB (Disahkan: 01/11/2026)
- **Pemberi Mandat:** Harry (Acceptance Owner) [Instruksi Eksekusi Phase 0]
- **Pelaksana Teknis:** Co-Pilot
- **Status Persetujuan Hasil:** **DISETUJUI / ACCEPTED (Harry - Formal Acceptance Owner Approval)**
- **Konteks:** Eksekusi formal Phase 0 untuk mendokumentasikan penangguhan UAT, mengunci posisi checkpoint pada `TC-BLKR-001` Langkah 16, mengamankan 45 status kasus uji tanpa mutasi hasil historis, menginventarisasi seluruh bukti pengujian, serta merekonsiliasi konsistensi dokumen UAT.
- **Tindakan Teknis yang Diambil:**
  1. Menerbitkan 6 deliverable resmi Phase 0 di direktori `UAT-Lifecycle/Phase-0-Suspension/`.
  2. Mengunci status eksekusi: 16 Pass, 2 Defect (`DEF-001`, `DEF-002`), 1 Partial Checkpoint (`TC-BLKR-001`), dan 26 Not Run / Suspended.
  3. Menginventarisasi 44 berkas tangkapan layar bukti pengujian dan state transaksi basis data Supabase Singapore.
  4. Mencatat `VERIF-FIND-001` sebagai risiko keamanan terbuka aktif dalam penanganan mandiri Harry.
  5. Menegakkan Strict Change Control (0 baris mutasi pada kode aplikasi, basis data, seeder, maupun file mentah UAT).
- **Alasan:** Menjamin penghentian pengujian memiliki rekaman teknis dan hukum yang sempurna sebelum melangkah ke Phase 1.
- **Fase Terkait:** Phase 0 (Subphase 0.1 s.d. 0.6) & Transisi Phase 1.

---

### [DEC-005-UAT] Konsolidasi Hasil Rekonsiliasi Phase 1 & Penguncian Baseline Temuan Pra-Remediasi
- **Decision ID:** `DEC-005-UAT`
- **Tanggal:** 01/11/2026 — 20:00 WIB (Disahkan: 01/11/2026 — 20:14 WIB)
- **Pemberi Mandat:** Harry (Acceptance Owner) [Persetujuan Formal Phase 0 & Otorisasi Pelaksanaan Phase 1]
- **Pelaksana Teknis:** Co-Pilot (Senior QA Engineer, UAT Architect & Technical Co-Pilot)
- **Status Persetujuan Hasil:** **DISETUJUI / ACCEPTED (Harry - Formal Acceptance Owner Approval)**
- **Konteks:** Pelaksanaan menyeluruh Phase 1 (UAT State Reconciliation & Finding Consolidation) untuk merekonsiliasi seluruh 45 kasus uji, mengonsolidasikan 2 cacat fungsional utama, mengatalogisasi 44 candidate improvements, memetakan 73 baris matriks keterlacakan kebutuhan, mengidentifikasi dan menyelesaikan diskrepansi antar-artefak, serta menyiapkan baseline terpadu menuju Phase 2.
- **Tindakan Teknis yang Diambil:**
  1. Menerbitkan 4 deliverable resmi Phase 1 di direktori `UAT-Lifecycle/Phase-1-Reconciliation/`:
     - `UAT-State-Reconciliation-Report.md` (Laporan komprehensif rekonsiliasi status & analisis gap).
     - `UAT-Finding-Consolidation-Register.csv` (Register 51 temuan master terpadu).
     - `UAT-Traceability-Gap-Register.csv` (Matriks 73 kebutuhan sistem dan keterlacakannya).
     - `UAT-Cross-Artifact-Audit-Report.md` (Laporan audit konsistensi silang antar-artefak pengujian).
  2. Mengunci status rekonsiliasi 45 kasus uji secara definitif: 16 PASS, 2 FAIL/DEFECT (`DEF-001`, `DEF-002`), 1 PARTIALLY EXECUTED (CHECKPOINT) (`TC-BLKR-001` Langkah 16), dan 26 NOT RUN / SUSPENDED.
  3. Mengonsolidasikan 51 item temuan master pada `UAT-Finding-Consolidation-Register.csv` (2 Defect Fungsional, 1 Risiko Keamanan Terbuka, 4 Traceability Gap, dan 44 Candidate Improvements).
  4. Mengklasifikasikan temuan teknis awal `DEF-001` dan `DEF-002` sebagai **Preliminary Root Cause Hypothesis** yang akan diinvestigasi dan divalidasi secara definitif pada Subphase 2.1 (Phase 2).
  5. Memetakan 73 entri baris keterlacakan kebutuhan sistem (mewakili 72 ID unik) pada `UAT-Traceability-Gap-Register.csv`: 24 Entri Pass (23 ID unik), 7 Entri Defect, 3 Entri Checkpoint, dan 39 Entri Suspended.
  6. Menegaskan status seluruh 44 usulan perbaikan (`IMP-001` s.d. `IMP-044`) murni sebagai **Candidate Scope** yang menunggu kurasi, analisis kelayakan, dan persetujuan formal Acceptance Owner pada Phase 2.
  7. Mencatat `VERIF-FIND-001` sebagai risiko keamanan aktif yang tetap terbuka (Open) dan tidak mengklaim mitigasi telah selesai.
  8. Memastikan integritas working tree dan source code: Zero Mutation pada `frontend/`, `backend/`, `e2e/`, `supabase/`, dan Zero DB / seeder mutation.
- **Alasan:** Menyediakan Single Source of Truth (SSOT) yang solid, deterministik, dan dapat diaudit secara objektif oleh Acceptance Owner sebelum melangkah ke Phase 2 (Finding Assessment & Remediation Planning).
- **Fase Terkait:** Phase 1 (Subphase 1.1 s.d. 1.6) & Persiapan Gerbang Phase 2.

---

### [DEC-006-UAT] Penetapan Hasil Investigasi Root Cause, Matriks Dampak, & Pengajuan Rekomendasi Remediasi Phase 2
- **Decision ID:** `DEC-006-UAT`
- **Tanggal:** 01/11/2026 — 20:30 WIB
- **Pemberi Mandat:** Harry (Acceptance Owner) [Persetujuan Formal Penutupan Phase 1 & Otorisasi Pelaksanaan Phase 2]
- **Pelaksana Teknis:** Co-Pilot (Senior QA Engineer, UAT Architect & Technical Co-Pilot)
- **Status Persetujuan Hasil:** Selesai Secara Teknis — Menunggu Peninjauan & Pengesahan Formal Acceptance Owner untuk Gerbang Phase 3
- **Konteks:** Eksekusi menyeluruh Phase 2 (Finding Assessment & Remediation Planning) untuk menyelidiki akar masalah teknis definitif DEF-001 dan DEF-002, memetakan matriks dampak komponen dan dependensi, menyusun proposal kurasi 44 candidate improvements, merancang master remediation plan, serta menyiapkan register persetujuan remediasi bagi Acceptance Owner.
- **Tindakan Teknis yang Diambil:**
  1. Menerbitkan 5 deliverable resmi Phase 2 di direktori `UAT-Lifecycle/Phase-2-Assessment/`:
     - `UAT-Technical-Root-Cause-Analysis.md` (Investigasi mendalam kode frontend & backend).
     - `UAT-Change-Impact-Matrix.csv` (Matriks dampak 13 entri lintas komponen, store, API, dan spec).
     - `UAT-Improvement-Curation-Proposal.md` (Proposal kurasi 44 kandidat: 41 accepted proposal, 3 deferred).
     - `UAT-Remediation-Plan.md` (Cetak biru master remediasi terstruktur dalam 8 paket kerja WP-01 s.d. WP-08).
     - `UAT-Remediation-Approval-Register.csv` (Register persetujuan ruang lingkup remediasi untuk Harry).
  2. Menetapkan akar masalah teknis terkonfirmasi (Confirmed Technical Root Cause) pada `DEF-001` dan `DEF-002`:
     - Frontend: Ketiadaan `isFormLocked` terpadu, binding eksklusif pada variabel cutoff jam (`isMorningLocked`/`isEodLocked`), dan ketiadaan read-only locked summary banner.
     - Backend: Ketiadaan guard API terhadap penimpaan record komitmen/EOD yang sudah diserahkan resmi (`morningSubmittedAt`/`eodSubmittedAt`).
  3. Mengusulkan arsitektur remediasi **Dual-Layer Enforcement** (Frontend UI computed lock + Backend API rejection guard HTTP 422).
  4. Mengajukan proposal kurasi 44 candidate improvements:
     - 41 item direkomendasikan **Accepted** masuk `CYCLE-01` (penyelarasan UI/UX, Prototipe 01, 02, 05, 24, avatar, copywriting hero, grid tugas tambahan).
     - 3 item direkomendasikan **Deferred** ke `CYCLE-02` (IMP-011 Reset Password SMTP, IMP-013 Rate limit hardening, IMP-015 In-app push notification engine).
     - 0 item direkomendasikan Rejected.
  5. Menegaskan batasan operasional: Zero Mutation pada source code aplikasi dan basis data, zero commit/push liar, dan fase berhenti menunggu pengesahan formal Harry.
- **Alasan:** Menyediakan rencana kerja teknis yang presisi, terisolasi, dan teruji sebelum pekerjaan modifikasi kode pada Phase 3 dimulai.
- **Fase Terkait:** Phase 2 (Subphase 2.1 s.d. 2.5) & Persiapan Gerbang Phase 3.

---

### [DEC-007-UAT] Pelaksanaan Phase 3 Cycle 1 — Remediasi Defect DEF-001 dan DEF-002 (Dual-Layer Enforcement & Atomic Guard)
- **Decision ID:** `DEC-007-UAT`
- **Tanggal:** 01/11/2026 — 21:20 WIB
- **Pemberi Mandat:** Harry (Acceptance Owner) [Persetujuan Formal Implementasi Phase 3 Cycle 1 — Remediasi DEF-001 & DEF-002]
- **Pelaksana Teknis:** Co-Pilot (Senior QA Engineer, UAT Architect & Technical Co-Pilot)
- **Status Persetujuan Hasil:** Selesai Secara Teknis (Verified & Tested 100% Pass) — Menunggu Evaluasi & Persetujuan Commit Acceptance Owner
- **Konteks:** Eksekusi perbaikan kode aplikasi pada Phase 3 Cycle 1 secara ketat hanya pada dua defect DEF-001 dan DEF-002 pada branch Git terisolasi `remediation/cycle-01-fixes`.
- **Tindakan Teknis yang Diambil:**
  1. Membuat branch kerja terisolasi `remediation/cycle-01-fixes`.
  2. Mengimplementasikan Dual-Layer Enforcement pada DEF-001 (Morning Commitment) & DEF-002 (EOD Outcome):
     - Backend: Menambahkan error code `BUSINESS_RULE_ALREADY_SUBMITTED`, mengimplementasikan Two-Path conflict resolution dan conditional atomic update guard `updateMany` (`morningSubmittedAt: null` & `eodSubmittedAt: null`), menghapus operasi destruktif `deleteMany` pada komitmen, serta memuat data terupdate secara segar (`findUniqueOrThrow`).
     - Frontend: Mengikat penguncian formulir persisten berbasis timestamp database (`morningSubmittedAt` / `eodSubmittedAt`), menonaktifkan seluruh kontrol input, menyembunyikan action footer/tombol submit, serta menampilkan summary banner dengan cap waktu dan tautan resmi ke rute koreksi (`/corrections/morning` & `/corrections/eod`).
  3. Memperbarui dan memperluas cakupan test suite otomatis:
     - `backend/src/daily/services/daily.service.spec.ts` (9 tests passed, termasuk penolakan duplicate submission dan race condition lock).
     - `frontend/src/views/daily/MorningCommitmentView.spec.ts` & `EodOutcomeView.spec.ts` (6 tests passed, memverifikasi status penguncian input, banner, dan ketersediaan tautan koreksi).
  4. Memvalidasi kompilasi build produksi:
     - Backend build (`nest build`) sukses (0 errors).
     - Frontend build (`vue-tsc` & `vite build`) sukses (0 errors).
  5. Menerbitkan laporan eksekusi dan matriks verifikasi di `UAT-Lifecycle/Phase-3-Remediation/`:
     - `UAT-Cycle-1-Execution-Report.md`
     - `UAT-Cycle-1-Verification-Matrix.csv`
  6. Menjaga integritas data historis UAT di `UAT/` tetap 100% bersih dan tidak tersentuh.
  7. Mematuhi protokol tata kelola: Tidak melakukan commit atau push tanpa instruksi eksplisit dari Harry.
- **Alasan:** Menyelesaikan cacat fungsional integritas pengisian harian dengan jaminan ketahanan tinggi terhadap konkurensi sebelum melanjutkan siklus berikutnya.
- **Fase Terkait:** Phase 3 (Cycle 1 Remediation).

---
*Log keputusan ini akan terus diperbarui secara kronologis sepanjang siklus hidup UAT WorkPulse berlangsung.*
---

### [DEC-008-UAT] Penetapan Keputusan Kebutuhan Produk Definitif untuk IMP-011 (Lupa Kata Sandi) dan IMP-015 (Ikon Notifikasi)
- **Decision ID:** `DEC-008-UAT`
- **Tanggal:** 02/11/2026 — 08:45 WIB
- **Pemberi Mandat:** Harry (Acceptance Owner & Lead Manual UAT Tester)
- **Pelaksana Teknis:** Product Analyst & Software Engineering Analyst
- **Status Persetujuan:** Disetujui Secara Produk (Approved Product Decision — Pre-Implementation Scope)
- **Konteks:** Menindaklanjuti status `REVIEW` pada temuan `IMP-011` dan `IMP-015`, Acceptance Owner menetapkan arah kebutuhan produk definitif guna mengunci batasan ruang lingkup solusi sebelum pelaksanaan pengelompokan berbasis solusi (Solution-Based Clustering) dan perencanaan remediasi Phase 2.
- **Keputusan Produk yang Ditetapkan:**
  1. **IMP-011 (Tombol dan Prosedur Penanganan 'Lupa Kata Sandi?'):**
     - **Keputusan Terpilih:** **Alternatif A — Administrative Password Recovery Guidance**.
     - **Alternatif Ditolak:** Alternatif B (Self-Service Reset Password via Email/SMTP otomatis dengan token dan tabel database baru).
     - **Ruang Lingkup Solusi:** Menyediakan tautan/tombol "Lupa Kata Sandi?" pada form login (`/login`) yang menampilkan/membuka informasi panduan prosedur pemulihan akun melalui Administrator HRGA/IT. Pemulihan kredensial dilakukan melalui prosedur internal organisasi.
     - **Batasan Ketat (Negative Boundaries):**
       - Tidak membangun sistem self-service password reset.
       - Tidak menambahkan dependensi SMTP / mailer engine.
       - Tidak menambahkan reset token, tabel database baru, atau endpoint reset password backend.
       - Tidak mengubah kebijakan autentikasi yang sudah berlaku.
  2. **IMP-015 (Penggantian Tombol Riwayat Menjadi Ikon Lonceng Notifikasi):**
     - **Keputusan Terpilih:** **Alternatif A — Static Notification Navigation**.
     - **Alternatif Ditolak:** Alternatif B (Dynamic In-App Real-time Notification Engine dengan unread badge counter, polling, atau WebSocket).
     - **Ruang Lingkup Solusi:** Mengganti tautan teks "Riwayat Saya" pada area header topbar navigasi dengan ikon lonceng (*Bell icon*) yang berfungsi sebagai shortcut akses navigasi langsung ke halaman Notification Center (`/notifications`).
     - **Batasan Ketat (Negative Boundaries):**
       - Tidak membangun unread badge counter dinamis.
       - Tidak menambahkan polling, WebSocket, atau endpoint penghitung unread count.
       - Tidak membangun mekanisme notifikasi real-time baru.
- **Implikasi Arsitektural & Clustering:**
  - Menyederhanakan ruang lingkup teknis kedua temuan secara drastis ke lapisan antarmuka pengguna (Frontend UI navigation & guidance) tanpa dependensi backend/database baru.
  - Memungkinkan evaluasi ulang berbasis solusi (*Solution-Based Clustering Reassessment*) terhadap `IMP-011` (relasi dengan `IMP-010`) dan `IMP-015` (relasi dengan paket `SOL-SHLL-TOPB`).
  - Menegaskan bahwa keputusan ini murni penetapan kebutuhan produk (*product requirements decision*), bukan otorisasi implementasi kode.
- **Fase Terkait:** Phase 2 (Subphase 2.2 — Solution-Based Clustering & Calibration).
- **Amandemen Siklus Remediasi (03/11/2026 — Harry, Acceptance Owner):**
  - **IMP-011 Ditiadakan / Ditutup (Descoped):** Acceptance Owner menetapkan alur tombol mandiri "Lupa kata sandi?" tidak perlu disediakan pada antarmuka login. Seluruh prosedur pemulihan kata sandi adalah tata kelola administratif internal bersama Admin System dan Tim HRGA. Kebutuhan bantuan akses karyawan telah sepenuhnya diintegrasikan melalui microcopy panduan akses akun pada `IMP-010`: *"Kendala akses akun? Hubungi Admin System atau Tim HRGA."*. Dengan ini, `IMP-011` resmi ditutup (*Closed - Descoped*).


---

### [DEC-009-UAT] Ratifikasi Formal Baseline Pengelompokan Berbasis Solusi 44 Improvement Findings (Phase 2 Clustering Baseline)
- **Decision ID:** `DEC-009-UAT`
- **Tanggal:** 02/11/2026 — 09:40 WIB
- **Pemberi Mandat:** Harry (Acceptance Owner & Lead Manual UAT Tester)
- **Pelaksana Teknis:** Senior Product Analyst, Software Architect, & QA Analyst
- **Status Persetujuan:** FORMALLY RATIFIED BY ACCEPTANCE OWNER (Disahkan Formal secara Penuh)
- **Konteks:** Menindaklanjuti penyelesaian audit K6 (preservasi Acceptance Criteria) dan validasi konsistensi final pra-ratifikasi (`Final-Consistency-Validation-Report.md`), Acceptance Owner menerbitkan pernyataan ratifikasi formal terhadap hasil rekonsiliasi serta klasifikasi 44 Improvement Findings (`IMP-001` s.d. `IMP-044`).
- **Distribusi Baseline yang Disahkan Formal:**
  - **20 GROUP** dalam 4 kluster solusi terpadu:
    1. `SOL-AUTH-HERO` (7 findings: `IMP-001`, `IMP-002`, `IMP-003`, `IMP-004`, `IMP-005`, `IMP-006`, `IMP-012`)
    2. `SOL-SHLL-TOPB` (8 findings: `IMP-014`, `IMP-015`, `IMP-018`, `IMP-019`, `IMP-020`, `IMP-024`, `IMP-025`, `IMP-043`)
    3. `SOL-PROF-LAYO` (2 findings: `IMP-021`, `IMP-022`)
    4. `SOL-BLKR-FORM` (3 findings: `IMP-041`, `IMP-042`, `IMP-044`)
  - **24 STANDALONE** (`IMP-007` s.d. `IMP-010`, `IMP-011`, `IMP-013`, `IMP-016`, `IMP-017`, `IMP-023`, `IMP-026` s.d. `IMP-040`).
  - **0 REVIEW** (Seluruh temuan review telah terselesaikan secara tuntas).
  - **Total:** Tepat **44 findings** (100% Zero Omission, 0 Duplikasi).
- **Pengesahan Klasifikasi Khusus:**
  - `IMP-011`: Ditetapkan sebagai **`STANDALONE`** (Alternatif A — Administrative Password Recovery Guidance via HRGA/IT).
  - `IMP-015`: Ditetapkan sebagai **`GROUP` ke `SOL-SHLL-TOPB`** (Alternatif A — Static Notification Navigation ke `/notifications`).
  - `IMP-016`: Ditetapkan sebagai **`STANDALONE`** (Kandidat `SOL-BLKR-NAVI` dibubarkan).
  - `IMP-040`: Ditetapkan sebagai **`STANDALONE`** (Kandidat `SOL-BLKR-NAVI` dibubarkan).
- **Batas Kewenangan Ratifikasi:**
  1. Master Improvement Backlog (`UAT/UAT-Improvement-Backlog.md`) dan Acceptance Criteria asli tetap menjadi sumber kebenaran (*single source of truth*).
  2. Ratifikasi ini murni mengesahkan baseline klasifikasi, bukan persetujuan implementasi kode.
  3. Tidak memberikan izin untuk mengubah source code, database, seeder, atau migrasi.
  4. Tidak memberikan izin untuk git commit atau git push.
  5. Pekerjaan selanjutnya yang diizinkan secara resmi adalah **Phase 2 — Remediation Planning & Cycle Allocation**, dengan tetap mengikuti protokol tata kelola dan persetujuan pada setiap tahap berikutnya.


---

### [DEC-010-UAT] Pengesahan Penyelesaian Phase 3 (Remediation Cycle 1 & Cycle 2), Integrasi PR #1 ke Main, & Otorisasi Pembukaan Phase 4
- **Decision ID:** `DEC-010-UAT`
- **Tanggal:** 04/11/2026 — 12:45 WIB
- **Pemberi Mandat:** Harry (Acceptance Owner & Lead Manual UAT Tester)
- **Pelaksana Teknis:** Co-Pilot (Senior QA Engineer, UAT Architect & Technical Co-Pilot)
- **Status Persetujuan:** FORMALLY RATIFIED & COMPLETED (Disahkan Formal secara Penuh)
- **Konteks:** Menindaklanjuti penyelesaian menyeluruh remediasi kode pada Phase 3 Cycle 1 (DEF-001 & DEF-002) dan Cycle 2 (44 Improvement Findings: `IMP-001` s.d. `IMP-044`), verifikasi visual pada Vercel Preview, kelulusan 100% automated test suite, serta penggabungan resmi Pull Request #1 ke branch utama `main` (merge commit `cd93811`), Acceptance Owner menerbitkan keputusan pengesahan penutupan Phase 3 dan otorisasi transisi ke Phase 4.
- **Poin-Poin Keputusan yang Disahkan:**
  1. **Penutupan Resmi Phase 3 (Product Remediation & Change Verification):**
     - Seluruh 2 cacat fungsional (`DEF-001` dan `DEF-002`) dinyatakan **CLOSED / RESOLVED** dengan implementasi *atomic locking guard* dan *two-path conflict resolution*.
     - Seluruh 44 temuan calon perbaikan (`IMP-001` s.d. `IMP-044`) dinyatakan **CLOSED / IMPLEMENTED** dan diverifikasi visual di Vercel Preview oleh Harry.
     - Seluruh 37 entri perubahan pada `UAT-Change-Register.csv` (`CHG-001` s.d. `CHG-037`) dinyatakan sah dan terarsip utuh.
  2. **Pengesahan Status Branch Main:**
     - Branch `main` kini menjadi acuan definitif aplikasi yang memuat seluruh 58 commit perbaikan pasca-UAT.
     - Integritas sistem terverifikasi dengan 118 unit tests frontend (100% pass), 112 unit tests backend (100% pass), dan production build bersih 0 errors.
  3. **Otorisasi Pembukaan Phase 4 (UAT Package Impact Analysis & Evolution):**
     - Memberikan mandat kepada tim teknis untuk memulai Phase 4 guna menyelaraskan seluruh paket dokumen pengujian UAT (`UAT-Manual-Test-Cases.md`, `UAT-Requirement-Traceability-Matrix.csv`, `UAT-Test-Data-Matrix.csv`, dll.) dari baseline `v1.0.1-uat-pkg` menjadi `v1.1.0-uat-pkg`.
     - Penyelarasan dokumen wajib mencerminkan kondisi aplikasi terkini (rute kanonikal `/raise-blockers`, penghapusan kode internal prototipe/arsitektur, tata letak 3 seksi profil, bahasa bisnis opsi evaluasi harian, dan mitigasi keamanan login).

---

### [DEC-011-UAT / DEC-014] Penetapan Aturan Bisnis Pengalihan Wewenang Saat Cuti Resmi vs Mandat Reviewer Sementara (Strict Mandate & Upward-Only Fallback)
- **Decision ID:** `DEC-011-UAT` (Referensi Arsitektur: `DEC-014`)
- **Tanggal:** 12/11/2026 — 08:07 WIB
- **Pengambil Keputusan (Decision Maker):** Harry (Acceptance Owner)
- **Konteks:** Evaluasi kritis terhadap mekanisme pengalihan otomatis penanggung jawab kendala (*Blocker Routing*) ketika pejabat utama (`HEAD`, `PROJECT_MANAGER`, `SUPERVISOR`) sedang menjalani Cuti Resmi (`APPROVED` Leave). Ditemukan bahwa penunjukan bawahan (`SUPERVISOR` / `EMPLOYEE`) atau rekan sejawat secara otomatis oleh algoritma sistem tanpa mandat resmi melanggar prinsip tata kelola (*Zero Contextual Wisdom* atas beban kerja/kompetensi dan ketiadaan *Consent* dari pihak yang ditunjuk).
- **Opsi yang Dipertimbangkan:**
  1. *Opsi 1 (Murni Otomatis ke Rekan/Bawahan):* Sistem memilih otomatis personel nomor dua di divisi terkait saat pimpinan cuti. (Ditolak karena membebankan akuntabilitas SLA secara sepihak tanpa persetujuan dan tanpa penilaian kesiapan manusia).
  2. *Opsi 2 (Form Handover di Pengajuan Cuti):* Menambahkan pemilihan pengganti di form `/leave/my`. (Ditolak karena menduplikasi fungsi modul resmi `Reviewer Sementara` `/admin/temporary-reviewers` dan membebani form cuti staf umum).
  3. *Opsi 3 (Strict Mandate for Peer/Subordinate Delegation + Upward-Only Fallback on Approved Leave):* Pengalihan ke rekan sejawat atau bawahan **hanya** terjadi jika ada mandat resmi yang aktif di modul `Reviewer Sementara` (`/admin/temporary-reviewers`); sedangkan jika pejabat sedang Cuti Resmi (`APPROVED` Leave) **tanpa** `Reviewer Sementara` aktif, tanggung jawab otomatis **hanya naik secara vertikal ke Atasan Struktural / Pengarah Proyek di atasnya (`N+1 -> N+2 -> CEO_MANAGEMENT`)** yang menyetujui cuti tersebut.
- **Keputusan Resmi yang Mengikat:** Memilih **Opsi 3 (`DEC-014`)**:
  1. **Wajib Mandat Resmi untuk Rekan/Bawahan:** Sistem dilarang keras menunjuk bawahan (`SUPERVISOR` / `EMPLOYEE`) atau rekan sejawat secara otomatis tanpa adanya penugasan aktif di `TemporaryReviewerAssignment` (`/admin/temporary-reviewers`).
  2. **Fallback Vertikal ke Atasan Pengesah Cuti (`N+1`):** Apabila pejabat utama berstatus Cuti Resmi (`APPROVED` Leave) dan belum memiliki `Reviewer Sementara` aktif, penugasan otomatis kendala (*Blocker*) baik pada jalur Struktural, Lintas Divisi (`INFRA`, `FINANCE`, `LEGAL`), maupun Kewenangan Proyek (`PROJECT_AUTHORITY`) hanya boleh naik vertikal ke atasan struktural / pengarah proyek di atasnya (`N+1 -> N+2 -> CEO_MANAGEMENT`).
- **Dampak Implementasi:** Pembaruan logika resolusi pada `backend/src/daily/services/blocker.service.ts` dan pengujian unit pada `backend/src/daily/services/blocker.service.spec.ts`.

---

### [DEC-012-UAT / DEC-015] Penetapan Aturan Bisnis Siklus Hidup Penanganan Blocker, Pemisahan Kontribusi Bantuan vs Klaim Penyelesaian, dan 4 Respons Verifikasi Pelapor
- **Decision ID:** `DEC-012-UAT` (Referensi Arsitektur: `DEC-015`)
- **Tanggal:** 15/11/2026 — 14:22 WIB
- **Pengambil Keputusan (Decision Maker):** Harry (Acceptance Owner)
- **Konteks:** Evaluasi kritis terhadap alur kerja penanganan tiket kendala (*Blocker*) antara **Pelapor** dan **Penanggung Jawab (PIC) / Rekan Penolong**. Ditemukan tiga kesenjangan logis pada implementasi awal: (1) tombol aksi `Beri Bantuan`, `Terima Risiko`, dan `Selesaikan` dapat langsung ditekan sebelum tiket diterima resmi (`Terima & Tangani`), (2) `Beri Bantuan` (*Peer Support*) tidak mengirim notifikasi maupun tampil pada halaman **Blocker Saya** (`/raise-blockers?tab=mine`), sehingga Pelapor buta terhadap progres bantuan, dan (3) Pelapor belum memiliki mekanisme resmi untuk merespons `Beri Bantuan` di antara kemungkinan penerimaan penyelesaian, penerimaan progres parsial, atau penolakan bantuan.
- **Keputusan Resmi Siklus Hidup Penanganan Blocker (`DEC-015` — Diperbarui 16/11/2026):**
  1. **Tahap 1 — Tiket Baru Masuk (`OPEN` / `Menunggu Respons`) & Pembagian Hak Aktor:**
     - **Penanggung Jawab Utama (PIC yang ditunjuk / `assignedOwnerId`):** Pada status `OPEN`, hanya melihat dan dapat mengeksekusi tombol **`Terima & Tangani` (`Acknowledge`)** sebelum membuka tombol pengerjaan PIC (`Beri Bantuan`, `Terima Risiko`, `Selesaikan`). Saat PIC mengklik **`Terima & Tangani`**, status berubah ke `ACKNOWLEDGED` (`Sedang Ditangani`) dan sistem **wajib mengirim notifikasi `BLOCKER_ACKNOWLEDGED` ke Pelapor** beserta tautan ke `/raise-blockers?tab=mine`.
     - **Pihak Lain yang Dapat Melihat Blocker di `/blockers` (Bukan PIC & Bukan Pelapor):** Tidak dapat melihat atau mengklik `Terima & Tangani`, `Terima Risiko`, maupun `Selesaikan` atas tiket PIC lain; namun **diizinkan langsung mengklik `Beri Bantuan` (*Peer Support*)** baik saat tiket masih **`Menunggu Respons` (`OPEN`)** maupun **`Sedang Ditangani` (`ACKNOWLEDGED` / `IN_PROGRESS`)** agar bantuan lintas tim tidak terhambat menunggu PIC.
     - **Pelapor Asli (`raisedByUserId`):** Dilarang mengeksekusi tombol aksi PIC (`Terima & Tangani`, `Beri Bantuan`, `Terima Risiko`, `Selesaikan`) atas tiket yang ia laporkan sendiri.
  2. **Tahap 2 — Tiket Sedang Dikerjakan (`ACKNOWLEDGED` / `IN_PROGRESS` / `Sedang Ditangani`):**
     - Setelah PIC mengklik **`Terima & Tangani`**, barulah tombol pengerjaan lengkap bagi PIC terbuka:
       - **`Beri Bantuan` (*Peer Support*):** Mencatat pertolongan/progres sebagian tanpa mengklaim tiket selesai. Tidak mengubah status menjadi `RESOLVED`/`CLOSED`, langsung mengirim notifikasi ke Pelapor (`BLOCKER_SUPPORT_CONTRIBUTED`), dan tampil di linimasa kartu **Blocker Saya**.
       - **`Selesaikan` (`Resolve`) / `Terima Risiko` (`Accept Risk`):** Hanya dapat dieksekusi oleh PIC yang ditunjuk (`assignedOwnerId`). Status beralih ke `RESOLVED` (`Solusi Diberikan`) atau `ACCEPTED_RISK` (`Risiko Diterima`) dan menunggu verifikasi Pelapor. Selama menunggu verifikasi Pelapor, tombol pengerjaan PIC disembunyikan.
  3. **Tahap 3 — Transparansi Linimasa & 4 Mekanisme Respons Pelapor (`/raise-blockers?tab=mine`):**
     - Seluruh kartu pada Tab **Blocker Saya** dan detail `/blockers` wajib menampilkan linimasa **`Riwayat Penanganan & Kontribusi (X)`** secara lengkap dan *immutable* dengan ikon riwayat (`Clock`). Sementara itu, kartu daftar antrean di panel kiri `/blockers` tidak menampilkan badge `X Bantuan` terpisah agar daftar tetap seragam, ringkas, dan seluruh informasi bantuan terpusat pada **`Riwayat Penanganan & Kontribusi (X)`** di panel detail.
     - **Kondisi A — Respons Pelapor terhadap `Beri Bantuan` (*Peer Support*):**
       1. **`Terima sebagai Penyelesaian (Tutup Tiket)` (`RESOLVE_AND_CLOSE`):** Digunakan apabila bantuan tersebut ternyata langsung menuntaskan masalah utama Pelapor → bantuan ditandai diterima sebagai penyelesaian, tiket otomatis berstatus **`Selesai Ditutup` (`CLOSED`)**, dan notifikasi dikirim ke PIC serta pemberi bantuan.
       2. **`Terima Bantuan (Membantu Sebagian)` (`ACCEPT_AS_SUPPORT`):** Digunakan apabila bantuan valid membantu sebagian progres namun kendala utama belum tuntas → bantuan ditandai **`Bantuan Diterima (Membantu Sebagian)`**, status tiket **dipertahankan pada status aktif saat itu** (`OPEN` / `ACKNOWLEDGED`), dan notifikasi dikirim ke PIC serta pemberi bantuan.
       3. **`Bantuan Belum Membantu` (`REJECT_SUPPORT` + penjelasan wajib min. 10 karakter):** Digunakan apabila bantuan telah dicoba namun belum membantu mengatasi kendala → bantuan ditandai **`Bantuan Belum Membantu`** beserta **`Catatan / Kendala yang Masih Terjadi`** di linimasa, status tiket **dipertahankan pada status aktif saat itu**, dan notifikasi umpan balik dikirim ke PIC serta pemberi bantuan.
     - **Kondisi B — Respons Pelapor terhadap `Selesaikan` / `Terima Risiko` (Klaim Penyelesaian PIC):**
       1. **`Konfirmasi & Tutup Tiket` (`close`):** Menyetujui klaim penyelesaian/mitigasi PIC dan menutup tiket secara final menjadi **`Selesai Ditutup` (`CLOSED`)**.
       2. **`Belum Memadai (Kembalikan)` (`reopen` + alasan wajib min. 10 karakter):** Menolak klaim penyelesaian PIC beserta alasan tertulis di linimasa dan mengembalikan tiket ke status **`Sedang Ditangani` (`ACKNOWLEDGED`)** untuk ditangani ulang.
  4. **Perbedaan Operasional & Alasan Arsitektural `Beri Bantuan` vs `Selesaikan` (Acuan Buku Panduan Pengguna & UAT Final):**
     - **Alasan Kuat Pemilihan Opsi 2 (PIC Memiliki Akses Keduanya + Penegasan Deskripsi Modal):**
       1. **Mendukung Penanganan Bertahap / Percobaan (*Incremental & Trial Troubleshooting*):** Pada kendala teknis atau operasional di lapangan, PIC sering kali melakukan tindakan awal yang sifatnya baru *langkah uji coba* atau *cicilan progres* tanpa ingin terburu-buru mengklaim bahwa masalah sudah beres 100%. Jika PIC tidak memiliki `Beri Bantuan`, PIC terpaksa menekan `Selesaikan` walaupun belum yakin tuntas.
       2. **Mencegah Kebuntuan Status (*Status Deadlock*) saat `Solusi Diberikan`:** Pada alur `Selesaikan` (`Solusi Diberikan`), tombol pengerjaan PIC sengaja dikunci sampai Pelapor memverifikasi (`Konfirmasi & Tutup Tiket` atau `Belum Memadai`). Menyediakan `Beri Bantuan` pada fase aktif membuat status tiket tetap berjalan (`Sedang Ditangani`) tanpa mengunci alur kerja PIC ketika Pelapor menyatakan langkah bantuan baru membantu sebagian atau belum membantu.
       3. **Jalur Pintas Penutupan Instan (*Quick Closure Shortcut*) bila Uji Coba Berhasil:** Jika tindakan percobaan PIC atau rekan lewat `Beri Bantuan` ternyata langsung menuntaskan akar masalah, Pelapor dapat langsung memilih **`Terima sbg Penyelesaian (Tutup Tiket)`** sehingga tiket otomatis berstatus `Selesai Ditutup` tanpa PIC perlu menekan `Selesaikan` ulang.
     - **Matriks Perbedaan untuk Panduan Pengguna & Skenario UAT Final:**
       | Aspek | Tombol **`Beri Bantuan`** | Tombol **`Selesaikan`** |
       | :--- | :--- | :--- |
       | **Aktor yang Dapat Menekan** | **Rekan / Pihak Lain** (kapan saja saat aktif `OPEN` / `Sedang Ditangani`) **dan PIC** (setelah `Terima & Tangani`) | **Hanya PIC yang Ditunjuk** (setelah `Terima & Tangani`) |
       | **Kapan Digunakan** | Saat memberikan **bantuan lintas tim** atau **progres bertahap / solusi percobaan** yang belum tentu menuntaskan 100% kendala | Saat **akar masalah utama sudah 100% tuntas** diperbaiki dan siap diverifikasi untuk penutupan tiket |
       | **Dampak ke Status Tiket** | Status **tetap aktif** (`Menunggu Respons` atau `Sedang Ditangani`) | Berubah menjadi **`Solusi Diberikan`** (menunggu konfirmasi Pelapor) |
       | **Kondisi Tombol Kerja PIC** | Tombol kerja PIC **tetap terbuka** untuk tindak lanjut | Seluruh tombol kerja PIC **terkunci/tersembunyi** hingga Pelapor merespons |
       | **Opsi Respons Pelapor** | 3 opsi: **`Terima sbg Penyelesaian (Tutup Tiket)`**, **`Terima Bantuan (Membantu Sebagian)`**, **`Bantuan Belum Membantu`** | 2 opsi final: **`Konfirmasi & Tutup Tiket`**, **`Belum Memadai (Kembalikan)`** |
     - **Penegasan Antarmuka Modal (`BlockerQueueView.vue`):** Kedua modal wajib membedakan konteks peran pembuka sehingga pengguna langsung memahami batas penggunaan yang berlaku:
       - Ketika **PIC yang Ditunjuk** membuka `Beri Bantuan`, modal berjudul **`Catat Bantuan / Progres Penanganan Bertahap`** dengan panduan untuk tindakan bertahap/percobaan sementara serta arahan memakai **`Selesaikan`** bila akar kendala sudah tuntas 100%.
       - Ketika **Rekan / Pihak Lain (Bukan PIC)** membuka `Beri Bantuan`, modal berjudul **`Salurkan Kontribusi Bantuan (Peer Support)`** dengan panduan kolaborasi lintas tim/rekan kerja tanpa menyinggung tombol `Selesaikan`.
       - Modal **`Selesaikan Kendala`** menegaskan bahwa fitur ini digunakan ketika akar kendala utama sudah teratasi sepenuhnya (100% tuntas) dan menunggu konfirmasi penutupan dari Pelapor.
- **Dampak Implementasi & Dokumentasi:** Menjadi acuan mengikat bagi `backend/src/daily/` (`raise-blocker.dto.ts`, `blocker.controller.ts`, `blocker.service.ts`), `frontend/src/utils/blockerStatus.ts`, `frontend/src/views/blockers/` (`BlockerQueueView.vue`, `RaiseBlockerView.vue`), `NotificationCenterView.vue`, serta penyusunan Buku Panduan Penggunaan Sistem WorkPulse.

---

### [DEC-013-UAT / DEC-016] Penetapan Aturan Bisnis Edit & Hapus Tiket Blocker Aktif oleh Pelapor Beserta Kategori/Alasan Wajib dan Notifikasi Lintas Pihak Terkait
- **Decision ID:** `DEC-013-UAT` (Referensi Arsitektur: `DEC-016`)
- **Tanggal:** 16/11/2026 — 09:15 WIB
- **Pengambil Keputusan (Decision Maker):** Harry (Acceptance Owner)
- **Konteks:** Pada pengoperasian dan pengujian di lapangan, pelapor dapat mengalami kesalahan manusiawi (salah akun, salah ketik, duplikasi tiket, salah kategori/dampak, atau hambatan sudah selesai sendiri setelah tiket terlanjur dibuat/diterima PIC). Tanpa fitur Edit dan Hapus, tiket keliru menumpuk di antrean PIC dan memicu indikator terlambat (`Lewat Batas Waktu`) palsu. Di sisi lain, perubahan dan penghapusan tidak boleh dilakukan diam-diam agar Penanggung Jawab (PIC), Lead, Kepala Divisi, dan pemberi bantuan tetap mengetahui status terbaru.
- **Keputusan Resmi (`DEC-016`):**
  1. **Cakupan Aktor & Status Izin (`Edit Tiket` & `Hapus Tiket`):**
     - Hanya **Pelapor Asli (`raisedByUserId`)** yang berhak mengedit atau menghapus tiket Blocker miliknya.
     - Aksi **Edit** dan **Hapus** diizinkan selama tiket berstatus **aktif** (`OPEN` / `Menunggu Respons` maupun `ACKNOWLEDGED`/`IN_PROGRESS` / `Sedang Ditangani`).
     - Begitu tiket memasuki tahap akhir (`RESOLVED` / `Solusi Diberikan`, `ACCEPTED_RISK` / `Risiko Diterima`, atau `CLOSED` / `Selesai Ditutup`), tombol Edit & Hapus dikunci/disembunyikan pada UI dan ditolak oleh backend (`409 Conflict`).
  2. **Aturan `Edit Tiket`:**
     - Pelapor dapat memperbarui Judul, Deskripsi, Ekspektasi Bantuan, Kategori (`type`), Dampak (`impact`), dan Tingkat Keparahan (`severity`) dari Tab **Blocker Saya** (`/raise-blockers?tab=mine`) maupun panel detail `/blockers`.
     - Sistem mencatat jejak perubahan ke `audit_logs` (`BLOCKER_UPDATED_BY_REPORTER`) dan mengirim notifikasi `BLOCKER_UPDATED_BY_REPORTER` ke PIC, atasan/Lead/Head terkait, Pengarah Proyek, serta rekan pemberi bantuan sebelumnya.
  3. **Aturan `Hapus Tiket`:**
     - Istilah tombol tetap **`Hapus Tiket`**, disertai pilihan **4 Kategori Alasan Wajib**:
       1. `WRONG_INPUT_OR_DUPLICATE` — `Salah Input / Tiket Duplikat`
       2. `SELF_RESOLVED` — `Sudah Teratasi Mandiri`
       3. `NO_LONGER_RELEVANT` — `Kendala Tidak Jadi / Batal Relevan`
       4. `OTHER` — `Alasan Lainnya` *(kolom teks **`Detail Alasan Penghapusan`** hanya muncul dan wajib diisi minimal 10 karakter ketika pilihan ini dipilih; 3 pilihan di atas dapat langsung dikonfirmasi tanpa input teks tambahan)*
     - Saat dikonfirmasi: sistem mencatat salinan tiket dan alasan ke `audit_logs` (`BLOCKER_DELETED_BY_REPORTER`), membersihkan notifikasi lama tiket terkait agar antrean bersih, menghapus tiket dari `blocker_tickets`, dan mengirim notifikasi `BLOCKER_DELETED_BY_REPORTER` berisi alasan penghapusan ke seluruh pihak berwenang terkait (PIC, atasan langsung, Lead, Head, Pengarah Proyek, dan pemberi bantuan).
- **Dampak Implementasi & Dokumentasi:** Mengikat `backend/src/daily/` (`raise-blocker.dto.ts`, `blocker.controller.ts`, `blocker.service.ts`), `frontend/src/views/blockers/` (`RaiseBlockerView.vue`, `BlockerQueueView.vue`), `NotificationCenterView.vue`, serta Buku Panduan Penggunaan Sistem WorkPulse.

---

### [DEC-014-UAT / DEC-017] Penetapan "Penanggung Jawab Kategori" Resmi untuk Pengarahan Tiket Kendala (16 Kategori) dan Penegasan Susunan Pelaporan Developer
- **Decision ID:** `DEC-014-UAT` (Referensi Arsitektur: `DEC-017`)
- **Tanggal:** 18/11/2026 — 08:30 WIB
- **Pengambil Keputusan (Decision Maker):** Harry (Acceptance Owner)
- **Konteks:** Daftar 16 Kategori Kendala dan 9 Dampak telah dikunci (Tahap 1) dan disetujui Lead. Kolom "Diarahkan ke" pada daftar itu mengirim tiket langsung ke staf spesialis (Network & Infrastructure, Specialist IT, IT Support, Tim GA, Tim Finance, Sales/BD), bukan ke Head. Hal ini tampak bertentangan dengan `DEC-014` yang melarang sistem menunjuk `SUPERVISOR` / `EMPLOYEE` secara otomatis tanpa mandat resmi. Setelah dianalisis, `DEC-014` mengatur **pengganti dadakan saat pejabat utama cuti**, sedangkan kebutuhan baru adalah **penerima tetap yang memang bertugas resmi atas jenis masalah tertentu**. Perbedaannya terletak pada ada tidaknya penunjukan resmi.
- **Opsi yang Dipertimbangkan:**
  1. *Opsi A (Batalkan `DEC-014`):* Ditolak karena membuka kembali hal yang telah ditolak (beban SLA sepihak tanpa mandat) dan berisiko merusak skenario UAT yang sudah lulus (UAT-A1 s.d. UAT-C6).
  2. *Opsi B (Pertahankan `DEC-014` + tambah Penanggung Jawab Kategori resmi):* **Dipilih.**
  3. *Opsi C (Semua tiket tetap ke Head):* Ditolak karena Head menjadi satu-satunya pintu masuk seluruh kendala dan bertentangan dengan daftar yang sudah disetujui Lead.
- **Keputusan Resmi yang Mengikat:**
  1. **`DEC-014` tetap berlaku penuh.** Tidak ada pengurangan atas larangan penunjukan rekan/bawahan sebagai pengganti saat pejabat cuti.
  2. **Penanggung Jawab Kategori:** Kategori kendala tertentu memiliki satu penanggung jawab utama yang **ditetapkan resmi dan tercatat** (tabel khusus, berlaku dengan tanggal mulai/berakhir). Penetapan resmi ini adalah "mandat resmi" yang dimaksud `DEC-014`.
  3. **Bila penanggung jawab kategori sedang Cuti Resmi:** tiket hanya boleh naik vertikal ke atasan langsungnya (`N+1 → N+2 → CEO_MANAGEMENT`), atau ke Reviewer Sementara aktif bila ada. Tidak pernah turun ke rekan atau bawahan.
  4. **Bila kategori belum punya penanggung jawab:** sistem memakai perilaku lama (Head divisi terkait / atasan langsung) agar skenario UAT yang sudah lulus tidak berubah.
  5. **Kategori tanpa penerima tetap** (Persetujuan, Menunggu Tim/Rekan Lain, Vendor, Tenaga & Kapasitas, Lainnya, serta Kebutuhan & Klien bila tidak terkait proyek/penawaran) memakai aturan situasional yang ditetapkan pada rencana Tahap 2B/Tahap 3.
  6. **Susunan pelaporan developer dipertahankan** sesuai bagan resmi (`CR-013`): developer melapor langsung ke Head of Engineering, sejajar dengan Technical Lead. Tiket kategori Teknis diarahkan ke Technical Lead melalui Penanggung Jawab Kategori, bukan melalui perubahan susunan atasan. Kalimat Tahap 2 pada aturan permanen yang menyebut developer melapor ke Technical Lead dikoreksi.
- **Dampak Implementasi:** Menambah Tahap 2B (tabel Penanggung Jawab Kategori + data awal), mengubah `backend/src/daily/services/blocker.service.ts` (`resolveSuggestedOwner`), `backend/src/auth/guards/auth.guard.ts` (penanda `isCategoryOwner` agar staf penanggung jawab dapat membuka Antrean Blocker), serta menu/rute `frontend/src/router/` pada Tahap 4. Tidak mengubah susunan atasan akun yang sudah ada.

---

### [DEC-015-UAT / DEC-018] Penetapan Status Waktu `Terlambat (LATE)` Mutlak pada Pengisian Ulang Komitmen Pagi Pasca-Penolakan `0 Komitmen`
- **Decision ID:** `DEC-015-UAT` (Referensi Arsitektur: `DEC-018`)
- **Tanggal:** 16/12/2026 — 09:04 WIB
- **Pengambil Keputusan (Decision Maker):** Harry (Acceptance Owner)
- **Konteks:** Pada pengujian langsung Fase 1.4 (**Uji 4 — Pemeriksaan `0 Komitmen`**), ketika karyawan mengajukan `0 Komitmen`, lalu atasan menolak dan memilih **`Tolak & Minta Isi Komitmen Sekarang`** (membuka ulang formulir selama 60 menit), pengiriman ulang komitmen oleh karyawan tercatat berstatus **`Terlambat (LATE)`** meskipun seluruh proses tersebut masih terjadi sebelum jam batas tepat waktu pagi (`09:00 WIB`). Muncul pertanyaan evaluasi apakah status tersebut sebaiknya tetap `LATE` secara mutlak atau mengikuti jam nyata saat pengiriman ulang.
- **Opsi yang Dipertimbangkan:**
  1. *Opsi A (Tetap `LATE` mutlak pada pengisian ulang pasca-penolakan `0 Komitmen`):* **Dipilih.**
  2. *Opsi B (Mengikuti jam nyata saat pengiriman ulang — tetap `ON_TIME` jika masih sebelum `09:00 WIB`):* Ditolak.
- **Keputusan Resmi yang Mengikat (`DEC-018`):** Memilih **Opsi A** — setiap pengisian ulang `Komitmen Pagi` dalam jendela pembukaan ulang 60 menit setelah pengajuan `0 Komitmen` ditolak atasan (`REJECTED_REOPENED`) **tetap dicatat berstatus `Terlambat (LATE)` secara mutlak**, berapa pun jam pengiriman ulangnya.
- **Alasan (Rationale):**
  1. **Mencegah penyalahgunaan fitur `0 Komitmen` untuk mengulur waktu:** tanpa aturan `LATE` mutlak, karyawan berpotensi mengirim `0 Komitmen` dulu menjelang batas pagi agar terhindar dari penguncian, lalu mengisi komitmen sesungguhnya belakangan dengan tetap mengincar status tepat waktu (`ON_TIME`).
  2. **Mendorong kehati-hatian sebelum memilih `0 Komitmen`:** pengajuan `0 Komitmen` yang ditolak atasan menunjukkan karyawan belum menyiapkan komitmen kerja hariannya sejak awal, sehingga wajar hari tersebut tidak mendapat status tepat waktu (termasuk tidak mendapat bonus disiplin harian pada Sistem Poin).
  3. **Konsistensi dan keadilan antar-karyawan:** status karyawan tidak bergantung pada kebetulan seberapa cepat atasan membuka dasbor (apakah atasan memeriksa sebelum atau sesudah pukul `09:00 WIB`).
- **Dampak Implementasi:** Mempertahankan logika penentuan `morningTiming = TimingStatus.LATE` saat `isReopenedWindow === true` pada `backend/src/daily/services/daily.service.ts` dan ketentuan `K-04` pada `Dokumen-Rencana-Final-Launch/Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md`.

---

### [DEC-016-UAT / DEC-019] Penentuan Otomatis Kelompok Target Poin dari Peran/Status/Jabatan, Pembatasan Tombol Tutup Buku Akhir Bulan, dan Hak Akses Admin Sistem
- **Decision ID:** `DEC-016-UAT` (Referensi Arsitektur: `DEC-019`)
- **Tanggal:** 20/12/2026 — 17:05 WIB
- **Pengambil Keputusan (Decision Maker):** Harry (Acceptance Owner)
- **Konteks:** Pada pengujian langsung Fase 3 di halaman Struktur Organisasi (`/admin/organization`), ditemukan tampilan teks kelompok target poin dan pilihan `Kelompok Target Poin Bulanan` di formulir `+ Atur Penugasan Baru`. Selain itu, pemeriksaan menyeluruh juga menemukan celah tombol `Tutup Buku Akhir Bulan` muncul untuk bulan yang masih berjalan, karyawan dari Undangan Karyawan selalu mendapat target 500, serta perlunya kejelasan hak akses `Admin Sistem` pada Rekap Poin Tim dan Tutup Buku.
- **Keputusan Resmi yang Mengikat (`DEC-019`):**
  1. **Kelompok Target Poin Ditentukan 100% Otomatis di Belakang Layar:**
     - Seluruh teks dan pilihan kelompok target poin dihapus dari halaman Struktur Organisasi (`/admin/organization`), karena halaman tersebut khusus untuk susunan atasan, divisi, dan kewenangan proyek — bukan untuk sistem poin.
     - Sistem selalu menghitung kelompok target secara otomatis dari kombinasi **Peran**, **Status Karyawan**, dan **Nama Jabatan** dengan urutan: Direktur/CEO & Admin Sistem → dikecualikan; status Magang → Magang / Junior; Supervisor / Project Manager / Head → Lead / Manager / Head / PM; nama jabatan mengandung kata `Junior` / `Jr` / `Trainee` / `Magang` / `Intern` → Magang / Junior; selain itu → Staf / Senior / Spesialis.
     - Label kelompok target ditulis tanpa angka mati `(350 poin)` / `(500 poin)` karena besaran angka target dapat diubah di menu Kebijakan.
  2. **Tombol `Tutup Buku Akhir Bulan` Hanya untuk Bulan Lalu yang Penguncian Otomatisnya Tertahan:**
     - Penguncian rapor bulan berjalan atau sebelum tanggal jadwal otomatis (Hari Kerja ke-N bulan berikutnya) ditolak agar poin sisa hari pada bulan berjalan tidak berpindah ke bulan berikutnya.
     - Tombol manual hanya muncul apabila bulan sudah lewat, tanggal jadwal penguncian otomatis sudah tiba/terlewati, dan rapor bulan tersebut belum terkunci.
  3. **Hak Akses Admin Sistem Sementara Tetap Dipertahankan:**
     - Untuk saat ini, peran `Admin Sistem` tetap memiliki akses penuh memantau Rekap Poin Tim dan menjalankan Tutup Buku Akhir Bulan sesuai dokumen proposal v2.0.
- **Dampak Implementasi:** Mengubah `point-target-tier.util.ts`, `organization.service.ts`, `assign-org.dto.ts`, `admin-users.service.ts`, `point-target-calculator.service.ts`, `point-ledger-engine.service.ts`, `point-daily-scheduler.service.ts`, `team-points-recap.service.ts`, `OrgMappingView.vue`, menghapus `frontend/src/utils/pointTargetTier.ts`, dan memperbarui `TeamPointsRecapView.vue` serta `seed.ts`.

---

### [DEC-017-UAT / DEC-020] Pemisahan Menu `Laporan Lembur` dari `Evaluasi Sore` & 4 Penyempurnaan Keadilan Blocker
- **Decision ID:** `DEC-017-UAT` (Referensi Arsitektur: `DEC-020`)
- **Tanggal:** 21/12/2026 — 12:00 WIB
- **Pengambil Keputusan (Decision Maker):** Harry (Acceptance Owner)
- **Konteks:** Sebelumnya, klaim lembur digabung di dalam `Pekerjaan Tambahan` dan `Evaluasi Sore`, serta ada pengecualian jam `Evaluasi Sore` bagi lembur. Hal ini membuat batas `Evaluasi Sore` menjadi tidak jelas bagi karyawan yang ingin melanjutkan pekerjaan setelah jam kantor, termasuk tugas yang sebelumnya sudah selesai sebagian atau belum selesai. Selain itu, diperlukan kejelasan pemakaian tautan Blocker pada tugas harian dan tampilan dampak hambatan Blocker pada rapor bulanan.
- **Keputusan Resmi yang Mengikat (`DEC-020`):**
  1. **Batas Waktu `Laporan Lembur` (Keputusan 1A):** Formulir **`Laporan Lembur`** (`/daily/overtime`, Tab ke-4 di `My Today`) terpisah dari `Evaluasi Sore`, tidak terikat jam kunci `21:00 WIB`, dan dapat dikirim hingga `overtimeReportWindowWorkdays` hari kerja berikutnya (nilai awal `1` hari kerja, dapat diatur `1–5` di menu `Kebijakan`).
  2. **Syarat Wajib Pengiriman (Keputusan 2A):** `Laporan Lembur` hanya dapat dibuat untuk tanggal kerja yang sudah memiliki `Evaluasi Sore` terkirim atau `0 Komitmen` yang telah disetujui.
  3. **Cakupan Hari (Keputusan 3A):** `Laporan Lembur` hanya berlaku untuk **Hari Kerja Normal** (Senin–Jumat bukan tanggal merah). Sabtu/Minggu, tanggal merah, cuti resmi, dan dispensasi resmi tidak diizinkan memakai `Laporan Lembur`. `Klaim Kerja Tanggal Merah (+5)` tetap berada di `Pekerjaan Tambahan` dan `Evaluasi Sore` khusus karyawan biasa pada hari libur resmi opsional.
  4. **Disiplin Harian `+2` Murni:** Bonus `Disiplin Harian (+2)` hanya berlaku pada Hari Kerja Normal jika minimal 1 tugas tercatat serta `Komitmen Pagi` dan `Evaluasi Sore` dikirim tepat waktu.
  5. **4 Penyempurnaan Keadilan & Kejelasan Blocker:**
     - Menampilkan jumlah tugas tertahan Blocker bulan ini (`blockedTasksCount`) di `Rekap Poin Tim` (termasuk kolom CSV `Tugas Tertahan Blocker`) dan di `Rapor Poin Saya`.
     - Menambahkan kategori alasan `Kompensasi Hambatan Blocker di Luar Kendali` (`BLOCKER_IMPACT_COMPENSATION`) di modal penyesuaian poin manual.
     - Menambahkan kategori `Gangguan Operasional / Hambatan Kerja Penuh` pada pilihan dan penyaring halaman `Manajemen Dispensasi` HRGA.
     - Menambahkan keterangan singkat di bawah pilihan tautan Blocker pada `Komitmen Pagi`, `Pekerjaan Tambahan`, dan `Laporan Lembur` agar fungsinya tidak tertukar dengan penanganan Blocker di `Antrean Blocker`.
- **Dampak Implementasi:** Migrasi `20261221120000_separate_overtime_reports`, penambahan `OvertimeReportService`/`Controller`/`OvertimeReportView.vue`, pembaruan `DailyService`, `WorkEvidenceService`, `PointLedgerEngineService`, `PointReviewsService`, `MyPointsService`, `TeamPointsRecapService`, `PolicySettingsView.vue`, `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `EodOutcomeView.vue`, `PointReviewsView.vue`, `MyHistoryView.vue`, `ExemptionManagementView.vue`, dan `seed.ts`.

---
