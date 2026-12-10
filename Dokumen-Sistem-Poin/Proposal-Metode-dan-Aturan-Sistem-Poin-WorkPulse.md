# Proposal Metode & Aturan Sistem Poin Performa — Dutamedia WorkPulse

**Disusun untuk:** Evaluasi & Persetujuan Pimpinan / Stakeholder PT Dutamedia Mandiri Pratama  
**Status Dokumen:** Draf Usulan v1.1 *(Telah Diselaraskan dengan Mesin Jam Kerja Gelombang 3 & Blueprint Teknis Implementasi — belum diterapkan ke sistem sebelum disepakati)*  
**Tanggal:** 10 Desember 2026  

---

## Ringkasan 1 Menit

Sistem poin WorkPulse dirancang untuk menjawab **2 hal utama** sesuai arahan pada rapat sebelumnya:
1. **Mengukur output kerja nyata setiap hari** yang disertai bukti sebelum–sesudah (*Before–After*).
2. **Menghargai kecepatan merespons & menyelesaikan kendala (*blocker*)** sebelum masalah membesar, dengan perhitungan waktu kerja yang adil (`Mode Jam Kerja 09:00–17:00 WIB + Hari Libur` vs `Darurat 24/7`).

> **Catatan untuk Bapak/Ibu Stakeholder:**  
> Seluruh **angka poin, target, dan penalti** di dokumen ini adalah **angka usulan awal**. Nantinya semua angka dapat diubah sendiri oleh Manajemen/HRGA lewat menu **Kebijakan** tanpa perlu bantuan developer. Di **Bagian 9** tersedia **Lembar Persetujuan** — Bapak/Ibu cukup mencentang **Setuju** atau menuliskan angka pengganti yang diinginkan. Di **Bagian 10** tersedia **Lampiran Teknis Implementasi** khusus sebagai panduan acuan tim pengembang.

---

## 1. Lima Prinsip Utama (Agar Adil & Tidak Bisa Diakali)

Agar sistem poin benar-benar membantu kinerja — bukan malah membuat karyawan stres atau mencari celah — seluruh aturan dibangun di atas 5 prinsip ini:

1. **Jujur melapor masalah tidak pernah dihukum.**  
   Karyawan yang melapor risiko **`YELLOW` / `RED`** atau membuka tiket **Blocker** sejak dini **tidak pernah dikurangi poinnya**. Yang dikurangi poinnya justru bila kendala disembunyikan sampai akhirnya gagal selesai di hari H.
2. **Dinilai dari kesulitan & dampak hasil, bukan banyaknya pecahan tugas atau lama jam kerja.**  
   Sistem menerapkan **batas pagu poin harian untuk tugas `Ringan (S)` (maks. `+15 poin/hari`)** serta deteksi pemecahan tugas oleh AI & atasan, sehingga memecah pekerjaan kecil menjadi banyak item tidak bisa dipakai untuk memanen poin. Sebaliknya, karyawan yang cekatan menyelesaikan tugas **Berat** dalam waktu singkat tetap mendapat poin penuh tugas **Berat**.
3. **Satu tugas punya satu pagu poin maksimal (seluruh poin berupa angka bulat).**  
   Pekerjaan yang berjalan beberapa hari tetap bisa mendapat poin progres yang adil, tetapi total poinnya **tidak pernah melebihi pagu bobot tugas tersebut**.
4. **Cuti, dispensasi, hari libur, karyawan baru, & peran tertentu dihitung secara adil.**  
   Target bulanan otomatis menyesuaikan jumlah hari kerja aktif (*pro-rata*) termasuk hari libur kantor dan karyawan yang baru bergabung di tengah bulan. Direktur (`CEO`), System Admin, dan karyawan dengan **Dispensasi Permanen** tidak dibebani target poin bulanan.
5. **Manusia tetap penentu akhir & tanpa peringkat adu skor (*No Leaderboard*).**  
   AI hanya membantu memberi saran bobot tugas dan menandai data janggal untuk atasan — AI **tidak pernah** memotong poin atau menjatuhkan sanksi otomatis. Laporan tim juga **tidak menampilkan peringkat #1–#N**, melainkan fokus pada pembinaan dan pemerataan beban kerja.

---

## 2. Target Poin Bulanan, Batas Tutup Buku, & Cara Membaca Rapor

### A. Usulan Target Poin Bulanan (3 Kelompok Sederhana)

Target tidak dibuat 1 angka sama rata karena beban kerja Magang, Staf, dan Pimpinan berbeda — namun cukup dibagi 3 kelompok agar tetap sederhana:

| Kelompok Peran | Usulan Target Bulanan *(20 Hari Kerja)* | Fokus Sumber Poin Utama |
|---|---|---|
| **Magang / Junior** | **350 poin / bulan** *(±17,5 poin/hari)* | Disiplin harian + penyelesaian tugas Ringan–Sedang |
| **Staf / Senior / Spesialis** | **500 poin / bulan** *(±25 poin/hari)* | Output harian (Sedang–Berat) + bantuan rekan + disiplin |
| **Lead / Manager / Head / PM** | **500 poin / bulan** *(±25 poin/hari · dievaluasi saat Bulan Kalibrasi)* | Keseimbangan antara output pribadi + **kecepatan tangani blocker tim & bantuan lintas divisi** |

- **Perhitungan *Pro-Rata* Otomatis (Cuti, Dispensasi, Hari Libur Kantor, & Karyawan Baru):**  
  `Target Bulan Ini = (Hari Kerja Aktif Karyawan ÷ Total Hari Kerja Efektif Bulan Itu) × Target Standar` *(dibulatkan ke angka bulat terdekat)*.  
  - `Total Hari Kerja Efektif Bulan Itu` = seluruh hari Senin–Jumat dikurangi **Hari Libur Kantor** yang terdaftar di menu Kebijakan.
  - `Hari Kerja Aktif Karyawan` = total hari kerja efektif bulan itu dikurangi hari **Cuti Resmi Disetujui**, hari **Dispensasi Resmi**, serta hari sebelum **tanggal aktif bergabung** (bagi karyawan baru yang masuk di tengah bulan).
  - *Contoh:* Bulan berjalan memiliki **20 hari kerja efektif** (target standar 500 poin = 25 poin/hari). Jika staf mengambil **cuti resmi 4 hari**, hari kerja aktifnya 16 hari → targetnya otomatis **`16 × 25 = 400 poin`**. Jika karyawan baru aktif mulai tengah bulan (sisa 10 hari kerja), target bulan pertamanya otomatis **`250 poin`**.
- **Bagaimana dengan Kasus `0 Komitmen`?**  
  Memilih **`0 Komitmen`** di formulir pagi **tidak otomatis memotong target bulanan** *(mencegah celah mengurangi target sendiri, sekaligus agar atasan langsung melihat bila ada anggota tim yang sedang menunggu tugas / beban kerja rendah)*. Jika pada hari tersebut karyawan mengikuti **pelatihan resmi / dinas luar**, HRGA/Admin mencatatnya sebagai **Dispensasi Resmi** sehingga target otomatis dipotong *pro-rata* secara sah.
- **Aturan Tutup Buku Akhir Bulan (*Tepat Bulan & Anti-Ubah Mundur*):**  
  - Poin selalu dicatat pada **bulan sesuai tanggal kerja (`workDate`) / tanggal EOD atau tanggal `Tandai Selesai & Tutup Tiket`**, **bukan** tanggal *auto-approve*. Jadi pekerjaan yang tuntas pada **30–31 Desember** dan otomatis sah pada **2 Januari** tetap masuk ke **Rapor Bulan Desember**.
  - Rapor bulanan resmi **dikunci permanen pada Hari Kerja ke-3 bulan berikutnya** *(setelah masa Default-Approve 2 hari kerja untuk tanggal 30–31 tuntas)*. Setelah dikunci, rapor bulan lalu tidak pernah berubah mundur; bila ada klarifikasi/banding atau persetujuan Direktur yang baru putus setelah tanggal kunci, selisih poinnya dicatat sebagai penyesuaian di bulan berjalan.
  - Khusus tugas multi-hari yang melewati ganti bulan *(mis. tgl 31 baru `Sebagian`, lalu `Selesai` tgl 2)*: poin `Sebagian` tgl 31 masuk **bulan lama**, sedangkan sisa poin `Selesai` tgl 2 masuk **bulan baru**.
- **Pengecualian Peran:** **Direktur (`CEO`)**, **System Admin**, dan karyawan berstatus **Dispensasi Permanen** dikecualikan dari target poin bulanan (tetap memiliki akses penuh memantau rapor & memberi penyesuaian poin tim).

### B. Cara Membaca Rapor Poin Bulanan *(Individu & Rekap Tim untuk Manajemen)*

#### 1. Rapor Per Individu *(Untuk Karyawan & Atasan)*
Di akhir bulan, rapor **tidak hanya menampilkan 1 angka akhir**, melainkan **3 angka terpisah** agar manajemen langsung memahami konteksnya:
- **Poin Kinerja (+):** total poin dari output, blocker, bantuan lintas tim, disiplin, & tugas mendesak.
- **Pengurangan (-):** total penalti dari ketidakpatuhan, keterlambatan blocker, atau menyembunyikan risiko.
- **Skor Bersih & Persentase Target:** `Skor Bersih = Poin Kinerja (+) - Pengurangan (-)`, lalu dibandingkan dengan Target *Pro-Rata*:

| Pencapaian Target | Kategori Status Performa | Makna Praktis bagi Manajemen |
|---|---|---|
| **≥ 110%** | **Sangat Baik *(Melebihi Target)*** | Kontribusi menonjol / kandidat apresiasi |
| **95% – 109%** | **Baik *(Memenuhi Target)*** | Kinerja sehat & sesuai standar perusahaan |
| **75% – 94%** | **Perlu Pembinaan *(Coaching)*** | Perlu diskusi 1-on-1 untuk cek hambatan atau beban kerja |
| **< 75%** | **Di Bawah Standar** | Perlu evaluasi khusus oleh Head & HRGA |

#### 2. Tabel Rekap Tim & Beban Kerja *(Khusus Head Divisi, HRGA, & Direktur — Tanpa Leaderboard)*
Selain melihat rapor per individu, **Head Divisi** *(khusus anggota divisinya)* serta **Direktur & HRGA** *(lintas seluruh divisi)* memiliki **Tabel Rekap Poin Tim** dalam 1 layar yang menampilkan: `Nama`, `Divisi`, `Poin Kinerja (+)`, `Pengurangan (-)`, `Skor Bersih`, `Target Pro-Rata`, `% Pencapaian`, **`Komposisi Bobot Tugas (S / M / L / XL)`**, dan `Status Performa` — lengkap dengan filter periode (bulanan/kuartalan) serta tombol ekspor laporan. **Sesuai prinsip non-leaderboard WorkPulse, daftar ini diurutkan alfabetis per nama atau per divisi (tidak pernah menampilkan peringkat #1, #2, #3).**

---

## 3. Aturan Penambahan Poin (+) — Dari Mana Poin Didapat?

Poin berasal dari **4 sumber utama** yang semuanya tercatat otomatis dengan bukti di WorkPulse:

### Sumber A — Output Kerja Harian *(Komitmen Pagi & Tugas Tambahan)*

Agar adil untuk semua divisi sekaligus mencegah karyawan hanya memilih tugas mudah atau memecah tugas, penilaian output memisahkan **2 hal**: **Tingkat Kesulitan** (poin dasar) dan **Tingkat Prioritas** (bonus jika mendesak & tuntas sesuai target).

#### 1. Poin Dasar Berdasarkan Tingkat Kesulitan / Kompleksitas

| Skala | Poin Dasar | Ciri Utama Pekerjaan | Contoh Nyata Lintas Divisi |
|---|---|---|---|
| **Ringan (S)** | **+5** *(plafon maks. `+15/hari`)* | Rutin, langkah jelas, langsung dikerjakan sendiri tanpa koordinasi rumit | • *IT:* Perbaiki teks/label tombol, update konfigurasi kecil<br>• *Finance:* Cek & verifikasi 1–3 bukti transaksi sederhana<br>• *HRGA/Admin:* Buat surat keterangan standar, input data cuti<br>• *Sales/Konten:* Follow-up rutin klien, revisi minor 1 materi |
| **Sedang (M)** | **+10** | Butuh analisis/pengerjaan bertahap, menghasilkan 1 output utuh | • *IT:* Buat 1 halaman form + validasi, perbaiki bug modul tertentu<br>• *Finance:* Rekap laporan mingguan, proses penagihan (*invoicing*) klien<br>• *HRGA/Admin:* Seleksi & jadwalkan wawancara kandidat, kelola pengadaan<br>• *Sales/Konten:* Susun penawaran harga klien, buat 1 paket desain/materi |
| **Berat (L)** | **+20** | Kompleks, menyentuh beberapa bagian/data, berdampak besar pada target proyek/divisi | • *IT:* Integrasi API pihak ketiga + pengujian alur penuh<br>• *Finance:* Rekonsiliasi & tutup buku bulanan, penyusunan laporan pajak<br>• *HRGA/Admin:* Penyusunan kontrak/NDA kompleks, audit kepatuhan bulanan<br>• *Sales/Konten:* Presentasi & negosiasi proposal tender besar klien |
| **Sangat Berat (XL)** | **+30** | Risiko tinggi, lintas divisi, atau deliverable krusial bagi perusahaan/klien | • *IT:* Arsitektur modul inti baru, rilis besar produksi / penanganan insiden kritis<br>• *Finance/Legal:* Audit keuangan tahunan, penyelesaian sengketa kontrak besar<br>• *Delivery/Sales:* Penyelamatan proyek klien berisiko tinggi lintas tim |

- **Pengaman Anti-Pecah Tugas (*Anti Task-Splitting*):** Total poin dasar dari seluruh tugas berskala **`Ringan (S)`** dalam 1 hari *(gabungan Komitmen Pagi & Pekerjaan Tambahan)* dibatasi maksimal **`+15 poin/hari`** (setara 3 tugas Ringan). Tugas Ringan ke-4 dst. tetap tercatat sebagai bukti kerja, tetapi tidak menambah poin dasar. Jika dalam 1 hari tercatat ≥ 3 tugas `Ringan (S)` pada topik/proyek yang sama, sistem memberi sorotan ke atasan agar tidak terjadi pemecahan tugas buatan.
- **Aturan `Pekerjaan Tambahan` (`Additional Work`):** Seluruh alasan pekerjaan tambahan (*Penugasan Baru Atasan*, *Perbaikan Error/Bug Kritis*, *Pengalihan Prioritas*, *Lainnya*) memakai tabel skala `S/M/L/XL` yang sama. Khusus kategori **`Tugas Terlewat Dicatat Pagi`** dan **`Komitmen Pagi Terlewat`**, karyawan tetap mendapat poin dasar `S/M/L/XL` agar output tetap tercatat jujur, **namun tidak berhak Bonus Prioritas Tinggi maupun Bonus Lembur/Urgen** *(serta tetap tunduk pada aturan `No Submission` pagi bila tidak ada koreksi disetujui)*.
- **Manfaat Tambahan (*Pengukur Beban Kerja*):** Sebaran skala **`S / M / L / XL`** otomatis memperkaya tab **Beban Kerja Tim** di Laporan Eksekutif untuk membedakan tim yang bebannya padat (`L/XL` menumpuk) vs yang masih longgar.

#### 2. Bonus Prioritas *(Memisahkan Kesulitan dengan Urgensi)*
Karyawan dapat menandai tugas sebagai **Normal** atau **Prioritas Tinggi / Mendesak** *(tenggat klien dekat, instruksi mendesak atasan, atau menahan tim lain)*:

| Tingkat Prioritas | Tambahan Poin *(cair saat tuntas sesuai target)* | Definisi Tepat Waktu & Pengaman |
|---|---|---|
| **Normal** | `+0` *(memakai poin dasar)* | Bebas dipilih |
| **Prioritas Tinggi / Mendesak** | **+5 poin** *(untuk S / M)*<br>**+10 poin** *(untuk L / XL)* | • **Definisi Tepat Waktu:** status `Selesai` pada **hari yang sama** (`Carry-Over = 0`) untuk `S/M`, atau **maksimal `Carry-Over · Hari ke-1`** *(total 2 hari kerja)* untuk `L/XL` — atau tetap sah bila tertahan **Blocker aktif yang sah**. Tidak hangus hanya karena EOD terlambat sah sebelum batas kunci malam (`21:00 WIB`).<br>• Maksimal **2 komitmen Prioritas Tinggi per hari** *(atau otomatis sah bila penugasan atasan / terkait blocker kritis)*.<br>• **Tidak ditumpuk dengan Bonus Lembur/Urgen:** diambil nilai tertinggi.<br>• *Contoh:* Perbaiki salah nominal pembayaran sebelum demo klien → **Ringan (+5) + Prioritas Tinggi (+5) = +10 poin**. |

#### 3. Aturan Status `Sebagian` *(Pagu Poin Tunggal & Semua Angka Bulat)*
Pekerjaan besar kadang belum tuntas dalam 1 hari — atau terpotong karena ada tugas mendadak dari atasan (`Additional Work`). Agar usaha nyata yang ada buktinya tetap dihargai **tanpa bisa dipanen berkali-kali**, setiap tugas memakai **1 pagu poin maksimal** dengan rincian bilangan bulat sebagai berikut:

| Skala Tugas | Pagu Poin | Hari 1 `Sebagian` *(+ bukti progres)* | Hari 2 `Sebagian` *(+ bukti baru)* | Hari 3+ `Sebagian` *(plafon penuh)* | Saat Akhirnya `Selesai` *(+ bukti akhir)* | Total Tetap |
|---|---|---|---|---|---|---|
| **Ringan (S)** | **5** | **+2** *(1x saja)* | `+0` | `+0` | **+3** *(sisa)* | **5 poin** |
| **Sedang (M)** | **10** | **+3** *(30%)* | **+3** *(30%)* | `+0` | **+4** *(sisa 40%)* | **10 poin** |
| **Berat (L)** | **20** | **+6** *(30%)* | **+6** *(30%)* | `+0` | **+8** *(sisa 40%)* | **20 poin** |
| **Sangat Berat (XL)** | **30** | **+9** *(30%)* | **+9** *(30%)* | `+0` | **+12** *(sisa 40%)* | **30 poin** |

- **Bonus Prioritas Tinggi** baru cair ketika tugas benar-benar **`Selesai`** memenuhi syarat tepat waktu *(tidak ikut dicicil di `Sebagian`)*.
- **Jika tugas dihentikan/dialihkan atasan** karena ada pekerjaan mendadak (`Additional Work`): poin progres yang sudah cair **tetap menjadi hak karyawan (tidak hangus)**, ditambah poin penuh dari pekerjaan mendadak yang ia selesaikan.

---

### Sumber B — Kecepatan Respons & Penyelesaian Blocker *(Fokus Utama #2)*

Seluruh perhitungan ketepatan waktu di bawah ini menggunakan **Mesin Jam Kerja Adil (Gelombang 3)**: tiket **Mode Jam Kerja (`09:00–17:00 WIB`, Senin–Jumat)** otomatis melewati malam, akhir pekan, & Hari Libur Kantor, sedangkan tiket **Darurat 24/7** berjalan non-stop. Waktu jeda sah (vendor/klien/prasyarat) tidak pernah mengurangi batas waktu.

| Peran & Kejadian | Usulan Poin *(Angka Bulat)* | Syarat & Pengaman Anti-Manipulasi |
|---|---|---|
| **PIC Menyelesaikan Blocker Sebelum Lewat Batas Waktu** | • `Low`: **+8** · `Medium`: **+12**<br>• `High`: **+20** · `Critical`: **+30** | • **Poin cair saat Pelapor klik `Tandai Selesai & Tutup Tiket`** *(mencegah tiket palsu)*.<br>• **Pengaman Pelapor Lupa:** jika PIC sudah klik `Selesaikan` dan Pelapor tidak klik `Kembalikan Tiket` dalam **2 hari kerja**, poin PIC **otomatis cair**. |
| **Bonus Cepat Tanggap** *(mencegah masalah membesar)* | • `Low / Medium`: **+5 ekstra**<br>• `High / Critical`: **+10 ekstra** | Diberikan jika PIC merespons cepat dan tiket tuntas dalam **≤ 50% batas waktu aktif** *(berdasarkan waktu kerja efektif Mode Jam Kerja atau Darurat 24/7)*. |
| **PIC Menuntaskan Blocker Setelah Lewat Batas Waktu** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | Penalti keterlambatan tetap tercatat terpisah di kolom Pengurangan, tetapi PIC tetap terdorong menuntaskan kendala secepatnya sampai beres. |
| **PIC Menyelesaikan Sementara via `Lanjut dengan Mitigasi`** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | Berlaku setelah dikonfirmasi / ditutup pelapor *(penghargaan atas pengaman sementara agar pekerjaan tetap jalan)*. |
| **Rekan Menuntaskan via `Beri Bantuan` (`Tandai Selesai & Tutup Tiket`)** | • **Sebelum lewat batas waktu:** setara poin dasar PIC (**`Low +8 · Med +12 · High +20 · Crit +30`**) **+ Bonus Lintas Divisi `+5`** *(khusus jika divisi penolong ≠ divisi pelapor)*<br>• **Sudah lewat batas waktu:** **50% poin dasar** *(tanpa Bonus Lintas Divisi)* | • Tetap mengapresiasi kolaborasi lintas divisi (`High` lintas divisi tepat waktu = **`+25`**) tanpa melampaui PIC Cepat Tanggap (`+30`) dan tanpa celah memanen poin dari tiket kadaluarsa.<br>• Jika dituntaskan rekan lain, PIC utama tidak mendapat poin penuntasan ganda, namun terbebas dari penalti keterlambatan bila tiket tuntas tepat waktu.<br>• **Anti-Kolusi:** pelapor tidak bisa membantu tiketnya sendiri; pasangan pelapor–penolong yang sama ≥ 4x/bulan otomatis ditandai untuk audit Head/HRGA. |
| **Rekan Membantu Sebagian (`Terima Bantuan (Membantu Sebagian)`)** | • **+5 poin** *(bila diklik `Terima Bantuan (Membantu Sebagian)` oleh pelapor)*<br>• **`0` poin** *(bila diklik `Kembalikan Tiket`)* | • **Anti-Spam:** maksimal **1× (`+5 poin`) per penolong per tiket**.<br>• **Anti-Dobel Tuntas:** jika penolong yang sama akhirnya menuntaskan tiket tersebut, sistem hanya menambahkan selisihnya (`poin tuntas - 5`). |

> **Anti-Poin Dobel (Komitmen Pagi / Pekerjaan Tambahan ↔ Blocker):** Jika PIC menautkan tiket Blocker yang sedang ia tangani ke dalam **Komitmen Pagi** atau **Pekerjaan Tambahan**, poin dari 1 pekerjaan yang sama **tidak pernah dihitung dua kali** — sistem otomatis mengambil **nilai tertinggi** *(mis. poin penyelesaian Blocker + Bonus Cepat Tanggap)*.

---

### Sumber C — Disiplin Check-In Harian

| Kejadian | Usulan Poin | Catatan |
|---|---|---|
| **Morning Commitment & EOD Outcome tepat waktu (`ON-TIME`)** lengkap dengan bukti | **+2 poin / hari** *(maks. ±40 poin/bulan)* | Jika salah satu (Pagi atau Sore) berstatus **Terlambat Sah (`LATE`)** sebelum jam kunci, poin disiplin hari itu **`0` (tidak dikurangi penalti)**. Porsi disiplin sengaja dibuat kecil agar karyawan tetap mengandalkan output nyata untuk mencapai target. |

---

### Sumber D — Lembur & Tugas Mendesak (*Urgen*)

| Kejadian | Usulan Poin | Syarat & Pengaman |
|---|---|---|
| **Jalur 1 (Otomatis):** `Additional Work` alasan **`Perbaikan Error / Bug Kritis`** *(selesai + bukti After)*<br>**Jalur 2 (Checkbox):** `Additional Work` dengan centang **`Klaim Lembur / Tugas Mendesak`** *(hanya aktif bila dikerjakan di luar jam kantor `09:00–17:00 WIB` / hari libur, atau penugasan mendadak atasan)* | **Tambahan Lembur / Urgen:** `S +5` · `M +8` · `L +12` · `XL +15` *(atau penyesuaian manual atasan)* | • **Wajib disertai keterangan singkat** (waktu & instruksi) dan otomatis masuk **daftar sorotan atasan (#3)** untuk verifikasi fakta.<br>• **Tidak berlaku** untuk alasan `Tugas Terlewat Dicatat Pagi` / `Komitmen Pagi Terlewat`.<br>• **Tidak ditumpuk dengan Bonus Prioritas Tinggi** (otomatis diambil yang lebih besar). |

---

## 4. Aturan Pengurangan Poin (-) — Kapan Poin Dikurangi?

Pengurangan poin membedakan secara tegas antara **lupa satu kali**, **tugas macet tanpa kendala sah**, dan **pelanggaran integritas**.

| No | Kejadian Pemicu | Usulan Pengurangan | Aturan Keadilan & Pengaman |
|---|---|---|---|
| **1** | **Tidak Mengisi Laporan Harian (`No Submission`)** *(tanpa cuti resmi, dispensasi, atau koreksi disetujui)* | • **Kejadian ke-1** di bulan itu: **0 poin *(Pengingat saja)***<br>• **Kejadian ke-2 dst.:**<br>&nbsp;&nbsp;- Lupa salah satu (Pagi atau Sore saja): **-5 poin**<br>&nbsp;&nbsp;- Kosong keduanya seharian: **-10 poin** | Jika karyawan mengajukan **Koreksi Pagi / Koreksi Sore** dan **disetujui atasan**, penalti hari tersebut otomatis **dibatalkan**. Pengiriman terlambat sah (`LATE`) sebelum jam kunci **tidak** dikenai penalti ini. |
| **2** | ***Carry-Over* Berulang Tanpa Kendala/Blocker Sah** *(mengacu langsung pada lencana `Carry-Over · Hari ke-N` di layar)* | • **Tanpa progres (`Belum Selesai`):** mulai **`Carry-Over · Hari ke-1`** *(hari kerja ke-2)* untuk `Prioritas Tinggi`, atau mulai **`Carry-Over Berulang · Hari ke-2`** *(hari kerja ke-3)* untuk `Normal` → **-5 poin / hari lanjutan**<br>• **Dengan bukti progres baru (`Sebagian`):** `Ringan/Sedang` mulai **`Carry-Over Berulang · Hari ke-2`** *(hari kerja ke-3)*; `Berat/Sangat Berat` diberi ruang wajar s.d. `Hari ke-2` *(total 3 hari kerja)*, baru kena **-5 poin / hari** mulai **`Carry-Over Berulang · Hari ke-3`** *(hari kerja ke-4+)* | Jika tertahan **tiket Blocker aktif** atau jeda eksternal/prasyarat yang sah → **dibebaskan dari penalti (0 pengurangan)**. |
| **3** | **Blocker Lewat Batas Waktu Penanganan Tanpa Jeda Sah** *(sesuai Mode Jam Kerja vs Darurat 24/7)* | PIC membiarkan tiket aktif melewati target batas waktu:<br>• `Low`: **-5** · `Medium`: **-10**<br>• `High`: **-15** · `Critical`: **-25**<br>• **Jeda Internal lewat janji (`Estimasi Jeda Lewat` > 24 jam kerja tanpa pembaruan):** **-10 poin** | Malam hari, akhir pekan, Hari Libur Kantor (untuk Mode Jam Kerja), serta waktu jeda sah tidak pernah dihitung sebagai keterlambatan. |
| **4** | **Menyembunyikan Risiko / Blocker *(Penalti Integritas)*** | • Dampak skala tugas / internal tim: **-25 poin** *(ditetapkan Head Divisi)*<br>• Dampak skala klien / produksi / keuangan: **-50 poin** *(diajukan Head Divisi, baru memotong saldo setelah **disetujui Direktur**)* | *Contoh:* H-10 s.d. H-1 terus lapor `GREEN` aman tanpa pernah lapor `YELLOW`/`RED` atau membuka Blocker, lalu di hari H tiba-tiba gagal.<br>**Wajib verifikasi atasan** (sistem hanya memberi peringatan *Indikasi Risiko Disembunyikan*; atasan memeriksa fakta & menulis alasan + bukti). |
| **5** | **Bukti Palsu / Sengaja Memanipulasi Bobot Berulang** | Poin tugas terkait dibatalkan + **-20 poin** | Wajib verifikasi Head Divisi & tercatat permanen di jejak audit. |

---

## 5. Cara Menentukan Bobot, Peran AI, & Alur Hemat Waktu Atasan

Agar pengisian tetap cepat (**≤ 3 menit**) dan atasan **tidak terbebani klik ACC puluhan tugas setiap hari**, alurnya dibuat 3 langkah simpel:

1. **Saat Isi Morning / Additional Work (Karyawan):**  
   Karyawan memilih skala `S / M / L / XL` & Prioritas (`Normal / Prioritas Tinggi`) berdasarkan contoh divisinya — **atau klik `Sarankan Bobot (AI)`** untuk mendapatkan rekomendasi skala + 1 kalimat alasan secara instan.
2. **Saat EOD Sore (Poin Sementara Tercatat):**  
   Begitu karyawan mengirim EOD (`Selesai` atau `Sebagian`) lengkap dengan bukti *After*, poin sementara langsung dihitung sistem.
3. **Otomatis Sah (*Default-Approve*) dalam 2 Hari Kerja (Hemat Waktu Atasan!):**  
   - **Semua skala (`S, M, L, XL`) otomatis sah** dalam **2 hari kerja** tanpa atasan perlu mengklik ACC satu per satu (**0 klik untuk 95% pekerjaan normal!**).
   - Sistem cukup menampilkan **penanda sorotan (*flag*)** di layar atasan khusus untuk **5 kondisi pengecualian**:
     1. Tugas berkategori **`Sangat Berat (XL)`**,
     2. Pilihan bobot karyawan **lebih tinggi dari perkiraan AI**,
     3. Klaim **Lembur / Tugas Mendesak** (`Additional Work`),
     4. Indikasi **Pemecahan Tugas** *(≥ 3 tugas `Ringan (S)` di topik/proyek sama dalam 1 hari)* atau pasangan **`Beri Bantuan` berulang ≥ 4x/bulan**,
     5. Peringatan dugaan **Menyembunyikan Risiko** *(lapor `GREEN` terus lalu gagal di hari H)*.
   - Jika menurut atasan wajar → **cukup biarkan (otomatis sah)**. Atasan hanya mengklik koreksi jika memang ada yang perlu disesuaikan.

### Spesifikasi AI yang Diusulkan
- **Model Rekomendasi:** **Google Gemini API (`Gemini 2.5 Flash`)** *(alternatif setara: **OpenAI `GPT-4o-mini`** — arsitektur fleksibel agar mudah diganti lewat pengaturan)*.
- **Kecepatan, Biaya, & Batas Pemakaian:** Respon < 1 detik, sangat akurat memahami bahasa Indonesia kantor lintas divisi, biaya kisaran puluhan ribu rupiah/bulan, dilengkapi **batas wajar maks. 15 klik `Sarankan Bobot (AI)` / pengguna / hari + *cache* 24 jam** untuk mencegah pemborosan kuota.
- **Privasi & Keandalan:** Hanya mengirim **teks deskripsi tugas + nama divisi + tabel rubrik** (tidak pernah mengirim nama karyawan, email, gaji, atau berkas lampiran). Jika API AI sedang gangguan, karyawan tetap dapat memilih skala manual tanpa menghambat pekerjaan.

---

## 6. Wewenang Atasan, Batas Plafon, & Hak Klarifikasi Karyawan

### A. Siapa Boleh Menambah, Mengurangi, atau Mengoreksi Poin Siapa?

| Peran Atasan | Cakupan Karyawan | Kewenangan & Batas Plafon per Kejadian |
|---|---|---|
| **Atasan Langsung (N+1) & Head Divisi** | Bawahan langsung / anggota divisinya | • Koreksi bobot tugas, verifikasi lembur/urgen, & penyesuaian manual biasa: **maks. ±30 poin**.<br>• **Penalti Integritas `-25`:** boleh ditetapkan langsung oleh Head Divisi.<br>• **Penalti Integritas `-50`:** diajukan Head Divisi *(status `Menunggu Persetujuan Direktur`, baru memotong saldo setelah **Direktur menyetujui**)*. |
| **Project Manager / Project Lead** | Anggota proyek aktif (`PRJ-...`) | Koreksi bobot tugas proyek & bonus kontribusi proyek **maks. ±20 poin**. Untuk **Penalti Integritas (`-25` / `-50`)**, mengusulkan ke **Head Divisi** karyawan terkait *(+ Direktur untuk `-50`)*. |
| **Direktur / CEO** | Seluruh karyawan *(termasuk Head & Manager)* | Wewenang penuh lintas divisi, termasuk persetujuan penyesuaian di atas plafon (**> ±30 poin**) dan persetujuan final **Penalti Integritas `-50`**. |
| **HRGA** | Lintas divisi *(khusus kepatuhan & audit)* | Mengatur *pro-rata* cuti/dispensasi, mengaudit kewajaran koreksi poin & anomali kolusi lintas divisi, mencatat penalti kepatuhan formal, & menjadi penengah banding (tidak menilai teknis tugas). |

### B. Empat Pagar Anti-Penyalahgunaan
1. **Dilarang mengatur poin diri sendiri** (*no self-scoring*).
2. **Rekan sejawat & bawahan tidak bisa menambah/mengurangi poin manual** *(kolaborasi tetap dihargai lewat mekanisme `Beri Bantuan` → konfirmasi pelapor)*.
3. **Wajib tulis alasan & tidak bisa dihapus:** Setiap penambahan/pengurangan manual oleh atasan wajib memilih kategori alasan + catatan tertulis (min. 15 karakter) dan tercatat permanen di **Buku Besar Poin (*Point Ledger*)**.
4. **Transparansi & Alur Klarifikasi / Banding (2 Hari Kerja):** Karyawan **selalu menerima notifikasi** lengkap dengan alasannya setiap kali poinnya dikoreksi/dikurangi atasan. Jika ada perbedaan fakta lapangan, karyawan punya **2 hari kerja** untuk mengirim klarifikasi ke atasan yang mengoreksi; bila belum sepakat, dapat dinaikkan 1 tingkat (**N+2 / Head / HRGA**) sebagai penengah objektif.

---

## 7. Simulasi Nyata 1 Bulan (Terhitung Persis)

### Simulasi 1 — Staf Operasional Produktif & Jujur *(Target 20 hari kerja = 500 poin)*
- Output tugas harian sepanjang bulan: `20 Sedang (20 × 10 = 200)` + `10 Berat (10 × 20 = 200)` + `5 Bonus Prioritas Tinggi Berat (5 × 10 = 50)` + `4 Ringan (4 × 5 = 20)` → **`+470 poin`**
- Membantu rekan lintas divisi (`Beri Bantuan`): `1 tiket High lintas divisi tuntas tepat waktu (20 dasar + 5 bonus lintas divisi = +25)` + `1 tiket membantu sebagian (+5)` → **`+30 poin`**
- Disiplin check-in `ON-TIME` 19 hari (`19 × 2`) → **`+38 poin`**
- Pernah lapor `YELLOW` 3x & buka 2 Blocker secara jujur → **`0` pengurangan**
- **Hasil Rapor:** Poin Kinerja **`+538`** · Pengurangan **`0`** → **Skor Akhir `538 / 500` (`107,6%` — `Baik / Memenuhi Target`)**.

### Simulasi 2 — Technical Lead / PIC Cepat Tanggap *(Target 20 hari kerja = 500 poin)*
- Output tugas pribadi & review: `14 Sedang (140)` + `7 Berat (140)` → **`+280 poin`**
- Menyelesaikan 10 tiket Blocker tepat waktu: `6 High (120)` + `3 Medium (36)` + `1 Critical (30)` = `186`, ditambah Bonus Cepat Tanggap (≤ 50% waktu kerja aktif): `5 High/Critical (50)` + `2 Medium (10)` = `60` → **`+246 poin`**
- Disiplin check-in `ON-TIME` 20 hari (`20 × 2`) → **`+40 poin`**
- **Hasil Rapor:** Poin Kinerja **`+566`** · Pengurangan **`0`** → **Skor Akhir `566 / 500` (`113,2%` — `Sangat Baik`)**.

### Simulasi 3 — Staf yang Menyembunyikan Kendala di `GREEN` *(Target 20 hari kerja = 500 poin)*
- Output tugas harian: `21 Sedang (210)` + `10 Berat (200)` + `4 Ringan Prioritas Tinggi (4 × 10 = 40)` → **`+450 poin`**
- Disiplin check-in `ON-TIME` 15 hari (`15 × 2`) → **`+30 poin`** *(Total Poin Kinerja = `+480`)*
- Pengurangan: 1 tugas proyek klien terus dilaporkan `GREEN` selama 5 hari lalu tiba-tiba gagal di hari H tanpa pernah lapor kendala (diajukan Head & disetujui Direktur → **`-50`**) + 2 hari *carry-over* lanjutan tanpa progres & tanpa blocker (**`2 × -5 = -10`**) → **`-60 poin`**
- **Hasil Rapor:** Poin Kinerja **`+480`** · Pengurangan **`-60`** → **Skor Akhir `420 / 500` (`84,0%` — `Perlu Pembinaan`)**.  
  *Manajemen langsung melihat jelas: kemampuan kerjanya sebenarnya baik (+480), masalah utamanya ada pada keterbukaan risiko (-60).*

---

## 8. Usulan Penerapan Bertahap *(Masa Kalibrasi 1 Bulan)*

Agar transisi berjalan mulus tanpa menimbulkan keresahan di tim:
- **Bulan ke-1 (Masa Uji Coba & Kalibrasi):** Sistem poin sudah aktif berjalan penuh dan rapor terlihat oleh karyawan serta atasan, namun **belum langsung mengikat penilaian formal / sanksi**. Di akhir bulan ke-1, manajemen & HRGA meninjau data aktual seluruh divisi — khususnya apakah target `350 / 500` (termasuk target untuk **Head Divisi / PM** yang porsi koordinasinya besar) serta plafon `Ringan (S)` sudah terasa pas.
- **Bulan ke-2 dst. (Berlaku Resmi):** Setelah angka dikalibrasi bila perlu lewat menu Kebijakan, sistem poin resmi digunakan sebagai bahan objektif evaluasi performa.

---

## 9. Lembar Persetujuan & Koreksi Stakeholder

Penandatanganan lembar ini sekaligus menjadi **keputusan tata kelola resmi** (sesuai ketentuan *Performance Transition Framework* WorkPulse) agar tim pengembang dapat langsung mengimplementasikan sesuai kesepakatan final:

| No | Poin Aturan yang Diusulkan | Angka / Ketentuan Usulan | Keputusan *(Centang)* | Jika Diubah, Menjadi: |
|---|---|---|---|---|
| **1** | Target Poin Bulanan *(pro-rata cuti, dispensasi, hari libur, & karyawan baru; `0 Komitmen` tidak memotong target; tutup buku H+3; tanpa leaderboard)* | Magang/Jr: **350** · Staf/Sr: **500** · Lead/Head/PM: **500** *(CEO/Admin/Dispensasi Permanen dikecualikan)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **2** | Poin Dasar Output Harian *(S / M / L / XL)* & Anti-Pecah Tugas | **+5 / +10 / +20 / +30** · Plafon harian tugas `Ringan (S)`: **maks. +15/hari** *(Morning + Additional Work)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **3** | Bonus Prioritas Tinggi / Mendesak *(tidak ditumpuk lembur; tidak berlaku untuk lupa catat pagi)* | **+5** *(S/M, tuntas hari sama)* · **+10** *(L/XL, maks. Carry-Over Hari ke-1 / tertahan blocker sah)*, maks. 2/hari | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **4** | Aturan Status `Sebagian` *(Pagu Tunggal — Angka Bulat)* | `S`: **2 + 3** · `M`: **3 + 3 + 4** · `L`: **6 + 6 + 8** · `XL`: **9 + 9 + 12** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **5** | Poin Blocker *(memakai mesin Jam Kerja vs Darurat 24/7; anti-dobel Komitmen; cair saat `Tandai Selesai & Tutup Tiket` / otomatis 2 hari kerja)* | PIC: **+8/+12/+20/+30** (+ Cepat ≤50%: **+5/+10**; telat / mitigasi: **50%**)<br>Beri Bantuan: **+8/+12/+20/+30** (+ Lintas Divisi **+5** bila tepat waktu; telat **50%**) · Sebagian: **+5** *(maks. 1x/tiket, tidak dobel)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **6** | Bonus Disiplin Check-In & Lembur/Urgen | Disiplin `ON-TIME`: **+2/hari** *(`LATE` = 0, bukan penalti)* · Lembur/Urgen *(Error Kritis / Checkbox luar jam kerja)*: **`S +5 · M +8 · L +12 · XL +15`** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **7** | Penalti Kepatuhan, *Carry-Over*, & Keterlambatan Blocker | `No Submission` ke-2 dst.: **-5** *(1 sesi)* / **-10** *(seharian)* · *Carry-Over* tanpa blocker: **-5/hari** *(eksak sesuai `Carry-Over · Hari ke-N`)* · Lewat Batas Waktu: **-5/-10/-15/-25** · Jeda Lewat >24j kerja: **-10** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **8** | Penalti Integritas *(Menyembunyikan Risiko/Blocker)* | **-25** *(Head Divisi)* atau **-50** *(diajukan Head, memotong saldo setelah **persetujuan Direktur**)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **9** | Mekanisme Persetujuan & AI Estimator | *Default-Approve* **2 hari kerja** + 5 flag sorotan · AI **Gemini 2.5 Flash** *(maks. 15x/user/hari + cache 24 jam, fallback manual)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **10** | Plafon Koreksi Manual, Banding, & Masa Kalibrasi | Head/N+1 **±30** · PM **±20** · Direktur **penuh** · Klarifikasi **2 hari kerja** *(penengah N+2/HRGA)* · **1 bulan kalibrasi** | `[ ] Setuju`  `[ ] Ubah` | ............................ |

**Catatan Tambahan Stakeholder:**  
....................................................................................................................................  
....................................................................................................................................  

**Disetujui / Ditinjau oleh:** ________________________  ·  **Tanggal:** ____ / ____ / 2026

---

## 10. Lampiran Teknis Implementasi *(Acuan Developer WorkPulse)*

Bagian ini disusun khusus untuk mempermudah implementasi langsung pada basis kode WorkPulse (`NestJS + Prisma/PostgreSQL + Vue 3`) agar seluruh aturan bisnis di atas selaras 100% dengan skema eksisting tanpa ambiguitas:

### A. Penambahan Skema Database (`backend/prisma/schema.prisma`)
1. **Konfigurasi Kebijakan Terversi (`PolicyCategory`):** Tambahkan nilai enum `POINT_SYSTEM` pada `PolicyCategory` agar seluruh angka target, bobot `S/M/L/XL`, plafon harian `S`, poin Blocker, dan penalti tersimpan sebagai versi JSON di tabel `policies` (dapat diubah HRGA/Direktur lewat `/admin/policies` tanpa *redeploy* dan tidak mengubah histori masa lalu).
2. **Kolom Tambahan pada `Commitment` & `AdditionalWork`:**
   - `complexityScale` (`S | M | L | XL`, default `M`), `priorityLevel` (`NORMAL | HIGH`, default `NORMAL`), `aiSuggestedScale`, `aiSuggestedReason`, dan `isOvertimeUrgent` *(boolean, khusus `AdditionalWork`)*.
3. **Tabel Buku Besar Poin *Append-Only* (`point_ledger_entries`):**
   - Kolom inti: `id`, `userId`, `workDate` *(`@db.Date`, acuan wajib penentuan bulan rapor)*, `periodMonth` *(`YYYY-MM`)*, `sourceType` (`OUTPUT_BASE`, `OUTPUT_PARTIAL`, `PRIORITY_BONUS`, `OVERTIME_BONUS`, `BLOCKER_PIC`, `BLOCKER_FAST_BONUS`, `BLOCKER_SUPPORT`, `DISCIPLINE_ONTIME`, `PENALTY_NOSUB`, `PENALTY_CARRYOVER`, `PENALTY_SLA_BREACH`, `PENALTY_INTEGRITY`, `MANUAL_ADJUSTMENT`, `CORRECTION_REVERSAL`), `sourceEntityType`, `sourceEntityId`, `idempotencyKey` *(`@unique` — jaminan mutlak anti-poin dobel bila job/request berjalan ulang)*, `pointsDelta` *(Int)*, `status` (`PENDING_AUTO_APPROVE | APPROVED | PENDING_DIRECTOR_APPROVAL | REVERSED`), `reasonCategory`, `reasonNote`, `actorUserId`, `approvedByUserId`, `autoApproveAt`, `createdAt`.
   - **Prinsip akuntansi:** saldo tidak pernah di-`UPDATE` atau di-`DELETE`; pembatalan/koreksi selalu menambah baris balik (`REVERSAL` / selisih delta) agar jejak audit 100% utuh.
4. **Tabel Pendukung:** `point_disputes` *(klarifikasi/banding 2 hari kerja + eskalasi N+2/HRGA)* dan `monthly_point_closings` *(kunci permanen per `periodMonth` pada Hari Kerja ke-3 bulan berikutnya)*.

### B. Pemetaan Tepat ke Logika & Field Eksisting WorkPulse
- **Jam Kerja Gelombang 3 (`OperatingHoursCalculator`):** Pakai `backend/src/daily/services/operating-hours.calculator.ts` untuk `activeElapsedSeconds` (`BUSINESS_HOURS` vs `EMERGENCY_24_7`, melewati `CompanyHoliday` & `BlockerPauseLog`). Syarat Cepat Tanggap: `activeElapsedSeconds <= 0.5 × targetDurationSeconds`.
- **Sinkronisasi `carryOverDaysCount` (Anti *Off-by-One*):** Di `daily.service.ts`, hari ke-1 = `0`, `Carry-Over · Hari ke-1` = `1`, `Hari ke-2` = `2`, `Hari ke-3` = `3`. Penalti tanpa Blocker aktif: `NOT_COMPLETED` → `HIGH` saat `>= 1`, `NORMAL` saat `>= 2`; `PARTIALLY_COMPLETED` → `S/M` saat `>= 2`, `L/XL` saat `>= 3`.
- **Anti-Poin Dobel (Komitmen / Additional Work ↔ Blocker):** Cek 3 relasi eksisting: `BlockerTicket.linkedCommitmentId` *(pelapor)*, `orgContextSnapshot.commitmentMeta[seq].linkedBlockerId` *(PIC Morning)*, dan `orgContextSnapshot.additionalWorkMeta[id].linkedBlockerId` *(PIC Additional Work)*. Gunakan `idempotencyKey` `(userId, blockerId)` untuk mengambil `MAX(poinOutput, poinBlocker)` (catat selisih positif saja).
- **Anti-Spam `Beri Bantuan` (`SupportContribution`):** Kunci `idempotencyKey = "support-partial:{blockerId}:{supporterUserId}"` untuk `+5` (maks. 1×/tiket). Saat `RESOLVE_AND_CLOSE` (`Tandai Selesai & Tutup Tiket`), cek apakah entri `support-partial` sudah ada; bila ada, catat `poinPenuntasan - 5`.
- **Alur `PENDING_DIRECTOR_APPROVAL` (Penalti `-50`):** Pengajuan Head disimpan berstatus `PENDING_DIRECTOR_APPROVAL` (belum memotong saldo sampai Direktur menyetujui; bila lolos setelah tutup buku H+3, arahkan `periodMonth` ke bulan berjalan).
- **Scheduler Harian & Pengaman AI:** (1) Cron `00:15 WIB` (`Asia/Jakarta`, memakai `WorkdayService` + `CompanyHoliday`): auto-approve `PENDING_AUTO_APPROVE` > 2 hari kerja, cairkan poin PIC untuk tiket `RESOLVED` > 2 hari kerja tanpa `reopen`, dan kunci `monthly_point_closings` pada Hari Kerja ke-3 tiap bulan. (2) Endpoint `POST /points/ai-suggest-scale`: *rate-limit* 15x/user/hari, *cache* 24 jam per hash `(function, normalizedTaskText)`, timeout 4 detik, tanpa PII, fallback manual bila API gagal.
