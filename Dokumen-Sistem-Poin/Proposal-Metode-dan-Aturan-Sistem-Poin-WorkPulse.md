# Proposal Metode & Aturan Sistem Poin Performa — Dutamedia WorkPulse

**Disusun untuk:** Evaluasi & Pengesahan Pimpinan / Stakeholder PT Dutamedia Mandiri Pratama  
**Status Dokumen:** **Versi 2.0 (Final Hasil Rapat Presentasi #3 & Penyelarasan Fase 1)**  
**Tanggal:** 16 Desember 2026  

---

## Ringkasan 1 Menit

Sistem poin WorkPulse dirancang untuk menjawab **2 hal utama** sesuai arahan manajemen:
1. **Mengukur hasil kerja nyata setiap hari** yang disertai bukti sebelum–sesudah (*Before–After*), dinilai berdasarkan tingkat kesulitan (`Low`, `Medium`, `High`, `Very High`) dan prioritas tugas — bukan dari sekadar banyaknya tugas kecil atau lamanya jam duduk di kantor.
2. **Menghargai kecepatan merespons & menyelesaikan kendala (`Blocker`)** sebelum masalah membesar, dengan perhitungan waktu kerja yang adil (`Mode Jam Kerja 09:00–17:00 WIB + Hari Libur Kantor` vs `Darurat 24/7`).

**Pembaruan Utama pada Versi 2.0 (Sesuai Keputusan Rapat Presentasi #3):**
- **Istilah bobot pekerjaan resmi:** menggunakan 4 tingkat yang seragam di seluruh layar dan laporan, yaitu **`Low`**, **`Medium`**, **`High`**, dan **`Very High`**.
- **Tabel ±10 contoh pekerjaan per bobot untuk setiap divisi/peran:** disiapkan di menu **Kebijakan** agar tampil langsung di samping formulir pengisian karyawan sekaligus menjadi bahan acuan rekomendasi AI.
- **Sistem 2 Mode Validasi Bobot yang saling melengkapi:** **Mode 1 *(Cadangan Resmi Siap Peluncuran)*** memakai pemeriksaan & persetujuan atasan (dilengkapi tombol setujui sekaligus 1 klik) dan wewenang revisi bobot naik/turun; **Mode 2 *(Rekomendasi Layanan AI — Gemini Flash / DeepSeek)*** menyahkan otomatis bobot yang cocok dengan saran AI dan hanya mengirimkan tugas yang berbeda dari saran AI (atau melanggar aturan pengaman) ke atasan.
- **Aturan 4 kondisi hari kerja & libur nasional:** tanggal merah nasional otomatis menyesuaikan target poin bulanan; Sabtu & Minggu bersifat opsional (`+0` tambahan libur); karyawan **Kelompok Diwajarkan Masuk Tanggal Merah** mendapat poin dasar penuh tanpa tambahan libur; karyawan **Biasa** yang tetap bekerja di Tanggal Merah mendapat tambahan poin tanggal merah (`+5`, dapat diubah di Kebijakan) setelah disetujui atasan.
- **Tambahan lembur & kerja tanggal merah wajib persetujuan atasan:** karyawan boleh langsung bekerja lembur atau bekerja di tanggal merah tanpa izin awal, tetapi tambahan poinnya (`+5`) baru masuk ke saldo setelah diperiksa dan disetujui atasan.
- **Penanganan lengkap 10 kombinasi kejadian lapangan (`K-01` s.d. `K-10`)** serta keselarasan penuh dengan fitur **Batas Komitmen Harian per Divisi** dan **Pemeriksaan `0 Komitmen`** yang sudah selesai diuji pada Fase 1.

> **Catatan untuk Bapak/Ibu Stakeholder:**  
> Seluruh **angka poin, target bulanan, batas komitmen per divisi, jadwal tanggal merah, dan pengurangan** di dokumen ini dapat diubah sendiri oleh Manajemen/HRGA lewat menu **Kebijakan** tanpa perlu ubah kode — dan perubahan aturan baru tidak pernah mengubah hasil poin hari-hari yang sudah lewat. Di **Bagian 9** tersedia **Lembar Persetujuan** dan di **Bagian 10** tersedia **Lampiran Teknis Implementasi** khusus untuk acuan tim pengembang.

---

## 1. Lima Prinsip Utama (Agar Adil & Tidak Bisa Diakali)

Agar sistem poin benar-benar membantu kinerja — bukan malah membuat karyawan bingung, stres, atau mencari celah — seluruh aturan dibangun di atas 5 prinsip ini:

1. **Jujur melapor masalah tidak pernah dihukum.**  
   Karyawan yang melapor risiko **`YELLOW` / `RED`** atau membuka tiket **`Blocker`** sejak dini **tidak pernah dikurangi poinnya**. Yang dikurangi poinnya justru bila kendala disembunyikan sampai akhirnya gagal selesai di hari H.
2. **Dinilai dari kesulitan & dampak hasil, tanpa menghukum orang yang rajin.**  
   Karyawan yang cekatan menyelesaikan tugas **`High`** tetap mendapat poin penuh tugas **`High`**. Untuk tugas **`Low`**, karyawan rajin yang menyelesaikan banyak tugas nyata (apalagi penugasan mendadak dari atasan) **tetap mendapat poin penuh** — sementara pola mencurigakan (seperti memecah 1 pekerjaan kecil menjadi banyak tugas `Low` buatan sendiri) diperiksa oleh atasan, bukan langsung diberi `0 poin`.
3. **Satu tugas punya satu total nilai maksimal (seluruh poin berupa angka bulat).**  
   Pekerjaan yang berjalan beberapa hari tetap mendapat cicilan poin progres yang adil, tetapi total poinnya **tidak pernah melebihi nilai bobot final tugas tersebut** — termasuk bila tugas dimulai dari `Pekerjaan Tambahan` lalu dilanjutkan ke `Komitmen Pagi` esok harinya, atau bila bobotnya direvisi atasan di tengah jalan.
4. **Cuti, dispensasi, libur nasional, akhir pekan, karyawan baru, pindah jabatan, & peran tertentu dihitung secara adil.**  
   Target bulanan otomatis menyesuaikan jumlah hari kerja aktif. Direktur (`CEO`), System Admin, dan karyawan dengan **Dispensasi Permanen** tidak dibebani target poin bulanan.
5. **Aturan pasti sebagai dasar utama, atasan tetap penentu akhir, & tanpa peringkat adu skor (`#1, #2, #3`).**  
   Seluruh perhitungan poin, penyesuaian target, dan pengurangan berjalan menggunakan **aturan pasti yang jelas**. Atasan memiliki wewenang penuh menyetujui atau merevisi bobot pekerjaan secara transparan (baik pada **Mode 1** maupun saat menerima pengajuan berbeda dari saran AI pada **Mode 2**). Laporan tim **tidak menampilkan peringkat adu skor (`#1, #2, #3`)**, melainkan berfokus pada pembinaan dan pemerataan beban kerja.

---

## 2. Target Poin Bulanan, 4 Kondisi Hari Kerja, Tutup Buku, & Cara Membaca Rapor

### A. Usulan Target Poin Bulanan (3 Kelompok Sederhana)

Target dibagi menjadi 3 kelompok agar sebanding dengan tanggung jawab Magang, Staf, dan Pimpinan:

| Kelompok Peran | Usulan Target Bulanan *(Acuan 20 Hari Kerja)* | Fokus Sumber Poin Utama |
|---|---|---|
| **Magang / Junior** | **350 poin / bulan** *(±17,5 poin/hari)* | Disiplin harian + penyelesaian tugas `Low`–`Medium` |
| **Staf / Senior / Spesialis** | **500 poin / bulan** *(±25 poin/hari)* | Hasil kerja harian (`Medium`–`High`) + bantuan rekan + disiplin |
| **Lead / Manager / Head / PM** | **500 poin / bulan** *(±25 poin/hari · ditinjau ulang di akhir Bulan ke-1 Masa Uji Coba)* | Keseimbangan antara tugas pribadi + **kecepatan tangani Blocker tim & bantuan lintas divisi** |

- **Penyesuaian Target Sesuai Jumlah Hari Kerja Aktif *(Otomatis Saat Ada Libur Nasional, Cuti, atau Dispensasi)*:**  
  `Target Bulan Ini = Hari Kerja Aktif Karyawan × (Target Standar ÷ 20)` *(dibulatkan ke angka bulat terdekat — yaitu **`25 poin / hari kerja aktif`** untuk target standar `500`, dan **`17,5 poin / hari kerja aktif`** untuk target standar `350`)*.  
  - `Hari Kerja Aktif Karyawan` = seluruh hari Senin–Jumat pada bulan tersebut dikurangi **Daftar Hari Libur Kantor & Tanggal Merah** yang terdaftar di menu Kebijakan, hari **Cuti Resmi Disetujui**, hari **Dispensasi Resmi**, serta hari sebelum **tanggal aktif bergabung** *(bagi karyawan baru yang masuk di tengah bulan)*.
  - **Dampak Hari Libur Nasional:** setiap ada tanggal merah nasional pada hari Senin–Jumat, jumlah `Hari Kerja Aktif` berkurang sehingga **target poin bulanan otomatis berkurang secara setara untuk seluruh karyawan** *(termasuk Kelompok Diwajarkan Masuk Tanggal Merah)*.
  - **Jika karyawan pindah jabatan di tengah bulan** *(mis. Magang diangkat menjadi Staf di tanggal 11)*: target dihitung otomatis per potongan hari kerjanya *(mis. 8 hari aktif Magang `8 × 17,5 = 140` + 12 hari aktif Staf `12 × 25 = 300` → target bulan itu **`440 poin`**)*.
  - **Jika hari kerja aktif dalam sebulan = `0`** *(mis. cuti melahirkan penuh atau sakit/dispensasi sebulan penuh)*: status bulan tersebut otomatis **`Dikecualikan`** *(tidak pernah muncul `0%` atau dinilai Di Bawah Standar)*.
  - *Contoh hitungan (Target Standar Staf `500 poin` = `25 poin / hari kerja aktif`):*
    - Bulan dengan **20 hari Senin–Jumat** tanpa libur nasional → target **`20 × 25 = 500 poin`**.
    - Bulan dengan **20 hari Senin–Jumat** dan **2 hari libur nasional** (18 hari kerja aktif) → target seluruh staf otomatis berkurang menjadi **`18 × 25 = 450 poin`**.
    - Bulan dengan **22 hari Senin–Jumat** dan **2 hari libur nasional** (20 hari kerja aktif, seperti pada Simulasi 5) → target seluruh staf **`20 × 25 = 500 poin`**.
    - Bulan dengan 20 hari kerja efektif lalu seorang staf mengambil **cuti resmi 4 hari** (16 hari kerja aktif) → target staf tersebut otomatis **`16 × 25 = 400 poin`**.
    - Karyawan baru aktif mulai tengah bulan dengan sisa **10 hari kerja aktif** → target bulan pertamanya otomatis **`10 × 25 = 250 poin`**.
- **Aturan `0 Komitmen` terhadap Target Bulanan & Pemeriksaan Atasan (`K-04`, `DEC-018`):**  
  - Opsi **`0 Komitmen`** tetap dibuka secara universal dengan syarat wajib mengisi alasan yang jelas dan **langsung dikirim ke atasan untuk diperiksa**.
  - Memilih **`0 Komitmen`** (meskipun disetujui atasan) **tidak memotong target bulanan** *(agar tidak bisa dipakai mengurangi target sendiri)*. Jika pada hari tersebut karyawan mengikuti **pelatihan resmi / dinas luar**, HRGA/Admin mencatatnya sebagai **Dispensasi Resmi** sehingga target bulanan otomatis dipotong secara sah.
  - Saat memeriksa `0 Komitmen`, atasan memiliki 3 keputusan: **`Setujui`** (sah sebagai Bebas Komitmen; tab `Pekerjaan Tambahan` tetap terbuka bila muncul tugas mendadak siang hari dan jika ada tugas tambahan maka sore tetap wajib mengirim `Evaluasi Sore`), **`Tolak & Minta Isi Komitmen Sekarang`** (membuka kunci formulir pagi selama 60 menit pada hari yang sama dengan status waktu **`Terlambat` mutlak** sesuai `DEC-018`), atau **`Tolak sebagai Pelanggaran`** (dicatat sebagai pelanggaran `Tidak Lapor` ke Antrean Kepatuhan HRGA, `Tindakan Korektif` di `Catatan Evaluasi & Pembinaan`, dan pengurangan poin sesuai aturan).
- **Pengecualian Peran:** **Direktur (`CEO`)**, **System Admin**, dan karyawan berstatus **Dispensasi Permanen** dikecualikan dari target poin bulanan *(tetap memiliki akses penuh memantau rapor & memberi penyesuaian poin tim)*.

### B. Tabel Resmi 4 Kondisi Hari Kerja (Tanggal Merah, Akhir Pekan, & Kelompok Diwajarkan Masuk)

WorkPulse membedakan 4 kondisi hari secara tegas dan seluruh jam batasnya dapat diatur di menu **Kebijakan → 2. Jadwal Tanggal Merah, Akhir Pekan & Kelompok Diwajarkan Masuk**:

| Kondisi Hari & Kelompok Karyawan | Pengaruh ke Target Poin Bulanan | Jika Tidak Mengisi Laporan Hari Itu | Batas Jam `Komitmen Pagi` *(Dapat Diubah di Kebijakan)* | Poin Dasar Tugas jika Bekerja & Selesai | Poin Tambahan Hari Libur |
|---|---|---|---|---|---|
| **1. Hari Kerja Normal** *(Senin–Jumat bukan Tanggal Merah)* | Dihitung sebagai hari kerja aktif | Terhitung **`Tidak Lapor`** (masuk Antrean Kepatuhan & pengurangan poin sesuai aturan) | Bawaan: Tepat Waktu `09:00` · Kunci `09:30 WIB` | **Dapat penuh** (`Low +5`, `Medium +10`, `High +20`, `Very High +30`) | Tidak berlaku *(adanya Klaim Lembur `+5` jika bekerja di luar jam kerja & disetujui atasan)* |
| **2. Hari Sabtu & Minggu** *(Semua Karyawan — Bukan Tanggal Merah)* | **Tidak** menambah target bulanan | **Aman** (`0` pelanggaran, tidak masuk daftar `Belum Submit`) | Bawaan: Longgar s.d. batas kunci sore `21:00 WIB` | **Dapat penuh** *(sah masuk & mengisi kegiatan harian biasa)* | **`+0`** *(tidak ada tambahan poin hari libur)* |
| **3. Tanggal Merah Resmi — Kelompok Diwajarkan Masuk** *(Divisi, Peran, atau Karyawan tertentu yang didaftarkan di Kebijakan / pengecualian per tanggal libur)* | Tanggal merah **tetap mengurangi target bulanan** setara karyawan lain | **Aman** (`0` pelanggaran otomatis bila hari itu memang sedang tidak bertugas) | Bawaan tersendiri: Tepat Waktu **`12:00`** · Kunci **`12:30 WIB`** | **Dapat penuh** | **`+0`** *(tidak mendapat tambahan poin tanggal merah)* |
| **4. Tanggal Merah Resmi — Karyawan Biasa** *(Tidak termasuk kelompok diwajarkan masuk)* | Tanggal merah **mengurangi target bulanan** | **Aman** (`0` pelanggaran; tampil kartu info hari libur resmi) | Bawaan: Longgar s.d. batas kunci sore `21:00 WIB` *(setelah klik tombol `Tetap Isi Komitmen Kerja di Hari Libur`)* | **Dapat penuh** | **Dapat `+5` / tugas *(dapat diubah di Kebijakan)*** setelah **disetujui atasan** *(tidak dobel dengan lembur)* |

- **Tugas Berlanjut Lintas Akhir Pekan / Tanggal Merah (`K-03B`):** hari Sabtu, Minggu, dan Tanggal Merah yang kosong tidak pernah menambah hitungan keterlambatan `Carry-Over`. Namun jika karyawan bekerja di hari Sabtu/Minggu/Tanggal Merah dan menandai tugasnya `Lanjutkan Besok`, tugas tersebut otomatis tetap ditarik ke draf `Komitmen Pagi` pada hari kerja berikutnya (Senin) agar tidak terlewat.

### C. Aturan Tutup Buku Akhir Bulan (*Tepat Bulan & Tidak Berubah Mundur*)
- Poin selalu dicatat pada **bulan sesuai tanggal kerjanya** *(tanggal Evaluasi Sore atau tanggal `Tandai Selesai & Tutup Tiket`)*, **bukan** tanggal persetujuan. Jadi pekerjaan yang tuntas pada **30–31 Desember** dan baru diputuskan pada **1–2 Januari** tetap masuk ke **Rapor Bulan Desember**.
- Rapor bulanan resmi **dikunci permanen pada Hari Kerja ke-3 bulan berikutnya**. Jika pada Hari Kerja ke-3 masih terdapat pengajuan poin/lembur/tanggal merah bawahan yang belum diputuskan atasan, sistem menahan penguncian sementara dan mengirim peringatan ke Head/Direktur agar segera diputuskan (`K-06`).
- Setelah rapor bulanan dikunci, angka bulan lalu tidak pernah berubah mundur; bila ada banding, koreksi laporan, atau persetujuan Direktur yang baru putus setelah tanggal kunci, selisih poinnya dicatat sebagai penyesuaian di bulan berjalan.
- Khusus tugas beberapa hari yang melewati ganti bulan *(mis. tgl 31 baru `Sebagian`, lalu `Selesai` tgl 2)*: poin `Sebagian` tgl 31 masuk **bulan lama**, sedangkan sisa poin `Selesai` tgl 2 masuk **bulan baru**.

### D. Cara Membaca Rapor Poin Bulanan *(Individu & Rekap Tim untuk Manajemen)*

#### 1. Rapor Per Individu *(Untuk Karyawan & Atasan)*
Di akhir bulan, rapor menampilkan **3 angka terpisah** agar manajemen langsung memahami duduk perkaranya:
- **Poin Kinerja (+):** total poin dari hasil kerja harian, penyelesaian Blocker, bantuan lintas tim, disiplin, lembur, & kerja tanggal merah yang disetujui.
- **Pengurangan (-):** total pengurangan dari tidak mengisi laporan, `0 Komitmen` yang ditolak sebagai pelanggaran, tugas berlanjut tanpa kendala sah, keterlambatan Blocker, atau pelanggaran integritas.
- **Skor Bersih & Persentase Target:** `Skor Bersih = Poin Kinerja (+) - Pengurangan (-)`, lalu dibandingkan dengan Target Aktif bulanan *(jika di awal bulan Skor Bersih sementara bernilai minus, persentase target ditampilkan **`0%`** agar grafik tidak aneh, sementara angka Skor Bersih tetap tampil jujur)*:

| Pencapaian Target | Kategori Status Performa | Makna Praktis bagi Manajemen |
|---|---|---|
| **≥ 110%** | **Sangat Baik *(Melebihi Target)*** | Kontribusi menonjol / kandidat apresiasi |
| **95% – 109%** | **Baik *(Memenuhi Target)*** | Kinerja sehat & sesuai standar perusahaan |
| **75% – 94%** | **Perlu Pembinaan *(Coaching)*** | Perlu diskusi 1-on-1 untuk cek hambatan atau beban kerja |
| **< 75%** | **Di Bawah Standar** | Perlu evaluasi khusus oleh Head & HRGA |

#### 2. Tabel Rekap Tim & Beban Kerja *(Khusus Head Divisi, HRGA, & Direktur — Tanpa Peringkat Adu Skor)*
Selain rapor individu, **Head Divisi** *(khusus anggota divisinya)* serta **Direktur & HRGA** *(lintas seluruh divisi)* memiliki **Tabel Rekap Poin & Beban Kerja Tim** dalam 1 layar yang menampilkan: `Nama`, `Divisi`, `Poin Kinerja (+)`, `Pengurangan (-)`, `Skor Bersih`, `Target Bulan Ini`, `% Pencapaian`, **`Komposisi Bobot Tugas (Low / Medium / High / Very High)`**, dan `Status Performa` — lengkap dengan filter periode (bulanan/kuartalan) serta tombol ekspor CSV/PDF. **Daftar ini diurutkan alfabetis per nama atau per divisi (tidak pernah menampilkan peringkat adu skor `#1, #2, #3`).**

---

## 3. Aturan Penambahan Poin (+) — Dari Mana Poin Didapat?

Poin berasal dari **4 sumber utama** yang semuanya tercatat dengan bukti di WorkPulse:

### Sumber A — Hasil Kerja Harian *(Komitmen Pagi & Pekerjaan Tambahan)*

Penilaian hasil kerja memisahkan **2 hal**: **Ukuran Bobot Pekerjaan** (poin dasar) dan **Tingkat Prioritas** (tambahan jika mendesak & tuntas sesuai target). Jumlah minimal dan maksimal `Komitmen Pagi` harian diatur secara fleksibel per divisi (`1–10`) pada menu **Kebijakan → 5. Kebijakan Hari Bebas Komitmen & Batas Komitmen per Divisi**.

#### 1. Poin Dasar Berdasarkan 4 Ukuran Bobot Pekerjaan (`Low`, `Medium`, `High`, `Very High`)

| Ukuran Bobot | Poin Dasar | Ciri Utama Pekerjaan | Contoh Ilustrasi Lintas Divisi |
|---|---|---|---|
| **`Low`** | **+5** | Rutin, langkah jelas, langsung dikerjakan sendiri tanpa koordinasi rumit | • *IT:* Perbaiki teks/label tombol, ubah pengaturan kecil<br>• *Finance:* Cek & verifikasi 1–3 bukti transaksi sederhana<br>• *HRGA/Admin:* Buat surat keterangan standar, input data cuti<br>• *Sales/Konten:* Follow-up rutin klien, revisi kecil 1 materi |
| **`Medium`** | **+10** | Butuh analisis/pengerjaan bertahap, menghasilkan 1 hasil kerja utuh | • *IT:* Buat 1 halaman formulir + validasi, perbaiki bug modul tertentu<br>• *Finance:* Rekap laporan mingguan, proses tagihan (*invoice*) klien<br>• *HRGA/Admin:* Seleksi & jadwalkan wawancara kandidat, kelola pengadaan<br>• *Sales/Konten:* Susun penawaran harga klien, buat 1 paket desain/materi |
| **`High`** | **+20** | Rumit, menyentuh beberapa bagian/data, berdampak besar pada target proyek/divisi | • *IT:* Integrasi layanan pihak ketiga + pengujian alur penuh<br>• *Finance:* Rekonsiliasi & tutup buku bulanan, penyusunan laporan pajak<br>• *HRGA/Admin:* Penyusunan kontrak/NDA rumit, audit kepatuhan bulanan<br>• *Sales/Konten:* Presentasi & negosiasi proposal tender besar klien |
| **`Very High`** | **+30** | Risiko tinggi, lintas divisi, atau hasil kerja penting bagi perusahaan/klien | • *IT:* Bangun arsitektur modul inti baru, rilis besar produksi / tangani gangguan kritis<br>• *Finance/Legal:* Audit keuangan tahunan, penyelesaian sengketa kontrak besar<br>• *Delivery/Sales:* Penyelamatan proyek klien berisiko tinggi lintas tim |

- **Tabel Sampel ±10 Contoh Pekerjaan per Bobot untuk Setiap Divisi/Peran (`R-08`):**  
  Tabel di atas hanyalah ilustrasi ringkas. Sebelum peluncuran resmi, setiap Kepala Divisi bersama HRGA menyusun **±10 contoh pekerjaan nyata untuk masing-masing ukuran bobot (`Low`, `Medium`, `High`, `Very High`)** di divisinya (atau per peran khusus di divisi tersebut) dan menyimpannya di menu **Kebijakan**. Saat karyawan membuka formulir harian, panel **Contoh Pekerjaan Divisi Anda** tampil langsung di samping formulir sebagai patokan objektif — dan daftar contoh yang sama juga menjadi acuan utama AI pada **Mode 2**.
- **Aturan Adil untuk Banyak Tugas `Low` & `Pekerjaan Tambahan` (*Tanpa Hukuman 0 Poin*):**  
  1. **Tugas tambahan dari atasan atau insiden kritis** (*`Penugasan Baru dari Atasan`* yang wajib memilih nama atasan penugas, serta *`Perbaikan Error / Bug Kritis`*): **selalu mendapat poin penuh**, **tidak diblokir oleh batas 5 Pekerjaan Tambahan buatan sendiri** *(batas maksimal total 10 Pekerjaan Tambahan/hari)*, dan **tidak mengurangi** hak poin untuk `Komitmen Pagi`.
  2. **Tugas buatan sendiri oleh karyawan** *(`Komitmen Pagi` sesuai kuota divisi + maksimal 5 Pekerjaan Tambahan buatan sendiri per hari)*: seluruh tugas `Low` yang nyata tetap berhak `+5 poin penuh`. Jika terdapat **tugas `Low` buatan sendiri ke-6 dan seterusnya dalam 1 hari, ATAU ≥ 3 tugas `Low` untuk topik/proyek yang sama dalam 1 hari**, sistem memberi tanda sorotan khusus ke atasan agar diperiksa apakah memang pekerjaan berbeda yang nyata (tetap `+5` penuh) atau hasil memecah 1 pekerjaan kecil.
  3. **Khusus alasan `Tugas Terlewat Dicatat Pagi` & `Komitmen Pagi Terlewat`:** karyawan tetap menerima poin dasar `Low/Medium/High/Very High` agar hasil kerjanya tercatat jujur, **tetapi tidak berhak Bonus Prioritas Tinggi maupun Tambahan Lembur / Tanggal Merah**.
- **Manfaat Tambahan (*Pengukur Beban Kerja*):** Sebaran ukuran **`Low / Medium / High / Very High`** otomatis memperkaya tab **Beban Kerja Tim** di Laporan Eksekutif untuk membedakan tim yang bebannya padat (`High / Very High` menumpuk) vs yang masih longgar.

#### 2. Bonus Prioritas Tinggi *(Memisahkan Kesulitan dengan Mendesaknya Tugas)*

| Tingkat Prioritas | Tambahan Poin *(cair saat tuntas sesuai target)* | Definisi Tepat Waktu & Pengaman |
|---|---|---|
| **Normal** | `+0` *(memakai poin dasar)* | **Pilihan bawaan untuk tugas harian biasa; tidak dibatasi jumlahnya per hari.** |
| **Prioritas Tinggi / Mendesak** | **+5 poin** *(untuk `Low` / `Medium`)*<br>**+10 poin** *(untuk `High` / `Very High`)* | • **Mengikuti bobot final keputusan atasan (`K-02`):** jika atasan merevisi bobot tugas dari `High` menjadi `Medium`, Bonus Prioritas Tinggi otomatis menyesuaikan menjadi `+5` (dan sebaliknya dari `Medium` ke `High` menjadi `+10`).<br>• **Syarat Tepat Waktu:** status `Selesai` pada **hari yang sama** (`Carry-Over = 0`) untuk `Low / Medium`, atau **maksimal `Carry-Over · Hari ke-1`** *(total 2 hari kerja)* untuk `High / Very High` — atau tetap sah bila tertahan **Blocker aktif yang sah**.<br>• **Dinilai dari hari selesainya tugas, bukan dari jam kirim Evaluasi Sore:** selama tugas selesai sesuai target hari dan Evaluasi Sore dikirim hari itu sebelum formulir terkunci `21:00 WIB`, Bonus Prioritas Tinggi tetap cair.<br>• **Batas pilihan harian:** maksimal **2 komitmen Prioritas Tinggi per hari** untuk pilihan sendiri. Tugas dari **`Penugasan Baru dari Atasan`**, terkait **Blocker kritis**, maupun **`Perbaikan Error / Bug Kritis`** *(otomatis Prioritas Tinggi)* boleh melampaui batas 2 ini.<br>• **Terpisah dari tambahan waktu (Lembur / Tanggal Merah):** dapat dihitung bersama bila tugas mendesak memang dikerjakan saat lembur atau tanggal merah dan disetujui atasan. |

#### 3. Aturan Status `Sebagian` *(Satu Total Nilai Maksimal per Tugas & Semua Angka Bulat)*
Setiap tugas memakai **1 total nilai maksimal** dengan rincian cicilan bilangan bulat *(tetap dihitung sebagai 1 tugas yang sama — tidak mulai dari nol lagi — termasuk bila dimulai dari `Pekerjaan Tambahan` lalu dilanjutkan ke `Komitmen Pagi` di hari berikutnya)*:

| Ukuran Bobot | Total Maksimal | Hari 1 `Sebagian` *(+ bukti progres)* | Hari 2 `Sebagian` *(+ bukti baru)* | Hari 3+ `Sebagian` *(batas cicilan penuh)* | Saat Akhirnya `Selesai` *(+ bukti akhir)* | Total Tetap |
|---|---|---|---|---|---|---|
| **`Low`** | **5** | **+2** *(1x saja)* | `+0` | `+0` | **+3** *(sisa)* | **5 poin** |
| **`Medium`** | **10** | **+3** *(30%)* | **+3** *(30%)* | `+0` | **+4** *(sisa 40%)* | **10 poin** |
| **`High`** | **20** | **+6** *(30%)* | **+6** *(30%)* | `+0` | **+8** *(sisa 40%)* | **20 poin** |
| **`Very High`** | **30** | **+9** *(30%)* | **+9** *(30%)* | `+0` | **+12** *(sisa 40%)* | **30 poin** |

- **Langsung `Selesai` di Hari ke-2:** sistem langsung mencairkan seluruh sisa poinnya agar total tetap penuh *(contoh tugas `High`: Hari 1 `Sebagian (+6)`, lalu Hari 2 langsung `Selesai (+14)` → total tetap **20 poin**)*.
- **Jika bobot tugas `Carry-Over` direvisi atasan di hari berikutnya (`K-03A`):** bobot mengikat 1 rantai tugas utuh. Sistem otomatis menghitung selisih dari cicilan poin yang sudah pernah cair *(misal tugas awalnya `High` sudah cair `Sebagian +6` di Hari 1, lalu di Hari 2 atasan merevisi bobotnya menjadi `Medium = 10` saat tugas `Selesai` → hari ini hanya ditambah sisa `+4` sehingga total rantai tugas tepat `10 poin`, tidak pernah melebihi batas bobot final)*.
- **Bonus Prioritas Tinggi** baru cair ketika tugas benar-benar **`Selesai`** memenuhi syarat tepat waktu *(tidak ikut dicicil di `Sebagian`)*.
- **Tugas yang sudah dicicil `Sebagian` lalu `Dibatalkan` / `Tidak Dilanjutkan`:** jika pembatalan sah (pengalihan atasan/klien), cicilan progres tetap aman; namun setiap kejadiannya otomatis masuk **Tanda Sorotan Atasan** *(≥ 3 kejadian/bulan tanpa instruksi atasan ditandai ke Head & HRGA)*.

---

### Sumber B — Kecepatan Respons & Penyelesaian Blocker *(Fokus Utama #2)*

Seluruh perhitungan ketepatan waktu menggunakan **Mesin Jam Kerja Adil**: tiket **Mode Jam Kerja (`09:00–17:00 WIB`, Senin–Jumat)** otomatis melewati malam, akhir pekan, & Hari Libur Kantor, sedangkan tiket **Darurat 24/7** berjalan terus-menerus. Waktu jeda sah (vendor/klien/prasyarat) tidak mengurangi batas waktu.

| Peran & Kejadian | Usulan Poin *(Angka Bulat)* | Syarat & Aturan Pengaman |
|---|---|---|
| **PIC Menyelesaikan Blocker Sebelum Lewat Batas Waktu** | • `Low`: **+8** · `Medium`: **+12**<br>• `High`: **+20** · `Critical`: **+30** | • **Poin cair saat Pelapor klik `Tandai Selesai & Tutup Tiket`** *(mencegah tiket palsu)*.<br>• **Pengaman Pelapor Lupa:** jika PIC sudah klik `Selesaikan` dan Pelapor tidak klik `Kembalikan Tiket` dalam **2 hari kerja**, poin PIC **otomatis cair**.<br>• Jika Pelapor klik **`Kembalikan Tiket`**, pencairan batal (`0`) dan penanganan dilanjutkan sampai benar-benar tuntas. |
| **Bonus Cepat Tanggap** *(mencegah masalah membesar)* | • `Low / Medium`: **+5 ekstra**<br>• `High / Critical`: **+10 ekstra** | Diberikan jika PIC merespons cepat dan tiket tuntas dalam **≤ 50% batas waktu aktif** *(berdasarkan waktu kerja efektif Mode Jam Kerja atau Darurat 24/7)*. |
| **PIC Menuntaskan Blocker Setelah Lewat Batas Waktu** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | Pengurangan keterlambatan tetap tercatat terpisah di kolom Pengurangan, tetapi PIC tetap terdorong menuntaskan kendala sampai selesai. |
| **PIC Menyelesaikan Sementara via `Lanjut dengan Mitigasi`** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | Poin cair saat Pelapor klik `Tandai Selesai & Tutup Tiket` — **atau otomatis cair jika Pelapor tidak klik `Kembalikan Tiket` dalam 2 hari kerja** *(jika dikembalikan, pencairan batal `0`)*. |
| **Rekan Menuntaskan via `Beri Bantuan` (`Tandai Selesai & Tutup Tiket`)** | • **Sebelum lewat batas waktu:** setara poin dasar PIC (**`Low +8 · Med +12 · High +20 · Crit +30`**) **+ Bonus Lintas Divisi `+5`** *(khusus jika divisi penolong ≠ divisi pelapor)*<br>• **Sudah lewat batas waktu:** **50% poin dasar** *(tanpa Bonus Lintas Divisi)* | • Jika dituntaskan rekan lain, PIC utama tidak mendapat poin penuntasan ganda, namun terbebas dari pengurangan keterlambatan bila tiket tuntas tepat waktu.<br>• **Anti-Kolusi:** pelapor tidak bisa membantu tiketnya sendiri; pasangan pelapor–penolong yang sama ≥ 4x/bulan otomatis ditandai untuk pemeriksaan Head/HRGA. |
| **Rekan Membantu Sebagian (`Terima Bantuan (Membantu Sebagian)`)** | • **+5 poin** *(bila diklik `Terima Bantuan (Membantu Sebagian)` oleh pelapor)*<br>• **`0` poin** *(bila diklik `Kembalikan Tiket`)* | • **Maksimal 1× (`+5 poin`) per penolong per tiket**, dan **maksimal 2 orang penolong berbeda per tiket**.<br>• **Anti-Dobel Tuntas:** jika penolong yang sama akhirnya menuntaskan tiket tersebut, sistem hanya menambahkan selisihnya (`poin tuntas - 5`). |

- **Anti-Poin Dasar Dobel (`Komitmen Pagi / Pekerjaan Tambahan` ↔ `Blocker`) dengan Perlindungan Tambahan Waktu (`K-07`):** Jika PIC menautkan tiket Blocker ke dalam `Komitmen Pagi` atau `Pekerjaan Tambahan`, **poin dasar** dari 1 pekerjaan yang sama tidak dihitung dua kali — sistem otomatis mengambil **nilai poin dasar tertinggi**. Namun apabila pekerjaan tersebut dikerjakan saat **Lembur / Tanggal Merah** dan klaim tambahannya disetujui atasan, **tambahan `+5` Lembur / Tanggal Merah tetap ditambahkan di atasnya**.
- **Ganti PIC / Tiket Dihapus:** poin penuntasan menjadi hak PIC yang menuntaskan tiket; pengurangan keterlambatan hanya melekat pada PIC saat batas waktu terlewati; tiket dihapus pelapor sebelum selesai = `0` poin & `0` pengurangan *(penolong sebagian tetap aman)*.

---

### Sumber C — Disiplin Check-In Harian

| Kejadian | Usulan Poin | Catatan |
|---|---|---|
| **Komitmen Pagi & Evaluasi Sore tepat waktu (`Tepat Waktu`)** lengkap dengan bukti | **+2 poin / hari** *(maks. ±40 poin/bulan)* | • **Usulan batas tepat waktu Evaluasi Sore:** **`18:00 WIB`** *(dapat diubah Manajemen di menu Kebijakan)* agar karyawan yang bekerja penuh sampai `17:00 WIB` punya waktu wajar mengunggah bukti *After*.<br>• **Syarat murni pada Hari Kerja Normal:** wajib mencatat minimal 1 tugas serta mengirim `Komitmen Pagi` dan `Evaluasi Sore` tepat waktu. Lembur hari kerja dilaporkan terpisah di menu **`Laporan Lembur`** sehingga tidak mengubah status ketepatan waktu `Evaluasi Sore`.<br>• Pengiriman terlambat *(termasuk pengisian ulang pasca-penolakan `0 Komitmen` sesuai `DEC-018`)* sebelum jam kunci = **`0` poin disiplin** *(tidak dikenai pengurangan penalti)*. |

---

### Sumber D — Tambahan Waktu di Luar Jam/Hari Normal *(Lembur & Kerja Tanggal Merah — Wajib Persetujuan Atasan)*

Sistem memisahkan tegas **3 unsur penilaian**: (1) **kesulitan pekerjaan** di Poin Dasar (`+5/+10/+20/+30`), (2) **sifat mendesaknya pekerjaan** di Bonus Prioritas Tinggi (`+5/+10`), dan (3) **waktu kerja di luar jam/hari normal** (`+5` tetap, dapat diubah di Kebijakan).

**Aturan Utama Sumber D (`R-05`, `R-11`, `K-02`, `K-03C`, `K-09`):**
1. **Boleh langsung dikerjakan tanpa izin awal, tetapi poin tambahannya wajib disetujui atasan dulu:** karyawan bebas langsung lembur atau bekerja di tanggal merah saat dibutuhkan, lalu mencentang klaim yang sesuai di formulir. Poin dasar tugas tetap berjalan seperti biasa, sedangkan **tambahan `+5` berstatus `Menunggu Persetujuan Atasan` dan baru masuk ke saldo poin setelah atasan mengklik `Setujui`**.
2. **Dua jenis klaim tambahan waktu yang saling eksklusif (anti-dobel per tugas — `K-02`):**

| Jenis Klaim Tambahan Waktu | Siapa yang Berhak Mengklaim | Usulan Tambahan *(Dapat Diubah Terpisah di Kebijakan)* | Aturan Pelaksanaan & Pemeriksaan Atasan |
|---|---|---|---|
| **1. Klaim Lembur** *(Hari Kerja Normal di luar jam kantor `09:00–17:00 WIB`)* | Seluruh karyawan yang bekerja di luar jam operasional pada **Hari Kerja Normal** setelah mengirim `Evaluasi Sore` (atau `0 Komitmen` disetujui) + bukti *After* | **`+5 poin` tetap** untuk semua ukuran `Low / Medium / High / Very High` | • Dilaporkan terpisah melalui menu **`Laporan Lembur`** (`/daily/overtime`), bukan lagi di `Pekerjaan Tambahan` atau `Evaluasi Sore`.<br>• Tidak terikat jam kunci `21:00 WIB` Evaluasi Sore: dapat dikirim sampai batas hari kerja berikutnya sesuai pengaturan `Batas Kirim Laporan Lembur` di menu `Kebijakan` (nilai awal **`1` hari kerja berikutnya**, rentang `1–5`).<br>• Akhir pekan, tanggal merah, cuti resmi, dan dispensasi resmi tidak memakai `Laporan Lembur`.<br>• Mendukung kelanjutan tugas dari `Komitmen Pagi` / `Pekerjaan Tambahan` maupun `Tugas Baru Lembur` dengan 3 hasil: `Selesai`, `Progres Tambahan`, atau `Belum Tuntas`.<br>• Jika tugas lanjutan yang sama sudah pernah mengajukan/disetujui lembur di hari sebelumnya, layar atasan menampilkan **peringatan lembur berulang** agar atasan memeriksa kewajarannya (`K-03C`). |
| **2. Klaim Kerja Tanggal Merah** *(Daftar Hari Libur Kantor & Tanggal Merah)* | **Hanya Karyawan Biasa** *(yang tidak terdaftar di Kelompok Diwajarkan Masuk Tanggal Merah)* | **`+5 poin` tetap** untuk semua ukuran `Low / Medium / High / Very High` | • **Sabtu & Minggu bukan tanggal merah (`+0`)** — boleh masuk & mendapat poin dasar penuh tanpa klaim tanggal merah.<br>• **Kelompok Diwajarkan Masuk Tanggal Merah (`+0`)** — mendapat poin dasar penuh tanpa klaim tambahan tanggal merah.<br>• Bagi Karyawan Biasa di Tanggal Merah, sistem otomatis hanya menampilkan opsi **`Klaim Kerja Tanggal Merah`** (tidak bisa dicentang bersamaan dengan `Klaim Lembur` agar tidak pernah dobel). |

3. **Jika atasan menolak klaim Lembur atau Kerja Tanggal Merah (`K-02`):** tambahan `+5` menjadi `0`, sedangkan **poin dasar tugas yang sudah tuntas berbukti tidak ikut terhapus**.
4. **Tidak berlaku** untuk alasan `Tugas Terlewat Dicatat Pagi` / `Komitmen Pagi Terlewat`.

#### Ringkasan Perhitungan 3 Unsur *(Kesulitan + Prioritas Mendesak + Tambahan Lembur / Tanggal Merah yang Disetujui)*

| Ukuran Bobot | Jam Kerja Normal | Jam Kerja + Prioritas Tinggi / Error Kritis | Dengan Tambahan Lembur / Tanggal Merah *(Disetujui)* | Tambahan Lembur / Tanggal Merah + Prioritas Tinggi / Error Kritis |
|---|---|---|---|---|
| **`Low`** | `5` | `5 + 5` = **`10`** | `5 + 5` = **`10`** | `5 + 5 + 5` = **`15`** |
| **`Medium`** | `10` | `10 + 5` = **`15`** | `10 + 5` = **`15`** | `10 + 5 + 5` = **`20`** |
| **`High`** | `20` | `20 + 10` = **`30`** | `20 + 5` = **`25`** | `20 + 10 + 5` = **`35`** |
| **`Very High`** | `30` | `30 + 10` = **`40`** | `30 + 5` = **`35`** | `30 + 10 + 5` = **`45`** |

---

## 4. Aturan Pengurangan Poin (-) — Kapan Poin Dikurangi?

Pengurangan poin membedakan secara tegas antara **lupa satu kali**, **tugas macet tanpa kendala sah**, dan **pelanggaran integritas**.

| No | Kejadian Pemicu | Usulan Pengurangan | Aturan Keadilan & Pengaman |
|---|---|---|---|
| **1** | **Tidak Mengisi Laporan Harian (`Tidak Lapor`)** atau **`0 Komitmen` Ditolak sebagai Pelanggaran** *(tanpa cuti resmi atau dispensasi)* | • **Hari kejadian ke-1** di bulan itu *(khusus lupa isi biasa)*: **0 poin** *(Pengingat saja)*<br>• **Hari kejadian ke-2 dst. (atau `0 Komitmen` ditolak sebagai pelanggaran):**<br>&nbsp;&nbsp;- Kosong / pelanggaran 1 sesi: **-5 poin**<br>&nbsp;&nbsp;- Kosong keduanya seharian: **-10 poin** | Pengurangan otomatis **dibatalkan** bila HRGA/Admin mencatat **Cuti Resmi / Dispensasi Resmi** untuk tanggal tersebut, atau bila karyawan mengajukan **Klarifikasi / Banding (2 Hari Kerja)** berbukti sah yang disetujui Atasan/HRGA *(tetap tanpa Bonus Disiplin `+2`)*. Pengiriman terlambat sebelum jam kunci tidak dikenai pengurangan ini. Hari Sabtu, Minggu, dan Tanggal Merah (termasuk bagi Kelompok Diwajarkan Masuk yang sedang tidak bertugas) **tidak pernah** dihitung `Tidak Lapor`. |
| **2** | **Tugas Berlanjut (`Carry-Over`) Berulang Tanpa Kendala/Blocker Sah** *(mengacu pada lencana `Carry-Over · Hari ke-N` di layar)* | • **Tanpa progres (`Belum Selesai`):** mulai **`Carry-Over · Hari ke-1`** *(hari kerja ke-2)* untuk `Prioritas Tinggi`, atau mulai **`Carry-Over Berulang · Hari ke-2`** *(hari kerja ke-3)* untuk `Normal` → **-5 poin / hari lanjutan**<br>• **Dengan bukti progres baru (`Sebagian`):** `Low / Medium` mulai **`Carry-Over Berulang · Hari ke-2`** *(hari kerja ke-3)*; `High / Very High` diberi ruang wajar s.d. `Hari ke-2` *(total 3 hari kerja)*, baru kena **-5 poin / hari** mulai **`Carry-Over Berulang · Hari ke-3`** *(hari kerja ke-4+)* | Jika tertahan **tiket Blocker aktif** atau jeda sah → **dibebaskan dari pengurangan (`0`)**. Hari Cuti Resmi, Dispensasi, Sabtu/Minggu, & Hari Libur Kantor **tidak pernah** dihitung menambah hari keterlambatan (`K-03B`). |
| **3** | **Blocker Lewat Batas Waktu Penanganan Tanpa Jeda Sah** *(sesuai Mode Jam Kerja vs Darurat 24/7)* | PIC membiarkan tiket aktif melewati target batas waktu **(1 kali per tiket saat batas waktu terlewati)**:<br>• `Low`: **-5** · `Medium`: **-10**<br>• `High`: **-15** · `Critical`: **-25**<br>• **Jeda Kondisi Internal lewat janji (`> 24 jam kerja` tanpa pembaruan):** **-10 poin** *(1 kali per kejadian jeda)* | Tidak berulang setiap hari. Malam hari, akhir pekan, Hari Libur Kantor (untuk Mode Jam Kerja), waktu jeda sah, serta saat PIC cuti/sakit mendadak tidak pernah dihitung sebagai keterlambatan. |
| **4** | **Menyembunyikan Risiko / Blocker *(Pelanggaran Integritas)*** | • Dampak skala tugas / internal tim: **-25 poin** *(ditetapkan Head Divisi)*<br>• Dampak skala klien / produksi / keuangan: **-50 poin** *(diajukan Head Divisi, baru memotong saldo setelah **disetujui Direktur**)* | **Pemicu otomatis peringatan *Indikasi Risiko Disembunyikan* (hanya untuk diperiksa atasan, tidak pernah memotong otomatis):** pada **rantai tugas berlanjut yang sama**, tugas dilaporkan **`GREEN` minimal 2 hari kerja berturut-turut** tanpa pernah `YELLOW`/`RED` dan tanpa Blocker aktif, lalu di Hari ke-3+ tiba-tiba berubah menjadi **`Belum Selesai` / `Dibatalkan` dengan status `RED`** atau menautkan **Blocker `High`/`Critical`**. Bila wajar, atasan klik **`Tutup Peringatan (Wajar)`** (`0` pengurangan). |
| **5** | **Bukti Palsu, Sengaja Memecah/Memanipulasi Bobot Berulang, atau Blocker Mengada-ada** | Poin tugas terkait dibatalkan + **-20 poin** | Wajib verifikasi Head Divisi & tercatat permanen di Catatan Riwayat Poin Permanen. |

---

## 5. Penentuan Bobot Pekerjaan, Sistem 2 Mode Validasi (Mode 1 Atasan vs Mode 2 AI), & Wewenang Revisi

Sesuai arahan Rapat Presentasi #3 (`R-06`, `R-08`, `R-09`), WorkPulse membangun **1 sistem terpadu dengan 2 Mode Validasi Bobot** yang dapat dialihkan di menu **Kebijakan** tanpa mengubah aturan poin di Bagian 2–4:

### A. Alur Harian Karyawan & Antrean Pemeriksaan Terpadu Atasan (`K-01`)
1. **Saat Mengisi `Komitmen Pagi` / `Pekerjaan Tambahan`:** karyawan memilih bobot **`Low` / `Medium` / `High` / `Very High`** dengan melihat panel **±10 Contoh Pekerjaan Divisi Anda** tepat di samping formulir *(dan pada Mode 2, sistem juga menampilkan saran bobot + alasan singkat dari AI)*.
2. **Saat Mengirim `Evaluasi Sore` (`16:30–21:00 WIB`) Berbukti *Before–After*:** sistem mengirim **hanya 1 notifikasi gabungan per karyawan** kepada atasannya yang merangkum seluruh pengajuan hari itu (bobot tugas + klaim Lembur / Kerja Tanggal Merah jika ada — `K-01`), sehingga kotak masuk atasan tidak pernah kebanjiran notifikasi per tugas.
3. **Di Halaman `Pemeriksaan Poin Tim` Atasan:**
   - Seluruh tugas 1 karyawan pada hari tersebut tampil dalam 1 kartu lengkap dengan **bukti *Before–After***, pilihan bobot karyawan, dan klaim Lembur / Tanggal Merah.
   - **Tombol keputusan tetap terpisah per unsur (`K-01`, `K-02`):** atasan dapat menyetujui atau merevisi **`Bobot Tugas`** secara terpisah dari keputusan menyetujui atau menolak **`Tambahan Lembur / Kerja Tanggal Merah`**.
   - **Tombol Hemat Waktu 1 Klik:** tersedia tombol **`Setujui Sekaligus Pengajuan Hari Ini`** bagi atasan apabila seluruh bobot dan klaim karyawan hari itu sudah sesuai kenyataan.
   - **Wewenang Revisi Bobot (`R-06`):** jika bobot yang diajukan karyawan terlalu tinggi atau terlalu rendah dibanding bukti kerjanya, atasan dapat langsung **mengubah bobot (naik atau turun)** disertai alasan singkat. Sistem otomatis menghitung ulang poin dasar, Bonus Prioritas Tinggi (`K-02`), dan selisih cicilan `Carry-Over` (`K-03A`), lalu mengirim notifikasi transparan ke karyawan.

### B. Perbandingan Mode 1 *(Cadangan Siap Peluncuran)* vs Mode 2 *(Rekomendasi Layanan AI — Fase 4)*

| Aspek | **Mode 1 — Wajib Pemeriksaan & Persetujuan Atasan** *(Cadangan Resmi Siap Peluncuran)* | **Mode 2 — Rekomendasi Bobot Berbasis Layanan AI** *(Gemini Flash / DeepSeek — Fase 4)* |
|---|---|---|
| **Kapan Dipakai** | Aktif langsung sejak **hari pertama peluncuran resmi** (tidak menunggu langganan layanan AI perusahaan) dan menjadi **cadangan otomatis** bila layanan AI sedang gangguan atau kuota habis. | Diaktifkan di menu **Kebijakan** begitu **kunci layanan AI perusahaan** tersedia dan kualitas rekomendasinya dinilai sudah matang. |
| **Tugas Mana yang Masuk Antrean `Pemeriksaan Poin Tim` Atasan** | **Seluruh tugas harian** (beserta klaim Lembur / Tanggal Merah) masuk antrean atasan — dipermudah dengan **1 notifikasi gabungan/karyawan** dan tombol **`Setujui Sekaligus`** 1 klik. | **Hanya tugas tertentu yang masuk antrean atasan:**<br>1. Pilihan karyawan **berbeda dari rekomendasi AI** (atau tingkat keyakinan AI `< 75%`),<br>2. Semua tugas **`Very High`** *(selalu dicek atasan walau cocok dengan AI — `K-08`)*,<br>3. Pola bobot tinggi tidak wajar (**`≥ 2` tugas `High` baru/hari** bukan lanjutan, atau **`> 60%` porsi `High + Very High`** buatan sendiri dalam 1 minggu min. 5 tugas — `K-08`),<br>4. Tugas `Low` buatan sendiri ke-6+ / ≥ 3 topik sama dalam 1 hari,<br>5. Seluruh **Klaim Lembur** & **Klaim Kerja Tanggal Merah**. |
| **Tugas yang Otomatis Sah saat `Evaluasi Sore`** | Tidak ada (seluruh bobot diputuskan atasan). | Tugas `Low / Medium / High` yang **cocok dengan rekomendasi AI (tingkat keyakinan AI minimal `75%`)**, bukan `Very High`, dan tidak melanggar pola tidak wajar di atas *(atasan tetap dapat merevisi dari `Detail Output` bila setelah melihat bukti foto ternyata tidak sesuai — `K-08`)*. |
| **Cara Menjaga Presisi & Akurasi AI *(Mode 2)*** | Tidak menggunakan AI; murni mengacu pada tabel ±10 contoh pekerjaan divisi. | 1. **Acuan contoh divisi langsung:** setiap permintaan AI menyertakan **Divisi, Jabatan, Deskripsi Tugas, dan seluruh ±10 contoh pekerjaan aktif tiap bobot** dari daftar contoh pekerjaan divisi di menu Kebijakan.<br>2. **Konsistensi tinggi:** memakai pengaturan jawaban stabil/konsisten, format hasil terstruktur *(bobot saran, tingkat keyakinan, dan alasan singkat)*, penyimpanan hasil sementara 24 jam, dan batas waktu tunggu maksimal 5 detik.<br>3. **Pembelajaran berkelanjutan dari atasan:** saat atasan merevisi bobot tugas di `Pemeriksaan Poin Tim`, tersedia kotak centang **`Simpan ke Daftar Contoh Acuan Divisi`** agar standar nyata atasan langsung memperkaya referensi AI berikutnya.<br>4. **Privasi:** hanya mengirim divisi, jabatan, teks tugas, dan daftar contoh (tanpa nama karyawan, email, atau berkas lampiran). |
| **Kelemahan & Cara Mengatasinya** | • *Kelemahan:* atasan yang memiliki banyak bawahan perlu meluangkan waktu mengecek setiap hari.<br>• *Solusi:* 1 notifikasi gabungan sore, tampilan 1 kartu per karyawan dengan bukti *Before–After*, dan tombol **`Setujui Sekaligus`** 1 klik. | • *Kelemahan:* ada biaya bulanan layanan AI pihak luar, teks tugas dikirim ke layanan AI pihak luar, dan kalimat singkat tetap bisa kurang konteks proyek internal.<br>• *Solusi:* 3 pengaman anti-akal-akalan (`K-08`), penyimpanan hasil sementara 24 jam, bebas data pribadi, serta **peralihan otomatis ke Mode 1** saat terjadi gangguan koneksi/kuota. |

### C. Pengaman Anti-Macet Bila Atasan Cuti atau Lupa Memeriksa (`K-06`)
- **Atasan sedang Cuti Resmi:** pengajuan pemeriksaan poin otomatis dialihkan ke **`Reviewer Sementara`** aktif; bila tidak ada, naik vertikal ke atasan tingkat atasnya (`Head → Direktur`) sesuai aturan **`DEC-014`** (tidak pernah turun ke rekan sejawat atau bawahan tanpa mandat).
- **Atasan lupa memeriksa:** sistem mengirim pengingat otomatis pada **Hari Kerja ke-2**, menaikkan pemberitahuan ke **Head Divisi / HRGA** pada **Hari Kerja ke-4**, dan menahan penguncian **Tutup Buku Akhir Bulan** sambil memperingatkan Head/Direktur bila masih ada item bawahan yang menggantung.

---

## 6. Wewenang Atasan, Batas Perubahan Manual, & Hak Klarifikasi Karyawan

### A. Siapa Boleh Menyetujui, Merevisi, Menambah, atau Mengurangi Poin Siapa?

| Peran Atasan | Cakupan Karyawan | Kewenangan & Batas Maksimal per Kejadian |
|---|---|---|
| **Atasan Langsung (N+1) & Head Divisi** | Bawahan langsung / anggota divisinya | • Persetujuan & revisi bobot (`Low / Medium / High / Very High`), persetujuan/penolakan Lembur & Kerja Tanggal Merah, serta penyesuaian manual biasa: **maks. ±30 poin**.<br>• **Pengurangan Integritas `-25`:** boleh ditetapkan langsung oleh Head Divisi.<br>• **Pengurangan Integritas `-50`:** diajukan Head Divisi *(status `Menunggu Persetujuan Direktur`, baru memotong saldo setelah **Direktur menyetujui**)*. |
| **Project Manager / Project Lead** | Anggota proyek aktif (`PRJ-...`) | Persetujuan/revisi bobot tugas proyek & bonus kontribusi proyek **maks. ±20 poin**. Untuk **Pengurangan Integritas (`-25` / `-50`)**, mengusulkan ke **Head Divisi** karyawan terkait *(+ Direktur untuk `-50`)*. |
| **Direktur / CEO** | Seluruh karyawan *(termasuk Head & Manager)* | Wewenang penuh lintas divisi, termasuk persetujuan penyesuaian di atas batas (**> ±30 poin**) dan persetujuan akhir **Pengurangan Integritas `-50`**. |
| **HRGA** | Lintas divisi *(khusus kepatuhan & audit)* | Mengatur kalender hari libur nasional, cuti/dispensasi resmi, mengaudit kewajaran revisi bobot & pola lintas divisi, mencatat tindak lanjut kepatuhan, & menjadi penengah banding (tidak menilai teknis tugas). |

### B. Empat Aturan Pengaman Anti-Penyalahgunaan
1. **Dilarang menyetujui atau mengatur poin diri sendiri.**
2. **Rekan sejawat & bawahan tidak bisa menambah/mengurangi poin manual** *(kerja sama dihargai lewat mekanisme `Beri Bantuan` → konfirmasi pelapor)*.
3. **Wajib tulis alasan & tidak bisa dihapus:** setiap revisi bobot, penolakan lembur/tanggal merah, atau penyesuaian manual atasan wajib disertai alasan tertulis dan tercatat permanen di **Catatan Riwayat Poin Permanen**.
4. **Transparansi & Hak Klarifikasi / Banding (2 Hari Kerja):** karyawan **selalu menerima notifikasi** lengkap dengan alasannya setiap kali bobotnya direvisi atau poinnya dikurangi. Jika ada perbedaan fakta lapangan, karyawan punya **2 hari kerja** untuk mengirim klarifikasi; bila belum sepakat, dapat dinaikkan 1 tingkat (**N+2 / Head / HRGA**) sebagai penengah objektif.

---

## 7. Simulasi Nyata 1 Bulan & 10 Aturan Penanganan Kombinasi Kejadian (`K-01` s.d. `K-10`)

### A. Lima Simulasi Terhitung Persis

#### Simulasi 1 — Staf Operasional Produktif & Jujur *(Target 20 hari kerja = 500 poin)*
- Hasil kerja harian disetujui atasan: `20 Medium (20 × 10 = 200)` + `10 High (10 × 20 = 200)` + `5 Bonus Prioritas Tinggi High (5 × 10 = 50)` + `4 Low (4 × 5 = 20)` → **`+470 poin`**
- Membantu rekan lintas divisi (`Beri Bantuan`): `1 tiket High lintas divisi tuntas tepat waktu (20 + 5 = +25)` + `1 tiket membantu sebagian (+5)` → **`+30 poin`**
- Disiplin check-in tepat waktu 19 hari (`19 × 2`) → **`+38 poin`**
- Pernah lapor `YELLOW` 3x & buka 2 Blocker secara jujur → **`0` pengurangan**
- **Hasil Rapor:** Poin Kinerja **`+538`** · Pengurangan **`0`** → **Skor Akhir `538 / 500` (`107,6%` — `Baik / Memenuhi Target`)**.

#### Simulasi 2 — Technical Lead / PIC Cepat Tanggap *(Target 20 hari kerja = 500 poin)*
- Tugas pribadi & review: `14 Medium (140)` + `7 High (140)` → **`+280 poin`**
- Menyelesaikan 10 tiket Blocker tepat waktu: `6 High (120)` + `3 Medium (36)` + `1 Critical (30)` = `186`, ditambah Bonus Cepat Tanggap (≤ 50% waktu kerja aktif): `5 High/Critical (50)` + `2 Medium (10)` = `60` → **`+246 poin`**
- Disiplin check-in tepat waktu 20 hari (`20 × 2`) → **`+40 poin`**
- **Hasil Rapor:** Poin Kinerja **`+566`** · Pengurangan **`0`** → **Skor Akhir `566 / 500` (`113,2%` — `Sangat Baik`)**.

#### Simulasi 3 — Staf yang Menyembunyikan Kendala di `GREEN` *(Target 20 hari kerja = 500 poin)*
- Hasil kerja harian: `21 Medium (210)` + `10 High (200)` + `4 Low Prioritas Tinggi (4 × 10 = 40)` → **`+450 poin`**
- Disiplin check-in tepat waktu 15 hari (`15 × 2`) → **`+30 poin`** *(Total Poin Kinerja = `+480`)*
- Pengurangan: 1 tugas proyek klien dilaporkan `GREEN` selama 5 hari lalu tiba-tiba gagal di hari H tanpa pernah lapor kendala (diajukan Head & disetujui Direktur → **`-50`**) + 2 hari *carry-over* lanjutan tanpa progres & tanpa blocker (**`2 × -5 = -10`**) → **`-60 poin`**
- **Hasil Rapor:** Poin Kinerja **`+480`** · Pengurangan **`-60`** → **Skor Akhir `420 / 500` (`84,0%` — `Perlu Pembinaan`)**.

#### Simulasi 4 — Hari Padat Penuh Tugas `Low` + Tugas Tambahan Mendadak dari Atasan
- Pagi: staf membuat **3 Komitmen Pagi ukuran `Low`** (3 urusan berbeda).
- Siang: atasan memberi **3 `Pekerjaan Tambahan` ukuran `Low`** lewat alasan *Penugasan Baru dari Atasan* yang harus beres hari itu.
- Sore: keenam tugas selesai tepat waktu + bukti lengkap, lalu disetujui atasan 1 klik.
- **Perhitungan sistem:** 3 komitmen pagi (`3 × 5 = +15`) + 3 tugas tambahan dari atasan (`3 × 5 = +15`) + disiplin tepat waktu (`+2`) = **`+32 poin` penuh hari itu juga!**

#### Simulasi 5 — Bulan dengan 2 Hari Libur Nasional, Kerja di Tanggal Merah, & Revisi Bobot oleh Atasan *(Uji Aturan Baru v2.0)*
- Bulan tersebut memiliki 22 hari Senin–Jumat dikurangi **2 hari Libur Nasional** → total hari kerja aktif **20 hari kerja** (`20 × 25 = 500 poin`, berkurang dari `22 × 25 = 550 poin` seandainya tanpa libur, setara untuk seluruh karyawan).
- Pada 1 hari Libur Nasional, **Karyawan Biasa (divisi Finance)** masuk sukarela mengerjakan 1 tugas `Medium` mendesak (`Prioritas Tinggi`) + mencentang **`Klaim Kerja Tanggal Merah`**. Sore hari ia mengirim bukti lengkap; atasan menyetujui bobot `Medium (+10)`, Bonus Prioritas Tinggi (`+5`), dan Tambahan Kerja Tanggal Merah (`+5`) → **`+20 poin`**. *(Seandainya ia adalah anggota **Kelompok Diwajarkan Masuk Tanggal Merah**, ia tetap mendapat `10 + 5 = +15 poin` tanpa tambahan libur `+5`; dan seandainya ia mengerjakannya di hari **Sabtu**, ia mendapat `10 + 5 = +15 poin` tanpa tambahan libur `+5`.)*
- Di hari kerja lain, karyawan mengajukan 1 tugas berlanjut `High` (Hari 1 sudah cair cicilan `Sebagian +6`), lalu di Hari 2 saat tugas `Selesai`, atasan menilai bukti kerjanya sebenarnya setara **`Medium (10)`** dan merevisi bobot menjadi `Medium`. Sistem otomatis hanya menambahkan **sisa `+4 poin`** sehingga total 2 hari rantai tugas tepat **`10 poin`** (`K-03A`), bukan `16 poin`.

---

### B. Ringkasan Resmi 10 Kombinasi Kejadian Lapangan (`K-01` s.d. `K-10`) & Kondisi Khusus Lainnya

| Kode | Kombinasi Kejadian di Lapangan | Cara Sistem Menanganinya secara Tepat & Adil |
|---|---|---|
| **`K-01`** | 1 karyawan dalam 1 hari memicu beberapa persetujuan sekaligus (bobot tugas + klaim Lembur / Kerja Tanggal Merah) | Sistem mengirim **1 notifikasi gabungan per karyawan saat `Evaluasi Sore` terkirim**, tetapi di halaman `Pemeriksaan Poin Tim` tombol keputusan tetap **terpisah per unsur** (`Bobot` vs `Tambahan Lembur / Tanggal Merah`). Khusus pengajuan `0 Komitmen` tetap dikirim langsung di pagi hari. |
| **`K-02`** | Tugas memiliki `Bobot` + `Prioritas Tinggi` + `Lembur / Tanggal Merah`, lalu sebagian direvisi atau ditolak atasan | Bonus `Prioritas Tinggi` otomatis mengikuti **bobot final keputusan atasan**; penolakan Lembur/Tanggal Merah hanya mengubah tambahan `+5` menjadi `0` **tanpa menghapus poin dasar**; di Tanggal Merah sistem hanya menyediakan 1 klaim tambahan waktu (anti-dobel dengan lembur). |
| **`K-03`** | Tugas berlanjut (`Carry-Over` / `Sebagian`) bertemu revisi bobot atasan di hari berikutnya, lompatan akhir pekan/libur, atau klaim lembur berulang | **(A)** Bobot mengikat 1 rantai tugas utuh (termasuk dari `Pekerjaan Tambahan` → `Komitmen Pagi`) dan otomatis menghitung selisih dari cicilan poin yang sudah cair; **(B)** Sabtu/Minggu/Tanggal Merah tidak menambah keterlambatan, tetapi tugas kerja akhir pekan/libur berstatus `Lanjutkan Besok` tetap ditarik ke Senin; **(C)** Tampil peringatan di layar atasan jika tugas lanjutan yang sama sudah pernah disetujui lembur sebelumnya. |
| **`K-04`** | Pagi `0 Komitmen`, lalu siang muncul `Pekerjaan Tambahan` mendadak ATAU pagi itu `0 Komitmen` ditolak atasan | Tab `Pekerjaan Tambahan` tetap terbuka walau pagi `0 Komitmen` (jika diisi, sore wajib mengirim `Evaluasi Sore`). Saat menolak `0 Komitmen` hari sama, atasan memilih **`Tolak & Minta Isi Komitmen Sekarang`** (buka kunci 60 menit, status `Terlambat` mutlak sesuai `DEC-018`) atau **`Tolak sebagai Pelanggaran`** (pengurangan poin + Antrean Kepatuhan + `Tindakan Korektif`). |
| **`K-05`** | Karyawan mengajukan `Koreksi Laporan` setelah atasan sudah menyetujui atau merevisi poin | Koreksi Minor (perbaikan ejaan) tidak mengubah keputusan poin; Koreksi Material langsung menyertakan konfirmasi/penyesuaian bobot pada layar `Review Koreksi` dan otomatis menghitung selisih poin (`+` / `-`). |
| **`K-06`** | Atasan langsung sedang cuti, lupa memeriksa berhari-hari, atau mendekati `Tutup Buku Akhir Bulan` | Saat cuti otomatis dialihkan ke `Reviewer Sementara` atau naik vertikal (`Head → Direktur`, `DEC-014`); pengingat otomatis di Hari Kerja ke-2 dan eskalasi ke Head/HRGA di Hari Kerja ke-4; `Tutup Buku` menahan penguncian & memperingatkan Head/Direktur bila masih ada item bawahan yang belum diputuskan. |
| **`K-07`** | Tugas harian ditautkan ke tiket `Blocker` sekaligus dikerjakan saat Lembur / Tanggal Merah | **Poin dasar** diambil salah satu yang tertinggi (anti-poin dasar dobel), tetapi **tambahan `+5` Lembur / Tanggal Merah** yang disetujui atasan **tetap ditambahkan** di atasnya. |
| **`K-08`** | Karyawan merangkai kalimat tugas agar AI memberi rekomendasi `High / Very High` di Mode 2 | Tiga pengaman tetap aktif di Mode 2: **(1)** `Very High` selalu wajib disetujui atasan walau cocok dengan AI; **(2)** Pola bobot tinggi tidak wajar (`≥ 2` `High` baru/hari atau `> 60%` `High+Very High`/minggu) tetap wajib dicek atasan; **(3)** Atasan tetap bisa merevisi bobot dari `Detail Output` setelah melihat bukti foto *Before–After*. |
| **`K-09`** | Lembur malam hari kerja melewati pukul `21:00 WIB` | Dilaporkan melalui menu terpisah **`Laporan Lembur`** (`/daily/overtime`) untuk tanggal Hari Kerja Normal yang bersangkutan (maksimal sampai batas `Batas Kirim Laporan Lembur` di menu `Kebijakan`, nilai awal `1` hari kerja berikutnya), tanpa mengubah status `Evaluasi Sore` yang sudah dikirim dan tidak berlaku untuk akhir pekan atau tanggal merah. |
| **`K-10`** | Admin mengubah batas minimal/maksimal komitmen divisi atau kebijakan jam di tengah hari setelah karyawan sudah mengirim laporan pagi | Setiap laporan yang sudah terkirim menyimpan **salinan aturan saat pengiriman** sehingga tetap sah; aturan baru berlaku untuk pengiriman berikutnya / hari berikutnya. |
| **Kondisi Blocker** | Tiket dikembalikan (`Kembalikan Tiket`), pindah PIC setelah lewat batas waktu, atau dibantu 2 rekan berbeda | Tiket dikembalikan → poin PIC batal (`0`); pindah PIC → pengurangan keterlambatan melekat pada PIC saat batas waktu terlewati & poin tuntas ke penuntas; 2 rekan membantu → maksimal 2 penolong sebagian (`+5` masing-masing) & penuntas tetap mendapat poin tuntas (dikurangi `5` jika orang yang sama). |

---

## 8. Tahapan Penerapan Bertahap *(Persiapan → Uji Coba 1 Bulan → Berlaku Resmi)*

1. **Persiapan Pra-Uji Coba (Sebelum Bulan ke-1):**
   - Setiap Kepala Divisi bersama HRGA menyusun **±10 contoh pekerjaan nyata per tingkat bobot (`Low`, `Medium`, `High`, `Very High`)** untuk masing-masing divisi/peran di menu **Kebijakan**.
   - HRGA/Admin melengkapi **Daftar Hari Libur Kantor & Tanggal Merah**, menetapkan **Kelompok Diwajarkan Masuk Tanggal Merah**, serta mengatur **Batas Minimal & Maksimal Komitmen Harian per Divisi**.
2. **Bulan ke-1 — Masa Uji Coba & Penyesuaian *(Dimulai dengan Mode 1 — Persetujuan Atasan)*:**
   - Sistem poin sudah aktif berjalan penuh menggunakan **Mode 1** sebagai cadangan resmi siap peluncuran (atau langsung **Mode 2** jika **kunci layanan AI perusahaan** sudah siap dan lolos uji akurasi), rapor terlihat oleh karyawan serta atasan, namun **belum mengikat penilaian resmi atau sanksi**.
   - Di akhir Bulan ke-1, Manajemen & HRGA mengevaluasi data nyata seluruh divisi: ketepatan target `350 / 500` *(termasuk untuk Head/PM)*, beban pemeriksaan atasan di Mode 1, kelengkapan ±10 contoh per divisi, serta kesiapan mengaktifkan **Mode 2 (Layanan AI)**.
3. **Bulan ke-2 dst. — Berlaku Resmi:**
   - Setelah angka disesuaikan bila perlu lewat menu **Kebijakan**, sistem poin resmi digunakan sebagai bahan objektif pembinaan dan evaluasi performa.

---

## 9. Lembar Persetujuan & Koreksi Stakeholder (Versi 2.0)

Penandatanganan lembar ini menjadi keputusan resmi untuk implementasi **Fase 3 (Sistem Poin + Mode 1)** dan **Fase 4 (Modul AI Mode 2)**:

| No | Poin Aturan yang Diusulkan | Angka / Ketentuan Usulan (v2.0) | Keputusan *(Centang)* | Jika Diubah, Menjadi: |
|---|---|---|---|---|
| **1** | Target Poin Bulanan & Libur Nasional (`R-10`, `R-11`) | Magang/Jr: **350** · Staf/Sr: **500** · Lead/Head/PM: **500** *(otomatis dikurangi Tanggal Merah Nasional, Cuti Resmi, & Dispensasi Resmi secara setara; `0 Komitmen` tidak memotong target; tutup buku H+3; tanpa peringkat adu skor)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **2** | 4 Ukuran Bobot Resmi (`R-07`) & Tabel Contoh (`R-08`) | Murni **`Low (+5)` · `Medium (+10)` · `High (+20)` · `Very High (+30)`** + **±10 contoh nyata per bobot per divisi/peran** di menu Kebijakan & samping formulir | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **3** | Bonus Prioritas Tinggi / Mendesak (`K-02`) | **`+5`** (`Low / Medium`, tuntas hari sama) · **`+10`** (`High / Very High`, maks. `Carry-Over · Hari ke-1` / tertahan blocker sah); otomatis mengikuti bobot final revisi atasan; maks. 2 pilihan sendiri/hari | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **4** | Aturan Status `Sebagian` (`K-03A`) | `Low`: **2+3** · `Medium`: **3+3+4** · `High`: **6+6+8** · `Very High`: **9+9+12** *(1 total maksimal lintas `Pekerjaan Tambahan` → `Komitmen Pagi`; rekonsiliasi otomatis selisih bila bobot direvisi atasan)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **5** | Poin Blocker & Anti-Dobel (`K-07`) | PIC: **+8/+12/+20/+30** (+ Cepat ≤50%: **+5/+10**; telat/mitigasi: **50%**) · Beri Bantuan: **+8/+12/+20/+30** (+ Lintas Divisi **+5** bila tepat waktu) · Sebagian: **+5** *(maks. 1x/orang, maks. 2 orang/tiket)* · Anti-poin dasar dobel namun tambahan Lembur/Tanggal Merah tetap ditambah | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **6** | Bonus Disiplin & Tambahan Lembur / Tanggal Merah (`R-04`, `R-05`, `R-11`, `K-02`, `K-09`) | Disiplin `Tepat Waktu`: **+2/hari** *(Evaluasi Sore `18:00 WIB`; lembur/error kritis s.d. `21:00 WIB` tetap `+2`)* · **Tambahan Lembur (`+5`, dapat diubah)** & **Tambahan Kerja Tanggal Merah khusus Karyawan Biasa (`+5`, dapat diubah)**: boleh langsung dikerjakan, **wajib disetujui atasan dulu**, saling eksklusif, Sabtu/Minggu & Kelompok Diwajarkan Masuk = **`+0`** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **7** | 4 Kondisi Hari Kerja & Pemeriksaan `0 Komitmen` (`R-01`, `R-04`, `K-04`, `DEC-018`) | Batas komitmen diatur per divisi (`1–10`); `0 Komitmen` wajib alasan & diperiksa atasan (Setujui / Buka 60 menit `Terlambat` mutlak / Pelanggaran); Kelompok Diwajarkan Masuk Tanggal Merah batas pagi bawaan **`12:00 / 12:30 WIB`** *(dapat diubah di Kebijakan)*; Sabtu/Minggu & Tanggal Merah tidak pernah masuk `Belum Submit` | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **8** | Pengurangan Poin (Kepatuhan, *Carry-Over*, Blocker, & Integritas) | `Tidak Lapor` ke-2+ / `0 Komitmen` pelanggaran: **-5 / -10** · *Carry-Over* tanpa blocker: **-5/hari** · Blocker lewat batas waktu **(1x/tiket)**: **-5/-10/-15/-25** · Jeda Internal lewat >24j kerja: **-10** · Menyembunyikan risiko: **-25** *(Head)* / **-50** *(+ Direktur)* · Bukti palsu/manipulasi: **batal poin + -20** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **9** | Mode Validasi Bobot & Wewenang Revisi Atasan (`R-06`, `R-09`, `K-01`, `K-08`) | Atasan berwenang menyetujui (termasuk tombol **`Setujui Sekaligus`** 1 klik) atau **merevisi bobot (naik/turun)** · Peluncuran memakai **Mode 1 *(Cadangan Persetujuan Atasan)*** lalu beralih ke **Mode 2 *(Layanan AI Gemini Flash / DeepSeek)*** setelah kunci layanan AI perusahaan aktif & matang | `[ ] Setuju (Mode 1 → Mode 2)`<br>`[ ] Mode 1 Saja` | ............................ |
| **10** | Batas Penyesuaian Manual, Eskalasi Cuti, Banding, & Masa Uji Coba (`K-06`) | Head/N+1 **±30** · PM **±20** · Direktur **penuh** · Cuti dialihkan ke `Reviewer Sementara` / naik vertikal (`DEC-014`) · Klarifikasi **2 hari kerja** · **1 bulan Masa Uji Coba & Penyesuaian** | `[ ] Setuju`  `[ ] Ubah` | ............................ |

**Catatan Tambahan Stakeholder:**  
....................................................................................................................................  
....................................................................................................................................  

**Disetujui / Ditinjau oleh:** ________________________  ·  **Tanggal:** ____ / ____ / 2026

---

## 10. Lampiran Teknis Implementasi *(Acuan Developer WorkPulse — Fase 3 & Fase 4)*

Bagian ini menyelaraskan seluruh aturan v2.0 dengan basis kode produksi WorkPulse (`NestJS + Prisma/PostgreSQL + Vue 3`) serta kebijakan yang telah selesai dibangun pada Fase 1 (`HOLIDAY_WORK_POLICY`, `COMMITMENT_QUOTA`, `zeroCommitmentReviewStatus`, dan `CompanyHoliday.expectedWorkOverride`):

### A. Penambahan Skema Database (`backend/prisma/schema.prisma`)
1. **Enum Baru & Perluasan `PolicyCategory`:**
   - Tambahkan `POINT_SYSTEM` pada `enum PolicyCategory` (melengkapi 7 kategori eksisting: `CHECKIN_TIMING`, `HOLIDAY_WORK_POLICY`, `BLOCKER_SLA`, `COMPLIANCE_THRESHOLD`, `COMMITMENT_QUOTA`, `CORRECTION_WINDOW`, `NOTIFICATION_REMINDER_THRESHOLD`).
   - Buat 3 enum baru:
     - `enum WorkWeight { LOW MEDIUM HIGH VERY_HIGH }`
     - `enum TaskPriorityLevel { NORMAL HIGH }`
     - `enum PointApprovalStatus { PENDING APPROVED REVISED REJECTED }`
   - Konfigurasi JSON pada `PolicyCategory.POINT_SYSTEM` memuat seluruh parameter *configurable*: target per kelompok (`350 / 500 / 500`), nilai dasar & cicilan `LOW/MEDIUM/HIGH/VERY_HIGH`, bonus prioritas (`+5/+10`), nilai terpisah `overtimeBonusPoints` (`+5`) & `holidayWorkBonusPoints` (`+5`), nilai Blocker & penalti, ambang pola tidak wajar (`maxNewHighPerDay: 2`, `maxWeeklyHeavyRatio: 0.6`, `minWeeklyTasksForRatio: 5`), serta mode validasi aktif (`validationMode: 'MODE_1_MANUAL' | 'MODE_2_AI'`, `aiConfidenceThreshold: 75`).
2. **Tabel Master Contoh Pekerjaan (`work_weight_examples`):**
   - Kolom: `id`, `function` (`CanonicalFunction`), `jobTitlePattern` (`String?`), `weight` (`WorkWeight`), `exampleText` (`Text`), `sortOrder` (`Int`), `isActive` (`Boolean`), `sourceCorrectionId` (`Uuid?`), `createdByUserId` (`Uuid`), `createdAt`, `updatedAt`.
   - Mendukung ±10 contoh per bobot per divisi/peran, tampil langsung di formulir karyawan dan dibaca oleh `AiWeightRecommendationService`.
3. **Kolom Tambahan pada `Commitment`, `AdditionalWork`, & `SupportContribution`:**
   - Pada `Commitment` & `AdditionalWork`: `weight` (`WorkWeight`, default `MEDIUM`), `approvedWeight` (`WorkWeight?`), `weightApprovalStatus` (`PointApprovalStatus`, default `PENDING`), `priorityLevel` (`TaskPriorityLevel`, default `NORMAL`; otomatis `HIGH` untuk `OPERATIONAL_INCIDENT`), `isOvertimeClaim` (`Boolean`, default `false`), `overtimeWorkDate` (`@db.Date`, nullable — `K-09`), `overtimeApprovalStatus` (`PointApprovalStatus?`), `isHolidayWorkClaim` (`Boolean`, default `false`), `holidayApprovalStatus` (`PointApprovalStatus?`), `aiRecommendedWeight` (`WorkWeight?`), `aiConfidence` (`Int?`), `aiReason` (`Text?`), dan `originAdditionalWorkId` (`Uuid?`, khusus `Commitment` — `K-03A`).
   - Pada `SupportContribution`: `reporterDecision` (`PENDING | RESOLVE_AND_CLOSE | ACCEPT_AS_SUPPORT | REJECT_SUPPORT`, default `PENDING`) dan `decidedAt` (`DateTime?`).
4. **Tiga Tabel Pencatatan Poin:**
   - **`point_ledger_entries`** (*append-only*): `id`, `userId`, `workDate` (`@db.Date`), `periodMonth` (`YYYY-MM`), `sourceType` (`OUTPUT_BASE`, `OUTPUT_PARTIAL`, `PRIORITY_BONUS`, `OVERTIME_BONUS`, `HOLIDAY_WORK_BONUS`, `BLOCKER_PIC`, `BLOCKER_FAST_BONUS`, `BLOCKER_SUPPORT`, `DISCIPLINE_ONTIME`, `PENALTY_NOSUB`, `PENALTY_CARRYOVER`, `PENALTY_SLA_BREACH`, `PENALTY_PAUSE_OVERDUE`, `PENALTY_INTEGRITY`, `MANUAL_ADJUSTMENT`, `CORRECTION_REVERSAL`), `sourceEntityType`, `sourceEntityId`, `idempotencyKey` (`@unique`), `pointsDelta` (`Int`), `status` (`PENDING_MANAGER_REVIEW | APPROVED | PENDING_DIRECTOR_APPROVAL | REVERSED`), `reasonCategory`, `reasonNote`, `actorUserId`, `approvedByUserId`, `createdAt`. *(Entri `BLOCKER_PIC`, `BLOCKER_FAST_BONUS`, dan `BLOCKER_SUPPORT` ditulis langsung berstatus `APPROVED` saat Pelapor klik `Tandai Selesai & Tutup Tiket` / `Terima Bantuan`, atau otomatis `APPROVED` via cron `00:15 WIB` setelah 2 hari kerja tanpa `reopen`; jika di-`reopen` setelah cair, sistem menerbitkan entri `CORRECTION_REVERSAL` / `REVERSED`.)*
   - **`point_disputes`**: pengajuan klarifikasi karyawan dalam 2 hari kerja, bukti/alasan, keputusan peninjau, serta eskalasi N+2/HRGA.
   - **`monthly_point_closings`**: kunci permanen per `periodMonth` pada Hari Kerja ke-3 bulan berikutnya (tertahan otomatis dengan peringatan Head/Direktur bila masih ada item `PENDING_MANAGER_REVIEW` pada bulan tersebut — `K-06`).

### B. Pemetaan Logika Backend (`points/`, `daily/`, `correction/`, `dashboard/`)
- **Notifikasi Gabungan & Pemeriksaan Terpadu (`K-01`, `K-02`):** saat `submitEodCheckin()` selesai, kirim tepat **1 notifikasi gabungan** (`POINT_REVIEW_REQUIRED`) ke peninjau aktif (menghormati `TemporaryReviewerAssignment` & eskalasi vertikal `DEC-014`). Endpoint `POST /points/reviews/decide` memproses keputusan terpisah untuk `weightDecision` (`APPROVE | REVISE` + `approvedWeight` + optional `saveAsDivisionExample`) dan `timeBonusDecision` (`APPROVE | REJECT` untuk Lembur / Kerja Tanggal Merah), dilengkapi endpoint batch `POST /points/reviews/approve-day` untuk tombol **`Setujui Sekaligus Pengajuan Hari Ini`**.
- **Rekonsiliasi Selisih `Carry-Over` & Anti-Dobel Blocker (`K-03A`, `K-07`):** seluruh cicilan `Sebagian` dalam 1 rantai (`originCommitmentId` / `originAdditionalWorkId`) dijumlahkan terlebih dahulu (`paidBasePoints`); saat bobot direvisi atasan atau tugas `Selesai`, selisih yang dicatat selalu `targetPointsByApprovedWeight - paidBasePoints`. Untuk tugas yang ditautkan ke `Blocker`, ambil `MAX(baseOutputPoints, blockerBasePoints)` sebagai poin dasar, lalu tambahkan `OVERTIME_BONUS` atau `HOLIDAY_WORK_BONUS` yang berstatus `APPROVED` secara terpisah (`K-07`).
- **Keterkaitan Hari Libur, Target Bulanan Dinamis, & Koreksi (`R-10`, `R-11`, `K-05`, `K-09`):** kalkulator target bulanan memakai acuan 20 hari kerja per bulan: `Math.round(Σ_segmen (hariKerjaAktifSegmen × (targetStandarSegmen / 20)))`, dengan `hariKerjaAktifSegmen` dihitung dari hari Senin–Jumat per segmen `organizational_assignments` dikurangi `CompanyHoliday`, `LeaveRequest (APPROVED)`, `BoundedExemption`, dan hari sebelum `startDate` karyawan (jika total `0` → status `EXEMPTED`). Validasi `isHolidayWorkClaim` di backend mengecek `dayCategory === 'HOLIDAY_OPTIONAL_WORK'` terhadap **tanggal aktual pengerjaan (`overtimeWorkDate || workDate`)** sehingga klaim kerja tanggal merah susulan di hari kerja berikutnya (`K-09`) tetap valid, sementara `REGULAR_WORKDAY`, `WEEKEND`, dan `HOLIDAY_EXPECTED_WORK` otomatis ditolak (serta ditolak bila `isOvertimeClaim === true`). Pada `CorrectionService` (Koreksi Material disetujui), sertakan penyesuaian bobot/selisih poin lewat entri `CORRECTION_REVERSAL` + entri baru.
- **Modul AI API Terpisah (`AiWeightRecommendationService` — Fase 4 / `K-08`):** membaca `AI_PROVIDER` (`gemini` | `deepseek`) dan `AI_API_KEY` dari environment server; mengirim konteks terstruktur `(function, jobTitle, taskText, work_weight_examples)` dengan `temperature = 0`, timeout 5 detik, cache 24 jam per hash `(function, jobTitle, normalizedTaskText)`, dan validasi JSON ketat (`recommendedWeight`, `confidence`, `reason`). Jika `AI_API_KEY` kosong, timeout, atau error, kembalikan status `FALLBACK_MANUAL` secara halus sehingga tugas diproses normal melalui **Mode 1** tanpa menggagalkan penyimpanan karyawan.
- **Cron Harian (`00:15 WIB`, `Asia/Jakarta`):** mencairkan poin PIC Blocker berstatus `RESOLVED` / `ACCEPTED_RISK` yang tidak di-`reopen` dalam 2 hari kerja langsung sebagai entri `APPROVED` pada `point_ledger_entries`, mengirim pengingat `PENDING_MANAGER_REVIEW` pada Hari Kerja ke-2 dan eskalasi Head/HRGA pada Hari Kerja ke-4 (`K-06`), serta menjalankan tutup buku `monthly_point_closings` pada Hari Kerja ke-3 bulan berikutnya.
