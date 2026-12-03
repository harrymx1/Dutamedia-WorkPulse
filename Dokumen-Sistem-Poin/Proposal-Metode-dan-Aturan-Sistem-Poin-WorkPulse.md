# Proposal Metode & Aturan Sistem Poin Performa — Dutamedia WorkPulse

**Disusun untuk:** Evaluasi & Persetujuan Pimpinan / Stakeholder PT Dutamedia Mandiri Pratama  
**Status Dokumen:** Draf Usulan v1.0 *(Untuk Evaluasi Stakeholder — belum diterapkan ke sistem sebelum seluruh aturan & angka disepakati)*  
**Tanggal:** 3 Desember 2026  

---

## Ringkasan 1 Menit

Sistem poin WorkPulse dirancang untuk menjawab **2 hal utama** sesuai arahan pada rapat sebelumnya:
1. **Mengukur output kerja nyata setiap hari** yang disertai bukti sebelum–sesudah (*Before–After*).
2. **Menghargai kecepatan merespons & menyelesaikan kendala (*blocker*)** sebelum masalah membesar.

> **Catatan untuk Bapak/Ibu Stakeholder:**  
> Seluruh **angka poin, target, dan penalti** di dokumen ini adalah **angka usulan awal**. Nantinya semua angka dapat diubah sendiri oleh Manajemen/HRGA lewat menu **Kebijakan** tanpa perlu bantuan developer. Di bagian paling akhir tersedia **Lembar Persetujuan** — Bapak/Ibu cukup mencentang **Setuju** atau menuliskan angka pengganti yang diinginkan.

---

## 1. Lima Prinsip Utama (Agar Adil & Tidak Bisa Diakali)

Agar sistem poin benar-benar membantu kinerja — bukan malah membuat karyawan stres atau mencari celah — seluruh aturan dibangun di atas 5 prinsip ini:

1. **Jujur melapor masalah tidak pernah dihukum.**  
   Karyawan yang melapor risiko **`YELLOW` / `RED`** atau membuka tiket **Blocker** sejak dini **tidak pernah dikurangi poinnya**. Yang dikurangi poinnya justru bila kendala disembunyikan sampai akhirnya gagal selesai di hari H.
2. **Dinilai dari kesulitan & dampak hasil, bukan jumlah tugas atau lama jam kerja.**  
   Memecah 1 pekerjaan kecil menjadi 3 komitmen tidak akan menggandakan poin. Sebaliknya, karyawan yang cekatan menyelesaikan tugas **Berat** dalam waktu singkat tetap mendapat poin penuh tugas **Berat**.
3. **Satu tugas punya satu pagu poin maksimal (seluruh poin berupa angka bulat).**  
   Pekerjaan yang berjalan beberapa hari tetap bisa mendapat poin progres yang adil, tetapi total poinnya **tidak pernah melebihi pagu bobot tugas tersebut**.
4. **Cuti, dispensasi, & peran tertentu dihitung secara adil.**  
   Target bulanan otomatis menyesuaikan jumlah hari kerja aktif (*pro-rata*). Direktur (`CEO`), System Admin, dan karyawan dengan **Dispensasi Permanen** tidak dibebani target poin bulanan.
5. **Manusia tetap penentu akhir, AI hanya asisten.**  
   AI hanya membantu memberi saran bobot tugas dan menandai data janggal untuk atasan. AI **tidak pernah** memotong poin atau menjatuhkan sanksi secara otomatis.

---

## 2. Target Poin Bulanan, Batas Tutup Buku, & Cara Membaca Rapor

### A. Usulan Target Poin Bulanan (3 Kelompok Sederhana)

Target tidak dibuat 1 angka sama rata karena beban kerja Magang, Staf, dan Pimpinan berbeda — namun cukup dibagi 3 kelompok agar tetap sederhana:

| Kelompok Peran | Usulan Target Bulanan *(20 Hari Kerja)* | Fokus Sumber Poin Utama |
|---|---|---|
| **Magang / Junior** | **350 poin / bulan** *(±17,5 poin/hari)* | Disiplin harian + penyelesaian tugas Ringan–Sedang |
| **Staf / Senior / Spesialis** | **500 poin / bulan** *(±25 poin/hari)* | Output harian (Sedang–Berat) + bantuan rekan + disiplin |
| **Lead / Manager / Head / PM** | **500 poin / bulan** *(±25 poin/hari)* | Keseimbangan antara output pribadi + **kecepatan tangani blocker tim & bantuan lintas divisi** |

- **Perhitungan *Pro-Rata* Otomatis (Khusus Cuti & Dispensasi Resmi):**  
  `Target Bulan Ini = (Hari Kerja Aktif Karyawan ÷ Total Hari Kerja Bulan Itu) × Target Standar` *(dibulatkan ke angka bulat terdekat)*.  
  *Contoh:* Bulan berjalan memiliki **20 hari kerja** (target standar 500 poin = 25 poin/hari). Jika seorang staf mengambil **cuti resmi 4 hari**, hari kerja aktifnya 16 hari → targetnya otomatis menjadi **`16 × 25 = 400 poin`**.
- **Bagaimana dengan Kasus `0 Komitmen`?**  
  Memilih **`0 Komitmen`** di formulir pagi **tidak otomatis memotong target bulanan** *(untuk mencegah celah mengurangi target sendiri, sekaligus agar atasan langsung melihat bila ada anggota tim yang sedang menunggu tugas / beban kerja rendah)*. Jika pada hari tersebut karyawan memang mengikuti **pelatihan resmi / dinas luar**, HRGA/Admin mencatatnya sebagai **Dispensasi Resmi** sehingga target otomatis dipotong *pro-rata* secara sah.
- **Aturan Tutup Buku Akhir Bulan (*Tepat Bulan & Anti-Ubah Mundur*):**  
  - Poin selalu dicatat pada **bulan sesuai tanggal kerja / tanggal EOD atau tanggal `Tutup Tiket`**, **bukan** tanggal *auto-approve*. Jadi pekerjaan yang tuntas pada **30–31 Desember** dan otomatis sah pada **2 Januari** tetap masuk ke **Rapor Bulan Desember**.
  - Rapor bulanan resmi **dikunci permanen pada Hari Kerja ke-3 bulan berikutnya** *(setelah masa Default-Approve 2 hari kerja untuk tanggal 30–31 tuntas)*. Setelah dikunci, rapor bulan lalu tidak pernah berubah mundur; bila ada klarifikasi/banding yang baru putus setelah tanggal kunci, selisih poinnya dicatat sebagai penyesuaian di bulan berjalan.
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

#### 2. Tabel Rekap Tim & Beban Kerja *(Khusus Head Divisi, HRGA, & Direktur)*
Selain melihat rapor per individu, **Head Divisi** *(khusus anggota divisinya)* serta **Direktur & HRGA** *(lintas seluruh divisi)* memiliki **Tabel Rekap Poin Tim** dalam 1 layar yang menampilkan: `Nama`, `Divisi`, `Poin Kinerja (+)`, `Pengurangan (-)`, `Skor Bersih`, `Target Pro-Rata`, `% Pencapaian`, **`Komposisi Bobot Tugas (S / M / L / XL)`**, dan `Status Performa` — lengkap dengan filter periode (bulanan/kuartalan) serta tombol ekspor laporan.

---

## 3. Aturan Penambahan Poin (+) — Dari Mana Poin Didapat?

Poin berasal dari **4 sumber utama** yang semuanya tercatat otomatis dengan bukti di WorkPulse:

### Sumber A — Output Kerja Harian *(Komitmen Pagi & Tugas Tambahan)*

Agar adil untuk semua divisi sekaligus mencegah karyawan hanya memilih tugas mudah, penilaian output memisahkan **2 hal**: **Tingkat Kesulitan** (poin dasar) dan **Tingkat Prioritas** (bonus jika mendesak & tuntas tepat waktu).

#### 1. Poin Dasar Berdasarkan Tingkat Kesulitan / Kompleksitas

| Skala | Poin Dasar | Ciri Utama Pekerjaan | Contoh Nyata Lintas Divisi |
|---|---|---|---|
| **Ringan (S)** | **+5** | Rutin, langkah jelas, langsung dikerjakan sendiri tanpa koordinasi rumit | • *IT:* Perbaiki teks/label tombol, update konfigurasi kecil<br>• *Finance:* Cek & verifikasi 1–3 bukti transaksi sederhana<br>• *HRGA/Admin:* Buat surat keterangan standar, input data cuti<br>• *Sales/Konten:* Follow-up rutin klien, revisi minor 1 materi |
| **Sedang (M)** | **+10** | Butuh analisis/pengerjaan bertahap, menghasilkan 1 output utuh | • *IT:* Buat 1 halaman form + validasi, perbaiki bug modul tertentu<br>• *Finance:* Rekap laporan mingguan, proses penagihan (*invoicing*) klien<br>• *HRGA/Admin:* Seleksi & jadwalkan wawancara kandidat, kelola pengadaan<br>• *Sales/Konten:* Susun penawaran harga klien, buat 1 paket desain/materi |
| **Berat (L)** | **+20** | Kompleks, menyentuh beberapa bagian/data, berdampak besar pada target proyek/divisi | • *IT:* Integrasi API pihak ketiga + pengujian alur penuh<br>• *Finance:* Rekonsiliasi & tutup buku bulanan, penyusunan laporan pajak<br>• *HRGA/Admin:* Penyusunan kontrak/NDA kompleks, audit kepatuhan bulanan<br>• *Sales/Konten:* Presentasi & negosiasi proposal tender besar klien |
| **Sangat Berat (XL)** | **+30** | Risiko tinggi, lintas divisi, atau deliverable krusial bagi perusahaan/klien | • *IT:* Arsitektur modul inti baru, rilis besar produksi / penanganan insiden kritis<br>• *Finance/Legal:* Audit keuangan tahunan, penyelesaian sengketa kontrak besar<br>• *Delivery/Sales:* Penyelamatan proyek klien berisiko tinggi lintas tim |

> **Penting:** Skala ditentukan oleh **kompleksitas & dampak hasilnya**, bukan lama waktu mengerjakan. Karyawan senior yang menyelesaikan tugas **Berat** lebih cepat tetap menerima **+20 poin penuh**.  
> **Manfaat Tambahan bagi Manajemen (*Pengukur Beban Kerja / Workload*):** Selain menghitung poin, sebaran skala **`S / M / L / XL`** juga langsung menjadi data objektif untuk melihat **tim atau karyawan mana yang beban kerjanya terlalu padat (`L/XL` menumpuk) vs yang masih longgar**, sehingga pimpinan mudah menyeimbangkan pembagian tugas.

#### 2. Bonus Prioritas *(Memisahkan Kesulitan dengan Urgensi)*
Tugas yang **Ringan** belum tentu prioritas terakhir, dan tugas yang **Berat** belum tentu prioritas pertama. Karyawan dapat menandai tugas sebagai **Normal** atau **Prioritas Tinggi / Mendesak** *(tenggat klien dekat, instruksi mendesak atasan, atau menahan tim lain)*:

| Tingkat Prioritas | Tambahan Poin *(cair saat selesai tepat waktu)* | Pengaman |
|---|---|---|
| **Normal** | `+0` *(memakai poin dasar)* | Bebas dipilih |
| **Prioritas Tinggi / Mendesak** | **+5 poin** *(untuk S / M)*<br>**+10 poin** *(untuk L / XL)* | • Maksimal **2 komitmen Prioritas Tinggi per hari** (atau otomatis sah bila penugasan atasan / terkait blocker kritis).<br>• **Tidak ditumpuk dengan Bonus Lembur/Urgen:** jika memenuhi keduanya, otomatis diambil yang lebih besar.<br>• *Contoh nyata:* Perbaiki salah nominal di halaman pembayaran sebelum demo klien → **Ringan (+5) + Prioritas Tinggi (+5) = +10 poin**. |

#### 3. Aturan Status `Sebagian` *(Pagu Poin Tunggal & Semua Angka Bulat)*
Pekerjaan besar kadang belum tuntas dalam 1 hari — atau terpotong karena ada tugas mendadak dari atasan (`Additional Work`). Agar usaha nyata yang ada buktinya tetap dihargai **tanpa bisa dipanen berkali-kali**, setiap tugas memakai **1 pagu poin maksimal** dengan rincian bilangan bulat sebagai berikut:

| Skala Tugas | Pagu Poin | Hari 1 `Sebagian` *(+ bukti progres)* | Hari 2 `Sebagian` *(+ bukti baru)* | Hari 3+ `Sebagian` *(plafon penuh)* | Saat Akhirnya `Selesai` *(+ bukti akhir)* | Total Tetap |
|---|---|---|---|---|---|---|
| **Ringan (S)** | **5** | **+2** *(1x saja)* | `+0` | `+0` | **+3** *(sisa)* | **5 poin** |
| **Sedang (M)** | **10** | **+3** *(30%)* | **+3** *(30%)* | `+0` | **+4** *(sisa 40%)* | **10 poin** |
| **Berat (L)** | **20** | **+6** *(30%)* | **+6** *(30%)* | `+0` | **+8** *(sisa 40%)* | **20 poin** |
| **Sangat Berat (XL)** | **30** | **+9** *(30%)* | **+9** *(30%)* | `+0` | **+12** *(sisa 40%)* | **30 poin** |

- **Bonus Prioritas Tinggi** baru cair ketika tugas benar-benar **`Selesai`** tepat waktu *(tidak ikut dicicil di `Sebagian`)*.
- **Jika tugas dihentikan/dialihkan atasan** karena ada pekerjaan mendadak (`Additional Work`): poin progres yang sudah cair **tetap menjadi hak karyawan (tidak hangus)**, ditambah poin penuh dari pekerjaan mendadak yang ia selesaikan.

---

### Sumber B — Kecepatan Respons & Penyelesaian Blocker *(Fokus Utama #2)*

| Peran & Kejadian | Usulan Poin *(Angka Bulat)* | Syarat & Pengaman |
|---|---|---|
| **PIC Menyelesaikan Blocker Sebelum Lewat Batas Waktu (SLA)** | • `Low`: **+8** · `Medium`: **+12**<br>• `High`: **+20** · `Critical`: **+30** | • **Poin cair saat Pelapor klik `Tutup Tiket`** *(mencegah tiket palsu)*.<br>• **Pengaman Pelapor Lupa:** jika PIC sudah klik `Selesaikan` dan Pelapor tidak klik `Kembalikan Tiket` dalam **2 hari kerja**, poin PIC **otomatis cair**.<br>• Waktu jeda sah (vendor/klien/blocker lain) tidak mengurangi SLA. |
| **Bonus Cepat Tanggap** *(mencegah masalah membesar)* | • `Low / Medium`: **+5 ekstra**<br>• `High / Critical`: **+10 ekstra** | Diberikan jika PIC merespons cepat dan tiket tuntas dalam **≤ 50% batas waktu aktif SLA**. |
| **PIC Tetap Menuntaskan Blocker Meski Sudah Lewat SLA** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | Penalti keterlambatan SLA tetap tercatat terpisah di kolom Pengurangan, tetapi PIC tetap terdorong menuntaskan kendala secepatnya sampai beres. |
| **PIC Menyelesaikan Sementara via `Lanjut dengan Mitigasi`** | **50% poin dasar:**<br>`Low +4` · `Medium +6` · `High +10` · `Critical +15` | Berlaku setelah dikonfirmasi/`Tutup Tiket` oleh pelapor *(penghargaan atas pengaman sementara agar pekerjaan tetap jalan)*. |
| **Bantuan Lintas Tim (`Beri Bantuan`)** | • Menuntaskan (`Tutup Tiket`): **`Low/Medium +15`** · **`High/Critical +25`**<br>• Membantu sebagian (`Terima Bantuan`): **+5**<br>• Belum membantu (`Kembalikan Tiket`): **0** | • Menghargai rekan/divisi lain yang sigap turun tangan di luar antrean utamanya.<br>• Jika tiket dituntaskan oleh rekan lintas tim, poin penuntasan diberikan kepada **rekan yang menuntaskan** (PIC utama tidak mendapat poin penuntasan ganda, namun tetap bebas dari penalti SLA karena tiket tuntas). |

> **Anti-Poin Dobel (Komitmen Pagi ↔ Blocker):** Jika PIC menautkan tiket Blocker yang sedang ia tangani ke dalam **Komitmen Pagi / Tugas Tambahan**, poin dari 1 pekerjaan yang sama **tidak dihitung dua kali** — sistem otomatis mengambil nilai yang lebih tinggi *(mis. poin penyelesaian Blocker + Bonus Cepat Tanggap)*.

---

### Sumber C — Disiplin Check-In Harian

| Kejadian | Usulan Poin | Catatan |
|---|---|---|
| **Morning Commitment & EOD Outcome tepat waktu (`ON-TIME`)** lengkap dengan bukti | **+2 poin / hari** *(maks. ±40 poin/bulan)* | Menghargai konsistensi harian, tetapi porsinya kecil sehingga orang tetap harus menghasilkan output kerja untuk mencapai target bulanan. |

---

### Sumber D — Lembur & Tugas Mendesak (*Urgen*)

| Kejadian | Usulan Poin | Syarat & Pengaman |
|---|---|---|
| Menangani **`Additional Work`** kategori **`Perbaikan Error / Bug Kritis`** atau **Lembur / Tugas Mendesak di luar jam kerja** | **Tambahan Lembur / Urgen:** `S +5` · `M +8` · `L +12` · `XL +15` *(atau penyesuaian manual atasan)* | • Masuk daftar sorotan atasan agar terverifikasi faktanya.<br>• **Tidak ditumpuk dengan Bonus Prioritas Tinggi** (diambil yang lebih besar). |

---

## 4. Aturan Pengurangan Poin (-) — Kapan Poin Dikurangi?

Pengurangan poin membedakan secara tegas antara **lupa satu kali**, **tugas macet tanpa kendala sah**, dan **pelanggaran integritas**.

| No | Kejadian Pemicu | Usulan Pengurangan | Aturan Keadilan & Pengaman |
|---|---|---|---|
| **1** | **Tidak Mengisi Laporan Harian (`No Submission`)** *(tanpa cuti resmi, dispensasi, atau koreksi disetujui)* | • **Kejadian ke-1** di bulan itu: **0 poin *(Pengingat saja)***<br>• **Kejadian ke-2 dst.:**<br>&nbsp;&nbsp;- Lupa salah satu (Pagi atau Sore saja): **-5 poin**<br>&nbsp;&nbsp;- Kosong keduanya seharian: **-10 poin** | Jika karyawan mengajukan **Koreksi Pagi / Koreksi Sore** dan **disetujui atasan**, penalti hari tersebut otomatis **dibatalkan**. |
| **2** | ***Carry-Over* Berulang Tanpa Kendala/Blocker Sah** | • **Tanpa progres (`Belum Selesai`):** mulai **Hari ke-2** (`Prioritas Tinggi`) atau **Hari ke-3** (`Normal`) → **-5 poin / hari lanjutan**<br>• **Dengan bukti progres baru (`Sebagian`):** tugas `Ringan/Sedang` mulai **Hari ke-3**; tugas `Berat/Sangat Berat` diberi ruang wajar s/d Hari ke-3, baru kena **-5 poin / hari lanjutan** mulai **Hari ke-4+** | Jika memang tertahan **tiket blocker aktif** atau jeda eksternal/prasyarat yang sah → **dibebaskan dari penalti (0 pengurangan)**. |
| **3** | **Blocker Lewat Batas Waktu (*SLA Breach*) Tanpa Jeda Sah** | PIC membiarkan tiket aktif lewat batas waktu:<br>• `Low`: **-5** · `Medium`: **-10**<br>• `High`: **-15** · `Critical`: **-25**<br>• **Jeda Internal lewat janji (`Estimasi Jeda Lewat` > 24 jam tanpa pembaruan):** **-10 poin** | Waktu jeda yang sah tidak pernah dihitung sebagai keterlambatan. |
| **4** | **Menyembunyikan Risiko / Blocker *(Penalti Integritas)*** | • Dampak skala tugas / internal tim: **-25 poin** *(ditetapkan Head Divisi)*<br>• Dampak skala klien / produksi / keuangan: **-50 poin** *(ditetapkan Head Divisi dengan persetujuan Direktur)* | *Contoh:* H-10 s/d H-1 terus lapor `GREEN` aman tanpa pernah melapor `YELLOW`/`RED` atau membuka Blocker, lalu pada hari H tiba-tiba gagal selesai.<br>**Wajib verifikasi atasan** (sistem hanya memberi tanda peringatan otomatis; atasan memeriksa fakta & menulis alasan + bukti). |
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
   - Sistem cukup menampilkan **penanda sorotan (*flag*)** di layar atasan khusus untuk item yang perlu dicek sekilas:
     1. Tugas berkategori **`Sangat Berat (XL)`**,
     2. Pilihan bobot karyawan **lebih tinggi dari perkiraan AI**,
     3. Klaim **Lembur / Tugas Mendesak**,
     4. Peringatan dugaan **Menyembunyikan Risiko** *(lapor `GREEN` terus lalu gagal di hari H)*.
   - Jika menurut atasan wajar → **cukup biarkan (otomatis sah)**. Atasan hanya mengklik koreksi jika memang ada yang perlu disesuaikan.

### Spesifikasi AI yang Diusulkan
- **Model Rekomendasi:** **Google Gemini API (`Gemini 2.5 Flash`)** *(alternatif setara: **OpenAI `GPT-4o-mini`** — arsitektur dibuat fleksibel agar mudah diganti lewat pengaturan)*.
- **Kecepatan & Biaya:** Respon < 1 detik, sangat akurat memahami bahasa Indonesia kantor lintas divisi, dan biaya operasional sangat ekonomis (kisaran puluhan ribu rupiah per bulan untuk skala puluhan karyawan).
- **Privasi & Keandalan:** Hanya mengirim **teks deskripsi tugas + nama divisi + tabel rubrik** (tidak pernah mengirim nama karyawan, email, gaji, atau berkas lampiran). Jika API AI sedang gangguan, karyawan tetap dapat memilih skala manual tanpa menghambat pekerjaan.

---

## 6. Wewenang Atasan, Batas Plafon, & Hak Klarifikasi Karyawan

### A. Siapa Boleh Menambah, Mengurangi, atau Mengoreksi Poin Siapa?

| Peran Atasan | Cakupan Karyawan | Kewenangan & Batas Plafon per Kejadian |
|---|---|---|
| **Atasan Langsung (N+1) & Head Divisi** | Bawahan langsung / anggota divisinya | • Koreksi bobot tugas, verifikasi lembur/urgen, & penyesuaian manual biasa: **maks. ±30 poin**.<br>• **Penalti Integritas `-25`:** boleh ditetapkan langsung oleh Head Divisi.<br>• **Penalti Integritas `-50`:** diajukan Head Divisi dengan **persetujuan Direktur**. |
| **Project Manager / Project Lead** | Anggota proyek aktif (`PRJ-...`) | Koreksi bobot tugas proyek & bonus kontribusi proyek **maks. ±20 poin**. Untuk **Penalti Integritas (`-25` / `-50`)**, mengusulkan ke **Head Divisi** karyawan terkait *(+ Direktur untuk `-50`)*. |
| **Direktur / CEO** | Seluruh karyawan *(termasuk Head & Manager)* | Wewenang penuh lintas divisi, termasuk persetujuan penyesuaian di atas plafon (**> ±30 poin**) dan **Penalti Integritas `-50`**. |
| **HRGA** | Lintas divisi *(khusus kepatuhan & audit)* | Mengatur *pro-rata* cuti/dispensasi, mengaudit kewajaran koreksi poin lintas divisi, mencatat penalti kepatuhan formal, & menjadi penengah banding (tidak menilai teknis tugas). |

### B. Empat Pagar Anti-Penyalahgunaan
1. **Dilarang mengatur poin diri sendiri** (*no self-scoring*).
2. **Rekan sejawat & bawahan tidak bisa menambah/mengurangi poin manual** *(kolaborasi tetap dihargai lewat mekanisme `Beri Bantuan` → konfirmasi pelapor)*.
3. **Wajib tulis alasan & tidak bisa dihapus:** Setiap penambahan/pengurangan manual oleh atasan wajib memilih kategori alasan + catatan tertulis (min. 15 karakter) dan tercatat permanen di **Buku Besar Poin (*Point Ledger*)**.
4. **Transparansi & Alur Klarifikasi / Banding (2 Hari Kerja):** Karyawan **selalu menerima notifikasi** lengkap dengan alasannya setiap kali poinnya dikoreksi/dikurangi atasan. Jika ada perbedaan fakta lapangan, karyawan punya **2 hari kerja** untuk mengirim klarifikasi ke atasan yang mengoreksi; bila belum sepakat, dapat dinaikkan 1 tingkat (**N+2 / Head / HRGA**) sebagai penengah objektif.

---

## 7. Simulasi Nyata 1 Bulan (Terhitung Persis)

### Simulasi 1 — Staf Operasional Produktif & Jujur *(Target 20 hari kerja = 500 poin)*
- Output tugas harian sepanjang bulan: `20 Sedang (20 × 10 = 200)` + `10 Berat (10 × 20 = 200)` + `5 Bonus Prioritas Tinggi Berat (5 × 10 = 50)` + `4 Ringan (4 × 5 = 20)` → **`+470 poin`**
- Membantu rekan lintas tim (`Beri Bantuan`): `1 tiket High tuntas (+25)` + `1 tiket membantu sebagian (+5)` → **`+30 poin`**
- Disiplin check-in `ON-TIME` 19 hari (`19 × 2`) → **`+38 poin`**
- Pernah lapor `YELLOW` 3x & buka 2 Blocker secara jujur → **`0` pengurangan**
- **Hasil Rapor:** Poin Kinerja **`+538`** · Pengurangan **`0`** → **Skor Akhir `538 / 500` (`107,6%` — `Baik / Memenuhi Target`)**.

### Simulasi 2 — Technical Lead / PIC Cepat Tanggap *(Target 20 hari kerja = 500 poin)*
- Output tugas pribadi & review: `14 Sedang (140)` + `7 Berat (140)` → **`+280 poin`**
- Menyelesaikan 10 tiket Blocker tepat waktu: `6 High (120)` + `3 Medium (36)` + `1 Critical (30)` = `186`, ditambah Bonus Cepat Tanggap (≤ 50% SLA): `5 High/Critical (50)` + `2 Medium (10)` = `60` → **`+246 poin`**
- Disiplin check-in `ON-TIME` 20 hari (`20 × 2`) → **`+40 poin`**
- **Hasil Rapor:** Poin Kinerja **`+566`** · Pengurangan **`0`** → **Skor Akhir `566 / 500` (`113,2%` — `Sangat Baik`)**.

### Simulasi 3 — Staf yang Menyembunyikan Kendala di `GREEN` *(Target 20 hari kerja = 500 poin)*
- Output tugas harian: `21 Sedang (210)` + `10 Berat (200)` + `4 Ringan Prioritas Tinggi (4 × 10 = 40)` → **`+450 poin`**
- Disiplin check-in `ON-TIME` 15 hari (`15 × 2`) → **`+30 poin`** *(Total Poin Kinerja = `+480`)*
- Pengurangan: 1 tugas proyek klien terus dilaporkan `GREEN` selama 5 hari lalu tiba-tiba gagal di hari H tanpa pernah lapor kendala (terverifikasi Head & disetujui Direktur → **`-50`**) + 2 hari *carry-over* lanjutan tanpa progres & tanpa blocker (**`2 × -5 = -10`**) → **`-60 poin`**
- **Hasil Rapor:** Poin Kinerja **`+480`** · Pengurangan **`-60`** → **Skor Akhir `420 / 500` (`84,0%` — `Perlu Pembinaan`)**.  
  *Manajemen langsung melihat jelas: kemampuan kerjanya sebenarnya baik (+480), masalah utamanya ada pada keterbukaan risiko (-60).*

---

## 8. Usulan Penerapan Bertahap *(Masa Kalibrasi 1 Bulan)*

Agar transisi berjalan mulus tanpa menimbulkan keresahan di tim:
- **Bulan ke-1 (Masa Uji Coba & Kalibrasi):** Sistem poin sudah aktif berjalan penuh dan rapor terlihat oleh karyawan serta atasan, namun **belum langsung mengikat penilaian formal / sanksi**. Di akhir bulan ke-1, manajemen & HRGA meninjau apakah target `350 / 500` dan bobot poin sudah terasa pas di semua divisi.
- **Bulan ke-2 dst. (Berlaku Resmi):** Setelah angka dikalibrasi bila perlu, sistem poin resmi digunakan sebagai bahan objektif evaluasi performa.

---

## 9. Lembar Persetujuan & Koreksi Stakeholder

Mohon Bapak/Ibu menandai keputusan pada tabel berikut agar tim pengembang dapat langsung mengimplementasikan sesuai kesepakatan final:

| No | Poin Aturan yang Diusulkan | Angka / Ketentuan Usulan | Keputusan *(Centang)* | Jika Diubah, Menjadi: |
|---|---|---|---|---|
| **1** | Target Poin Bulanan *(pro-rata cuti/dispensasi resmi; `0 Komitmen` tidak memotong target; tutup buku H+3 sesuai tanggal kerja)* | Magang/Jr: **350** · Staf/Sr: **500** · Lead/Head/PM: **500** *(CEO/Admin/Dispensasi Permanen dikecualikan)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **2** | Poin Dasar Output Harian *(S / M / L / XL)* | **+5 / +10 / +20 / +30** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **3** | Bonus Prioritas Tinggi / Mendesak *(tuntas tepat waktu, tidak ditumpuk lembur)* | **+5** *(S/M)* · **+10** *(L/XL)*, maks. 2/hari | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **4** | Aturan Status `Sebagian` *(Pagu Tunggal — Angka Bulat)* | `S`: **2 + 3** · `M`: **3 + 3 + 4** · `L`: **6 + 6 + 8** · `XL`: **9 + 9 + 12** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **5** | Poin Blocker *(anti-dobel dengan Komitmen; cair saat `Tutup Tiket` / otomatis 2 hari kerja)* | PIC: **+8/+12/+20/+30** (+ Bonus Cepat **+5/+10**; selesai telat / mitigasi: **50%**)<br>Beri Bantuan: **+15** *(Low/Med)* · **+25** *(High/Crit)* · **+5** *(sebagian)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **6** | Bonus Disiplin Check-In & Lembur/Urgen | Disiplin `ON-TIME`: **+2/hari** · Lembur/Urgen: **`S +5 · M +8 · L +12 · XL +15`** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **7** | Penalti Kepatuhan, *Carry-Over*, & *SLA Breach* | `No Submission` ke-2 dst.: **-5** *(1 sesi)* / **-10** *(seharian)* · *Carry-Over*: **-5/hari** *(bedakan `Belum Selesai` vs `Sebagian`)* · *SLA Breach*: **-5/-10/-15/-25** · Jeda Lewat >24j: **-10** | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **8** | Penalti Integritas *(Menyembunyikan Risiko/Blocker)* | **-25** *(Head Divisi)* atau **-50** *(Head + persetujuan Direktur)* | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **9** | Mekanisme Persetujuan & AI Estimator | *Default-Approve* **2 hari kerja** untuk semua skala + AI **Gemini 2.5 Flash** sebagai saran & penanda anomali | `[ ] Setuju`  `[ ] Ubah` | ............................ |
| **10** | Plafon Koreksi Manual, Banding, & Masa Kalibrasi | Head/N+1 **±30** · PM **±20** · Direktur **penuh** · Klarifikasi **2 hari kerja** *(penengah N+2/HRGA)* · **1 bulan kalibrasi** | `[ ] Setuju`  `[ ] Ubah` | ............................ |

**Catatan Tambahan Stakeholder:**  
....................................................................................................................................  
....................................................................................................................................  

**Disetujui / Ditinjau oleh:** ________________________  ·  **Tanggal:** ____ / ____ / 2026
