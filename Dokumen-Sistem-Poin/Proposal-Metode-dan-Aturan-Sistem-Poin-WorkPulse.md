# Proposal Metode & Aturan Sistem Poin Performa — Dutamedia WorkPulse

**Disusun untuk:** Evaluasi & Persetujuan Pimpinan / Stakeholder PT Dutamedia Mandiri Pratama  
**Status Dokumen:** Draf Usulan v1.2 *(Telah Diselaraskan dengan Mesin Jam Kerja Gelombang 3, Penanganan Tugas Tambahan Ringan, Matriks Kondisi Khusus, & Panduan Teknis Implementasi — belum diterapkan ke sistem sebelum disepakati)*  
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
5. **Manusia tetap penentu akhir & tanpa peringkat adu skor.**  
   AI hanya membantu memberi saran ukuran tugas dan menandai data yang perlu dicek atasan — AI **tidak pernah** memotong poin atau menjatuhkan sanksi sendiri. Laporan tim juga **tidak menampilkan urutan peringkat #1–#N**, melainkan fokus pada pembinaan dan pemerataan beban kerja.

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
- **Poin Kinerja (+):** total poin dari hasil kerja harian, penyelesaian blocker, bantuan lintas tim, disiplin, & lembur/tugas mendesak.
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

- **Aturan Adil untuk Banyak Tugas `Ringan (S)` & `Pekerjaan Tambahan` (*Tanpa Hukuman 0 Poin!*):**  
  Supaya karyawan rajin tidak patah semangat ketika sisa jam kerjanya masih banyak — sekaligus tetap menutup celah memecah 1 tugas kecil menjadi banyak tugas Ringan — sistem membedakan tugas tambahan berdasarkan penyebabnya:
  1. **Tugas tambahan dari atasan atau insiden kritis** (*`Penugasan Baru dari Atasan`* yang wajib memilih nama atasan penugas, serta *`Perbaikan Error / Bug Kritis`*): **selalu mendapat poin penuh (`+5` untuk Ringan, dst.)**, berapa pun tugas yang sudah selesai hari itu, dan **tidak mengurangi** hak poin untuk 3 komitmen pagi.
  2. **Tugas buatan sendiri oleh karyawan** *(3 komitmen pagi + tugas tambahan dengan alasan `Pengalihan Prioritas Kerja`, `Lainnya`, `Tugas Terlewat Dicatat Pagi`, atau `Komitmen Pagi Terlewat`)*: sampai **5 tugas Ringan per hari** *(3 komitmen pagi + maks. 2 tugas tambahan buatan sendiri)* langsung mendapat **`+5 poin penuh`** dan **otomatis sah dalam 2 hari kerja** seperti biasa.
  3. **Tugas Ringan buatan sendiri ke-6 dan seterusnya dalam 1 hari, ATAU ≥ 3 tugas Ringan untuk topik/proyek yang sama dalam 1 hari:** poinnya **tidak hangus menjadi `0`**, melainkan **ditahan sementara untuk diperiksa dan disetujui atasan dulu** *(tidak ikut otomatis sah)*. Jika memang benar pekerjaan berbeda yang nyata → atasan klik **Setuju** → karyawan **tetap menerima `+5 poin penuh`**. Jika ternyata memecah 1 pekerjaan kecil demi memperbanyak poin → atasan mengubah bobotnya ke nilai yang sebenarnya.
  4. **Khusus alasan `Tugas Terlewat Dicatat Pagi` & `Komitmen Pagi Terlewat`:** karyawan tetap menerima poin dasar `S/M/L/XL` agar hasil kerjanya tetap tercatat jujur, **tetapi tidak berhak Bonus Prioritas Tinggi maupun Tambahan Lembur/Mendesak** *(serta tetap terkena aturan `No Submission` pagi bila tidak ada koreksi yang disetujui)*.
- **Manfaat Tambahan (*Pengukur Beban Kerja*):** Sebaran ukuran **`S / M / L / XL`** otomatis memperkaya tab **Beban Kerja Tim** di Laporan Eksekutif untuk membedakan tim yang bebannya padat (`L/XL` menumpuk) vs yang masih longgar.

#### 2. Bonus Prioritas *(Memisahkan Kesulitan dengan Mendesaknya Tugas)*
Karyawan dapat menandai tugas sebagai **Normal** atau **Prioritas Tinggi / Mendesak** *(tenggat klien dekat, perintah mendesak atasan, atau menahan tim lain)*:

| Tingkat Prioritas | Tambahan Poin *(cair saat tuntas sesuai target)* | Definisi Tepat Waktu & Pengaman |
|---|---|---|
| **Normal** | `+0` *(memakai poin dasar)* | Bebas dipilih |
| **Prioritas Tinggi / Mendesak** | **+5 poin** *(untuk S / M)*<br>**+10 poin** *(untuk L / XL)* | • **Syarat Tepat Waktu:** status `Selesai` pada **hari yang sama** (`Carry-Over = 0`) untuk `S/M`, atau **maksimal `Carry-Over · Hari ke-1`** *(total 2 hari kerja)* untuk `L/XL` — atau tetap sah bila tertahan **Blocker aktif yang sah**. Tidak hangus hanya karena EOD dikirim terlambat sah sebelum batas kunci malam (`21:00 WIB`).<br>• Maksimal **2 komitmen Prioritas Tinggi per hari** untuk pilihan sendiri *(tugas dari `Penugasan Baru dari Atasan` atau terkait Blocker kritis boleh melampaui batas 2 ini)*.<br>• **Tidak ditumpuk dengan Tambahan Lembur/Mendesak:** otomatis diambil nilai yang lebih besar.<br>• *Contoh:* Perbaiki salah nominal pembayaran sebelum demo klien → **Ringan (+5) + Prioritas Tinggi (+5) = +10 poin**. |

#### 3. Aturan Status `Sebagian` *(Satu Total Maksimal per Tugas & Semua Angka Bulat)*
Pekerjaan besar kadang belum tuntas dalam 1 hari — atau terpotong karena ada tugas mendadak dari atasan (`Additional Work`). Agar usaha nyata yang ada buktinya tetap dihargai **tanpa bisa dipanen berkali-kali**, setiap tugas memakai **1 total poin maksimal** dengan rincian cicilan bilangan bulat *(berlaku menerus termasuk bila dimulai dari `Additional Work` lalu dilanjutkan di hari berikutnya)*:

| Ukuran Tugas | Total Maksimal | Hari 1 `Sebagian` *(+ bukti progres)* | Hari 2 `Sebagian` *(+ bukti baru)* | Hari 3+ `Sebagian` *(batas cicilan penuh)* | Saat Akhirnya `Selesai` *(+ bukti akhir)* | Total Tetap |
|---|---|---|---|---|---|---|
| **Ringan (S)** | **5** | **+2** *(1x saja)* | `+0` | `+0` | **+3** *(sisa)* | **5 poin** |
| **Sedang (M)** | **10** | **+3** *(30%)* | **+3** *(30%)* | `+0` | **+4** *(sisa 40%)* | **10 poin** |
| **Berat (L)** | **20** | **+6** *(30%)* | **+6** *(30%)* | `+0` | **+8** *(sisa 40%)* | **20 poin** |
| **Sangat Berat (XL)** | **30** | **+9** *(30%)* | **+9** *(30%)* | `+0` | **+12** *(sisa 40%)* | **30 poin** |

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
| **PIC Menyelesaikan Sementara via `Lanjut dengan Mitigasi`** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | Berlaku setelah dikonfirmasi / ditutup pelapor *(penghargaan atas pengaman sementara agar pekerjaan tetap jalan)*. |
| **Rekan Menuntaskan via `Beri Bantuan` (`Tandai Selesai & Tutup Tiket`)** | • **Sebelum lewat batas waktu:** setara poin dasar PIC (**`Low +8 · Med +12 · High +20 · Crit +30`**) **+ Bonus Lintas Divisi `+5`** *(khusus jika divisi penolong ≠ divisi pelapor)*<br>• **Sudah lewat batas waktu:** **50% poin dasar** *(tanpa Bonus Lintas Divisi)* | • Menghargai kolaborasi lintas divisi (`High` lintas divisi tepat waktu = **`+25`**) tanpa melampaui PIC Cepat Tanggap (`+30`) dan tanpa celah memanen poin dari tiket kadaluarsa.<br>• Jika dituntaskan rekan lain, PIC utama tidak mendapat poin penuntasan ganda, namun terbebas dari pengurangan keterlambatan bila tiket tuntas tepat waktu.<br>• **Anti-Kolusi:** pelapor tidak bisa membantu tiketnya sendiri; pasangan pelapor–penolong yang sama ≥ 4x/bulan otomatis ditandai untuk pemeriksaan Head/HRGA. |
| **Rekan Membantu Sebagian (`Terima Bantuan (Membantu Sebagian)`)** | • **+5 poin** *(bila diklik `Terima Bantuan (Membantu Sebagian)` oleh pelapor)*<br>• **`0` poin** *(bila diklik `Kembalikan Tiket`)* | • **Maksimal 1× (`+5 poin`) per penolong per tiket**, dan **maksimal 2 orang penolong berbeda per tiket** *(mencegah keroyokan panen `+5` di 1 tiket)*.<br>• **Anti-Dobel Tuntas:** jika penolong yang sama akhirnya menuntaskan tiket tersebut, sistem hanya menambahkan selisihnya (`poin tuntas - 5`). |

- **Anti-Poin Dobel (Komitmen Pagi / Pekerjaan Tambahan ↔ Blocker):** Jika PIC menautkan tiket Blocker yang sedang ia tangani ke dalam **Komitmen Pagi** atau **Pekerjaan Tambahan**, poin dari 1 pekerjaan yang sama **tidak pernah dihitung dua kali** — sistem otomatis mengambil **nilai tertinggi** *(mis. poin penyelesaian Blocker + Bonus Cepat Tanggap)*.
- **Jika PIC Berganti di Tengah Jalan / Tiket Dihapus:** Poin penuntasan menjadi hak **PIC yang benar-benar menuntaskan tiket**. Jika tiket telanjur lewat batas waktu karena PIC sebelumnya lalai lalu dialihkan ke atasan/PIC pengganti, pengurangan keterlambatan **hanya melekat pada PIC yang bertanggung jawab saat batas waktu terlewati** *(bukan menghukum PIC pengganti)*. Jika tiket dihapus pelapor sebelum selesai, PIC mendapat `0` poin & `0` pengurangan *(rekan yang sempat diberi `Membantu Sebagian +5` sebelumnya tetap aman)*.

---

### Sumber C — Disiplin Check-In Harian

| Kejadian | Usulan Poin | Catatan |
|---|---|---|
| **Morning Commitment & EOD Outcome tepat waktu (`ON-TIME`)** lengkap dengan bukti | **+2 poin / hari** *(maks. ±40 poin/bulan)* | Jika salah satu (Pagi atau Sore) berstatus **Terlambat Sah (`LATE`)** sebelum jam kunci, poin disiplin hari itu **`0` (tidak dikurangi penalti)**. Hari yang menggunakan Koreksi Pagi/Sore disetujui dibebaskan dari pengurangan, namun tetap tidak mendapat `+2` tepat waktu. |

---

### Sumber D — Lembur & Tugas Mendesak (*Urgen*)

| Kejadian | Usulan Poin | Syarat & Pengaman |
|---|---|---|
| **Jalur 1 (Otomatis):** `Additional Work` alasan **`Perbaikan Error / Bug Kritis`** *(selesai + bukti After)*<br>**Jalur 2 (Centang):** `Additional Work` dengan centang **`Klaim Lembur / Tugas Mendesak`** *(hanya aktif bila dikerjakan di luar jam kantor `09:00–17:00 WIB` / hari libur, atau penugasan mendadak atasan)* | **Tambahan Lembur / Mendesak:** `S +5` · `M +8` · `L +12` · `XL +15` *(atau penyesuaian manual atasan)* | • **Wajib disertai keterangan singkat** (waktu & instruksi) dan otomatis masuk **daftar sorotan atasan** untuk diperiksa faktanya.<br>• **Tidak berlaku** untuk alasan `Tugas Terlewat Dicatat Pagi` / `Komitmen Pagi Terlewat`.<br>• **Tidak ditumpuk dengan Bonus Prioritas Tinggi** (otomatis diambil nilai yang lebih besar). |

---

## 4. Aturan Pengurangan Poin (-) — Kapan Poin Dikurangi?

Pengurangan poin membedakan secara tegas antara **lupa satu kali**, **tugas macet tanpa kendala sah**, dan **pelanggaran integritas**.

| No | Kejadian Pemicu | Usulan Pengurangan | Aturan Keadilan & Pengaman |
|---|---|---|---|
| **1** | **Tidak Mengisi Laporan Harian (`No Submission`)** *(tanpa cuti resmi, dispensasi, atau koreksi disetujui)* | • **Kejadian ke-1** di bulan itu: **0 poin *(Pengingat saja)***<br>• **Kejadian ke-2 dst.:**<br>&nbsp;&nbsp;- Lupa salah satu (Pagi atau Sore saja): **-5 poin**<br>&nbsp;&nbsp;- Kosong keduanya seharian: **-10 poin** | Jika karyawan mengajukan **Koreksi Pagi / Koreksi Sore** dan **disetujui atasan**, pengurangan hari tersebut otomatis **dibatalkan** *(sekaligus poin output hari itu dihitung ulang)*. Pengiriman terlambat sah (`LATE`) sebelum jam kunci **tidak** dikenai pengurangan ini. |
| **2** | **Tugas Berlanjut (`Carry-Over`) Berulang Tanpa Kendala/Blocker Sah** *(mengacu langsung pada lencana `Carry-Over · Hari ke-N` di layar)* | • **Tanpa progres (`Belum Selesai`):** mulai **`Carry-Over · Hari ke-1`** *(hari kerja ke-2)* untuk `Prioritas Tinggi`, atau mulai **`Carry-Over Berulang · Hari ke-2`** *(hari kerja ke-3)* untuk `Normal` → **-5 poin / hari lanjutan**<br>• **Dengan bukti progres baru (`Sebagian`):** `Ringan/Sedang` mulai **`Carry-Over Berulang · Hari ke-2`** *(hari kerja ke-3)*; `Berat/Sangat Berat` diberi ruang wajar s.d. `Hari ke-2` *(total 3 hari kerja)*, baru kena **-5 poin / hari** mulai **`Carry-Over Berulang · Hari ke-3`** *(hari kerja ke-4+)* | Jika tertahan **tiket Blocker aktif** atau jeda eksternal/prasyarat yang sah → **dibebaskan dari pengurangan (`0`)**. Hari Cuti Resmi, Dispensasi, & Hari Libur Kantor **tidak pernah** dihitung menambah hari keterlambatan. |
| **3** | **Blocker Lewat Batas Waktu Penanganan Tanpa Jeda Sah** *(sesuai Mode Jam Kerja vs Darurat 24/7)* | PIC membiarkan tiket aktif melewati target batas waktu:<br>• `Low`: **-5** · `Medium`: **-10**<br>• `High`: **-15** · `Critical`: **-25**<br>• **Jeda Internal lewat janji (`Estimasi Jeda Lewat` > 24 jam kerja tanpa pembaruan):** **-10 poin** | Malam hari, akhir pekan, Hari Libur Kantor (untuk Mode Jam Kerja), serta waktu jeda sah tidak pernah dihitung sebagai keterlambatan. Saat PIC sakit/cuti mendadak, tiket dijeda atau dialihkan agar tidak menghukum secara tidak adil. |
| **4** | **Menyembunyikan Risiko / Blocker *(Pelanggaran Integritas)*** | • Dampak skala tugas / internal tim: **-25 poin** *(ditetapkan Head Divisi)*<br>• Dampak skala klien / produksi / keuangan: **-50 poin** *(diajukan Head Divisi, baru memotong saldo setelah **disetujui Direktur**)* | *Contoh:* H-10 s.d. H-1 terus lapor `GREEN` aman tanpa pernah lapor `YELLOW`/`RED` atau membuka Blocker, lalu di hari H tiba-tiba gagal.<br>**Wajib verifikasi atasan** (sistem hanya memberi peringatan *Indikasi Risiko Disembunyikan*; atasan memeriksa fakta & menulis alasan + bukti). |
| **5** | **Bukti Palsu, Sengaja Memecah/Memanipulasi Bobot Berulang, atau Blocker Mengada-ada** | Poin tugas terkait dibatalkan + **-20 poin** | Termasuk bila seseorang sengaja membuka tiket Blocker mengada-ada sekadar menghindari pengurangan *Carry-Over*. Wajib verifikasi Head Divisi & tercatat permanen di jejak audit. |

---

## 5. Cara Menentukan Ukuran Tugas, Peran AI, & Alur Hemat Waktu Atasan

Agar pengisian tetap cepat (**≤ 3 menit**) dan atasan **tidak terbebani klik setuju puluhan tugas setiap hari**, alurnya dibuat 3 langkah simpel:

1. **Saat Isi Morning / Additional Work (Karyawan):**  
   Karyawan memilih ukuran `S / M / L / XL` & Prioritas (`Normal / Prioritas Tinggi`) berdasarkan contoh divisinya — **atau klik `Sarankan Bobot (AI)`** untuk mendapatkan rekomendasi ukuran + 1 kalimat alasan secara instan.
2. **Saat EOD Sore (Poin Sementara Tercatat):**  
   Begitu karyawan mengirim EOD (`Selesai` atau `Sebagian`) lengkap dengan bukti *After*, poin sementara langsung muncul di catatan karyawan.
3. **Otomatis Sah dalam 2 Hari Kerja (Hemat Waktu Atasan!):**  
   - **Mengapa dipilih 2 hari kerja?** Karyawan biasanya mengirim laporan sore/malam (`17:00–21:00 WIB`) saat atasan sedang rapat atau sudah pulang. Waktu tunggu **2 hari kerja berikutnya** *(tidak termasuk Sabtu, Minggu, dan tanggal merah)* memberi ruang cukup bagi atasan yang sibuk (besok & lusa) untuk mengecek jika ada yang keliru — tanpa membuat poin karyawan menggantung terlalu lama sampai seminggu.
   - **Untuk 95% pekerjaan normal (`S, M, L, XL`):** atasan **tidak perlu mengklik setuju satu per satu** — bila lewat 2 hari kerja tidak ada koreksi, poin otomatis menjadi sah permanen.
   - **Dua jenis pemeriksaan khusus untuk atasan:**
     - **A. Wajib Diperiksa & Disetujui Atasan Dulu *(TIDAK ikut otomatis sah)*:**
       1. Tugas **`Ringan (S)` buatan sendiri ke-6 dan seterusnya** dalam 1 hari,
       2. Terdapat **≥ 3 tugas `Ringan (S)` untuk topik/proyek yang sama** dalam 1 hari.  
       *(Pengaman anti-macet: sistem mengirim pengingat ke atasan di Hari Kerja ke-2; jika atasan sedang cuti otomatis dialihkan ke Reviewer Sementara, dan jika lewat 5 hari kerja belum direspons akan naik ke Head Divisi / HRGA agar hak karyawan rajin tidak pernah menggantung.)*
     - **B. Tanda Sorotan Khusus *(tetap otomatis sah 2 hari kerja bila atasan menilai wajar, cukup koreksi jika keliru)*:**
       1. Tugas berukuran **`Sangat Berat (XL)`**,
       2. Pilihan ukuran karyawan **lebih tinggi dari saran AI**,
       3. Klaim **Lembur / Tugas Mendesak** (`Additional Work`),
       4. Tugas yang sudah mendapat cicilan **`Sebagian`** lalu keesokan harinya dipilih **`Dibatalkan` / `Tidak Dilanjutkan`**,
       5. Pasangan **`Beri Bantuan` berulang ≥ 4x/bulan** atau peringatan **Indikasi Risiko Disembunyikan** *(lapor `GREEN` terus lalu gagal di hari H)*.

### Spesifikasi AI yang Diusulkan
- **Model Rekomendasi:** **Google Gemini API (`Gemini 2.5 Flash`)** *(alternatif setara: **OpenAI `GPT-4o-mini`** — arsitektur fleksibel agar mudah diganti lewat pengaturan)*.
- **Kecepatan, Biaya, & Batas Pemakaian:** Respon < 1 detik, sangat akurat memahami bahasa Indonesia kantor lintas divisi, biaya kisaran puluhan ribu rupiah/bulan, dilengkapi **batas wajar maks. 15 klik `Sarankan Bobot (AI)` / pengguna / hari + simpan hasil sementara (*cache*) 24 jam** untuk mencegah pemborosan kuota.
- **Privasi & Keandalan:** Hanya mengirim **teks deskripsi tugas + nama divisi + tabel contoh ukuran** (tidak pernah mengirim nama karyawan, email, gaji, atau berkas lampiran). Jika API AI sedang gangguan, karyawan tetap dapat memilih ukuran manual tanpa menghambat pekerjaan.

---

## 6. Wewenang Atasan, Batas Perubahan Manual, & Hak Klarifikasi Karyawan

### A. Siapa Boleh Menambah, Mengurangi, atau Mengoreksi Poin Siapa?

| Peran Atasan | Cakupan Karyawan | Kewenangan & Batas Maksimal per Kejadian |
|---|---|---|
| **Atasan Langsung (N+1) & Head Divisi** | Bawahan langsung / anggota divisinya | • Koreksi ukuran tugas, verifikasi tugas Ringan ke-6+ & lembur/mendesak, serta penyesuaian manual biasa: **maks. ±30 poin**.<br>• **Pengurangan Integritas `-25`:** boleh ditetapkan langsung oleh Head Divisi.<br>• **Pengurangan Integritas `-50`:** diajukan Head Divisi *(status `Menunggu Persetujuan Direktur`, baru memotong saldo setelah **Direktur menyetujui**)*. |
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
| **Lupa isi EOD (kena `-5`), besok ajukan `Koreksi Evaluasi Sore` dan disetujui atasan** | Pengurangan `-5` otomatis dibatalkan & poin hasil kerja hari itu dihitung ulang; Bonus Disiplin `+2` tetap tidak diberikan karena memang lewat batas waktu. |
| **Sudah dapat cicilan `Sebagian`, besok tugas `Dibatalkan` / `Tidak Dilanjutkan`** | Poin progres tetap aman bila pembatalan sah (keputusan atasan/klien), namun otomatis masuk sorotan atasan agar tidak disalahgunakan untuk panen cicilan tanpa menyelesaikan tugas. |
| **Tiket Blocker sudah `Selesaikan` oleh PIC, lalu Pelapor klik `Kembalikan Tiket`** | Poin PIC batal cair (`0`) dan waktu penanganan berjalan lagi sampai kendala benar-benar beres dan ditutup pelapor. |
| **Tiket Blocker telanjur lewat batas waktu di PIC lama, lalu dialihkan ke atasan / PIC baru** | Pengurangan keterlambatan tetap melekat pada **PIC saat batas waktu terlewati**; poin penuntasan diberikan ke **PIC yang berhasil menyelesaikannya**. |
| **2 rekan berbeda membantu di 1 tiket Blocker yang sama** | Rekan A (`Membantu Sebagian`) dapat `+5` (maks. 2 orang penolong berbeda per tiket); Rekan B (`Tandai Selesai & Tutup Tiket`) dapat poin penuntasan penuh (+ Bonus Lintas Divisi `+5` bila beda divisi & tepat waktu). |
| **Atasan lupa/cuti saat ada tugas `Menunggu Pemeriksaan Atasan`** | Pengingat otomatis di Hari Kerja ke-2; bila cuti dialihkan ke Reviewer Sementara; bila > 5 hari kerja belum direspons otomatis naik ke Head Divisi / HRGA. |
| **Karyawan sakit/cuti resmi di tengah tugas `Carry-Over` atau pindah jabatan di tengah bulan** | Hari cuti/libur tidak menambah pengurangan *Carry-Over*; target bulanan otomatis dihitung proporsional per segmen jabatan/hari kerja aktif. |

---

## 8. Usulan Penerapan Bertahap *(Masa Uji Coba & Penyesuaian 1 Bulan)*

Agar transisi berjalan mulus tanpa menimbulkan keresahan di tim:
- **Bulan ke-1 (Masa Uji Coba & Penyesuaian):** Sistem poin sudah aktif berjalan penuh dan rapor terlihat oleh karyawan serta atasan, namun **belum langsung mengikat penilaian resmi atau sanksi**. Di akhir bulan ke-1, manajemen & HRGA meninjau data nyata seluruh divisi — khususnya apakah target `350 / 500` *(termasuk target untuk **Head Divisi / PM** yang porsi koordinasinya besar)* dan batas pemeriksaan tugas Ringan sudah terasa pas.
- **Bulan ke-2 dst. (Berlaku Resmi):** Setelah angka disesuaikan bila perlu lewat menu Kebijakan, sistem poin resmi digunakan sebagai bahan objektif evaluasi performa.

---

## 9. Lembar Persetujuan & Koreksi Stakeholder

Penandatanganan lembar ini sekaligus menjadi **keputusan tata kelola resmi** (sesuai ketentuan *Performance Transition Framework* WorkPulse) agar tim pengembang dapat langsung mengimplementasikan sesuai kesepakatan final:

| No | Poin Aturan yang Diusulkan | Angka / Ketentuan Usulan | Keputusan *(Centang)* | Jika Diubah, Menjadi: |
|---|---|---|---|---|
| **1** | Target Poin Bulanan *(penyesuaian cuti, dispensasi, libur, karyawan baru, & pindah jabatan; `0 Komitmen` tidak memotong target; tutup buku H+3; tanpa peringkat adu skor)* | Magang/Jr: **350** · Staf/Sr: **500** · Lead/Head/PM: **500** *(CEO/Admin/Dispensasi Permanen & 0 hari aktif dikecualikan)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **2** | Ukuran Tugas Harian *(S / M / L / XL)* & Aturan Banyak Tugas Ringan | **+5 / +10 / +20 / +30** · Tugas atasan/error kritis selalu penuh; buatan sendiri s.d. 5 Ringan/hari otomatis sah; ke-6+ atau ≥3 topik sama **diperiksa atasan dulu** *(bukan 0 poin)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **3** | Bonus Prioritas Tinggi / Mendesak *(tidak ditumpuk lembur; tidak berlaku untuk lupa catat pagi)* | **+5** *(S/M, tuntas hari sama)* · **+10** *(L/XL, maks. Carry-Over Hari ke-1 / tertahan blocker sah)*, maks. 2 pilihan sendiri/hari | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **4** | Aturan Status `Sebagian` *(Satu Total Maksimal — Angka Bulat, lintas Additional Work → Morning)* | `S`: **2 + 3** · `M`: **3 + 3 + 4** · `L`: **6 + 6 + 8** · `XL`: **9 + 9 + 12** *(batal/berhenti pasca-cicilan masuk sorotan atasan)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **5** | Poin Blocker *(memakai mesin Jam Kerja vs Darurat 24/7; anti-dobel Komitmen; cair saat `Tandai Selesai & Tutup Tiket` / otomatis 2 hari kerja)* | PIC: **+8/+12/+20/+30** (+ Cepat ≤50%: **+5/+10**; telat / mitigasi: **50%**)<br>Beri Bantuan: **+8/+12/+20/+30** (+ Lintas Divisi **+5** bila tepat waktu; telat **50%**) · Sebagian: **+5** *(maks. 1x/orang, maks. 2 orang/tiket, tidak dobel)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **6** | Bonus Disiplin Check-In & Lembur/Mendesak | Disiplin `ON-TIME`: **+2/hari** *(`LATE` = 0, bukan pengurangan)* · Lembur/Mendesak *(Error Kritis / Centang luar jam kerja)*: **`S +5 · M +8 · L +12 · XL +15`** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **7** | Pengurangan Kepatuhan, *Carry-Over*, & Keterlambatan Blocker | `No Submission` ke-2 dst.: **-5** *(1 sesi)* / **-10** *(seharian)* · *Carry-Over* tanpa blocker: **-5/hari** *(sesuai `Carry-Over · Hari ke-N`)* · Lewat Batas Waktu: **-5/-10/-15/-25** · Jeda Lewat >24j kerja: **-10** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **8** | Pengurangan Integritas & Manipulasi | Menyembunyikan risiko: **-25** *(Head)* atau **-50** *(Head + **persetujuan Direktur**)* · Bukti palsu / pecah tugas berulang / blocker mengada-ada: **batal poin + -20** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **9** | Persetujuan 2 Hari Kerja & AI Saran Bobot | **Otomatis sah 2 hari kerja** *(kecuali tugas Ringan ke-6+ / ≥3 topik sama yang wajib dicek atasan; naik ke Head/HRGA bila >5 hari kerja)* · AI **Gemini 2.5 Flash** *(maks. 15x/hari + cache 24j)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **10** | Batas Koreksi Manual, Banding, & Masa Uji Coba | Head/N+1 **±30** · PM **±20** · Direktur **penuh** · Klarifikasi **2 hari kerja** *(penengah N+2/HRGA)* · **1 bulan Masa Uji Coba & Penyesuaian** | `[ ] Setuju`  `[ ] Ubah` | ............................ |

**Catatan Tambahan Stakeholder:**  
....................................................................................................................................  
....................................................................................................................................  

**Disetujui / Ditinjau oleh:** ________________________  ·  **Tanggal:** ____ / ____ / 2026

---

## 10. Lampiran Teknis Implementasi *(Acuan Developer WorkPulse)*

Bagian ini disusun khusus untuk mempermudah implementasi langsung pada basis kode WorkPulse (`NestJS + Prisma/PostgreSQL + Vue 3`) agar seluruh aturan bisnis di atas selaras 100% dengan skema eksisting tanpa ambiguitas:

### A. Penambahan Skema Database (`backend/prisma/schema.prisma`)
1. **Konfigurasi Kebijakan Terversi (`PolicyCategory`):** Tambahkan nilai enum `POINT_SYSTEM` pada `PolicyCategory` agar seluruh angka target, bobot `S/M/L/XL`, batas pemeriksaan tugas Ringan, poin Blocker, dan pengurangan tersimpan sebagai versi JSON di tabel `policies` (dapat diubah HRGA/Direktur lewat `/admin/policies` tanpa *redeploy* dan tidak mengubah histori masa lalu).
2. **Kolom Tambahan pada `Commitment` & `AdditionalWork`:**
   - `complexityScale` (`S | M | L | XL`, default `M`), `priorityLevel` (`NORMAL | HIGH`, default `NORMAL`), `aiSuggestedScale`, `aiSuggestedReason`, `originAdditionalWorkId` *(khusus `Commitment`, untuk menjaga 1 total poin maksimal saat tugas dimulai dari `Additional Work` lalu berlanjut ke Morning)*, dan `isOvertimeUrgent` *(boolean, khusus `AdditionalWork`)*.
3. **Tabel Catatan Riwayat Poin *Append-Only* (`point_ledger_entries`):**
   - Kolom inti: `id`, `userId`, `workDate` *(`@db.Date`, acuan wajib penentuan bulan rapor)*, `periodMonth` *(`YYYY-MM`)*, `sourceType` (`OUTPUT_BASE`, `OUTPUT_PARTIAL`, `PRIORITY_BONUS`, `OVERTIME_BONUS`, `BLOCKER_PIC`, `BLOCKER_FAST_BONUS`, `BLOCKER_SUPPORT`, `DISCIPLINE_ONTIME`, `PENALTY_NOSUB`, `PENALTY_CARRYOVER`, `PENALTY_SLA_BREACH`, `PENALTY_INTEGRITY`, `MANUAL_ADJUSTMENT`, `CORRECTION_REVERSAL`), `sourceEntityType`, `sourceEntityId`, `idempotencyKey` *(`@unique` — jaminan mutlak anti-poin dobel bila job/request berjalan ulang)*, `pointsDelta` *(Int)*, `status` (`PENDING_AUTO_APPROVE | PENDING_MANAGER_REVIEW | APPROVED | PENDING_DIRECTOR_APPROVAL | REVERSED`), `reasonCategory`, `reasonNote`, `actorUserId`, `approvedByUserId`, `autoApproveAt`, `createdAt`.
   - **Prinsip akuntansi:** saldo tidak pernah di-`UPDATE` atau di-`DELETE`; pembatalan/koreksi selalu menambah baris balik (`REVERSAL` / selisih delta) agar jejak audit 100% utuh.
4. **Tabel Pendukung:** `point_disputes` *(klarifikasi/banding 2 hari kerja + eskalasi N+2/HRGA)* dan `monthly_point_closings` *(kunci permanen per `periodMonth` pada Hari Kerja ke-3 bulan berikutnya)*.

### B. Pemetaan Tepat ke Logika & Field Eksisting WorkPulse
- **Penanganan Tugas Ringan (`S`) & `PENDING_MANAGER_REVIEW`:** Tugas tambahan dengan `reason IN ('NEWLY_ASSIGNED', 'OPERATIONAL_INCIDENT')` langsung berstatus `PENDING_AUTO_APPROVE` (tidak memotong kuota harian). Untuk sumber lain (Morning + `PRIORITY_CHANGE`, `OTHER`, `MISSED_IN_PLANNING`, `MORNING_CUTOFF_MISSED`), hitung jumlah item skala `S` hari tersebut (`workDate`): item ke-1 s.d. ke-5 → `PENDING_AUTO_APPROVE`; item ke-6+ ATAU bila terdapat ≥ 3 item `S` dengan `projectCode`/topik sama → `PENDING_MANAGER_REVIEW` (dikirim pengingat Hari Kerja ke-2; bila atasan cuti dialihkan ke `TemporaryReviewerAssignment`; bila > 5 hari kerja belum direspons otomatis naik ke Head/HRGA).
- **Jam Kerja Gelombang 3 (`OperatingHoursCalculator`):** Pakai `backend/src/daily/services/operating-hours.calculator.ts` untuk `activeElapsedSeconds` (`BUSINESS_HOURS` vs `EMERGENCY_24_7`, melewati `CompanyHoliday` & `BlockerPauseLog`). Syarat Cepat Tanggap: `activeElapsedSeconds <= 0.5 × targetDurationSeconds`.
- **Sinkronisasi `carryOverDaysCount` (Anti *Off-by-One*):** Di `daily.service.ts`, hari ke-1 = `0`, `Carry-Over · Hari ke-1` = `1`, `Hari ke-2` = `2`, `Hari ke-3` = `3`. Pengurangan tanpa Blocker aktif: `NOT_COMPLETED` → `HIGH` saat `>= 1`, `NORMAL` saat `>= 2`; `PARTIALLY_COMPLETED` → `S/M` saat `>= 2`, `L/XL` saat `>= 3`. Hari `APPROVED_LEAVE`, `EXEMPTED`, & `CompanyHoliday` dilewati.
- **Anti-Poin Dobel (Komitmen / Additional Work ↔ Blocker):** Cek 3 relasi eksisting: `BlockerTicket.linkedCommitmentId` *(pelapor)*, `orgContextSnapshot.commitmentMeta[seq].linkedBlockerId` *(PIC Morning)*, dan `orgContextSnapshot.additionalWorkMeta[id].linkedBlockerId` *(PIC Additional Work)*. Gunakan `idempotencyKey` `(userId, blockerId)` untuk mengambil `MAX(poinOutput, poinBlocker)` (catat selisih positif saja).
- **Anti-Spam `Beri Bantuan` (`SupportContribution`):** Kunci `idempotencyKey = "support-partial:{blockerId}:{supporterUserId}"` untuk `+5` (maks. 1×/orang dan maks. 2 penolong berbeda per tiket). Saat `RESOLVE_AND_CLOSE` (`Tandai Selesai & Tutup Tiket`), cek apakah entri `support-partial` milik penolong itu sudah ada; bila ada, catat `poinPenuntasan - 5`.
- **Koreksi Laporan, Reopen, Pengalihan PIC, & `PENDING_DIRECTOR_APPROVAL`:** (1) Approval `CorrectionRequest` memicu `CORRECTION_REVERSAL` penalti `No Submission` + hitung selisih poin output (`DISCIPLINE_ONTIME` tetap tidak diberikan). (2) `reopen` tiket membatalkan pencairan PIC (atau buat `REVERSAL`). (3) Pengurangan keterlambatan melekat pada `assignedOwnerId` saat `targetResolutionAt` terlewati; poin tuntas ke PIC yang menyelesaikan. (4) Pengajuan `-50` disimpan berstatus `PENDING_DIRECTOR_APPROVAL` (belum memotong saldo sampai Direktur menyetujui; bila lewat tutup buku H+3, arahkan `periodMonth` ke bulan berjalan).
- **Target *Pro-Rata* Segmen Jabatan, Scheduler, & Pengaman AI:** (1) Hitung target bulanan berdasarkan segmen aktif di `organizational_assignments` (`effectiveDate`–`endDate`) dikurangi `CompanyHoliday`, `LeaveRequest (APPROVED)`, dan `BoundedExemption`; bila hari kerja aktif = `0` tandai `EXEMPTED` (hindari `0/0`). (2) Cron `00:15 WIB` (`Asia/Jakarta`, memakai `WorkdayService`): ubah `PENDING_AUTO_APPROVE` > 2 hari kerja menjadi `APPROVED`, cairkan poin PIC untuk tiket `RESOLVED` > 2 hari kerja tanpa `reopen`, kirim pengingat/eskalasi `PENDING_MANAGER_REVIEW`, dan kunci `monthly_point_closings` pada Hari Kerja ke-3 tiap bulan. (3) Endpoint `POST /points/ai-suggest-scale`: *rate-limit* 15x/user/hari, *cache* 24 jam per hash `(function, normalizedTaskText)`, timeout 4 detik, tanpa PII, fallback manual bila API gagal.
