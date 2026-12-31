# Buku Panduan Pengawasan & Administrasi WorkPulse — Atasan, HRGA, & Pimpinan

**Perusahaan:** CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)  
**Sasaran Pembaca:** Supervisor / Technical Lead, Project Manager, Kepala Divisi (`Head`), HR & GA, Direktur (`CEO`), dan Admin Sistem  
**Alamat Aplikasi:** `https://workpulse.dutamedia.com`

---

## Bab 1 — Peta Peran, 8 Divisi Resmi, & Wewenang di CV Cipta Duta Teknologi

WorkPulse memisahkan hak akses secara tegas sesuai peran nyata di perusahaan agar setiap pimpinan melihat informasi tim yang menjadi tanggung jawabnya tanpa mencampuri divisi lain.

### 1.1 Peta 7 Peran & Kewenangan Utama

| Peran Sistem | Contoh Jabatan Nyata | Cakupan Pengawasan | Kewenangan Khusus |
|---|---|---|---|
| **Karyawan (`EMPLOYEE`)** | Developer, IT Support, Finance, Sales, GA, Magang | Diri sendiri | Laporan harian 4 tab, Lapor & Beri Bantuan Blocker, arsip cuti & dispensasi (*hanya baca* di `Riwayat Saya`), Rapor Poin Saya, Klarifikasi 2 hari kerja. |
| **Supervisor (`SUPERVISOR`)** | Technical Lead (`Nicko Yan Utama`) | Bawahan langsung & proyek dipimpin | `Antrean Blocker`, `Pemeriksaan Poin Tim`, `Review Koreksi`, `Catatan Coaching`, `Penyesuaian Poin` (`±30`), `Pulse Dashboard` (Tim Proyek). |
| **Manajer Proyek (`PROJECT_MANAGER`)** | Product Manager (`Dio`), Project Manager (`Aisyaharani`) | Proyek aktif di `Pemetaan Proyek` | `Antrean Blocker` proyek, `Radar Risiko Proyek`, `Pulse Dashboard` (Tim Proyek), `Penyesuaian Poin` proyek (`±20`), usulan `-25/-50` ke Head/Direktur. |
| **Kepala Divisi (`HEAD`)** | Head of Engineering (`Adi`), Head Ops (`Nasrul`), Head R&D (`Annas`), Head Sales (`Fatchur Rozi`), Finance (`Lisa`) | Divisi sendiri **+ divisi delegasi `Reviewer Sementara` aktif + bawahan langsung lintas divisi** | Seluruh pengawasan tim divisi, mengelola `Contoh Bobot Tugas` divisi binaan, menetapkan `-20/-25`, mengajukan `-50` ke Direktur, `Laporan Eksekutif` divisi. |
| **HR & GA (`HRGA`)** | HRGA & Corporate Legal (`Sagita Wulandari`) | Seluruh perusahaan (administrasi & kepatuhan) | Kelola Pengguna & Undangan (`Email Pribadi`), Struktur Organisasi, **Pencatatan Cuti Resmi (satu pintu)**, **Manajemen Dispensasi (`Libur Pengganti Jadwal Shift`)**, `Antrean Kepatuhan`, penengah banding, pantau `Saluran Notifikasi`. |
| **Direktur (`CEO_MANAGEMENT`)** | Direktur (`Eka Budi Mahardhika Putra`) | Seluruh 7 divisi + `Management` | Akses penuh lintas divisi, persetujuan akhir pengurangan `-50`, `Penyesuaian Poin > ±30`, `Tutup Buku Bulanan`, `Pengaturan Kebijakan`, `Pengaturan Layanan AI`, & `Saluran Notifikasi`. |
| **Admin Sistem (`SYSTEM_ADMIN`)** | Administrator Sistem (`admin@dutamedia.com`) | Teknis & konfigurasi sistem | Pengelolaan akun, `Pengaturan Kebijakan`, `Pengaturan Layanan AI`, `Saluran Notifikasi`, `Kategori & Dampak Blocker`, *backup* & pemulihan server *(dikecualikan dari target poin bulanan)*. |

### 1.2 Daftar 7 Divisi Resmi + `Management`
1. `Delivery` *(didampingi `Adi Setiawan` melalui `Reviewer Sementara` — tim: `Dio Bayu`, `Aisyaharani`, `Ikhsan Maulana`)*
2. `Engineering` (`Adi Setiawan`)
3. `Operations & Infrastructure` (`Moch. Nasrulloh`)
4. `R&D & Technical Advisory` (`Mohammad Annas Al-Hariri`)
5. `Sales` (`Fatchur Rozi` sebagai `Head Sales` + `Hari Wibowo` melapor langsung sejajar ke Direktur)
6. `Finance` (`Lisa Yusti Innah` sebagai `Head of Finance` & PIC Kategori `FINANCE`)
7. `HR & GA` (`Sagita Wulandari`)
8. `Management` *(khusus Direktur `Eka Budi Mahardhika Putra` & Admin Sistem)*

### 1.3 Empat Pengaman Tata Kelola Wajib
- **Anti *Self-Approval*:** sistem menolak keras setiap pengguna yang mencoba menyetujui poin, koreksi, atau `0 Komitmen` milik dirinya sendiri.
- **Isolasi Rekan Sejajar di Bawah Direktur:** seorang Kepala Divisi (`HEAD`) tidak dapat memeriksa poin, menyetujui koreksi, atau membuat catatan *coaching* untuk rekan di divisi yang sama yang **melapor langsung ke Direktur** (seperti `Hari Wibowo` yang sejajar dengan `Fatchur Rozi` di Divisi `Sales`) maupun pejabat setingkat `HEAD`. Penilaian rekan sejajar tersebut dilakukan langsung oleh **Direktur**.
- **`Reviewer Sementara`:** ketika suatu divisi belum memiliki Kepala Divisi tetap atau Kepala Divisi sedang cuti, HR & GA / Admin dapat menetapkan `Reviewer Sementara` pada menu `Reviewer Sementara`. Kepala Divisi yang ditunjuk (seperti `Adi Setiawan` untuk `Delivery`) otomatis memperoleh pemilih divisi pada **`Contoh Bobot Tugas`**, **`Pulse Dashboard`**, **`Laporan Eksekutif`**, **`Catatan Coaching`**, dan **`Pemeriksaan Poin Tim`** tanpa membuka akses ke divisi lain (`Finance`/`Sales`).
- **`Penanggung Jawab Kategori`:** staf spesialis tetap (bukan magang) dapat ditetapkan secara resmi menangani kategori Blocker tertentu (misalnya `TECHNICAL` ke Technical Lead, `NETWORK` ke Network & Infrastructure, `OFFICE_FACILITY` & `LEGAL` ke HR & GA) sehingga tiket kendala tidak menumpuk di Kepala Divisi. Bila penanggung jawab kategori sedang cuti resmi, tiket naik otomatis ke atasan langsungnya (`N+1 → N+2 → Direktur`).

![Infografis Ringkasan Pengawasan Atasan, HRGA, dan PM](../02-Infografis-Sosialisasi/Infografis-Panduan-Pengawasan-Atasan-HRGA-dan-PM.png)

---

## Bab 2 — Menangani Kendala Tim (`Antrean Blocker` & `Penuaan & Eskalasi`)

### 2.1 Rutinitas di `Antrean Blocker`
1. Buka menu **`Antrean Blocker`** setiap pagi dan siang untuk melihat tiket yang ditugaskan kepada Anda atau divisi/proyek Anda.
2. Klik **`Mulai Kerjakan`** agar pelapor mengetahui kendala sudah ditanggapi (status berpindah ke `Sedang Ditangani`).
3. **Jika kendala tertahan pihak luar atau ketergantungan sah:** klik **`Jeda Sementara`**, pilih jenis jeda:
   - **`Jeda Pihak Luar`** (menunggu klien/vendor/bank) — mengisi nama pihak luar dan bukti komunikasi; batas waktu SLA dibekukan selama jeda sah.
   - **`Jeda Internal`** — wajib mengisi target waktu lanjut; bila melewati janji `> 24 jam kerja` tanpa pembaruan, muncul pengurangan keterlambatan jeda (`-10` 1x per kejadian jeda).
4. **Jika tiket lebih tepat ditangani pejabat lain:** klik **`Alihkan PIC`** *(karyawan magang tidak muncul pada daftar PIC)*.
5. **Jika membutuhkan bantuan rekan lain (termasuk melibatkan magang secara resmi):** klik **`Undang Rekan Bantu`** (maksimal 3 orang). Rekan yang diundang dapat membantu melalui **`Beri Bantuan`** dan Anda/pelapor dapat memberikan konfirmasi **`Terima Bantuan Sebagian` (`+5 poin`)** atau menyelesaikan tiket bersama.
6. **Menutup tiket:** klik **`Selesaikan Tiket`** disertai uraian solusi nyata, atau **`Lanjut dengan Mitigasi`** (`50%` poin dasar PIC) bila pekerjaan dapat dilanjutkan lewat jalur alternatif yang aman. Jika pelapor tidak mengembalikan tiket dalam **2 hari kerja**, penyelesaian otomatis disahkan sistem.

<!-- SLOT-GAMBAR: gambar/07-antrean-blocker-dan-jeda-sla.png | Layar Antrean Blocker menampilkan detail kategori lengkap, multi-dampak, status jeda SLA, dan tombol tindakan PIC -->

### 2.2 Memantau `Penuaan & Eskalasi`
Menu **`Penuaan & Eskalasi`** menampilkan tiket kendala yang mendekati atau melewati target penyelesaian agar Kepala Divisi, PM, dan Direktur dapat langsung turun tangan sebelum proyek terganggu.

---

## Bab 3 — Pemeriksaan Harian Atasan (`Pemeriksaan Poin Tim`, `Review Koreksi`, & `Catatan Coaching`)

### 3.1 Pemeriksaan Cepat di `Pemeriksaan Poin Tim` (1 Kartu Gabungan per Karyawan)
1. Buka menu **`Pemeriksaan Poin Tim`** setiap sore atau pagi hari berikutnya.
2. Seluruh tugas `EOD Outcome`, `Additional Work`, dan `Laporan Lembur` dari **1 karyawan ditampilkan dalam 1 kartu gabungan** lengkap dengan pratinjau/tautan **bukti *Before–After***.
3. **Persetujuan Terpisah Bobot vs Tambahan Waktu:** untuk `Laporan Lembur` dan `Klaim Kerja Tanggal Merah`, Anda dapat menyetujui bobot pekerjaannya sambil menolak klaim `+5` tambahannya secara terpisah bila alasan lembur/tanggal merahnya tidak sesuai bukti.
4. **Menyetujui cepat:** jika seluruh bobot dan bukti sudah wajar, klik **`Setujui Sekaligus`**.
5. **Merevisi bobot sekaligus memperkaya contoh divisi:** bila bobot yang dipilih karyawan terlalu tinggi atau terlalu rendah, pilih bobot yang tepat, tulis catatan singkat, dan centang **`Simpan tugas ini ke Daftar Contoh Acuan Divisi`** agar tugas tersebut otomatis masuk ke `/point-examples` sebagai acuan karyawan berikutnya.
6. **Merevisi tugas yang sudah sah otomatis (saat Mode 2 AI aktif):** buka sub-tab **`Sudah Diperiksa (Bulan Ini)`** — Anda tetap dapat merevisi bobot tugas yang disahkan otomatis oleh AI jika bukti *Before–After* tidak memadai; sistem langsung mencatat selisih poinnya di buku besar.
7. **Arti Spanduk Kuning Gangguan AI:** bila pada bagian atas halaman muncul spanduk kuning *"Layanan AI sedang tidak tersedia sementara"*, artinya seluruh tugas baru otomatis dialihkan ke pemeriksaan manual Anda sampai layanan AI pulih kembali. Tidak ada poin karyawan yang hilang.

<!-- SLOT-GAMBAR: gambar/08-pemeriksaan-poin-tim-1-kartu-gabungan.png | Layar Pemeriksaan Poin Tim menampilkan 1 kartu gabungan per karyawan, bukti Before-After, tombol Setujui Sekaligus, dan centang Simpan ke Contoh Acuan -->

### 3.2 Menangani `Peringatan Integritas`, `Menunggu Keputusan Direktur`, & `Klarifikasi Poin`
- **Tab `Peringatan Integritas`:** menampilkan tanda sorotan otomatis (seperti `Indikasi Risiko Disembunyikan`, `Pecah Tugas Low`, `Batal Pasca-Sebagian ≥ 3x`, atau `Pasangan Bantuan ≥ 4x/bulan`). Sistem **tidak pernah memotong poin otomatis**. Kepala Divisi memeriksa bukti lalu memilih:
  - **`Tutup Peringatan (Wajar)`** → `0` pengurangan.
  - Tetapkan **`-20`** (bukti tidak valid / pecah tugas berulang) atau **`-25`** (menyembunyikan risiko sedang).
  - Ajukan **`-50 ke Direktur`** (menyembunyikan risiko berat yang berdampak besar) — pengurangan **baru memotong poin setelah disetujui Direktur** pada tab **`Menunggu Keputusan Direktur`**.
- **Tab `Klarifikasi & Banding Poin`:** meninjau pengajuan klarifikasi karyawan (dalam batas 2 hari kerja sejak pencatatan). Anda dapat menyetujui penyesuaian selisih poin atau menolak disertai penjelasan tertulis; karyawan dapat meneruskan eskalasi ke `N+2` / Kepala Divisi / HR & GA.

### 3.3 `Review Koreksi`, `0 Komitmen`, & `Catatan Coaching`
- **`Review Koreksi`:** menyetujui atau menolak permintaan koreksi material laporan pagi/sore karyawan (termasuk revisi bobot sebelum tutup buku).
- **Tinjauan `0 Komitmen` (pada `Pulse Dashboard`):** setujui bila alasannya sah, atau tolak & buka ulang formulir pagi bila karyawan sebenarnya memiliki pekerjaan hari itu.
- **`Catatan Coaching`:** catat hasil bimbingan (`Coaching`), apresiasi (`Recognition`), atau tindakan perbaikan (`Corrective`) dengan pilihan visibilitas rahasia atasan atau dibagikan ke karyawan (termasuk karyawan di divisi delegasi `Reviewer Sementara` Anda).

---

## Bab 4 — Memantau Kinerja Tim (`Rekap Poin Tim`, `Pulse Dashboard`, & `Laporan Eksekutif`)

### 4.1 Membaca `Rekap Poin & Beban Kerja Tim`
- Tabel diurutkan **alfabetis per divisi — bukan peringkat adu skor (`#1, #2, #3`)**.
- Perhatikan dua sudut pandang penting di samping skor bulanan:
  - **`Komposisi Bobot (Low / Medium / High / Very High)`:** melihat apakah seorang staf terlalu sering dibebani tugas `High/Very High` atau hanya mengerjakan tugas `Low`.
  - **Konfirmasi kendala pada `Pulse Dashboard` & `Antrean Blocker`:** membantu pimpinan membedakan anggota yang kurang produktif dengan anggota yang kerjanya tertahan kendala lintas tim.
- **Menggunakan `+ Penyesuaian Poin Manual` (`±30` Head/Atasan · `±20` PM Proyek · `> ±30` Direktur):**
  - Wajib memilih **objek pekerjaan/tiket terkait**, memilih kategori alasan, dan menulis alasan minimal 15 karakter.
  - Dibatasi kuota bulanan agar tetap objektif dan tercatat permanen di `Catatan Riwayat Poin`.
- **`Tutup Buku Akhir Bulan`:** pada **Hari Kerja ke-3 bulan berikutnya**, seluruh rapor bulan sebelumnya dikunci permanen sebagai laporan resmi (juga dapat diekspor ke CSV).

<!-- SLOT-GAMBAR: gambar/09-rekap-poin-tim-dan-penyesuaian-manual.png | Layar Rekap Poin Tim alfabetis dengan kolom Komposisi Bobot (Low / Medium / High / Very High) dan tombol Sesuaikan Poin terikat objek -->

### 4.2 `Pulse Dashboard` & `Laporan Eksekutif` (4 Tab + CSV)
- **`Pulse Dashboard`:** memantau tingkat pengisian harian, daftar belum lapor (otomatis mengecualikan cuti, dispensasi, & akhir pekan/libur), tugas berlanjut berulang tanpa Blocker, serta `Radar Risiko Proyek`. Bagi Kepala Divisi yang merangkap `Reviewer Sementara` (seperti `Adi Setiawan`), tersedia pilihan divisi binaan (`Engineering` / `Delivery` / `Semua Divisi Binaan`).
- **`Laporan Eksekutif`:** menyediakan 4 tab analitik (`Kepatuhan Harian`, `Kolaborasi Lintas Tim`, `Analisis Kategori Blocker`, dan `Beban Kerja Tim`) lengkap dengan filter periode, status karyawan (termasuk **`Masa Percobaan`**), dan tombol unduh CSV.

---

## Bab 5 — Mengelola `Contoh Bobot Tugas` & `Pengaturan Layanan AI` (3 Mode)

### 5.1 Menjaga Kualitas `Contoh Bobot Tugas` (`/point-examples`)
- Setiap Kepala Divisi wajib memastikan divisinya memiliki minimal **3 sampai 5 contoh nyata per bobot (`Low`, `Medium`, `High`, `Very High`)** yang sesuai pekerjaan harian asli **CV CIPTA DUTA TEKNOLOGI**.
- Tulis batas pembeda yang tegas antar bobot bersebelahan dan isi kolom **Cakupan Jabatan** jika satu divisi memiliki beberapa peran berbeda (misalnya di Engineering: *Frontend*, *Backend*, *Mobile*; di Ops & Infra: *Network*, *IT Specialist*, *IT Support*).

<!-- SLOT-GAMBAR: gambar/10-contoh-bobot-tugas-dan-pengaturan-ai.png | Halaman Contoh Bobot Tugas dengan pemilih divisi delegasi dan Kartu 3 Pengaturan Layanan AI (8/8 Divisi Siap) -->

### 5.2 Empat Syarat Wajib Sebelum Menyalakan AI di Produksi
Sesuai `Checklist-Kesiapan-Produksi-dan-Sosialisasi-Modul-AI.md`, WorkPulse dimulai dengan aman di **Mode 1 (Pemeriksaan Penuh Atasan Tanpa AI)**. Bila perusahaan ingin mengaktifkan bantuan AI, pastikan 4 syarat berikut terpenuhi berurutan:
1. **Kunci Enkripsi Server Permanen (`AI_CONFIG_ENCRYPTION_KEY`):** terpasang permanen di server backend (64 karakter hex) dan salinannya disimpan aman di brankas tim IT/Manajemen.
2. **Akun Kunci API Resmi Milik Perusahaan (Disarankan Berbayar Ringan):** didaftarkan memakai email perusahaan dengan batas pemakaian bulanan + `Batas Panggilan Harian Perusahaan` di `/admin/ai-settings` (bukan akun gratis pribadi yang rentan antrean sibuk `HTTP 503` atau terputus).
3. **Kesiapan Contoh Acuan Seluruh Divisi (`8 / 8 Siap`) & Uji Akurasi Jujur `≥ 80%`:** seluruh 7 divisi resmi + `Management` memiliki minimal 3 contoh/bobot dan lulus **`Uji Akurasi Jujur`** di Kartu 2 `/admin/ai-settings` (`≥ 80%` cocok, `2/2` kalimat kabur diturunkan `< 75%`, `0` gagal sambungan).
4. **Aktivasi Bertahap (`Mode 1` → `Uji Bayangan / Shadow Mode` → `Mode 2`):**
   - Jalankan **`Mode 1 + Uji Bayangan AI`** selama 2–4 minggu sambil memantau **`Akurasi Nyata AI vs Atasan`** di **Kartu 3 (`/admin/ai-settings`)**.
   - Pindahkan ke **`Mode 2 — Rekomendasi Layanan AI`** hanya setelah akurasi nyata stabil **`≥ 85%`**.

### 5.3 Mengganti Penyedia AI Tanpa Ubah Kode & Pemulihan Gangguan
Di halaman **`Pengaturan Layanan AI`** (`/admin/ai-settings`), Direktur atau Admin Sistem dapat mengganti penyedia (Google Gemini, DeepSeek, OpenAI, Anthropic, OpenRouter, Groq, maupun server AI lokal) kapan saja tanpa mengubah kode. Perubahan mode tidak pernah mengubah poin hari-hari sebelumnya. Jika ingin menghapus Kunci API, kembalikan dulu mode di `Pengaturan Kebijakan` ke **Mode 1**.

---

## Bab 6 — Administrasi Satu Pintu HR & GA & Pengelolaan Akun

### 6.1 `Kelola Pengguna & Undangan` (`/admin/users` & `/admin/invitations`)
1. **Menambah / mengundang akun baru:** isi nama lengkap, alamat email login (`@dutamedia.com` atau Gmail aktif bila belum memiliki email kantor), **`Email Pribadi`** *(tujuan pengiriman email undangan aktivasi 72 jam)*, lalu pilih **Posisi dari Struktur Organisasi** *(opsional — otomatis mengisi jabatan, divisi, peran, target poin, dan atasan langsung)* atau isi manual jabatan, peran, divisi (mengikuti daftar divisi aktif yang dikelola secara dinamis), atasan langsung, serta status karyawan:
   - **`Karyawan Tetap` (`PERMANENT`)**
   - **`Karyawan Kontrak` (`CONTRACT`)** *(tanggal selesai opsional)*
   - **`Masa Percobaan` (`PROBATION`)** *(tanggal selesai opsional; tetap boleh menjadi PIC Blocker dan atasan jika ditunjuk)*
   - **`Magang` (`INTERN`)** *(wajib tanggal selesai magang; target poin otomatis kelompok Magang/Junior 350; dilarang diberi peran atasan)*
2. **Kirim Ulang Undangan, Reset Kata Sandi, & Menonaktifkan Karyawan *Resign*:** tersedia tombol kirim ulang undangan (dapat mengoreksi `Email Pribadi` bila salah ketik) serta tombol **`Reset Kata Sandi`** (mengirim tautan 72 jam ke email & Telegram). Bila ada karyawan yang resmi *resign* (seperti masa transisi `Oivi Deasepta` di Finance), HR & GA cukup **menonaktifkan akun** di `Kelola Pengguna` tanpa menghapus data lamanya — riwayat laporan & poin terdahulu tetap utuh untuk arsip audit, dan pastikan sebelumnya seluruh `Penanggung Jawab Kategori Blocker` terkait sudah dipegang staf pengganti (misalnya kategori `FINANCE` langsung ditetapkan ke `Lisa Yusti Innah`).
3. **Pendampingan Akun Tanpa HP (`Sugito` — Security):** akun login tetap memakai **`sugito@dutamedia.com`** dengan **`Email Pribadi` diisi alamat email HR & GA (`gita@dutamedia.com`)** agar undangan aktivasi 72 jam maupun tautan reset kata sandi terkirim aman tanpa gagal kirim. Tunjuk **1–2 pendamping tetap di unit HR & GA** untuk mengaktifkan dan membantu mengisi laporan harian menggunakan jendela penyamaran (*Incognito*) atau profil browser terpisah. Jika setelah **Masa Uji Coba Bulan ke-1** pola pendampingan ini dinilai kurang praktis, HR & GA dapat mengaktifkan **`Dispensasi Permanen`** di menu `Manajemen Dispensasi` sehingga akun tetap tercatat aktif tanpa kewajiban lapor harian.
4. **Memantau status Telegram:** kolom status Telegram menunjukkan karyawan mana saja yang sudah atau belum menautkan bot Telegram kantor.

### 6.2 `Struktur Organisasi` (4 Tab), `Reviewer Sementara`, & `16 Penanggung Jawab Kategori`
- **`Struktur Organisasi` (`/admin/organization`):** dikelola melalui **4 tab terpadu** sehingga Admin, Direktur, dan HR & GA dapat menyusun struktur perusahaan lebih dulu bahkan sebelum karyawan didaftarkan:
  1. **`Bagan & Posisi` *(tab utama)*:** menyusun pohon jabatan berjenjang lintas divisi (`+ Posisi Utama`, `+ Bawahan`, `Edit`, `Nonaktifkan`/`Hapus`). Posisi kosong menampilkan label **`Belum Terisi`** (atau penanda `Reviewer Sementara` jika sedang didelegasikan) beserta tombol **`Isi Posisi`** yang membuka dua pilihan cepat: **Undang Karyawan Baru ke Posisi Ini** (langsung mengarahkan ke formulir undangan dengan kolom jabatan, divisi, peran, dan atasan terisi otomatis) atau **Tugaskan Karyawan yang Sudah Ada**.
  2. **`Penugasan Karyawan`:** melihat dan memperbarui penugasan aktif maupun riwayat mutasi divisi/jabatan karyawan (target poin bulanan otomatis dihitung berjenjang sesuai hari aktif sebelum & sesudah mutasi). Saat mengisi posisi atasan yang memiliki posisi bawahan di bawahnya, tersedia pilihan **`Pindahkan bawahan langsung`** agar garis pelaporan tim langsung tersambung rapi.
  3. **`Daftar Divisi`:** menambah divisi baru (misalnya `Marketing`), mengubah nama/deskripsi/urutan divisi (langsung terbarui di seluruh dropdown & daftar contoh bobot tanpa perlu muat ulang halaman), serta menonaktifkan atau menghapus divisi dengan aturan pengaman 3 tingkat (divisi yang masih memiliki penugasan/posisi aktif tidak dapat dinonaktifkan; divisi dengan riwayat lama hanya dapat dinonaktifkan; divisi `Management` selalu dilindungi).
  4. **`Kewenangan Proyek`:** menambah, mengubah, dan menutup pemetaan Project Manager, Pengarah Eskalasi, dan divisi yang terlibat pada setiap proyek.
- **`Reviewer Sementara` (`/admin/temp-reviewers`):** mendelegasikan pengawasan suatu divisi kepada pejabat lain untuk periode tertentu (misalnya `Adi Setiawan` mendampingi `Delivery`).
- **`Kategori & Dampak Blocker` (`/admin/blocker-taxonomy`):** mengelola 16 kategori, 9 dampak, serta menunjuk atau mengganti **`Penanggung Jawab Kategori`** (hanya staf non-magang).

### 6.3 Prosedur Satu Pintu HR & GA: `Pencatatan Cuti Resmi` & `Manajemen Dispensasi` (`Libur Pengganti Jadwal Shift`)
- **`Pencatatan Cuti Resmi` (`/admin/leaves`):** seluruh cuti tahunan, cuti sakit berdokumen, dan cuti khusus karyawan dicatat satu pintu oleh **HR & GA** (atau Direktur/Admin) setelah disetujui secara administratif. Karyawan otomatis melihat riwayat cutinya secara *hanya baca* di halaman **`Riwayat Saya`** (`/daily/history`), dibebaskan dari kewajiban lapor harian, dan target bulanannya disesuaikan otomatis.
- **`Manajemen Dispensasi` (`/exemptions`) — Prosedur Jadwal *Shift* Tim `Operations & Infrastructure`:**
  1. Setiap **Jumat sore**, Kepala Divisi `Operations & Infrastructure` (`Moch. Nasrulloh`) mengirimkan daftar jadwal hari libur pengganti minggu depan (bagi staf *shift* yang masuk di hari Sabtu/Minggu) kepada **HR & GA (`Sagita Wulandari`)**.
  2. HR & GA mencatat tanggal libur pengganti tersebut di **`Manajemen Dispensasi`** dengan memilih kategori **`Libur Pengganti Jadwal Shift`**.
  3. Bila terjadi pergantian jadwal mendadak dan dispensasi baru dicatat pada hari yang sama atau keesokan harinya, sistem **tetap aman**: penyimpanan dispensasi otomatis menghapus catatan `Tidak Lapor` pada tanggal tersebut dan membatalkan pengurangan poin terkait.
  4. **Evaluasi Akhir Masa Uji Coba Bulan ke-1:** bersama Kepala Divisi Ops & Infra dan Direktur, evaluasi efektivitas alur satu pintu ini (apakah dipertahankan satu pintu HRGA atau dibuka izin pencatatan terbatas bagi Head Ops) serta evaluasi pencatatan hari Sabtu bagi Security (`Sugito`) dan OB (`Erik Fajar`).
- **`Tanggal Merah Kantor` & `Antrean Kepatuhan`:** pastikan daftar tanggal merah nasional tahun berjalan lengkap di menu `Kebijakan` agar penjadwal `00:15 WIB` melewati hari libur nasional, dan gunakan **`Antrean Kepatuhan`** untuk menindaklanjuti pola ketidakpatuhan atau pembatalan `Tidak Lapor` yang sah.

<!-- SLOT-GAMBAR: gambar/11-hrga-cuti-resmi-dan-dispensasi-shift.png | Layar Manajemen Dispensasi menampilkan kategori Libur Pengganti Jadwal Shift dan layar Pencatatan Cuti Resmi HRGA -->

---

## Bab 7 — `Pengaturan Kebijakan` (8 Kategori) & `Saluran Notifikasi` (Email + Telegram)

### 7.1 `Pengaturan Kebijakan` (`/admin/policies`)
Menu ini mengelola 8 kategori kebijakan tanpa perlu mengubah kode program:
1. `Jadwal Laporan Harian`: batas tepat waktu & jam kunci pagi (`09:00 / 09:30 WIB`) dan sore (`18:00 / 21:00 WIB`).
2. `Kebijakan Kerja Hari Libur`: daftar tanggal merah kantor dan divisi yang dikecualikan bila perlu.
3. `Batas Waktu Penanganan Blocker`: jam operasional resmi kantor (`08:00 – 17:00 WIB`) dan durasi target per tingkat keparahan.
4. `Ambang Kepatuhan`: aturan pola `Tidak Lapor`.
5. `Kuota Komitmen Harian`: batas minimal–maksimal komitmen harian untuk 8 divisi resmi.
6. `Jendela Koreksi`: batas waktu koreksi pagi (`24 jam`) dan sore (`48 jam`).
7. `Pengingat Notifikasi`: berapa menit sebelum jam batas pengingat pagi/sore dikirim otomatis.
8. `Sistem Poin`: **`pointsEffectiveStartDate`** *(tanggal mulai berlakunya perhitungan poin resmi)*, angka poin dasar & bonus, target bulanan (`350 / 500`), serta pilihan **3 Mode Validasi Bobot**.

> **Batas Aman Perubahan Kebijakan:** setiap perubahan angka di `Pengaturan Kebijakan` hanya berlaku mulai tanggal efektif baru ke depan dan **tidak pernah mengubah ulang poin hari-hari yang sudah tercatat**.

### 7.2 `Saluran Notifikasi` (`/admin/notifications`)
- **Admin Sistem & Direktur:** mengelola sambungan **Email** (SMTP kantor, Gmail, Microsoft 365, Brevo API, atau Resend API) dan **Telegram Bot** (token dari `@BotFather` + pendaftaran *Webhook* otomatis 1 klik).
- **HR & GA:** memiliki akses pemantauan status saluran, melakukan **Uji Kirim Pesan Nyata**, mengatur **Matriks 12 Pemicu** (termasuk pemicu #11 **`Pencatatan & Perubahan Cuti Resmi`**), serta membaca **Riwayat Pengiriman** (alamat penerima otomatis disamarkan demi privasi).

<!-- SLOT-GAMBAR: gambar/12-saluran-notifikasi-email-telegram-12-pemicu.png | Halaman Pengaturan Saluran Notifikasi dengan status Email Aktif, Telegram Webhook Aktif, dan Matriks 12 Pemicu -->

---

## Bab 8 — Latar Belakang & Alasan di Balik 12 Aturan Utama WorkPulse

Bagian ini disusun khusus bagi Direktur, Kepala Divisi, PM, dan HR & GA agar setiap keputusan kebijakan di masa depan selalu memahami alasan bisnis, keadilan, dan pengendalian risiko di balik desain WorkPulse.

### 1. Mengapa Penilaian Berbasis Bobot Kesulitan Berbukti, Bukan Jumlah Tugas atau Jam Kerja?
Menghitung jumlah tugas mendorong kebiasaan memecah 1 pekerjaan kecil menjadi banyak tugas ringan agar angkanya terlihat tinggi, sedangkan menghitung lama jam kerja berisiko menghargai orang yang lambat bekerja dibanding orang yang tuntas cepat. Dengan menilai **tingkat kesulitan (`Low/Medium/High/Very High`) disertai bukti nyata *Before–After***, staf yang menyelesaikan 1 pekerjaan besar berdampak tinggi dihargai setara dan adil.

### 2. Mengapa Tidak Ada Peringkat Adu Skor (`#1, #2, #3`) dan Hanya Tabel Rekap Alfabetis?
Setiap divisi dan jabatan memiliki sifat pekerjaan berbeda (misalnya tim operasional harian vs tim riset/proyek panjang). Memajang peringkat adu skor memicu persaingan tidak sehat, keengganan membantu rekan divisi lain, dan kecenderungan menggelembungkan bobot tugas. Tabel alfabetis lengkap dengan kolom **Komposisi Bobot (`Low/Medium/High/Very High`)** (dipadukan dengan pantauan kendala di `Pulse Dashboard` dan `Antrean Blocker`) lebih akurat dipakai pimpinan untuk pembinaan dan pemerataan beban kerja.

### 3. Mengapa Karyawan Magang Dilarang Menjadi PIC Blocker / Peran Atasan, Namun Tetap Boleh Membantu?
Karyawan magang masih dalam tahap belajar dengan masa tugas terbatas sehingga tidak adil bila dibebani tanggung jawab batas waktu SLA perusahaan beserta risiko pengurangan poin keterlambatan, atau diberi wewenang menilai poin karyawan tetap. Sebaliknya, melarang magang berpartisipasi sama sekali juga keliru; karena itu dibuka **2 jalur resmi** (`Undang Rekan Bantu` → `Beri Bantuan` dan penautan `Blocker yang Dikerjakan` pada tugas harian) agar kontribusi mereka tetap dihargai poin di bawah pengawasan PIC tetap.

### 4. Mengapa Penerima Notifikasi Edit/Hapus Blocker Dibatasi (Tidak Dikirim Massal ke Semua Rekan Diundang)?
Jika setiap perubahan kecil atau penghapusan draf tiket langsung mengirim notifikasi Email dan Telegram ke seluruh rekan yang diundang, kotak notifikasi karyawan akan cepat penuh oleh pesan kurang penting (*notification fatigue*) sehingga peringatan kritis yang sebenarnya justru terlewat. Notifikasi edit/hapus difokuskan hanya ke PIC tiket yang berkepentingan langsung.

### 5. Mengapa `Laporan Lembur` Dipisah dari `Evaluasi Sore` (`EOD Outcome`) & Diberi Jendela Hari Kerja Berikutnya?
Di dunia nyata, karyawan sering mengirim `EOD Outcome` tepat waktu pukul `17:30 WIB`, lalu baru mendapat instruksi lembur mendadak pukul `19:30 WIB` atau menyelesaikan perbaikan server hingga pukul `23:00 WIB` saat formulir EOD sudah terkunci (`21:00 WIB`). Memisahkan **`Laporan Lembur`** dan membuka jendela hingga hari kerja berikutnya menjaga keakuratan fakta waktu kerja tanpa memaksa karyawan menunda pengiriman `EOD Outcome` sore hari.

### 6. Mengapa Sabtu–Minggu Tidak Memakai Tambahan `+5` `Laporan Lembur` dan Bagaimana Aturan Lewat `21:00 WIB`?
Hari Sabtu dan Minggu tidak menambah angka target poin bulanan karyawan. Jika Sabtu–Minggu juga diberi tambahan `+5` lembur, muncul celah tidak sehat di mana tugas hari Jumat sengaja ditunda ke hari Sabtu demi mengejar bonus `+5`. Dengan mencatat Sabtu–Minggu secara normal lewat Tab 1–3 s.d. `21:00 WIB`, karyawan tetap mendapat **poin penuh** atas seluruh hasilnya sebagai nilai tambah terhadap target bulanan yang tetap. Bila terpaksa bekerja melewati `21:00 WIB` di akhir pekan, pencatatan dilakukan pada hari kerja berikutnya (Senin) beserta jam pengerjaan nyata dan bukti *Before–After* agar tidak ada kerja nyata yang hilang.

### 7. Mengapa Fitur `Sesuaikan Poin` (`±30` / `±20`) Wajib Terikat Objek Pekerjaan, Wajib Alasan, & Berkuota Bulanan?
Tanpa pengikat objek dan kuota, fitur penyesuaian manual rentan dipakai secara subjektif (menambah poin tanpa bukti pekerjaan atau mengurangi poin karena faktor pribadi). Mengikat setiap penyesuaian ke tiket/tugas nyata, mewajibkan alasan tertulis minimal 15 karakter di buku besar permanen, dan membatasi kuota bulanan memastikan fleksibilitas manajerial tetap dapat diaudit oleh Direktur dan HR & GA.

### 8. Mengapa Anti-Poin Ganda Blocker Mengambil Nilai Tertinggi (Bukan Menjumlahkan Keduanya)?
Jika seorang PIC mengerjakan 1 tiket Blocker yang sama lalu menautkannya pula ke `Morning Commitment`, pada dasarnya itu adalah **1 hasil kerja yang sama**. Menjumlahkan poin tugas harian + poin PIC Blocker akan menggandakan nilai 1 pekerjaan secara tidak adil. Mengambil **nilai tertinggi di antara keduanya** memastikan PIC tetap terdorong mencatat aktivitasnya di rencana pagi tanpa pernah mendapat poin ganda.

### 9. Mengapa `Riwayat Catatan Poin` Menampilkan 2 Tanggal Saat Tanggal Kerja Berbeda dengan Waktu Pencatatan?
Persetujuan atasan atau rekap dini hari `00:15 WIB` sering terjadi 1–2 hari setelah tanggal kerja yang dinilai. Jika hanya menampilkan 1 tanggal, karyawan bisa kebingungan apakah batas **Klarifikasi 2 Hari Kerja** sudah hangus atau belum. Menampilkan **tanggal kerja yang dinilai** (untuk pembukuan bulan yang tepat) sekaligus **waktu pencatatan resmi** (untuk patokan batas 2 hari kerja klarifikasi) menghilangkan sengketa waktu.

### 10. Mengapa Penghitungan Inti Sistem Poin 100% Memakai Aturan Pasti Sementara AI Bersifat Opsional 3 Mode?
Kepercayaan karyawan terhadap sistem evaluasi bergantung pada kepastian dan transparansi angka. Layanan AI pihak luar bersifat probabilistik, membutuhkan biaya API, dan bisa mengalami gangguan jaringan. Memastikan seluruh inti WorkPulse berjalan 100% stabil di **Mode 1 (tanpa AI)** — sambil menyediakan **Shadow Mode** untuk menguji akurasi nyata terlebih dahulu sebelum **Mode 2** — membuat perusahaan terbebas dari ketergantungan pada vendor AI mana pun.

### 11. Mengapa Pembinaan Pelanggaran Membedakan Lupa 1x (`0`), Tugas Macet (`-5/hari`), & Menyembunyikan Risiko (`-25` / `-50`)?
Kesalahan manusiawi ringan tidak boleh dihukum sama beratnya dengan pelanggaran kejujuran:
- **Lupa lapor 1x (`0` poin):** cukup sebagai pengingat karena siapa pun bisa lupa sesekali saat sibuk mendadak.
- **Tugas berlanjut tanpa Blocker (`-5/hari`):** mendorong karyawan agar segera melapor bila ada hambatan, bukan mendiamkan tugas berhari-hari.
- **Menyembunyikan risiko (`-25` Head / `-50` persetujuan Direktur):** menyembunyikan kendala kritis hingga meledak menjelang tenggat dapat merugikan klien dan perusahaan; namun karena sifatnya sensitif, sistem hanya memberi tanda peringatan dan **mewajibkan verifikasi Kepala Divisi serta persetujuan Direktur untuk `-50`**.

### 12. Mengapa Jam Tepat Waktu Pagi Dibuat Fleksibel (`09:00 / 09:30 WIB`) Meski Jam Kantor `08:00 WIB`?
Walaupun jam kerja resmi perusahaan dimulai `08:00 WIB`, karyawan kerap mengawali pagi dengan koordinasi singkat, membuka perangkat, atau membaca pembaruan proyek sebelum menuliskan target harian yang matang. Memberikan ruang tepat waktu hingga `09:00 WIB` (kunci `09:30 WIB`) dan `Evaluasi Sore` hingga `18:00 WIB` (kunci `21:00 WIB`) selaras dengan budaya kerja *software house* modern agar pengisian laporan terasa mendukung produktivitas, bukan sekadar formalitas absen. Seluruh jam ini tetap dapat disesuaikan kapan saja oleh HR & GA / Direktur di menu `Pengaturan Kebijakan`.

---

## Bab 9 — Panduan Operasi Produksi Ringkas, *Backup* Rutin, & Pemulihan Gangguan (Admin Sistem)

Ringkasan operasional berikut mengacu pada dokumen teknis lengkap `Dokumen-Rencana-Final-Launch/Panduan-Operasi-Server-Produksi-dan-Backup-WorkPulse.md`:

1. **Pemantauan Kesehatan 24 Jam:** periksa endpoint `GET /api/health/ready` (serta `GET /api/health/live`) secara berkala untuk memastikan status `"status": "ok"`, `"database": "up"`, `"storage": "up"`, dan penjadwal Cron aktif berjalan normal.
2. **Keamanan Variabel Lingkungan Produksi:**
   - Pastikan `COMPANY_DISPLAY_NAME="CV Cipta Duta Teknologi (Dutamedia)"`, `ALLOW_VERCEL_PREVIEW_CORS` tidak bernilai `"true"` *(bawaan produksi terkunci `false`)*, `STORAGE_DRIVER="SUPABASE"` *(atau `S3`/`LOCAL_DISK` saat pindah ke server internal kantor)*, serta `AI_CONFIG_ENCRYPTION_KEY` (64 karakter hex) tersimpan aman di server backend.
   - Setelah *Go-Live* resmi, aktifkan **`PRODUCTION_LOCKED="true"`** di variabel lingkungan server backend agar skrip reset produksi tidak pernah bisa dijalankan secara tidak sengaja.
3. **Jadwal *Backup* & Uji Pemulihan:**
   - Lakukan *backup* harian database PostgreSQL (terenkripsi) + simpan salinan luar server, serta *backup* berkala bucket penyimpanan berkas `workpulse-evidence`.
   - Lakukan simulasi uji pemulihan (*restore test*) minimal 1 kali setiap kuartal pada lingkungan uji terpisah.
4. **Penanganan Gangguan Layanan Pihak Luar:**
   - **Layanan AI gangguan:** sistem otomatis beralih sementara ke Mode 1 selama 10 menit dan mengirim notifikasi ke Admin & Direktur; cek kuota/saldo penyedia AI di `/admin/ai-settings`.
   - **Email / Telegram gangguan:** periksa tab **`Riwayat Pengiriman`** di `/admin/notifications`, jalankan **`Uji Kirim Pesan Nyata`**, atau klik **`Daftarkan Ulang Webhook`** bila Telegram *webhook* sempat terputus.
   - **Migrasi ke Server Internal Kantor:** seluruh aplikasi siap dipindah ke server Linux/Docker kantor dengan mengganti `DATABASE_URL`, `STORAGE_DRIVER=S3` *(MinIO)* atau `LOCAL_DISK`, `APP_PUBLIC_URL`, dan `BACKEND_PUBLIC_URL` tanpa mengubah 1 baris pun kode aplikasi.
