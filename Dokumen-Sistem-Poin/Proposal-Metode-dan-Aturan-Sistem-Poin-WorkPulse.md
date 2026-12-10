# Proposal Metode & Aturan Sistem Poin Performa — Dutamedia WorkPulse

**Disusun untuk:** Evaluasi & Persetujuan Pimpinan / Stakeholder PT Dutamedia Mandiri Pratama  
**Status Dokumen:** Draf Usulan v1.5 *(Telah Dilengkapi Pemisahan Jelas 3 Unsur Penilaian [Kesulitan, Prioritas Mendesak, & Tambahan Lembur +5 Tetap], Analisis Objektif AI vs Murni Aturan Pasti, Pengaman Anti-Penggelembungan Bobot Tanpa AI, Penyelarasan Penuh dengan Aturan & Kode WorkPulse Saat Ini, Matriks Kondisi Khusus, & Panduan Teknis Implementasi — belum diterapkan ke sistem sebelum disepakati)*  
**Tanggal:** 10 Desember 2026  

---

## Ringkasan 1 Menit

Sistem poin WorkPulse dirancang untuk menjawab **2 hal utama** sesuai arahan pada rapat sebelumnya:
1. **Mengukur hasil kerja nyata setiap hari** yang disertai bukti sebelum–sesudah (*Before–After*).
2. **Menghargai kecepatan merespons & menyelesaikan kendala (*blocker*)** sebelum masalah membesar, dengan perhitungan waktu kerja yang adil (`Mode Jam Kerja 09:00–17:00 WIB + Hari Libur` vs `Darurat 24/7`).

> **Catatan untuk Bapak/Ibu Stakeholder:**  
> Seluruh **angka poin, target, dan pengurangan** di dokumen ini adalah **angka usulan awal**. Nantinya semua angka dapat diubah sendiri oleh Manajemen/HRGA lewat menu **Kebijakan** tanpa perlu bantuan developer — dan perubahan aturan baru tidak pernah mengubah hasil poin hari-hari yang sudah lewat. Di **Bagian 9** tersedia **Lembar Persetujuan** (cukup centang **Setuju** atau tulis angka pengganti), dan di **Bagian 10** tersedia **Lampiran Teknis Implementasi** khusus untuk acuan tim pengembang.

---

## 1. Lima Prinsip Utama (Agar Adil & Tidak Bisa Diakali)

Agar sistem poin benar-benar membantu kinerja — bukan malah membuat karyawan malas, stres, atau mencari celah — seluruh aturan dibangun di atas 5 prinsip ini:

1. **Jujur melapor masalah tidak pernah dihukum.**  
   Karyawan yang melapor risiko **`YELLOW` / `RED`** atau membuka tiket **Blocker** sejak dini **tidak pernah dikurangi poinnya**. Yang dikurangi poinnya justru bila kendala disembunyikan sampai akhirnya gagal selesai di hari H.
2. **Dinilai dari kesulitan & dampak hasil, tanpa menghukum orang yang rajin.**  
   Karyawan yang cekatan menyelesaikan tugas **Berat** tetap mendapat poin penuh tugas **Berat**. Untuk tugas **Ringan**, karyawan rajin yang menyelesaikan banyak tugas nyata (apalagi penugasan mendadak dari atasan) **tetap mendapat poin penuh** — sementara pola mencurigakan (seperti memecah 1 pekerjaan kecil menjadi banyak tugas Ringan buatan sendiri) **ditahan dulu untuk diperiksa atasan**, bukan langsung diberi `0 poin`.
3. **Satu tugas punya satu total poin maksimal (seluruh poin berupa angka bulat).**  
   Pekerjaan yang berjalan beberapa hari tetap mendapat cicilan poin progres yang adil, tetapi total poinnya **tidak pernah melebihi nilai bobot tugas tersebut** — termasuk bila tugas dimulai dari *Pekerjaan Tambahan* lalu dilanjutkan ke esok harinya.
4. **Cuti, dispensasi, hari libur, karyawan baru, pindah jabatan, & peran tertentu dihitung secara adil.**  
   Target bulanan otomatis menyesuaikan jumlah hari kerja aktif. Direktur (`CEO`), System Admin, dan karyawan dengan **Dispensasi Permanen** tidak dibebani target poin bulanan.
5. **Seluruh perhitungan berbasis aturan pasti, manusia tetap penentu akhir, & tanpa peringkat adu skor.**  
   Seluruh perhitungan poin, pengurangan, dan tanda pengawasan inti berjalan menggunakan **aturan pasti yang jelas** *(tidak bergantung pada AI)*. Bila perusahaan memilih mengaktifkan fitur bantuan AI *(bersifat opsional — lihat analisis lengkap pada Bagian 5)*, perannya hanya sebatas memberi saran ukuran tugas dan **tidak pernah** memotong poin atau mengambil keputusan sendiri. Laporan tim juga **tidak menampilkan urutan peringkat #1–#N**, melainkan fokus pada pembinaan dan pemerataan beban kerja.

---

## 2. Target Poin Bulanan, Batas Tutup Buku, & Cara Membaca Rapor

### A. Usulan Target Poin Bulanan (3 Kelompok Sederhana)

Target tidak dibuat 1 angka sama rata karena beban kerja Magang, Staf, dan Pimpinan berbeda — namun cukup dibagi 3 kelompok agar tetap sederhana:

| Kelompok Peran | Usulan Target Bulanan *(20 Hari Kerja)* | Fokus Sumber Poin Utama |
|---|---|---|
| **Magang / Junior** | **350 poin / bulan** *(±17,5 poin/hari)* | Disiplin harian + penyelesaian tugas Ringan–Sedang |
| **Staf / Senior / Spesialis** | **500 poin / bulan** *(±25 poin/hari)* | Hasil kerja harian (Sedang–Berat) + bantuan rekan + disiplin |
| **Lead / Manager / Head / PM** | **500 poin / bulan** *(±25 poin/hari · ditinjau ulang di akhir Bulan ke-1 Masa Uji Coba)* | Keseimbangan antara tugas pribadi + **kecepatan tangani blocker tim & bantuan lintas divisi** |

- **Penyesuaian Target Sesuai Hari Kerja Aktif *(Pro-Rata Otomatis)*:**  
  `Target Bulan Ini = (Hari Kerja Aktif Karyawan ÷ Total Hari Kerja Efektif Bulan Itu) × Target Standar` *(dibulatkan ke angka bulat terdekat)*.  
  - `Total Hari Kerja Efektif Bulan Itu` = seluruh hari Senin–Jumat dikurangi **Hari Libur Kantor** yang terdaftar di menu Kebijakan.
  - `Hari Kerja Aktif Karyawan` = total hari kerja efektif bulan itu dikurangi hari **Cuti Resmi Disetujui**, hari **Dispensasi Resmi**, serta hari sebelum **tanggal aktif bergabung** *(bagi karyawan baru yang masuk di tengah bulan)*.
  - **Jika karyawan pindah jabatan di tengah bulan** *(mis. Magang diangkat jadi Staf di tanggal 11)*: target dihitung otomatis per potongan hari kerjanya *(mis. 8 hari target 350 = `140` + 12 hari target 500 = `300` → target bulan itu **`440 poin`**)*.
  - **Jika hari kerja aktif dalam sebulan = `0`** *(mis. cuti melahirkan penuh atau sakit/dispensasi sebulan penuh)*: status bulan tersebut otomatis **`Dikecualikan`** *(tidak pernah muncul `0%` atau dinilai Di Bawah Standar)*.
  - *Contoh:* Bulan berjalan memiliki **20 hari kerja efektif** (target standar 500 poin = 25 poin/hari). Jika staf mengambil **cuti resmi 4 hari**, hari kerja aktifnya 16 hari → targetnya otomatis **`16 × 25 = 400 poin`**. Jika karyawan baru aktif mulai tengah bulan (sisa 10 hari kerja), target bulan pertamanya otomatis **`250 poin`**.
- **Bagaimana dengan Kasus `0 Komitmen`?**  
  Memilih **`0 Komitmen`** di formulir pagi **tidak otomatis memotong target bulanan** *(agar tidak bisa dipakai mengurangi target sendiri, sekaligus supaya atasan langsung melihat bila ada anggota tim yang sedang menunggu tugas / beban kerjanya longgar)*. Jika pada hari tersebut karyawan mengikuti **pelatihan resmi / dinas luar**, HRGA/Admin mencatatnya sebagai **Dispensasi Resmi** sehingga target otomatis dipotong secara sah.
- **Aturan Tutup Buku Akhir Bulan (*Tepat Bulan & Tidak Berubah Mundur*):**  
  - Poin selalu dicatat pada **bulan sesuai tanggal kerjanya** *(tanggal EOD atau tanggal `Tandai Selesai & Tutup Tiket`)*, **bukan** tanggal poin otomatis sah. Jadi pekerjaan yang tuntas pada **30–31 Desember** dan baru otomatis sah pada **2 Januari** tetap masuk ke **Rapor Bulan Desember**.
  - Rapor bulanan resmi **dikunci permanen pada Hari Kerja ke-3 bulan berikutnya** *(setelah masa tunggu 2 hari kerja untuk pekerjaan tanggal 30–31 selesai)*. Setelah dikunci, rapor bulan lalu tidak pernah berubah mundur; bila ada banding, koreksi laporan, atau persetujuan Direktur yang baru putus setelah tanggal kunci, selisih poinnya dicatat sebagai penyesuaian di bulan berjalan.
  - Khusus tugas beberapa hari yang melewati ganti bulan *(mis. tgl 31 baru `Sebagian`, lalu `Selesai` tgl 2)*: poin `Sebagian` tgl 31 masuk **bulan lama**, sedangkan sisa poin `Selesai` tgl 2 masuk **bulan baru**.
- **Pengecualian Peran:** **Direktur (`CEO`)**, **System Admin**, dan karyawan berstatus **Dispensasi Permanen** dikecualikan dari target poin bulanan *(tetap memiliki akses penuh memantau rapor & memberi penyesuaian poin tim)*.

### B. Cara Membaca Rapor Poin Bulanan *(Individu & Rekap Tim untuk Manajemen)*

#### 1. Rapor Per Individu *(Untuk Karyawan & Atasan)*
Di akhir bulan, rapor **tidak hanya menampilkan 1 angka akhir**, melainkan **3 angka terpisah** agar manajemen langsung memahami duduk perkaranya:
- **Poin Kinerja (+):** total poin dari hasil kerja harian, penyelesaian blocker, bantuan lintas tim, disiplin, & lembur.
- **Pengurangan (-):** total pengurangan dari tidak mengisi laporan, tugas berlanjut tanpa kendala sah, keterlambatan blocker, atau menyembunyikan risiko.
- **Skor Bersih & Persentase Target:** `Skor Bersih = Poin Kinerja (+) - Pengurangan (-)`, lalu dibandingkan dengan Target Aktif bulanan *(jika di awal bulan Skor Bersih sementara bernilai minus, persentase target ditampilkan **`0%`** agar grafik tidak aneh, sementara angka Skor Bersih tetap tampil jujur)*:

| Pencapaian Target | Kategori Status Performa | Makna Praktis bagi Manajemen |
|---|---|---|
| **≥ 110%** | **Sangat Baik *(Melebihi Target)*** | Kontribusi menonjol / kandidat apresiasi |
| **95% – 109%** | **Baik *(Memenuhi Target)*** | Kinerja sehat & sesuai standar perusahaan |
| **75% – 94%** | **Perlu Pembinaan *(Coaching)*** | Perlu diskusi 1-on-1 untuk cek hambatan atau beban kerja |
| **< 75%** | **Di Bawah Standar** | Perlu evaluasi khusus oleh Head & HRGA |

#### 2. Tabel Rekap Tim & Beban Kerja *(Khusus Head Divisi, HRGA, & Direktur — Tanpa Peringkat Adu Skor)*
Selain melihat rapor per individu, **Head Divisi** *(khusus anggota divisinya)* serta **Direktur & HRGA** *(lintas seluruh divisi)* memiliki **Tabel Rekap Poin Tim** dalam 1 layar yang menampilkan: `Nama`, `Divisi`, `Poin Kinerja (+)`, `Pengurangan (-)`, `Skor Bersih`, `Target Bulan Ini`, `% Pencapaian`, **`Komposisi Ukuran Tugas (S / M / L / XL)`**, dan `Status Performa` — lengkap dengan filter periode (bulanan/kuartalan) serta tombol ekspor laporan. **Daftar ini diurutkan alfabetis per nama atau per divisi (tidak pernah menampilkan peringkat #1, #2, #3).**

---

## 3. Aturan Penambahan Poin (+) — Dari Mana Poin Didapat?

Poin berasal dari **4 sumber utama** yang semuanya tercatat otomatis dengan bukti di WorkPulse:

### Sumber A — Hasil Kerja Harian *(Komitmen Pagi & Pekerjaan Tambahan)*

Agar adil untuk semua divisi, penilaian hasil kerja memisahkan **2 hal**: **Ukuran Kesulitan Tugas** (poin dasar) dan **Tingkat Prioritas** (tambahan jika mendesak & tuntas sesuai target).

#### 1. Poin Dasar Berdasarkan Ukuran Kesulitan Tugas

| Ukuran | Poin Dasar | Ciri Utama Pekerjaan | Contoh Nyata Lintas Divisi |
|---|---|---|---|
| **Ringan (S)** | **+5** | Rutin, langkah jelas, langsung dikerjakan sendiri tanpa koordinasi rumit | • *IT:* Perbaiki teks/label tombol, ubah pengaturan kecil<br>• *Finance:* Cek & verifikasi 1–3 bukti transaksi sederhana<br>• *HRGA/Admin:* Buat surat keterangan standar, input data cuti<br>• *Sales/Konten:* Follow-up rutin klien, revisi kecil 1 materi |
| **Sedang (M)** | **+10** | Butuh analisis/pengerjaan bertahap, menghasilkan 1 hasil kerja utuh | • *IT:* Buat 1 halaman formulir + validasi, perbaiki bug modul tertentu<br>• *Finance:* Rekap laporan mingguan, proses penagihan (*invoice*) klien<br>• *HRGA/Admin:* Seleksi & jadwalkan wawancara kandidat, kelola pengadaan<br>• *Sales/Konten:* Susun penawaran harga klien, buat 1 paket desain/materi |
| **Berat (L)** | **+20** | Rumit, menyentuh beberapa bagian/data, berdampak besar pada target proyek/divisi | • *IT:* Integrasi API pihak ketiga + pengujian alur penuh<br>• *Finance:* Rekonsiliasi & tutup buku bulanan, penyusunan laporan pajak<br>• *HRGA/Admin:* Penyusunan kontrak/NDA rumit, audit kepatuhan bulanan<br>• *Sales/Konten:* Presentasi & negosiasi proposal tender besar klien |
| **Sangat Berat (XL)** | **+30** | Risiko tinggi, lintas divisi, atau hasil kerja penting bagi perusahaan/klien | • *IT:* Bangun arsitektur modul inti baru, rilis besar produksi / tangani insiden kritis<br>• *Finance/Legal:* Audit keuangan tahunan, penyelesaian sengketa kontrak besar<br>• *Delivery/Sales:* Penyelamatan proyek klien berisiko tinggi lintas tim |

- **Panduan Contoh Nyata per Divisi:** Contoh di tabel atas merupakan ilustrasi umum lintas pekerjaan. Saat diterapkan di WorkPulse, setiap karyawan langsung melihat **3–5 contoh nyata khusus divisinya sendiri** di samping formulir pengisian *(disepakati setiap Head Divisi bersama HRGA sebelum Masa Uji Coba dimulai, dengan contoh umum di atas sebagai cadangan bila suatu divisi belum mengisi)*.
- **Aturan Adil untuk Banyak Tugas `Ringan (S)` & `Pekerjaan Tambahan` (*Tanpa Hukuman 0 Poin!*):**  
  Supaya karyawan rajin tidak patah semangat ketika sisa jam kerjanya masih banyak — sekaligus tetap menutup celah memecah 1 tugas kecil menjadi banyak tugas Ringan — sistem membedakan tugas tambahan berdasarkan penyebabnya:
  1. **Tugas tambahan dari atasan atau insiden kritis** (*`Penugasan Baru dari Atasan`* yang wajib memilih nama atasan penugas, serta *`Perbaikan Error / Bug Kritis`*): **selalu mendapat poin penuh (`+5` untuk Ringan, dst.)**, **tidak diblokir oleh batas 5 Pekerjaan Tambahan buatan sendiri** *(batas maksimal total 10 Pekerjaan Tambahan/hari)*, dan **tidak mengurangi** hak poin untuk 3 komitmen pagi.
  2. **Tugas buatan sendiri oleh karyawan** *(3 komitmen pagi + maksimal 5 Pekerjaan Tambahan buatan sendiri per hari dengan alasan `Pengalihan Prioritas Kerja`, `Lainnya`, `Tugas Terlewat Dicatat Pagi`, atau `Komitmen Pagi Terlewat`)*: sampai **5 tugas Ringan buatan sendiri per hari** *(mis. 3 komitmen pagi + maks. 2 tugas tambahan buatan sendiri)* langsung mendapat **`+5 poin penuh`** dan **otomatis sah dalam 2 hari kerja** seperti biasa.
  3. **Tugas Ringan buatan sendiri ke-6 dan seterusnya dalam 1 hari, ATAU ≥ 3 tugas Ringan untuk topik/proyek yang sama dalam 1 hari:** poinnya **tidak hangus menjadi `0`**, melainkan **ditahan sementara untuk diperiksa dan disetujui atasan dulu** *(tidak ikut otomatis sah)*. Jika memang benar pekerjaan berbeda yang nyata → atasan klik **Setuju** → karyawan **tetap menerima `+5 poin penuh`**. Jika ternyata memecah 1 pekerjaan kecil demi memperbanyak poin → atasan mengubah bobotnya ke nilai yang sebenarnya.
  4. **Khusus alasan `Tugas Terlewat Dicatat Pagi` & `Komitmen Pagi Terlewat`:** karyawan tetap menerima poin dasar `S/M/L/XL` agar hasil kerjanya tetap tercatat jujur, **tetapi tidak berhak Bonus Prioritas Tinggi maupun Tambahan Lembur** *(serta tetap terkena aturan `No Submission` pagi bila tidak ada Cuti/Dispensasi Resmi atau Klarifikasi yang disetujui)*.
- **Manfaat Tambahan (*Pengukur Beban Kerja*):** Sebaran ukuran **`S / M / L / XL`** otomatis memperkaya tab **Beban Kerja Tim** di Laporan Eksekutif untuk membedakan tim yang bebannya padat (`L/XL` menumpuk) vs yang masih longgar.

#### 2. Bonus Prioritas *(Memisahkan Kesulitan dengan Mendesaknya Tugas)*
Karyawan dapat menandai tugas sebagai **Normal** atau **Prioritas Tinggi / Mendesak** *(tenggat klien dekat, perintah mendesak atasan, atau menahan tim lain)*:

| Tingkat Prioritas | Tambahan Poin *(cair saat tuntas sesuai target)* | Definisi Tepat Waktu & Pengaman |
|---|---|---|
| **Normal** | `+0` *(memakai poin dasar)* | **Pilihan bawaan untuk tugas harian biasa; tidak dibatasi jumlahnya per hari.** |
| **Prioritas Tinggi / Mendesak** | **+5 poin** *(untuk S / M)*<br>**+10 poin** *(untuk L / XL)* | • **Syarat Tepat Waktu:** status `Selesai` pada **hari yang sama** (`Carry-Over = 0`) untuk `S/M`, atau **maksimal `Carry-Over · Hari ke-1`** *(total 2 hari kerja)* untuk `L/XL` — atau tetap sah bila tertahan **Blocker aktif yang sah**.<br>• **Dinilai dari hari selesainya tugas, bukan dari jam kirim Evaluasi Sore:** selama tugas selesai sesuai target hari dan Evaluasi Sore tetap dikirim hari itu sebelum formulir terkunci pukul `21:00 WIB`, Bonus Prioritas Tinggi tetap cair meskipun Evaluasi Sore dikirim melewati batas jam tepat waktu sore *(baru tidak cair bila melewati target hari tanpa Blocker aktif, atau tidak mengirim Evaluasi Sore sampai formulir terkunci `21:00 WIB`)*.<br>• **Batas pilihan harian:** maksimal **2 komitmen Prioritas Tinggi per hari** untuk pilihan sendiri. Tugas dari **`Penugasan Baru dari Atasan`**, terkait **Blocker kritis**, maupun **`Perbaikan Error / Bug Kritis`** *(otomatis berstatus Prioritas Tinggi)* boleh melampaui batas 2 ini.<br>• **Terpisah dari lembur:** murni menghargai sifat mendesaknya tugas — berbeda dengan **Tambahan Lembur (`+5`)** di Sumber D yang menghargai waktu kerja di luar jam kantor (`09:00–17:00 WIB`) atau hari libur, sehingga keduanya dapat dihitung bersama bila tugas mendesak memang dikerjakan saat lembur.<br>• *Contoh:* Perbaiki salah nominal pembayaran sebelum demo klien → **Ringan (+5) + Prioritas Tinggi (+5) = +10 poin**. |

#### 3. Aturan Status `Sebagian` *(Satu Total Maksimal per Tugas & Semua Angka Bulat)*
Pekerjaan besar kadang belum tuntas dalam 1 hari — atau terpotong karena ada tugas mendadak dari atasan (`Additional Work`). Agar usaha nyata yang ada buktinya tetap dihargai **tanpa bisa diklaim berkali-kali**, setiap tugas memakai **1 total poin maksimal** dengan rincian cicilan bilangan bulat *(tetap dihitung sebagai 1 tugas yang sama — tidak mulai dari nol lagi — termasuk bila dimulai dari `Additional Work` lalu dilanjutkan ke `Komitmen Pagi` di hari berikutnya)*:

| Ukuran Tugas | Total Maksimal | Hari 1 `Sebagian` *(+ bukti progres)* | Hari 2 `Sebagian` *(+ bukti baru)* | Hari 3+ `Sebagian` *(batas cicilan penuh)* | Saat Akhirnya `Selesai` *(+ bukti akhir)* | Total Tetap |
|---|---|---|---|---|---|---|
| **Ringan (S)** | **5** | **+2** *(1x saja)* | `+0` | `+0` | **+3** *(sisa)* | **5 poin** |
| **Sedang (M)** | **10** | **+3** *(30%)* | **+3** *(30%)* | `+0` | **+4** *(sisa 40%)* | **10 poin** |
| **Berat (L)** | **20** | **+6** *(30%)* | **+6** *(30%)* | `+0` | **+8** *(sisa 40%)* | **20 poin** |
| **Sangat Berat (XL)** | **30** | **+9** *(30%)* | **+9** *(30%)* | `+0` | **+12** *(sisa 40%)* | **30 poin** |

- **Jika langsung `Selesai` di Hari ke-2 *(tanpa cicilan `Sebagian` Hari ke-2)*:** sistem langsung mencairkan seluruh sisa poinnya agar total tetap penuh *(contoh tugas Berat: Hari 1 `Sebagian (+6)`, lalu Hari 2 langsung `Selesai (+14)` → total tetap **20 poin**)*.
- **Bonus Prioritas Tinggi** baru cair ketika tugas benar-benar **`Selesai`** memenuhi syarat tepat waktu *(tidak ikut dicicil di `Sebagian`)*.
- **Bagaimana jika tugas yang sudah dicicil `Sebagian` lalu `Dibatalkan` atau `Tidak Dilanjutkan` keesokan harinya?**
  - Bila dibatalkan/dihentikan secara sah *(pengalihan prioritas atasan, perubahan permintaan klien, atau hal di luar kendali)*: cicilan poin progres yang sudah cair **tetap menjadi hak karyawan (tidak hangus)**, ditambah poin penuh dari pekerjaan mendadak yang ia kerjakan.
  - **Pengaman anti-curang:** agar tidak ada yang sengaja mengambil 3 tugas `XL`, melapor `Sebagian (+27)` tiap hari lalu besok selalu membatalkannya tanpa alasan sah, setiap tugas yang sudah mendapat cicilan `Sebagian` lalu diubah ke **`Dibatalkan` / `Tidak Dilanjutkan`** otomatis masuk **Daftar Sorotan Atasan** *(atasan dapat membatalkan cicilan poinnya bila tidak ada dasar pembatalan yang sah, dan ≥ 3 kejadian/bulan tanpa instruksi atasan ditandai ke Head & HRGA)*.

---

### Sumber B — Kecepatan Respons & Penyelesaian Blocker *(Fokus Utama #2)*

Seluruh perhitungan ketepatan waktu di bawah ini menggunakan **Mesin Jam Kerja Adil (Gelombang 3)**: tiket **Mode Jam Kerja (`09:00–17:00 WIB`, Senin–Jumat)** otomatis melewati malam, akhir pekan, & Hari Libur Kantor, sedangkan tiket **Darurat 24/7** berjalan non-stop. Waktu jeda sah (vendor/klien/prasyarat) tidak pernah mengurangi batas waktu.

| Peran & Kejadian | Usulan Poin *(Angka Bulat)* | Syarat & Aturan Pengaman |
|---|---|---|
| **PIC Menyelesaikan Blocker Sebelum Lewat Batas Waktu** | • `Low`: **+8** · `Medium`: **+12**<br>• `High`: **+20** · `Critical`: **+30** | • **Poin cair saat Pelapor klik `Tandai Selesai & Tutup Tiket`** *(mencegah tiket palsu)*.<br>• **Pengaman Pelapor Lupa:** jika PIC sudah klik `Selesaikan` dan Pelapor tidak klik `Kembalikan Tiket` dalam **2 hari kerja**, poin PIC **otomatis cair**.<br>• Jika Pelapor klik **`Kembalikan Tiket`**, pencairan batal (`0`) dan penanganan dilanjutkan sampai benar-benar tuntas. |
| **Bonus Cepat Tanggap** *(mencegah masalah membesar)* | • `Low / Medium`: **+5 ekstra**<br>• `High / Critical`: **+10 ekstra** | Diberikan jika PIC merespons cepat dan tiket tuntas dalam **≤ 50% batas waktu aktif** *(berdasarkan waktu kerja efektif Mode Jam Kerja atau Darurat 24/7)*. |
| **PIC Menuntaskan Blocker Setelah Lewat Batas Waktu** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | Pengurangan keterlambatan tetap tercatat terpisah di kolom Pengurangan, tetapi PIC tetap terdorong menuntaskan kendala secepatnya sampai beres. |
| **PIC Menyelesaikan Sementara via `Lanjut dengan Mitigasi`** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | • Poin cair saat Pelapor klik `Tandai Selesai & Tutup Tiket` — **atau otomatis cair jika Pelapor tidak klik `Kembalikan Tiket` dalam 2 hari kerja** *(sama dengan pengaman `Selesaikan`; jika dikembalikan, pencairan batal `0`)*. |
| **Rekan Menuntaskan via `Beri Bantuan` (`Tandai Selesai & Tutup Tiket`)** | • **Sebelum lewat batas waktu:** setara poin dasar PIC (**`Low +8 · Med +12 · High +20 · Crit +30`**) **+ Bonus Lintas Divisi `+5`** *(khusus jika divisi penolong ≠ divisi pelapor)*<br>• **Sudah lewat batas waktu:** **50% poin dasar** *(tanpa Bonus Lintas Divisi)* | • Menghargai kolaborasi lintas divisi (`High` lintas divisi tepat waktu = **`+25`**) tanpa melampaui PIC Cepat Tanggap (`+30`) dan tanpa celah mengumpulkan poin dari tiket lewat batas waktu.<br>• Jika dituntaskan rekan lain, PIC utama tidak mendapat poin penuntasan ganda, namun terbebas dari pengurangan keterlambatan bila tiket tuntas tepat waktu.<br>• **Anti-Kolusi:** pelapor tidak bisa membantu tiketnya sendiri; pasangan pelapor–penolong yang sama ≥ 4x/bulan otomatis ditandai untuk pemeriksaan Head/HRGA. |
| **Rekan Membantu Sebagian (`Terima Bantuan (Membantu Sebagian)`)** | • **+5 poin** *(bila diklik `Terima Bantuan (Membantu Sebagian)` oleh pelapor)*<br>• **`0` poin** *(bila diklik `Kembalikan Tiket`)* | • **Maksimal 1× (`+5 poin`) per penolong per tiket**, dan **maksimal 2 orang penolong berbeda per tiket** *(mencegah banyak orang mengambil `+5` beramai-ramai di 1 tiket)*.<br>• **Anti-Dobel Tuntas:** jika penolong yang sama akhirnya menuntaskan tiket tersebut, sistem hanya menambahkan selisihnya (`poin tuntas - 5`). |

- **Anti-Poin Dobel (Komitmen Pagi / Pekerjaan Tambahan ↔ Blocker):** Jika PIC menautkan tiket Blocker yang sedang ia tangani ke dalam **Komitmen Pagi** atau **Pekerjaan Tambahan**, poin dari 1 pekerjaan yang sama **tidak pernah dihitung dua kali** — sistem otomatis mengambil **nilai tertinggi** *(mis. poin penyelesaian Blocker + Bonus Cepat Tanggap)*.
- **Jika PIC Berganti di Tengah Jalan / Tiket Dihapus:** Poin penuntasan menjadi hak **PIC yang benar-benar menuntaskan tiket**. Jika tiket telanjur lewat batas waktu karena PIC sebelumnya lalai lalu dialihkan ke atasan/PIC pengganti, pengurangan keterlambatan **hanya melekat pada PIC yang bertanggung jawab saat batas waktu terlewati** *(bukan menghukum PIC pengganti)*. Jika tiket dihapus pelapor sebelum selesai, PIC mendapat `0` poin & `0` pengurangan *(rekan yang sempat diberi `Membantu Sebagian +5` sebelumnya tetap aman)*.

---

### Sumber C — Disiplin Check-In Harian

| Kejadian | Usulan Poin | Catatan |
|---|---|---|
| **Morning Commitment & EOD Outcome tepat waktu (`ON-TIME`)** lengkap dengan bukti | **+2 poin / hari** *(maks. ±40 poin/bulan)* | • **Usulan batas tepat waktu EOD:** **`18:00 WIB`** *(dapat diubah Manajemen di menu Kebijakan)* agar karyawan yang bekerja penuh sampai jam pulang `17:00 WIB` punya waktu wajar mengunggah bukti *After*.<br>• **Pengecualian lembur:** selama **Komitmen Pagi tepat waktu**, jika pada hari itu karyawan mencatat Pekerjaan Tambahan berstatus **Lembur / Perbaikan Error Kritis** dan mengirim Evaluasi Sore sebelum jam kunci `21:00 WIB`, ia **tetap berhak `+2` poin disiplin**.<br>• Jika salah satu sesi dikirim melewati jam tepat waktu tetapi masih sebelum jam kunci *(status terlambat biasa)*, poin disiplin hari itu **`0` (tidak dikurangi penalti)**. Hari `No Submission` yang pengurangannya dibatalkan lewat Klarifikasi disetujui tetap tidak mendapat `+2` tepat waktu. |

---

### Sumber D — Tambahan Lembur *(Pengorbanan Waktu di Luar Jam Kantor & Hari Libur)*

Agar adil untuk semua ukuran tugas dan setiap angkanya jelas asalnya, sistem memisahkan tegas **3 unsur yang berbeda**: (1) **kesulitan tugas** dihargai di Poin Dasar (`+5/+10/+20/+30`), (2) **sifat mendesaknya tugas** dihitung di Bonus Prioritas Tinggi (`+5/+10`, termasuk otomatis untuk `Perbaikan Error / Bug Kritis`), dan (3) **pengorbanan waktu di luar jam kantor / hari libur** dihargai dengan **1 angka tetap `+5 poin`** yang langsung ditambahkan ke poin tugas *(karena nilai waktu malam atau hari libur setiap karyawan sama berharganya)*.

| Kejadian | Usulan Poin | Syarat & Pengaman |
|---|---|---|
| `Additional Work` dengan centang **`Klaim Lembur`** *(pekerjaan nyata yang dikerjakan di luar jam kantor `09:00–17:00 WIB` atau pada Sabtu/Minggu/Hari Libur Kantor — baik tugas biasa maupun `Perbaikan Error / Bug Kritis` di luar jam kerja, selesai + bukti After)* | **Tambahan Lembur:** **`+5 poin` tetap** *(berlaku sama untuk semua ukuran `S / M / L / XL`, langsung ditambahkan di atas Poin Dasar + Bonus Prioritas Tinggi bila mendesak/error kritis)* | • **Cara pencatatan lembur:** lembur sebelum EOD dikirim & sebelum jam kunci `21:00 WIB` dicatat pada hari yang sama; lembur yang terjadi **setelah EOD hari itu ditutup, lewat `21:00 WIB`, atau pada Sabtu/Minggu/Hari Libur Kantor** dicatat pada **hari kerja berikutnya** sebagai `Additional Work` dengan centang `Klaim Lembur` + keterangan tanggal & jam pengerjaan + bukti *After* *(poin dicatat pada bulan hari kerja pencatatan agar tidak mengubah tutup buku bulan lalu)*.<br>• **Wajib disertai keterangan singkat** (waktu & instruksi) dan otomatis masuk **Daftar Sorotan Atasan** untuk diperiksa faktanya.<br>• **Tidak berlaku** untuk alasan `Tugas Terlewat Dicatat Pagi` / `Komitmen Pagi Terlewat`. |

#### Ringkasan Perhitungan 3 Unsur *(Kesulitan + Mendesak + Lembur)*

| Ukuran Tugas | Jam Kerja Normal | Jam Kerja + Prioritas Tinggi / Error Kritis | Lembur Biasa *(Di Luar Jam Kerja)* | Lembur + Prioritas Tinggi / Error Kritis |
|---|---|---|---|---|
| **Ringan (`S`)** | `5` | `5 + 5` = **`10`** | `5 + 5` = **`10`** | `5 + 5 + 5` = **`15`** |
| **Sedang (`M`)** | `10` | `10 + 5` = **`15`** | `10 + 5` = **`15`** | `10 + 5 + 5` = **`20`** |
| **Berat (`L`)** | `20` | `20 + 10` = **`30`** | `20 + 5` = **`25`** | `20 + 10 + 5` = **`35`** |
| **Sangat Berat (`XL`)** | `30` | `30 + 10` = **`40`** | `30 + 5` = **`35`** | `30 + 10 + 5` = **`45`** |

---

## 4. Aturan Pengurangan Poin (-) — Kapan Poin Dikurangi?

Pengurangan poin membedakan secara tegas antara **lupa satu kali**, **tugas macet tanpa kendala sah**, dan **pelanggaran integritas**.

| No | Kejadian Pemicu | Usulan Pengurangan | Aturan Keadilan & Pengaman |
|---|---|---|---|
| **1** | **Tidak Mengisi Laporan Harian (`No Submission`)** *(tanpa cuti resmi atau dispensasi)* | • **Hari kejadian ke-1** di bulan itu: **0 poin** *(Pengingat saja)*<br>• **Hari kejadian ke-2 dst.:**<br>&nbsp;&nbsp;- Lupa salah satu (Pagi atau Sore saja): **-5 poin**<br>&nbsp;&nbsp;- Kosong keduanya seharian: **-10 poin** | Pengurangan otomatis **dibatalkan** bila HRGA/Admin mencatat **Cuti Resmi / Dispensasi Resmi** untuk tanggal tersebut, atau bila karyawan mengajukan **Klarifikasi / Banding (2 Hari Kerja)** dengan bukti alasan mendesak yang sah dan disetujui Atasan/HRGA *(tetap tanpa Bonus Disiplin `+2`)*. Adapun **Koreksi Pagi / Koreksi Sore** tetap khusus untuk memperbaiki isi laporan yang sudah dikirim *(menghitung ulang selisih poin hasil kerjanya)* dan tidak dapat dipakai membuat laporan kosong. Pengiriman laporan yang melewati jam tepat waktu tetapi masih sebelum jam kunci `21:00 WIB` **tidak** dikenai pengurangan ini. |
| **2** | **Tugas Berlanjut (`Carry-Over`) Berulang Tanpa Kendala/Blocker Sah** *(mengacu langsung pada lencana `Carry-Over · Hari ke-N` di layar)* | • **Tanpa progres (`Belum Selesai`):** mulai **`Carry-Over · Hari ke-1`** *(hari kerja ke-2)* untuk `Prioritas Tinggi`, atau mulai **`Carry-Over Berulang · Hari ke-2`** *(hari kerja ke-3)* untuk `Normal` → **-5 poin / hari lanjutan**<br>• **Dengan bukti progres baru (`Sebagian`):** `Ringan/Sedang` mulai **`Carry-Over Berulang · Hari ke-2`** *(hari kerja ke-3)*; `Berat/Sangat Berat` diberi ruang wajar s.d. `Hari ke-2` *(total 3 hari kerja)*, baru kena **-5 poin / hari** mulai **`Carry-Over Berulang · Hari ke-3`** *(hari kerja ke-4+)* | Jika tertahan **tiket Blocker aktif** atau jeda eksternal/prasyarat yang sah → **dibebaskan dari pengurangan (`0`)**. Hari Cuti Resmi, Dispensasi, & Hari Libur Kantor **tidak pernah** dihitung menambah hari keterlambatan. |
| **3** | **Blocker Lewat Batas Waktu Penanganan Tanpa Jeda Sah** *(sesuai Mode Jam Kerja vs Darurat 24/7)* | PIC membiarkan tiket aktif melewati target batas waktu **(1 kali per tiket saat batas waktu terlewati)**:<br>• `Low`: **-5** · `Medium`: **-10**<br>• `High`: **-15** · `Critical`: **-25**<br>• **Jeda Kondisi Internal *(jeda kendala internal perusahaan dengan janji tanggal lanjut)* lewat janji (`Estimasi Jeda Lewat` > 24 jam kerja tanpa pembaruan):** **-10 poin** *(1 kali per kejadian jeda yang lewat janji)* | Tidak berulang setiap hari. Malam hari, akhir pekan, Hari Libur Kantor (untuk Mode Jam Kerja), serta waktu jeda sah tidak pernah dihitung sebagai keterlambatan. Saat PIC sakit/cuti mendadak, tiket dijeda atau dialihkan agar tidak menghukum secara tidak adil. |
| **4** | **Menyembunyikan Risiko / Blocker *(Pelanggaran Integritas)*** | • Dampak skala tugas / internal tim: **-25 poin** *(ditetapkan Head Divisi)*<br>• Dampak skala klien / produksi / keuangan: **-50 poin** *(diajukan Head Divisi, baru memotong saldo setelah **disetujui Direktur**)* | **Pemicu otomatis peringatan *Indikasi Risiko Disembunyikan* (hanya untuk diperiksa atasan, tidak pernah memotong otomatis):** pada **rantai tugas berlanjut yang sama**, tugas dilaporkan **`GREEN` minimal 2 hari kerja berturut-turut** tanpa pernah `YELLOW`/`RED` dan tanpa Blocker aktif, lalu di hari berikutnya (Hari ke-3+) tiba-tiba berubah menjadi **`Belum Selesai` / `Dibatalkan` dengan status `RED`** atau mendadak menautkan **Blocker `High`/`Critical`**. Tugas 1 hari yang gagal mendadak tidak memicu peringatan ini. Jika hasil pemeriksaan membuktikan memang kendala mendadak di luar kendali, atasan cukup klik **`Tutup Peringatan (Wajar)`** (`0` pengurangan). |
| **5** | **Bukti Palsu, Sengaja Memecah/Memanipulasi Bobot Berulang, atau Blocker Mengada-ada** | Poin tugas terkait dibatalkan + **-20 poin** | Termasuk bila seseorang sengaja membuka tiket Blocker mengada-ada sekadar menghindari pengurangan *Carry-Over*. Wajib verifikasi Head Divisi & tercatat permanen di Catatan Riwayat Poin Permanen. |

---

## 5. Cara Menentukan Ukuran Tugas, Analisis Kebutuhan AI vs Murni Aturan Pasti, & Alur Hemat Waktu Atasan

### A. Alur Harian 3 Langkah *(Cepat ≤ 3 Menit & Hemat Waktu Atasan)*

Agar pengisian tetap cepat (**≤ 3 menit**) dan atasan **tidak terbebani klik setuju puluhan tugas setiap hari**, alurnya dibuat 3 langkah simpel:

1. **Saat Isi Morning / Additional Work (Karyawan):**  
   Karyawan memilih ukuran `Ringan (S) / Sedang (M) / Berat (L) / Sangat Berat (XL)` & Prioritas (`Normal / Prioritas Tinggi`) dengan melihat **tabel contoh nyata khusus divisinya** yang langsung ditampilkan di samping formulir. *(Jika Pimpinan memilih mengaktifkan Opsi 2 Bantuan AI di bawah, tersedia pula tombol opsional `Sarankan Bobot (AI)` yang memberikan saran ukuran + 1 kalimat alasan secara instan.)*
2. **Saat EOD Sore (Poin Sementara Tercatat):**  
   Begitu karyawan mengirim EOD (`Selesai` atau `Sebagian`) lengkap dengan bukti *After*, poin sementara langsung muncul di catatan karyawan.
3. **Otomatis Sah dalam 2 Hari Kerja (Hemat Waktu Atasan!):**  
   - **Mengapa dipilih 2 hari kerja?** Karyawan biasanya mengirim laporan menjelang atau setelah jam pulang kerja (`16:30–21:00 WIB`), saat atasan sedang rapat atau sudah selesai jam kerja. Waktu tunggu **2 hari kerja berikutnya** *(tidak termasuk Sabtu, Minggu, dan tanggal merah)* memberi ruang cukup bagi atasan yang sibuk (besok & lusa) untuk mengecek jika ada yang keliru — tanpa membuat poin karyawan menggantung terlalu lama sampai seminggu.
   - **Untuk 95% pekerjaan normal (`S, M, L, XL`):** atasan **tidak perlu mengklik setuju satu per satu** — bila lewat 2 hari kerja tidak ada koreksi, poin otomatis menjadi sah permanen.
   - **Dua jenis pemeriksaan khusus untuk atasan:**
     - **1. Wajib Diperiksa & Disetujui Atasan Dulu *(TIDAK ikut otomatis sah)*:**
       1. Tugas **`Ringan (S)` buatan sendiri ke-6 dan seterusnya** dalam 1 hari,
       2. Terdapat **≥ 3 tugas `Ringan (S)` untuk topik/proyek yang sama** dalam 1 hari.  
       *(Pengaman anti-macet: sistem mengirim pengingat ke atasan di Hari Kerja ke-2; jika atasan sedang cuti otomatis dialihkan ke Reviewer Sementara, dan jika lewat 5 hari kerja belum direspons akan naik ke Head Divisi / HRGA agar hak karyawan rajin tidak pernah menggantung.)*
     - **2. Tanda Sorotan Khusus *(tetap otomatis sah 2 hari kerja bila atasan menilai wajar, cukup koreksi jika keliru)*:**
       1. Tugas berukuran **`Sangat Berat (XL)`**,
       2. **Pola Ukuran Tugas Tidak Wajar *(pengaman anti-penggelembungan tanpa AI)*:** menyelesaikan **≥ 2 tugas `Berat (L)` baru dalam 1 hari yang sama** *(bukan tugas lanjutan dari hari sebelumnya)*, **atau** dalam 1 minggu *(min. 5 tugas)* porsi tugas **`Berat (L) + Sangat Berat (XL)` buatan sendiri melebihi 60%**,
       3. Klaim **Lembur** (`Additional Work`),
       4. Tugas yang sudah mendapat cicilan **`Sebagian`** lalu keesokan harinya dipilih **`Dibatalkan` / `Tidak Dilanjutkan`**,
       5. Pasangan **`Beri Bantuan` berulang ≥ 4x/bulan** atau peringatan **Indikasi Risiko Disembunyikan** *(rantai tugas sama `GREEN` ≥ 2 hari kerja berturut-turut tanpa Blocker, lalu Hari ke-3+ tiba-tiba gagal `RED` atau menautkan Blocker `High`/`Critical` — dideteksi otomatis dari catatan riwayat WorkPulse, tanpa AI)*,
       6. *(Khusus jika Opsi 2 Bantuan AI diaktifkan)* Pilihan ukuran karyawan **lebih tinggi dari saran AI**.

### B. Analisis Mendalam: Apakah Sistem Poin Membutuhkan AI atau Cukup Murni Aturan Pasti?

Sebelum sistem poin mulai dibangun, pertanyaan paling penting untuk diputuskan bersama Pimpinan adalah: **apakah sistem poin WorkPulse benar-benar wajib memakai AI, atau cukup memakai aturan pasti tanpa AI?** Pertanyaan ini sangat menentukan tingkat kerumitan pengerjaan, biaya bulanan, kerahasiaan data teks pekerjaan, dan cara pemeliharaannya ke depan.

#### 1. Fakta Pembagian Kerja Sistem: 95%+ Aturan Pasti vs 1 Titik Opsional AI
Jika seluruh isi dokumen ini dibedah satu per satu, pembagian kerjanya sangat tegas:
- **Seluruh inti sistem poin (lebih dari 95% fitur) berjalan 100% menggunakan aturan pasti — tidak membutuhkan AI sama sekali:**
  - Perhitungan poin dasar `S / M / L / XL`, Bonus Prioritas Tinggi, dan cicilan status `Sebagian` lintas *Pekerjaan Tambahan* → *Komitmen Pagi*.
  - Penanganan banyak tugas Ringan (`Penugasan Baru dari Atasan` & `Perbaikan Error / Bug Kritis` selalu penuh; buatan sendiri ke-1 s.d. ke-5 otomatis sah; ke-6+ atau ≥ 3 topik sama ditahan `Menunggu Pemeriksaan Atasan` beserta pengingat & eskalasinya).
  - Seluruh aturan poin Blocker & `Beri Bantuan` (perhitungan `Mode Jam Kerja` vs `Darurat 24/7`, Bonus Cepat Tanggap ≤ 50% waktu, Bonus Lintas Divisi, batas 2 penolong sebagian, anti-poin dobel, alih PIC, dan buka ulang tiket).
  - Bonus Disiplin Harian, Tambahan Lembur (`+5` tetap), seluruh **5 jenis Pengurangan Poin**, penyesuaian target cuti/dispensasi/pindah jabatan, tutup buku Hari Kerja ke-3, rapor 3 angka, tabel rekap tim, hak klarifikasi 2 hari kerja, dan **5 tanda sorotan inti atasan** *(termasuk Pola Ukuran Tugas Tidak Wajar serta deteksi Indikasi Risiko Disembunyikan yang murni membaca catatan riwayat WorkPulse)*.
- **Satu-satunya titik yang memakai AI** hanyalah 1 fitur bantu: membaca kalimat bebas deskripsi tugas yang diketik karyawan untuk menyarankan ukuran `Ringan / Sedang / Berat / Sangat Berat` (`Sarankan Bobot (AI)`), serta menandai bila karyawan memilih ukuran lebih tinggi dari saran AI tersebut.

#### 2. Mengapa 1 Fitur Pembaca Kalimat Bebas Itu Tidak Cukup Memakai Aturan Kata Kunci Biasa?
Jika perusahaan memang menginginkan mesin membaca kalimat tugas secara otomatis lalu menebak ukurannya (`S / M / L / XL`), aturan pencocokan kata kunci biasa tidak akan akurat. Sebab, dalam pekerjaan kantor lintas divisi, kata yang sama sering dipakai untuk pekerjaan yang sangat berbeda tingkat kesulitannya:
- **Contoh di Divisi IT:** `"Perbaiki salah ketik di tombol login"` (**Ringan / S**) vs `"Perbaiki kebocoran memori pada sistem pembayaran yang aktif dipakai klien"` (**Sangat Berat / XL**) — keduanya sama-sama memakai kata `"perbaiki"`.
- **Contoh di Divisi Finance:** `"Cek bukti pembayaran listrik bulan ini"` (**Ringan / S**) vs `"Cek dan rekonsiliasi seluruh pembukuan pajak tahunan"` (**Sangat Berat / XL**) — keduanya sama-sama memakai kata `"cek"`.
- **Contoh di Divisi HRGA / Sales:** `"Buat surat keterangan kerja staf"` (**Ringan / S**) vs `"Buat draft kontrak kerja sama proyek multi-tahun klien baru"` (**Berat / L**) — keduanya sama-sama memakai kata `"buat"`.

Aturan kata kunci biasa tidak bisa membaca konteks kalimat seperti itu sehingga justru akan sering salah menebak. **Kesimpulan teknisnya jelas:** *jika* fitur saran ukuran otomatis dari kalimat bebas ingin diadakan, barulah fitur tersebut membutuhkan AI.

#### 3. Mengapa Fitur AI Tersebut Bersifat Opsional *(Bukan Syarat Wajib Sejak Hari Pertama)*?
Meskipun 1 fitur bantu tersebut memerlukan AI bila ingin dibuat, **sistem poin WorkPulse tetap dapat berjalan utuh, adil, dan aman 100% tanpa AI**. Alasannya ada 3 pengaman nyata yang sudah bekerja tanpa perlu AI:
1. **Panduan Contoh Nyata Khusus Divisi Langsung di Layar Pengisian:** Di sebelah pilihan `Ringan / Sedang / Berat / Sangat Berat`, sistem langsung menampilkan **3–5 contoh nyata khusus sesuai divisi karyawan** *(disiapkan untuk seluruh divisi aktif WorkPulse — saat ini 10 divisi resmi — bersama tiap Head Divisi & HRGA 3–5 hari sebelum Masa Uji Coba dimulai, dengan panduan umum sebagai cadangan bila suatu divisi belum mengisi)*. Karyawan tinggal mencocokkan tugasnya dengan daftar contoh divisinya sendiri, sehingga jarang bingung memilih ukuran.
2. **Atasan Langsung Paham Pekerjaan Timnya (Batas Koreksi 2 Hari Kerja):** Selama 1 atasan membawahi sekitar 5–15 orang, atasan sangat mengenal bobot pekerjaan sehari-hari timnya. Bila ada karyawan menulis `"Ganti warna tombol login"` tetapi memilih `Berat (+20)`, atasan langsung melihatnya di daftar laporan tim dan cukup mengoreksinya dalam 1 klik selama masa tunggu 2 hari kerja.
3. **Seluruh Pengaman Anti-Kecurangan Berbasis Aturan Pasti Tetap Aktif 100%:** Tugas `Sangat Berat (XL)` tetap otomatis disorot ke atasan, **Pola Ukuran Tugas Tidak Wajar** *(≥ 2 tugas `Berat` baru/hari atau > 60% `L/XL` mingguan)* langsung disorot sehingga celah penggelembungan tugas `Berat` tertutup tanpa AI, tugas Ringan buatan sendiri ke-6+ atau ≥ 3 topik sama tetap ditahan untuk persetujuan atasan, pembatalan setelah `Sebagian` dan klaim lembur tetap disorot, serta pola menyembunyikan risiko atau kolusi `Beri Bantuan` tetap terdeteksi otomatis.

#### 4. Tabel Perbandingan Objektif: Opsi 1 (Murni Aturan Pasti / Tanpa AI) vs Opsi 2 (Dengan Bantuan AI — Opsional)

| Aspek Pertimbangan | **Opsi 1 — Murni Aturan Pasti (Tanpa AI) + Panduan Contoh per Divisi** *(Direkomendasikan untuk Tahap Awal)* | **Opsi 2 — Tambah Bantuan AI Saran Ukuran Tugas** *(Opsional / Tahap Lanjutan)* |
|---|---|---|
| **Kelengkapan Aturan Sistem Poin** | **100% aturan inti berjalan utuh** (poin harian, Blocker, disiplin, lembur, 5 pengurangan, target bulanan, tutup buku, rapor 3 angka, banding, & seluruh 5 tanda sorotan aturan pasti). | Sama seperti Opsi 1, **ditambah 1 fitur bantu:** tombol `Sarankan Bobot (AI)` + tanda sorotan bila pilihan karyawan lebih tinggi dari saran AI. |
| **Cara Karyawan Memilih Ukuran Tugas** | Mencocokkan langsung dengan **tabel 3–5 contoh nyata khusus divisinya** di samping formulir. | Sama seperti Opsi 1, ditambah opsi klik tombol `Sarankan Bobot (AI)` untuk meminta saran dari kalimat tugasnya. |
| **Tingkat Kerumitan Pengerjaan & Perawatan** | **Rendah — cepat dibangun & mudah dirawat.** Seluruh logika jelas, terukur, mudah diuji, dan dapat diselesaikan langsung tanpa integrasi AI. | **Lebih tinggi.** Perlu sambungan ke layanan AI pihak luar, penyusunan & penyetelan petunjuk baca AI lintas divisi, pembatasan kuota harian, penyimpanan sementara, jalur cadangan saat gangguan, dan perawatan rutin bila model AI berubah. |
| **Biaya Berjalan & Ketergantungan Pihak Luar** | **Rp 0 biaya tambahan bulanan** dan **tidak bergantung** pada layanan pihak luar. | Ada biaya pemakaian bulanan ke penyedia AI (kisaran puluhan ribu rupiah/bulan tergantung jumlah klik) serta bergantung pada ketersediaan server penyedia AI. |
| **Kerahasiaan Data Pekerjaan Perusahaan** | **100% teks deskripsi tugas & proyek tetap berada di server internal perusahaan** — tidak ada teks pekerjaan yang dikirim ke luar. | Teks deskripsi tugas dikirim ke server penyedia AI pihak luar *(meski tanpa nama/email karyawan, isi uraian pekerjaan proyek tetap keluar dari server internal)*. |
| **Konsistensi Hasil** | **100% konsisten & selalu mudah dijelaskan** alasannya. | Masih mungkin berbeda persepsi dengan konteks proyek khusus di kantor, sehingga keputusan akhir tetap di atasan. |
| **Kelemahan / Risiko Utama & Cara Mengatasinya** | • *Risiko:* bila muncul jenis pekerjaan baru di luar tabel contoh, karyawan perlu bertanya ke atasan; standar juga bisa sedikit berbeda antar divisi jika satu atasan lebih longgar dari atasan lain.<br>• *Cara mengatasi:* Head/HRGA dapat menambah contoh baru kapan saja di menu Kebijakan, dan HRGA/Direktur memantau kolom `Komposisi S / M / L / XL` antar divisi di Tabel Rekap Tim setiap bulan. | • *Risiko:* AI tetap tidak mengenal konteks proyek internal secara utuh — kalimat singkat seperti `"Ubah aturan perhitungan pajak di halaman tagihan"` bisa ditebak `Ringan/Sedang` oleh AI padahal berdampak besar pada seluruh faktur klien, ditambah biaya bulanan, perawatan sambungan luar, dan keluarnya teks tugas ke server pihak luar.<br>• *Cara mengatasi:* pasang batas wajar maks. 15 klik/hari & simpan hasil sementara 24 jam agar biaya terkendali, dilarang mengirim nama/email/lampiran, keputusan akhir tetap diperiksa atasan dalam masa tunggu 2 hari kerja, serta tetap bisa pilih manual saat layanan AI gangguan. |
| **Kapan Opsi Ini Paling Tepat Dipilih?** | **Paling tepat untuk Tahap Awal & Masa Uji Coba 1 Bulan** *(terutama saat 1 atasan membawahi 5–15 orang, ingin cepat diterapkan, bebas biaya tambahan, dan menjaga kerahasiaan penuh teks proyek)*. | **Tepat diaktifkan kemudian (atau sejak awal)** **hanya jika** 1 atasan membawahi puluhan orang sekaligus **dan/atau** hasil Masa Uji Coba 1 Bulan menunjukkan banyak karyawan masih sering salah memilih ukuran tugas walau sudah ada panduan contoh divisi. |

#### 5. Kesimpulan & Rekomendasi untuk Keputusan Pimpinan
- **Rekomendasi Utama:** Terapkan **Opsi 1 (Murni Aturan Pasti / Tanpa AI + Panduan Contoh Nyata per Divisi)** terlebih dahulu sejak hari pertama hingga selesai **Masa Uji Coba 1 Bulan**.
- **Alasan praktis:** Seluruh target utama sistem poin sudah terpenuhi 100%, pengerjaan jauh lebih cepat dan minim risiko, tidak ada biaya bulanan tambahan, dan seluruh catatan pekerjaan tetap aman di server internal perusahaan.
- **Fleksibilitas ke depan:** Di akhir **Bulan ke-1 Masa Uji Coba**, Manajemen dan HRGA mengevaluasi data nyata lapangan. Jika karyawan sudah rapi memilih ukuran tugas dan atasan tidak kewalahan mengecek, sistem tetap ringan tanpa perlu menambah AI. Sebaliknya, jika terbukti ada kebutuhan nyata untuk bantuan saran otomatis, **Opsi 2 (Bantuan AI)** dapat ditambahkan kapan saja sebagai fitur tambahan terpisah tanpa mengubah satu pun aturan poin yang sudah berjalan.
- **Keputusan akhir berada di tangan Bapak/Ibu Pimpinan** melalui pilihan resmi pada **Bagian 9 — Lembar Persetujuan (Poin #10)**.

### C. Spesifikasi Teknis AI *(Berlaku Khusus Jika Pimpinan Memilih Opsi 2)*
- **Model Rekomendasi:** **Google Gemini API (`Gemini 2.5 Flash`)** *(alternatif setara: **OpenAI `GPT-4o-mini`** — sambungan dibuat mudah diganti lewat pengaturan)*.
- **Kecepatan, Biaya, & Batas Pemakaian:** Respon < 1 detik, memahami bahasa Indonesia kantor lintas divisi, biaya kisaran puluhan ribu rupiah/bulan, dilengkapi **batas wajar maks. 15 klik `Sarankan Bobot (AI)` / pengguna / hari + penyimpanan hasil sementara selama 24 jam** untuk mencegah pemborosan kuota.
- **Privasi & Keandalan:** Hanya mengirim **teks deskripsi tugas + nama divisi + tabel contoh ukuran** (tidak pernah mengirim nama karyawan, email, gaji, atau berkas lampiran). Jika layanan AI sedang gangguan, karyawan tetap dapat memilih ukuran manual berdasarkan tabel contoh divisinya tanpa menghambat pekerjaan.

---

## 6. Wewenang Atasan, Batas Perubahan Manual, & Hak Klarifikasi Karyawan

### A. Siapa Boleh Menambah, Mengurangi, atau Mengoreksi Poin Siapa?

| Peran Atasan | Cakupan Karyawan | Kewenangan & Batas Maksimal per Kejadian |
|---|---|---|
| **Atasan Langsung (N+1) & Head Divisi** | Bawahan langsung / anggota divisinya | • Koreksi ukuran tugas, verifikasi tugas Ringan ke-6+ & klaim lembur, serta penyesuaian manual biasa: **maks. ±30 poin**.<br>• **Pengurangan Integritas `-25`:** boleh ditetapkan langsung oleh Head Divisi.<br>• **Pengurangan Integritas `-50`:** diajukan Head Divisi *(status `Menunggu Persetujuan Direktur`, baru memotong saldo setelah **Direktur menyetujui**)*. |
| **Project Manager / Project Lead** | Anggota proyek aktif (`PRJ-...`) | Koreksi ukuran tugas proyek & bonus kontribusi proyek **maks. ±20 poin**. Untuk **Pengurangan Integritas (`-25` / `-50`)**, mengusulkan ke **Head Divisi** karyawan terkait *(+ Direktur untuk `-50`)*. |
| **Direktur / CEO** | Seluruh karyawan *(termasuk Head & Manager)* | Wewenang penuh lintas divisi, termasuk persetujuan penyesuaian di atas batas (**> ±30 poin**) dan persetujuan akhir **Pengurangan Integritas `-50`**. |
| **HRGA** | Lintas divisi *(khusus kepatuhan & audit)* | Mengatur penyesuaian target cuti/dispensasi, mengaudit kewajaran koreksi poin & pola tidak wajar lintas divisi, mencatat pengurangan kepatuhan formal, & menjadi penengah banding (tidak menilai teknis tugas). |

### B. Empat Aturan Pengaman Anti-Penyalahgunaan
1. **Dilarang mengatur poin diri sendiri.**
2. **Rekan sejawat & bawahan tidak bisa menambah/mengurangi poin manual** *(kerja sama tetap dihargai lewat mekanisme `Beri Bantuan` → konfirmasi pelapor)*.
3. **Wajib tulis alasan & tidak bisa dihapus:** Setiap penambahan/pengurangan manual oleh atasan wajib memilih kategori alasan + catatan tertulis (min. 15 karakter) dan tercatat permanen di **Catatan Riwayat Poin Permanen**.
4. **Transparansi & Hak Klarifikasi / Banding (2 Hari Kerja):** Karyawan **selalu menerima notifikasi** lengkap dengan alasannya setiap kali poinnya dikoreksi/dikurangi atasan. Jika ada perbedaan fakta lapangan, karyawan punya **2 hari kerja** untuk mengirim klarifikasi ke atasan yang mengoreksi; bila belum sepakat, dapat dinaikkan 1 tingkat (**N+2 / Head / HRGA**) sebagai penengah objektif.

---

## 7. Simulasi Nyata 1 Bulan & Skenario Kondisi Khusus (Terhitung Persis)

### Simulasi 1 — Staf Operasional Produktif & Jujur *(Target 20 hari kerja = 500 poin)*
- Hasil kerja harian sepanjang bulan: `20 Sedang (20 × 10 = 200)` + `10 Berat (10 × 20 = 200)` + `5 Bonus Prioritas Tinggi Berat (5 × 10 = 50)` + `4 Ringan (4 × 5 = 20)` → **`+470 poin`**
- Membantu rekan lintas divisi (`Beri Bantuan`): `1 tiket High lintas divisi tuntas tepat waktu (20 dasar + 5 bonus lintas divisi = +25)` + `1 tiket membantu sebagian (+5)` → **`+30 poin`**
- Disiplin check-in `ON-TIME` 19 hari (`19 × 2`) → **`+38 poin`**
- Pernah lapor `YELLOW` 3x & buka 2 Blocker secara jujur → **`0` pengurangan**
- **Hasil Rapor:** Poin Kinerja **`+538`** · Pengurangan **`0`** → **Skor Akhir `538 / 500` (`107,6%` — `Baik / Memenuhi Target`)**.

### Simulasi 2 — Technical Lead / PIC Cepat Tanggap *(Target 20 hari kerja = 500 poin)*
- Tugas pribadi & review: `14 Sedang (140)` + `7 Berat (140)` → **`+280 poin`**
- Menyelesaikan 10 tiket Blocker tepat waktu: `6 High (120)` + `3 Medium (36)` + `1 Critical (30)` = `186`, ditambah Bonus Cepat Tanggap (≤ 50% waktu kerja aktif): `5 High/Critical (50)` + `2 Medium (10)` = `60` → **`+246 poin`**
- Disiplin check-in `ON-TIME` 20 hari (`20 × 2`) → **`+40 poin`**
- **Hasil Rapor:** Poin Kinerja **`+566`** · Pengurangan **`0`** → **Skor Akhir `566 / 500` (`113,2%` — `Sangat Baik`)**.

### Simulasi 3 — Staf yang Menyembunyikan Kendala di `GREEN` *(Target 20 hari kerja = 500 poin)*
- Hasil kerja harian: `21 Sedang (210)` + `10 Berat (200)` + `4 Ringan Prioritas Tinggi (4 × 10 = 40)` → **`+450 poin`**
- Disiplin check-in `ON-TIME` 15 hari (`15 × 2`) → **`+30 poin`** *(Total Poin Kinerja = `+480`)*
- Pengurangan: 1 tugas proyek klien terus dilaporkan `GREEN` selama 5 hari lalu tiba-tiba gagal di hari H tanpa pernah lapor kendala (diajukan Head & disetujui Direktur → **`-50`**) + 2 hari *carry-over* lanjutan tanpa progres & tanpa blocker (**`2 × -5 = -10`**) → **`-60 poin`**
- **Hasil Rapor:** Poin Kinerja **`+480`** · Pengurangan **`-60`** → **Skor Akhir `420 / 500` (`84,0%` — `Perlu Pembinaan`)**.  
  *Manajemen langsung melihat jelas: kemampuan kerjanya sebenarnya baik (+480), masalah utamanya ada pada keterbukaan risiko (-60).*

### Simulasi 4 — Hari Padat Penuh Tugas Ringan + Tugas Tambahan Mendadak *(Uji Keadilan Harian)*
- Pagi: staf membuat **3 Komitmen Pagi ukuran `Ringan (S)`** (3 urusan berbeda).
- Siang: atasan memberi **3 `Pekerjaan Tambahan` ukuran `Ringan (S)`** lewat alasan *Penugasan Baru dari Atasan* yang harus segera beres hari itu.
- Sore: keenam tugas selesai tepat waktu + bukti lengkap.
- **Perhitungan sistem:** 3 komitmen pagi (`3 × 5 = +15`) + 3 tugas tambahan dari atasan (`3 × 5 = +15`) + disiplin tepat waktu (`+2`) = **`+32 poin` penuh hari itu juga!** Tidak ada poin yang hangus jadi `0`, karyawan tetap semangat membereskan semuanya sebelum jam pulang, dan tidak ada transfer poin ke hari besok. *(Bila jam kerja masih tersisa lalu ia berinisiatif sendiri menambah 2 tugas Ringan lagi, keduanya tetap langsung dapat `+10` penuh!)*

### Ringkasan Penanganan Kombinasi Kejadian Khusus
Agar tidak ada satu pun kondisi lapangan yang membingungkan sistem maupun karyawan:

| Kondisi / Kombinasi Kejadian di Lapangan | Cara Sistem Menanganinya secara Tepat & Adil |
|---|---|
| **Tugas dimulai dari `Additional Work` (`Sebagian`), dilanjutkan besok di Morning Commitment (`Selesai`)** | Sistem menyambungkan ke tugas asal sehingga **total poin tetap 1 batas maksimal** (mis. Berat: `+6` hari ini + `+14` besok = `20`, tidak bocor jadi `26`). |
| **Salah pilih hasil di EOD yang sudah dikirim *(mis. telanjur `Sebagian` padahal sudah `Selesai`)*, lalu ajukan `Koreksi Evaluasi Sore` dan disetujui atasan** | Sistem otomatis menghitung ulang selisih poin hasil kerja tugas tersebut *(mis. Berat: sudah `+6`, ditambah sisa `+14` → total tetap `20`)*. |
| **Tidak sempat kirim laporan (`No Submission` ke-2+, kena `-5 / -10`) karena alasan mendesak yang sah** *(sakit mendadak / gangguan berat / dinas luar)* | Pengurangan dibatalkan otomatis saat HRGA mencatat **Cuti/Dispensasi Resmi** untuk tanggal tersebut, atau lewat **Klarifikasi 2 Hari Kerja** yang disetujui Atasan/HRGA *(Bonus Disiplin `+2` tetap tidak diberikan)*. |
| **Sudah dapat cicilan `Sebagian`, besok tugas `Dibatalkan` / `Tidak Dilanjutkan`** | Poin progres tetap aman bila pembatalan sah (keputusan atasan/klien), namun otomatis masuk sorotan atasan agar tidak disalahgunakan untuk mengambil cicilan tanpa menyelesaikan tugas. |
| **Tiket Blocker sudah `Selesaikan` oleh PIC, lalu Pelapor klik `Kembalikan Tiket`** | Poin PIC batal cair (`0`) dan waktu penanganan berjalan lagi sampai kendala benar-benar beres dan ditutup pelapor. |
| **Tiket Blocker telanjur lewat batas waktu di PIC lama, lalu dialihkan ke atasan / PIC baru** | Pengurangan keterlambatan tetap melekat pada **PIC saat batas waktu terlewati**; poin penuntasan diberikan ke **PIC yang berhasil menyelesaikannya**. |
| **2 rekan berbeda membantu di 1 tiket Blocker yang sama** | Rekan A (`Membantu Sebagian`) dapat `+5` (maks. 2 orang penolong berbeda per tiket); Rekan B (`Tandai Selesai & Tutup Tiket`) dapat poin penuntasan penuh (+ Bonus Lintas Divisi `+5` bila beda divisi & tepat waktu). |
| **Atasan lupa/cuti saat ada tugas `Menunggu Pemeriksaan Atasan`** | Pengingat otomatis di Hari Kerja ke-2; bila cuti dialihkan ke Reviewer Sementara; bila > 5 hari kerja belum direspons otomatis naik ke Head Divisi / HRGA. |
| **Karyawan sakit/cuti resmi di tengah tugas `Carry-Over` atau pindah jabatan di tengah bulan** | Hari cuti/libur tidak menambah pengurangan *Carry-Over*; target bulanan otomatis dihitung proporsional per segmen jabatan/hari kerja aktif. |

---

## 8. Usulan Penerapan Bertahap *(Masa Uji Coba & Penyesuaian 1 Bulan)*

Agar transisi berjalan mulus tanpa menimbulkan keresahan di tim:
- **Persiapan Pra-Uji Coba (3–5 Hari Sebelum Bulan ke-1):** Setiap Head dari seluruh divisi aktif di WorkPulse *(saat ini 10 divisi resmi di sistem, otomatis menyesuaikan bila struktur divisi asli perusahaan diperbarui)* bersama HRGA menyepakati **3–5 contoh nyata per ukuran (`S / M / L / XL`)** untuk divisinya sendiri, lalu memasukkannya lewat menu **Kebijakan** agar langsung tampil di layar pengisian karyawan sejak hari pertama.
- **Bulan ke-1 (Masa Uji Coba & Penyesuaian):** Sistem poin sudah aktif berjalan penuh dan rapor terlihat oleh karyawan serta atasan, namun **belum langsung mengikat penilaian resmi atau sanksi**. Di akhir bulan ke-1, manajemen & HRGA meninjau data nyata seluruh divisi — mengecek apakah target `350 / 500` *(termasuk target untuk **Head Divisi / PM** yang porsi koordinasinya besar)* dan batas pemeriksaan tugas Ringan sudah terasa pas, sekaligus menilai apakah panduan contoh per divisi **(Opsi 1 — Tanpa AI)** sudah cukup membantu karyawan atau perusahaan perlu mengaktifkan fitur bantuan AI **(Opsi 2)**.
- **Bulan ke-2 dst. (Berlaku Resmi):** Setelah angka disesuaikan bila perlu lewat menu Kebijakan, sistem poin resmi digunakan sebagai bahan objektif evaluasi performa.

---

## 9. Lembar Persetujuan & Koreksi Stakeholder

Penandatanganan lembar ini sekaligus menjadi **keputusan tata kelola resmi** (sesuai ketentuan *Performance Transition Framework* WorkPulse) agar tim pengembang dapat langsung mengimplementasikan sesuai kesepakatan final:

| No | Poin Aturan yang Diusulkan | Angka / Ketentuan Usulan | Keputusan *(Centang)* | Jika Diubah, Menjadi: |
|---|---|---|---|---|
| **1** | Target Poin Bulanan *(penyesuaian cuti, dispensasi, libur, karyawan baru, & pindah jabatan; `0 Komitmen` tidak memotong target; tutup buku H+3; tanpa peringkat adu skor)* | Magang/Jr: **350** · Staf/Sr: **500** · Lead/Head/PM: **500** *(CEO/Admin/Dispensasi Permanen & 0 hari aktif dikecualikan)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **2** | Ukuran Tugas Harian *(S / M / L / XL)* & Aturan Banyak Tugas Ringan | **+5 / +10 / +20 / +30** · Tugas atasan/error kritis selalu penuh & tidak diblokir batas 5 tugas tambahan buatan sendiri; buatan sendiri s.d. 5 Ringan/hari otomatis sah; ke-6+ atau ≥3 topik sama **diperiksa atasan dulu** *(bukan 0 poin)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **3** | Bonus Prioritas Tinggi / Mendesak *(otomatis untuk `Perbaikan Error / Bug Kritis`; berdiri sendiri terpisah dari lembur; tidak berlaku untuk lupa catat pagi)* | **+5** *(S/M, tuntas hari sama)* · **+10** *(L/XL, maks. Carry-Over Hari ke-1 / tertahan blocker sah)*, maks. 2 pilihan sendiri/hari *(penugasan atasan, error kritis, & blocker kritis boleh melampaui)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **4** | Aturan Status `Sebagian` *(Satu Total Maksimal — Angka Bulat, lintas Additional Work → Morning)* | `S`: **2 + 3** · `M`: **3 + 3 + 4** · `L`: **6 + 6 + 8** · `XL`: **9 + 9 + 12** *(batal/berhenti pasca-cicilan masuk sorotan atasan)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **5** | Poin Blocker *(memakai mesin Jam Kerja vs Darurat 24/7; anti-dobel Komitmen; cair saat `Tandai Selesai & Tutup Tiket` / otomatis 2 hari kerja untuk `Selesaikan` & `Lanjut dengan Mitigasi`)* | PIC: **+8/+12/+20/+30** (+ Cepat ≤50%: **+5/+10**; telat / mitigasi: **50%**)<br>Beri Bantuan: **+8/+12/+20/+30** (+ Lintas Divisi **+5** bila tepat waktu; telat **50%**) · Sebagian: **+5** *(maks. 1x/orang, maks. 2 orang/tiket, tidak dobel)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **6** | Bonus Disiplin Check-In & Tambahan Lembur | Disiplin `ON-TIME`: **+2/hari** *(usulan batas tepat waktu EOD **18:00 WIB**; lembur / error kritis sebelum 21:00 WIB tetap dapat `+2`; `LATE` biasa = 0)* · **Tambahan Lembur** *(di luar `09:00–17:00 WIB` / hari libur; lewat `21:00 WIB` atau hari libur dicatat hari kerja berikutnya)*: **`+5 poin` tetap** *(berdiri sendiri untuk semua ukuran `S/M/L/XL`, langsung dapat ditambahkan di atas Poin Dasar + Bonus Prioritas Tinggi)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **7** | Pengurangan Kepatuhan, *Carry-Over*, & Keterlambatan Blocker | `No Submission` ke-2 dst.: **-5** *(1 sesi)* / **-10** *(seharian)* *(batal via Cuti/Dispensasi/Klarifikasi sah)* · *Carry-Over* tanpa blocker: **-5/hari** · Blocker lewat batas waktu **(1x/tiket)**: **-5/-10/-15/-25** · Jeda Internal lewat >24j kerja **(1x/kejadian jeda)**: **-10** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **8** | Pengurangan Integritas & Manipulasi | Menyembunyikan risiko *(peringatan otomatis: rantai sama `GREEN` ≥2 hari tanpa Blocker → Hari ke-3+ gagal `RED` / Blocker `High`–`Critical`)*: **-25** *(Head)* atau **-50** *(Head + **persetujuan Direktur**)* · Bukti palsu / pecah tugas berulang / blocker mengada-ada: **batal poin + -20** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **9** | Persetujuan 2 Hari Kerja & 5 Tanda Sorotan Inti Atasan *(Tanpa AI)* | **Otomatis sah 2 hari kerja** *(kecuali tugas Ringan ke-6+ / ≥3 topik sama yang wajib diperiksa atasan; naik ke Head/HRGA bila >5 hari kerja)* · Termasuk **Pola Ukuran Tidak Wajar** *(≥2 `Berat` baru/hari atau >60% `L/XL` mingguan)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **10** | Pilihan Pendekatan Ukuran Tugas *(Tanpa AI vs Dengan AI — lihat Bagian 5.B)* | • **Opsi 1 *(Direkomendasikan Tahap Awal)*:** Murni Aturan Pasti **(Tanpa AI)** + tabel contoh nyata per divisi di layar<br>• **Opsi 2 *(Opsional)*:** Tambah Bantuan AI **`Gemini 2.5 Flash`** *(maks. 15x/hari + simpan sementara 24j)* | `[ ] Opsi 1 (Tanpa AI)`<br>`[ ] Opsi 2 (Dengan AI)` | ............................ |
| **11** | Batas Koreksi Manual, Banding, & Masa Uji Coba | Head/N+1 **±30** · PM **±20** · Direktur **penuh** · Klarifikasi **2 hari kerja** *(penengah N+2/HRGA)* · **1 bulan Masa Uji Coba & Penyesuaian** | `[ ] Setuju`  `[ ] Ubah` | ............................ |

**Catatan Tambahan Stakeholder:**  
....................................................................................................................................  
....................................................................................................................................  

**Disetujui / Ditinjau oleh:** ________________________  ·  **Tanggal:** ____ / ____ / 2026

---

## 10. Lampiran Teknis Implementasi *(Acuan Developer WorkPulse)*

Bagian ini disusun khusus untuk mempermudah implementasi langsung pada basis kode WorkPulse (`NestJS + Prisma/PostgreSQL + Vue 3`) agar seluruh aturan bisnis di atas selaras 100% dengan skema eksisting tanpa ambiguitas:

### A. Penambahan Skema Database (`backend/prisma/schema.prisma`)
1. **Konfigurasi Kebijakan Terversi (`PolicyCategory`):** Tambahkan nilai enum `POINT_SYSTEM` pada `PolicyCategory` agar seluruh angka target, bobot `S/M/L/XL`, batas pemeriksaan tugas Ringan, poin Blocker, pengurangan, `abnormalScaleThreshold` (`maxNewLargePerDay: 2`, `maxWeeklyHeavyRatio: 0.6`, `minWeeklyTasksForRatio: 5`), `divisionComplexityExamples` *(tabel 3–5 contoh nyata `S/M/L/XL` per `CanonicalFunction` dengan cadangan `DEFAULT`, tampil di samping form pada Opsi 1 sekaligus menjadi acuan bila Opsi 2 AI diaktifkan)*, serta pengaturan aktif/nonaktif `aiScaleAssistantEnabled` (`false` secara default untuk Opsi 1) tersimpan sebagai versi JSON di tabel `policies`. Pada kebijakan `CHECKIN_TIMING`, `eodOnTimeCutoff` disarankan diatur ke `18:00` (dapat diubah lewat `/admin/policies` tanpa *redeploy* dan tidak mengubah histori masa lalu).
2. **Kolom Tambahan pada `Commitment`, `AdditionalWork`, & `SupportContribution`:**
   - Pada `Commitment` & `AdditionalWork`: `complexityScale` (`S | M | L | XL`, default `M`), `priorityLevel` (`NORMAL | HIGH`, default `NORMAL`; otomatis `HIGH` tanpa memotong batas 2/hari untuk `AdditionalWork` alasan `OPERATIONAL_INCIDENT`), `originAdditionalWorkId` *(khusus `Commitment`, untuk menjaga 1 total poin maksimal saat tugas dimulai dari `Additional Work` lalu berlanjut ke Morning)*, `isOvertime` *(boolean, khusus `AdditionalWork` bila dikerjakan di luar jam kantor `09:00–17:00 WIB` / hari libur → memicu `OVERTIME_BONUS = +5` tetap yang berdiri sendiri)*, `overtimeWorkDate` *(`@db.Date`, nullable, khusus `AdditionalWork` bila lembur pasca-21:00 / hari libur dicatat pada hari kerja berikutnya)*, serta kolom opsional *(nullable — hanya terisi bila Opsi 2 AI diaktifkan)*: `aiSuggestedScale` dan `aiSuggestedReason`.
   - Pada `SupportContribution`: tambahkan `reporterDecision` (`enum SupportContributionDecision`: `PENDING | RESOLVE_AND_CLOSE | ACCEPT_AS_SUPPORT | REJECT_SUPPORT`, default `PENDING`) dan `decidedAt` (`DateTime?`) agar status bantuan, batas maks. 2 penolong sebagian/tiket, dan kueri anti-kolusi ≥ 4x/bulan tercatat persis di database.
3. **Tabel Catatan Riwayat Poin *Append-Only* (`point_ledger_entries`):**
   - Kolom inti: `id`, `userId`, `workDate` *(`@db.Date`, acuan wajib penentuan bulan rapor)*, `periodMonth` *(`YYYY-MM`)*, `sourceType` (`OUTPUT_BASE`, `OUTPUT_PARTIAL`, `PRIORITY_BONUS`, `OVERTIME_BONUS`, `BLOCKER_PIC`, `BLOCKER_FAST_BONUS`, `BLOCKER_SUPPORT`, `DISCIPLINE_ONTIME`, `PENALTY_NOSUB`, `PENALTY_CARRYOVER`, `PENALTY_SLA_BREACH`, `PENALTY_PAUSE_OVERDUE`, `PENALTY_INTEGRITY`, `MANUAL_ADJUSTMENT`, `CORRECTION_REVERSAL`), `sourceEntityType`, `sourceEntityId`, `idempotencyKey` *(`@unique` — jaminan mutlak anti-poin dobel bila job/request berjalan ulang)*, `pointsDelta` *(Int)*, `status` (`PENDING_AUTO_APPROVE | PENDING_MANAGER_REVIEW | APPROVED | PENDING_DIRECTOR_APPROVAL | REVERSED`), `reasonCategory`, `reasonNote`, `actorUserId`, `approvedByUserId`, `autoApproveAt`, `createdAt`.
   - **Prinsip akuntansi:** saldo tidak pernah di-`UPDATE` atau di-`DELETE`; pembatalan/koreksi selalu menambah baris balik (`REVERSAL` / selisih delta) agar jejak audit 100% utuh.
4. **Tabel Pendukung:** `point_disputes` *(klarifikasi/banding 2 hari kerja + eskalasi N+2/HRGA, termasuk jalur pembatalan sah untuk `PENALTY_NOSUB`)* dan `monthly_point_closings` *(kunci permanen per `periodMonth` pada Hari Kerja ke-3 bulan berikutnya)*.

### B. Pemetaan Tepat ke Logika & Field Eksisting WorkPulse
- **Penanganan `AdditionalWork` Berlanjut, Batas Harian, & `PENDING_MANAGER_REVIEW`:** (1) Perluas `getTodayState()` dan `submitMorningCheckin()` di `daily.service.ts` agar `AdditionalWork` hari kerja sebelumnya dengan `continuation = CONTINUE` ikut tampil di `availableCarryOvers` pagi berikutnya dan mengisi `originAdditionalWorkId` pada `Commitment` baru. (2) Ubah batas keras `existingCount >= 5` pada `submitAdditionalWork()` (`daily.service.ts` L1214) agar hanya menghitung `AdditionalWork` buatan sendiri (`reason NOT IN ('NEWLY_ASSIGNED', 'OPERATIONAL_INCIDENT')`), dengan batas maksimal total `10` item/hari. (3) Tugas tambahan `NEWLY_ASSIGNED` / `OPERATIONAL_INCIDENT` langsung berstatus `PENDING_AUTO_APPROVE` (tidak memotong kuota Ringan harian); untuk sumber buatan sendiri lainnya, item skala `S` ke-1 s.d. ke-5 → `PENDING_AUTO_APPROVE`, sedangkan ke-6+ ATAU ≥ 3 item `S` dengan `projectCode`/topik sama → `PENDING_MANAGER_REVIEW` (pengingat Hari Kerja ke-2; alih ke `TemporaryReviewerAssignment` saat cuti; naik ke Head/HRGA bila > 5 hari kerja).
- **Disiplin EOD & Pencatatan Lembur:** `DISCIPLINE_ONTIME` (`+2`) diberikan jika `morningTiming = ON_TIME` DAN (`eodTiming = ON_TIME` ATAU pada hari yang sama terdapat `AdditionalWork` berstatus `OPERATIONAL_INCIDENT` / `isOvertime = true` dengan `eodSubmittedAt` sebelum `eodLockCutoff`). Tambahan Lembur (`OVERTIME_BONUS = +5` tetap) berdiri sendiri terpisah dari `PRIORITY_BONUS` (`+5/+10`) tanpa logika *max/overlap*. Lembur pasca-EOD / pasca-`21:00` / hari libur dicatat pada hari kerja berikutnya (`overtimeWorkDate` menyimpan tanggal lembur aktual, sedangkan `workDate` & `periodMonth` mengikuti tanggal pencatatan EOD agar tutup buku bulan lalu tidak berubah).
- **Jam Kerja Gelombang 3 (`OperatingHoursCalculator`) & Penalti Blocker 1× per Kejadian:** Pakai `backend/src/daily/services/operating-hours.calculator.ts` untuk `activeElapsedSeconds` (`BUSINESS_HOURS` vs `EMERGENCY_24_7`, melewati `CompanyHoliday` & `BlockerPauseLog`). Syarat Cepat Tanggap: `activeElapsedSeconds <= 0.5 × targetDurationSeconds`. Penalti keterlambatan maksimal **1× per kejadian**: `idempotencyKey = "penalty-sla-breach:{blockerId}"` (melekat pada `assignedOwnerId` saat `targetResolutionAt` terlewati) dan `idempotencyKey = "penalty-pause-overdue:{pauseLogId}"` (1× per kejadian jeda `INTERNAL_JUSTIFIED` yang melewati `pauseExpectedResumeAt` > 24 jam kerja tanpa pembaruan).
- **Sinkronisasi `carryOverDaysCount` (Anti *Off-by-One*):** Di `daily.service.ts`, hari ke-1 = `0`, `Carry-Over · Hari ke-1` = `1`, `Hari ke-2` = `2`, `Hari ke-3` = `3`. Pengurangan tanpa Blocker aktif: `NOT_COMPLETED` → `HIGH` saat `>= 1`, `NORMAL` saat `>= 2`; `PARTIALLY_COMPLETED` → `S/M` saat `>= 2`, `L/XL` saat `>= 3`. Hari `APPROVED_LEAVE`, `EXEMPTED`, & `CompanyHoliday` dilewati.
- **Anti-Poin Dobel (Komitmen / Additional Work ↔ Blocker):** Cek 3 relasi eksisting: `BlockerTicket.linkedCommitmentId` *(pelapor)*, `orgContextSnapshot.commitmentMeta[seq].linkedBlockerId` *(PIC Morning)*, dan `orgContextSnapshot.additionalWorkMeta[id].linkedBlockerId` *(PIC Additional Work)*. Gunakan `idempotencyKey` `(userId, blockerId)` untuk mengambil `MAX(poinOutput, poinBlocker)` (catat selisih positif saja).
- **Anti-Spam `Beri Bantuan` (`SupportContribution`):** Picu pencatatan poin di dalam transaksi `respondToSupportContribution()` di `blocker.service.ts` sekaligus menyimpan `reporterDecision` & `decidedAt`. Kunci `idempotencyKey = "support-partial:{blockerId}:{supporterUserId}"` untuk `+5` (`ACCEPT_AS_SUPPORT`, maks. 1×/orang dan maks. 2 penolong berbeda per tiket). Saat `RESOLVE_AND_CLOSE`, cek apakah entri `support-partial` milik penolong itu sudah ada; bila ada, catat `poinPenuntasan - 5`.
- **Rumus Pasti 2 Sorotan Utama Tanpa AI (`Indikasi Risiko Disembunyikan` & `Pola Ukuran Tidak Wajar`):** (1) *Indikasi Risiko Disembunyikan:* cek rantai `originCommitmentId` yang sama — jika terdapat ≥ 2 hari kerja berturut-turut dengan `initialRisk = GREEN` & `finalDailyStatus = GREEN` tanpa Blocker aktif terkait, lalu pada hari ke-3+ berubah menjadi `outcome IN ('NOT_COMPLETED', 'CANCELLED')` dengan `finalDailyStatus = RED` ATAU menautkan Blocker `HIGH`/`CRITICAL` baru → tampilkan peringatan sorotan ke Head/Atasan (tidak memotong otomatis; dapat ditutup atasan sebagai wajar). (2) *Pola Ukuran Tidak Wajar:* sorot otomatis bila pada `workDate` terdapat `>= 2` tugas `L` selesai yang bukan lanjutan (`isCarryOver = false`), ATAU dalam 5 hari kerja terakhir (`totalTasks >= 5`) rasio tugas `L + XL` buatan sendiri `> 0.60`.
- **Pemisahan `CorrectionRequest` vs Pembatalan `No Submission`, Reopen, Pengalihan PIC, & `PENDING_DIRECTOR_APPROVAL`:** (1) `CorrectionRequest` tetap mengikuti aturan eksisting di `createCorrectionRequest()` (`correction.service.ts` L430–441 — khusus memperbaiki komitmen/EOD yang sudah dikirim) dan saat `APPROVED` memicu hitung ulang selisih poin output (`CORRECTION_REVERSAL` + entri baru). Pembatalan `PENALTY_NOSUB` dipicu otomatis oleh pencatatan `LeaveRequest (APPROVED)` / `BoundedExemption` pada tanggal terkait atau persetujuan `point_disputes` (`Klarifikasi 2 Hari Kerja`), tetap tanpa `DISCIPLINE_ONTIME`. (2) `reopen` tiket membatalkan pencairan PIC (atau buat `REVERSAL`). (3) Pengurangan keterlambatan melekat pada `assignedOwnerId` saat `targetResolutionAt` terlewati; poin tuntas ke PIC yang menyelesaikan. (4) Pengajuan `-50` disimpan berstatus `PENDING_DIRECTOR_APPROVAL` (belum memotong saldo sampai Direktur menyetujui; bila lewat tutup buku Hari Kerja ke-3, arahkan `periodMonth` ke bulan berjalan).
- **Target *Pro-Rata* Segmen Jabatan, Scheduler, & Pemisahan Modul Opsional AI:** (1) Hitung target bulanan berdasarkan segmen aktif di `organizational_assignments` (`effectiveDate`–`endDate`) dikurangi `CompanyHoliday`, `LeaveRequest (APPROVED)`, dan `BoundedExemption`; bila hari kerja aktif = `0` tandai `EXEMPTED` (hindari `0/0`). (2) Cron `00:15 WIB` (`Asia/Jakarta`, memakai `WorkdayService`): ubah `PENDING_AUTO_APPROVE` > 2 hari kerja menjadi `APPROVED`, cairkan poin PIC untuk tiket berstatus **`RESOLVED` atau `ACCEPTED_RISK`** > 2 hari kerja tanpa `reopen`, kirim pengingat/eskalasi `PENDING_MANAGER_REVIEW`, dan kunci `monthly_point_closings` pada Hari Kerja ke-3 tiap bulan. (3) **Inti Sistem (Opsi 1) 100% mandiri tanpa dependensi AI:** seluruh engine perhitungan, tabel `divisionComplexityExamples` di form, dan **5 tanda sorotan inti atasan** berjalan utuh meski `aiScaleAssistantEnabled = false`. (4) **Modul Tambahan Opsional (Opsi 2 — hanya aktif bila `aiScaleAssistantEnabled = true`):** endpoint `POST /points/ai-suggest-scale` dengan *rate-limit* 15x/user/hari, *cache* 24 jam per hash `(function, normalizedTaskText)`, timeout 4 detik, tanpa PII, dan fallback manual otomatis bila API gagal.
