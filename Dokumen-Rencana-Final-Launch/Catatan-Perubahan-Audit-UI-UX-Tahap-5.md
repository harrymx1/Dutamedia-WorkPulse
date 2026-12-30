# Catatan Perubahan & Penyesuaian Audit UI/UX Menyeluruh (Tahap 5)

Dokumen ini mencatat secara lengkap, konkret, dan berurutan setiap perbaikan tampilan, tata letak, teks, maupun perilaku aplikasi yang dilakukan selama pengujian manual Tahap 5 (*Grand Final Manual Test* 37/37 halaman).

Tujuan catatan ini:
1. Menjadi dasar sinkronisasi akhir ke repositori perusahaan (`company/main`) setelah seluruh audit Tahap 5 tuntas.
2. Menjadi daftar periksa wajib di **Tahap 6** agar tangkapan layar Buku Panduan Manual PDF, slide presentasi, dan video demo 100% sesuai dengan tampilan terbaru sistem.

---

## Ringkasan Indeks Perubahan

| ID | Kelompok & Halaman | Ringkasan Perubahan | Dampak ke Tahap 6 | Status |
|---|---|---|---|---|
| **T5-01** | Kelompok 1 — `/login`, `/activate`, `/reset-password` | Perapian panel kiri (hapus lencana *"Sistem Akuntabilitas Harian"*, tengahkan vertikal, ganti *"Dutamedia Accountability"* menjadi *"Dutamedia"*, hapus *"· Dutamedia"* di catatan versi bawah menjadi *"WorkPulse v1.5"*, buat panel kiri tetap diam saat panel kanan di-scroll) & hapus label hijau kecil di atas judul panel kanan | Wajib perbarui tangkapan layar `01-halaman-login-dan-aktivasi.png` pada 2 Buku Panduan PDF dan gunakan tampilan baru ini saat merekam video demo Tahap 6 | Selesai & Teruji (`e01069f`) |
| **T5-02** | Kelompok 1 — `/login`, `/activate`, `/reset-password` | Hilangkan lompatan horizontal akibat batang gulir (scrollbar) saat pindah tab di desktop & samakan ukuran jarak tepi kartu Login pada layar HP (`≤ 480px`) agar 100% identik dengan Aktivasi dan Atur Ulang Kata Sandi | Mencakup penyelarasan tangkapan layar `01-halaman-login-dan-aktivasi.png` dan transisi halus tab Masuk ↔ Aktivasi pada rekaman video demo Tahap 6 | Selesai & Teruji (`a4a8097`) |
| **T5-03** | Kelompok 2–6 (Seluruh Halaman Internal di HP/Tablet `≤ 992px`) | Gabungkan ikon Lonceng Notifikasi + Inisial Profil sejajar di kanan atas `WorkPulse` pada header mobile & sembunyikan baris breadcrumb `TopBar` di layar HP/tablet (`≤ 992px`) | Tampilan layar HP seluruh halaman (terutama 4 halaman *My Today*) menjadi jauh lebih lega tanpa 2 bar header bertumpuk; tampilan desktop tidak berubah | Selesai & Teruji (`8ce4415`) |
| **T5-04** | Kelompok 2 — 4 Halaman *My Today* (`/daily/morning`, `/daily/additional-work`, `/daily/eod`, `/daily/overtime`) di layar HP (`≤ 768px`) | Ubah bar 4 tab harian di layar HP menjadi 1 baris tombol kapsul geser kiri–kanan (`~48px`), otomatis menengahkan tab aktif, & sembunyikan tombol duplikat `Laporkan Blocker` di bar tab HP | Menghemat ~87px tinggi layar HP di seluruh 4 halaman *My Today* dan menghapus garis bawah hijau yang melayang di tengah; tampilan desktop tidak berubah | Selesai & Teruji (`95ebc8b`) |
| **T5-05** | Kelompok 1 — `/login`, `/activate`, `/reset-password` di layar HP sangat sempit (`≤ 380px`, mis. Samsung Galaxy A55 `360px`) | Rapatkan jarak tepi dalam kartu (`14px`) & sesuaikan ukuran huruf baris opsi + input pada layar `≤ 380px` agar `Ingat email di perangkat ini` + `Belum aktivasi akun?` tampil utuh 1 baris tanpa terlipat & placeholder email tidak terpotong | Menjaga kerapian layar HP `360px` sekaligus keseragaman lebar 3 halaman autentikasi; tampilan desktop & layar `≥ 381px` tidak berubah | Selesai & Teruji (`5e94581`) |
| **T5-06** | Kelompok 2 — `/daily/morning` (Desktop & Mobile) | Ringkas label `Status Awal Hari (Initial Daily Status)` menjadi `Status Awal Hari` | Tangkapan layar `03-my-today-morning-commitment.png` di 2 Buku Panduan PDF perlu disesuaikan pada penutupan Tahap 5 / awal Tahap 6 | Selesai & Teruji (`113d351`) |
| **T5-07** | Kelompok 1 — `/login`, `/activate`, `/reset-password` (Layar HP `360px` & `≤ 900px`) | Perbaiki ukuran huruf langsung di `.checkbox-label` (`11.5px; font-weight: 500`) agar tidak tertimpa `label { 13px; 700 }` dan kunci lebar grid mobile dengan `minmax(0, 1fr)` + `min-width: 0` sehingga `scrollWidth === clientWidth` (`0px` meluap) di `360×800` & `393×852` | Menjamin tampilan login & aktivasi di HP `360px` tidak pernah meluap ke kanan saat sosialisasi Tahap 8 | Selesai & Teruji Live (`3a98874`) |
| **T5-08** | Kelompok 1 — Navigasi Halaman Tamu (`/login` ↔ `/activate` ↔ `/reset-password`) | Tambahkan penanda `hasCheckedSession` di `auth.ts` & `router/index.ts` agar `/api/v1/auth/me` hanya dicek 1 kali saat awal buka situs, bukan berulang kali setiap klik pindah tab | Perpindahan tab Masuk ↔ Aktivasi langsung instan tanpa jeda jaringan & tanpa menumpuk error `401` di Console | Selesai & Teruji (`2b00762`) |
| **T5-09** | Kelompok 2–6 — Tombol `Laporkan Blocker` (4 Halaman *My Today* Desktop + Ikon Cepat Header Mobile) | Ubah warna tombol `Laporkan Blocker` dari putih/hover hijau menjadi merah lembut (`#FEF2F2`) → hover merah solid (`#DC2626`) di 4 halaman *My Today*, serta tambahkan ikon `[⚠]` merah cepat di sebelah kiri lonceng pada header mobile (`App.vue`, khusus peran yang berhak akses `/raise-blockers`) | Perlu menyelaraskan tangkapan layar `03-my-today-morning-commitment.png` dan `04-my-today-eod-dan-lembur.png` pada 2 Buku Panduan PDF saat penutupan Tahap 5 / awal Tahap 6 | Selesai & Teruji (`a843be9`) |
| **T5-10** | Kelompok 2–6 — Kartu Ringkasan Komitmen (`/daily/morning`), Bukti Pekerjaan (`EvidenceBeforeAfterCard`), Pekerjaan Tambahan, & Tombol `Ke Atas` di Layar HP (`≤ 640px`) | Susun vertikal header & metadata kartu komitmen di HP agar `Komitmen #1` tidak terlipat & isi lebar penuh; perbaiki bug overflow URL bukti pekerjaan (`minmax(0, 1fr)` + `min-width: 0`); ringkas tombol `Ke Atas` jadi bulat `40×40px` ikon `↑` di HP | Menjamin seluruh halaman ber-bukti pekerjaan (Pagi, Tambahan, Sore, Lembur, Riwayat, Pemeriksaan Poin) bebas meluap di layar HP `360px`–`440px`; desktop tidak berubah | Selesai & Teruji Live (`5731b71`) |
| **T5-11** | Kelompok 2 — `/daily/additional-work` (Spanduk Kuning Terkunci Pasca-EOD) | Perbarui teks spanduk terkunci pasca-EOD agar langsung mengarahkan pekerjaan lembur ke tautan klik tab **Laporan Lembur** (`/daily/overtime`) hari ini atau maksimal hari kerja berikutnya | Menyelaraskan teks bantuan layar dengan fitur tab ke-4 **Laporan Lembur** sebelum sosialisasi & rekaman video demo Tahap 6 | Selesai & Teruji (`1f16281`) |
| **T5-12** | Kelompok 2–6 — Tombol `Ke Atas` di Layar HP (`≤ 640px`) | Naikkan sedikit posisi tombol bulat `↑` dari `bottom: 14px` menjadi `bottom: calc(26px + env(safe-area-inset-bottom, 0px))` & `right: 16px` | Lebih nyaman disentuh jempol & aman dari garis navigasi bawah HP; tampilan desktop tidak berubah | Selesai & Teruji (`5415470`) |
| **T5-13** | Kelompok 2 — `/daily/eod` (Ringkasan EOD Terkunci) | Perbaiki 5 typo variabel CSS `var(--color-border)` yang tidak terdefinisi menjadi `var(--color-border-subtle)` & beri latar lembut `var(--color-canvas)` pada `.eod-summary-card` | Memunculkan kembali kotak batas jelas antar komitmen, garis aksen warna kiri `4px`, garis putus-putus metadata, dan batas kotak Status Akhir / Prioritas Besok; perbarui `04-my-today-eod-dan-lembur.png` di Tahap 6 | Selesai & Teruji |

---

## Rincian Setiap Perubahan

### T5-01 — Perapian Tampilan & Gulir 3 Halaman Autentikasi (`/login`, `/activate`, `/reset-password`)

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 1 Langkah 1: `/login` (`frontend/src/views/auth/LoginView.vue`)
  - Kelompok 1 Langkah 2: `/activate` (`frontend/src/views/auth/ActivateView.vue`)
  - Kelompok 1 Langkah 3: `/reset-password` (`frontend/src/views/auth/ResetPasswordView.vue`)
- **Kenapa Diubah (Alasan):**
  1. Kotak lonjong bertuliskan *"SISTEM AKUNTABILITAS HARIAN"* di panel kiri membuat tampilan terlalu penuh dan mendorong judul utama turun dari tengah vertikal.
  2. Teks *"Dutamedia Accountability"* di bawah logo *"WorkPulse"* masih memakai bahasa Inggris yang kurang pas dengan bahasa aplikasi dan tidak seragam dengan pojok kiri atas setelah masuk aplikasi (*"Dutamedia"*).
  3. Karena nama *"Dutamedia"* dipindahkan tepat di bawah *"WorkPulse"* pada bagian atas panel kiri, teks *"· Dutamedia"* di catatan kaki bawah (*"WorkPulse v1.5 · Dutamedia"*) menjadi pengulangan sehingga cukup menampilkan nomor versi aplikasi saja.
  4. Label hijau kecil di atas judul formulir panel kanan (`PORTAL AKUNTABILITAS`, `UNDANGAN BARU`, `PEMULIHAN AKSES`) berlebihan karena judul besar dan tab/tautan di atasnya sudah jelas.
  5. Pada halaman `/activate` (dan `/reset-password`) saat formulir kanan lebih panjang dari tinggi layar, panel hijau kiri ikut melar dan terdorong turun ke bawah sehingga isi panel kiri (termasuk baris bawah) terpotong dari layar sebelum di-scroll.
- **Kondisi Sebelumnya:**
  - Panel kiri menampilkan subjudul `DUTAMEDIA ACCOUNTABILITY` (huruf kapital semua) di bawah `WorkPulse`, baik di desktop maupun di header seluler.
  - Panel kiri menampilkan kotak lonjong `.badge-eyebrow` bertuliskan `SISTEM AKUNTABILITAS HARIAN` dengan titik hijau di atas judul *"Komitmen jelas, hambatan tuntas"*.
  - Baris bawah kiri panel menampilkan `WorkPulse v1.5 · Dutamedia`.
  - Panel kanan menampilkan `.screen-tag` huruf kapital hijau: `PORTAL AKUNTABILITAS` (`/login`), `UNDANGAN BARU` (`/activate`), dan `PEMULIHAN AKSES` (`/reset-password`).
  - Panel kiri `.brand-story` menggunakan `position: relative; overflow: hidden;` tanpa batas tinggi layar (`height: 100vh`), sehingga tinggi panel kiri ikut melar mengikuti panjang formulir kanan dan ikut bergerak saat layar di-scroll.
- **Apa yang Diubah (Detail File & Kode):**
  - Pada `frontend/src/views/auth/LoginView.vue`, `frontend/src/views/auth/ActivateView.vue`, dan `frontend/src/views/auth/ResetPasswordView.vue`:
    1. Menghapus elemen `<div class="badge-eyebrow">...</div>` beserta aturan CSS `.badge-eyebrow` dan `.pulse-dot`.
    2. Menambahkan `margin: auto 0;` pada `.brand-content` (dan `flex-shrink: 0;` pada `.brand-header` & `.brand-footer`) agar kelompok judul, deskripsi, dan 3 poin fitur tepat berada di tengah vertikal ruang panel kiri.
    3. Mengganti teks `Dutamedia Accountability` menjadi `{{ APP_CONFIG.organization }}` (`Dutamedia`) pada `.brand-tagline` (desktop) dan `.mobile-brand-sub` (seluler), serta menghapus `text-transform: uppercase;` agar tampil normal `Dutamedia` seragam dengan menu kiri setelah login.
    4. Mengganti teks baris bawah kiri dari `{{ APP_CONFIG.brandVersionLabel }}` menjadi `{{ APP_CONFIG.name }} {{ APP_CONFIG.version }}` (`WorkPulse v1.5`).
    5. Menghapus elemen `<span class="screen-tag">...</span>` (`PORTAL AKUNTABILITAS`, `UNDANGAN BARU`, `PEMULIHAN AKSES`) beserta aturan CSS `.screen-tag`.
    6. Mengubah `.brand-story` pada layar desktop (`> 900px`) menjadi `position: sticky; top: 0; height: 100vh; align-self: start; overflow-y: auto;` agar panel hijau kiri selalu pas 1 layar penuh dan tetap diam di tempat saat formulir kanan di-scroll. Pada layar `≤ 900px`, `.brand-story` tetap disembunyikan (`display: none;`) seperti semula.
  - Pada `frontend/src/views/auth/LoginView.spec.ts` dan `frontend/src/views/auth/ActivateView.spec.ts`:
    - Memperbarui pengujian unit agar memverifikasi subjudul `Dutamedia`, baris versi `WorkPulse v1.5` (tanpa pengulangan `· Dutamedia`), serta memastikan tidak ada lagi `.badge-eyebrow` maupun `.screen-tag`.
- **Hasil Setelahnya:**
  - Ketiga halaman (`/login`, `/activate`, `/reset-password`) tampil lebih bersih, ringkas, dan seragam.
  - Di pojok kiri atas tampil `WorkPulse` dengan subjudul `Dutamedia` (tanpa *"Accountability"*), dan di kiri bawah tampil ringkas `WorkPulse v1.5` (tanpa pengulangan *"Dutamedia"*).
  - Kelompok teks utama (*"Komitmen jelas, hambatan tuntas"* + penjelas + 3 poin) tepat berada di tengah vertikal panel hijau.
  - Formulir kanan langsung menampilkan tab/tautan kembali lalu judul utama (`Masuk ke WorkPulse`, `Aktivasi Akun`, `Atur Ulang Kata Sandi`) tanpa label hijau kecil di atasnya.
  - Saat halaman `/activate` atau `/reset-password` di-scroll ke bawah, hanya panel formulir kanan yang bergerak sementara panel hijau kiri tetap tampil utuh 100% dan diam di tempat.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tangkapan layar `Dokumen-Final-Launch-WorkPulse/03-Buku-Panduan-Manual/gambar/01-halaman-login-dan-aktivasi.png` perlu diambil ulang dan 2 PDF Buku Panduan perlu di-render ulang pada penutupan Tahap 5 / awal Tahap 6 agar cocok 100% dengan tampilan terbaru ini.
  - Rekaman video demo Tahap 6 akan otomatis memakai tampilan terbaru ini.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run`: **51/51 file uji (402/402 skenario) LULUS**.
  - Commit `e01069f` didorong ke `origin/main` untuk pembaruan otomatis Vercel *(sinkronisasi ke `company/main` dilakukan setelah seluruh Kelompok 1–6 selesai diaudit)*.

---

### T5-02 — Penyeragaman Posisi & Lebar Kartu Putih Tanpa Lompatan Batang Gulir pada 3 Halaman Autentikasi (`/login`, `/activate`, `/reset-password`)

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 1 Langkah 1: `/login` (`frontend/src/views/auth/LoginView.vue`)
  - Kelompok 1 Langkah 2: `/activate` (`frontend/src/views/auth/ActivateView.vue`)
  - Kelompok 1 Langkah 3: `/reset-password` (`frontend/src/views/auth/ResetPasswordView.vue`)
- **Kenapa Diubah (Alasan):**
  1. Saat pengguna berpindah tab antara `Masuk Sistem` (`/login`, tanpa batang gulir) dan `Aktivasi Akun` (`/activate`, muncul batang gulir vertikal ~17px di Windows), garis batas panel hijau kiri bergeser `9px` dan kartu putih melompat `14px` ke kiri sehingga secara visual tampak seolah lebar kartu berubah.
  2. Pada layar ponsel (`≤ 480px`), `LoginView.vue` sebelumnya belum memiliki aturan `@media (max-width: 480px)` seperti `ActivateView.vue` dan `ResetPasswordView.vue`, sehingga lebar bagian dalam kartu putih Login pada layar HP (`375px`) memang `28px` lebih sempit dibanding kartu Aktivasi.
- **Kondisi Sebelumnya:**
  - `.app-container` memakai `min-height: 100vh;` sehingga gulir terjadi di tingkat jendela browser utama (hanya muncul di `/activate` dan `/reset-password`, tidak muncul di `/login`).
  - `.interactive-main` memakai `align-items: center;` tanpa `scrollbar-gutter: stable;`.
  - `LoginView.vue` tidak memiliki blok `@media (max-width: 480px)` untuk menyamakan `padding` `.interactive-main` (`20px 14px`) dan `.form-card` (`24px 18px`).
- **Apa yang Diubah (Detail File & Kode):**
  - Pada `frontend/src/views/auth/LoginView.vue`, `frontend/src/views/auth/ActivateView.vue`, dan `frontend/src/views/auth/ResetPasswordView.vue`:
    1. Mengatur `.app-container` di layar desktop (`> 900px`) dengan `height: 100vh; min-height: 100vh; overflow: hidden;` agar hanya 1 area gulir khusus pada kolom kanan dan panel hijau kiri selalu terkunci utuh setinggi `100vh`.
    2. Mengatur `.interactive-main` dengan `height: 100vh; overflow-y: auto; scrollbar-gutter: stable; display: flex; flex-direction: column;` serta `.card-wrapper` dengan `margin: auto;` agar ruang batang gulir dipesan tetap (tidak ada lompatan posisi 1 piksel pun saat pindah tab) dan kartu yang lebih panjang dari tinggi layar tidak pernah terpotong di bagian atas.
    3. Mereset kembali `.app-container` (`height: auto; overflow: visible;`) dan `.interactive-main` (`height: auto; overflow-y: visible; scrollbar-gutter: auto;`) pada `@media (max-width: 900px)` agar gulir layar ponsel/tablet tetap alami penuh 1 layar.
    4. Menambahkan blok `@media (max-width: 480px)` yang persis sama pada `LoginView.vue` (`.interactive-main { padding: 20px 14px; }`, `.form-card { padding: 24px 18px; }`) sehingga ukuran kartu Login, Aktivasi, dan Atur Ulang Kata Sandi 100% sama di layar HP `375px`.
- **Hasil Setelahnya:**
  - Di layar desktop, garis batas panel hijau, posisi horizontal kartu putih, dan lebar kartu putih (`440px`) 100% identik dan diam tanpa pergeseran saat berpindah tab `Masuk Sistem` ↔ `Aktivasi Akun` maupun di `/reset-password`.
  - Di layar HP (`375px`), lebar luar dan ruang dalam kartu putih Login, Aktivasi, dan Atur Ulang Kata Sandi 100% sama rata.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tangkapan layar `01-halaman-login-dan-aktivasi.png` pada 2 Buku Panduan PDF akan diambil ulang memakai versi final setelah T5-01 & T5-02.
  - Transisi pindah tab pada video demo Tahap 6 tampil mulus tanpa loncatan tata letak.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`LoginView.spec.ts`, `ActivateView.spec.ts`, `ResetPasswordView.spec.ts`): **3/3 file uji (23/23 skenario) LULUS**.
  - Commit `a4a8097` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-03 — Penyederhanaan Header Mobile: Pindahkan Lonceng & Inisial ke Baris Atas dan Sembunyikan Breadcrumb di HP/Tablet (`≤ 992px`)

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Seluruh halaman internal setelah login pada tampilan ponsel & tablet (`lebar ≤ 992px`), termasuk 4 halaman *My Today* (`/daily/morning`, `/daily/additional-work`, `/daily/eod`, `/daily/overtime`), melalui `frontend/src/App.vue` dan `frontend/src/components/TopBar.vue`.
- **Kenapa Diubah (Alasan):**
  1. Pada layar ponsel (`360px`–`375px`), tampil 2 baris header putih bertumpuk sebelum judul halaman: baris 1 `[☰] [WP] WorkPulse` (dengan sisi kanan kosong luas) dan baris 2 breadcrumb (`Workspace / My Today / Morning Commitment`) yang patah menjadi 2 baris + ikon lonceng & inisial profil.
  2. Pada 4 halaman *My Today*, tumpukan ini masih ditambah baris 4 tab langkah & tombol `Laporkan Blocker` sehingga area isi utama terdorong jauh ke bawah.
  3. Teks breadcrumb di layar sempit mengulang judul halaman yang sudah besar tepat di bawahnya.
- **Kondisi Sebelumnya:**
  - `.mobile-top-header` di `App.vue` hanya berisi tombol menu hamburger `[☰]` dan logo `[WP] WorkPulse` di kiri, sementara sisi kanannya kosong.
  - `TopBar.vue` tetap tampil penuh di layar `≤ 992px` sehingga breadcrumb, ikon lonceng, dan inisial muncul sebagai baris putih kedua di bawah header mobile.
- **Apa yang Diubah (Detail File & Kode):**
  - Pada `frontend/src/App.vue`:
    1. Menambahkan tombol **Lonceng Notifikasi** (`/notifications`, lengkap dengan lencana angka merah belum dibaca `globalUnreadCount`) dan **Inisial Profil** (`/profile`, lingkaran inisial 2 huruf) di sisi kanan `.mobile-top-header`, sejajar rapi dengan `[☰] [WP] WorkPulse` (`height: 56px; justify-content: space-between;`).
  - Pada `frontend/src/components/TopBar.vue`:
    1. Mendeteksi apakah halaman mengirim tombol aksi khusus (`hasCustomActions` via `useSlots().actions`, saat ini hanya halaman `Penuaan & Eskalasi` dengan tombol `Segarkan Data`).
    2. Pada layar `≤ 992px`, `.topbar:not(.has-custom-actions)` disembunyikan penuh (`display: none;`) sehingga 31 dari 32 halaman internal langsung tampil tanpa baris kedua/breadcrumb.
    3. Khusus halaman dengan tombol aksi khusus (`Penuaan & Eskalasi`), breadcrumb dan ikon lonceng/inisial duplikat disembunyikan di `≤ 992px` sehingga hanya tombol `Segarkan Data` yang tampil ringkas rata kanan.
    4. Pada layar desktop (`≥ 993px`), tidak ada perubahan apa pun.
  - Pada `frontend/src/App.spec.ts`:
    1. Menambahkan pengujian unit yang memastikan ikon lonceng (`/notifications`) dan inisial profil (`/profile`) terpasang pada `.mobile-top-header` saat pengguna sudah login.
- **Hasil Setelahnya:**
  - Di layar ponsel (`360px`–`375px`) dan tablet (`≤ 992px`), seluruh halaman internal kini hanya memiliki **1 baris header atas** yang ringkas dan seimbang (`[☰] [WP] WorkPulse` di kiri, `[🔔 angka] [Inisial]` di kanan).
  - Baris breadcrumb yang mengganggu hilang di HP sehingga judul halaman dan isi utama langsung naik lebih tinggi, sementara pengguna HP tetap langsung melihat indikator notifikasi belum dibaca dan bisa membuka Notifikasi/Profil dalam 1 ketuk.
  - Tampilan desktop (`≥ 993px`) tetap 100% utuh seperti sebelumnya.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tidak mengubah tangkapan layar desktop pada 2 Buku Panduan PDF maupun rekaman video demo desktop Tahap 6; sekaligus membuat tampilan saat karyawan mencoba lewat HP pada sesi sosialisasi Tahap 8 jauh lebih rapi dan nyaman.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`App.spec.ts`, `TopBar.spec.ts`, `EscalationAgingView.spec.ts`, `MorningCommitmentView.spec.ts`): **4/4 file uji (40/40 skenario) LULUS**.
  - Commit `8ce4415` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-04 — Bar 4 Tab Harian *My Today* Menjadi 1 Baris Kapsul Geser di Layar HP (`≤ 768px`)

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 2 Langkah 6–9 (4 halaman *My Today* di layar HP `≤ 768px`):
    - `frontend/src/views/daily/MorningCommitmentView.vue`
    - `frontend/src/views/daily/AdditionalWorkView.vue`
    - `frontend/src/views/daily/EodOutcomeView.vue`
    - `frontend/src/views/daily/OvertimeReportView.vue`
- **Kenapa Diubah (Alasan):**
  1. Pada layar ponsel (`360px`–`375px`), bar tab 1–4 (`Morning Commitment`, `Additional Work`, `EOD Outcome`, `Laporan Lembur`) patah menjadi 2 baris ditambah baris ke-3 berisi tombol `Laporkan Blocker` sendirian di kanan sehingga memakan tinggi `~135px` sebelum judul halaman.
  2. Garis bawah hijau tab aktif tampak melayang di tengah kotak putih karena masih ada baris tab ke-3/4 dan tombol di bawahnya.
  3. Tombol `Laporkan Blocker` pada bar tab HP bersifat ganda karena menu `Lapor Blocker` sudah ada di menu hamburger `[☰]`.
- **Kondisi Sebelumnya:**
  - Pada `@media (max-width: 768px)`, `.workflow-bar` memakai `flex-direction: column;`, `.step-items` memakai `flex-wrap: wrap;` (patah jadi 2 baris), `.step-item.active` memakai garis bawah `border-bottom`, dan `.workflow-actions` menaruh tombol `Laporkan Blocker` di baris terpisah di bawahnya.
- **Apa yang Diubah (Detail File & Kode):**
  - Pada ke-4 file `frontend/src/views/daily/{MorningCommitmentView,AdditionalWorkView,EodOutcomeView,OvertimeReportView}.vue`:
    1. Pada `@media (max-width: 768px)`, mengubah `.workflow-bar` menjadi 1 baris ringkas (`padding: 8px 12px; flex-direction: row;`) dan `.step-items` menjadi 1 baris geser horizontal halus (`flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none;`) tanpa menimbulkan gulir samping pada halaman utama (`min-width: 0; max-width: 100%;`).
    2. Mengubah tiap `.step-item` di HP menjadi tombol kapsul (`border-radius: 999px; border: 1px solid ...; padding: 6px 11px; white-space: nowrap;`) dengan tab aktif berlatar hijau lembut (`#EBF5F0`) dan garis tepi hijau penuh (tanpa garis bawah melayang).
    3. Menyembunyikan `.workflow-actions` (`Laporkan Blocker`) pada layar HP `≤ 768px` karena aksesnya sudah tersedia di menu hamburger `[☰]`.
    4. Menambahkan `stepItemsRef` + fungsi `centerActiveStepTab()` pada `onMounted` agar saat pengguna HP membuka tab ke-3 (`EOD Outcome`) atau tab ke-4 (`Laporan Lembur`), kapsul tab aktif otomatis tergeser ke area terlihat tanpa menggeser gulir vertikal halaman.
    5. Pada layar komputer/desktop (`> 768px`), tampilan bar tab 1–4 dan tombol `Laporkan Blocker` tetap 100% seperti semula.
- **Hasil Setelahnya:**
  - Tinggi bar tab *My Today* di layar HP turun dari `~135px` menjadi `~48px` (hemat `~87px`), jauh lebih bersih, simetris, tanpa garis melayang, dan tab aktif selalu otomatis terlihat pada ke-4 halaman.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tidak mengubah tampilan desktop maupun tangkapan layar pada 2 Buku Panduan PDF; meningkatkan kenyamanan langsung karyawan saat membuka WorkPulse di HP pada sesi sosialisasi Tahap 8.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` ke-4 file uji *My Today* (`MorningCommitmentView.spec.ts`, `AdditionalWorkView.spec.ts`, `EodOutcomeView.spec.ts`, `OvertimeReportView.spec.ts`): **4/4 file uji (77/77 skenario) LULUS**.
  - Commit `95ebc8b` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-05 — Penyesuaian Layar HP Sempit (`≤ 380px` / Samsung Galaxy A55 `360px`) pada 3 Halaman Autentikasi

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 1 Langkah 1–3 pada layar HP sempit (`≤ 380px`):
    - `frontend/src/views/auth/LoginView.vue`
    - `frontend/src/views/auth/ActivateView.vue`
    - `frontend/src/views/auth/ResetPasswordView.vue`
- **Kenapa Diubah (Alasan):**
  1. Pada perangkat selebar `360px` (Samsung Galaxy A55), ruang dalam kartu putih (`294px`) kurang `~14px` untuk menampung `[ ] Ingat email di perangkat ini` dan `Belum aktivasi akun?` dalam 1 baris sehingga keduanya terlipat menjadi 2 baris.
  2. Teks contoh di kotak email (`nama@dutamedia.com atau email terdaftar`) juga sedikit terpotong menjadi `terda` pada layar `360px`.
- **Kondisi Sebelumnya:**
  - Hanya tersedia breakpoint `@media (max-width: 480px)` dengan `.form-card { padding: 24px 18px; }`, `.form-options-row { font-size: 13px; }`, dan `input { font-size: 14px; }`.
- **Apa yang Diubah (Detail File & Kode):**
  - Menambahkan blok `@media (max-width: 380px)` pada `LoginView.vue`, `ActivateView.vue`, dan `ResetPasswordView.vue`:
    1. Menyesuaikan `.form-card { padding: 22px 14px; }` dan `input:not([type="checkbox"]) { font-size: 13px; padding: 0 12px; }` (serta `padding-right: 40px` untuk input berikon mata) secara seragam di ketiga halaman agar lebar kartu tetap 100% sama.
    2. Khusus di `LoginView.vue`, menyesuaikan `.form-options-row` (`gap: 8px; font-size: 11.5px;`), `.checkbox-label` (`gap: 6px; white-space: nowrap;`), dan `.form-options-row .forgot-link` (`font-size: 11.5px; white-space: nowrap;`).
- **Hasil Setelahnya:**
  - Pada Samsung Galaxy A55 (`360px`) maupun iPhone SE (`375px`), baris `[ ] Ingat email di perangkat ini` dan `Belum aktivasi akun?` tampil utuh dalam **1 baris rata kiri–kanan** tanpa terlipat, dan teks contoh email tampil penuh tanpa terpotong.
  - Tampilan perangkat `≥ 381px` (iPhone 16, Pixel, desktop) tidak berubah sama sekali.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tidak mengubah tangkapan layar desktop pada 2 Buku Panduan PDF maupun rekaman video demo desktop; memastikan karyawan yang membuka WorkPulse di HP Android `360px` saat sosialisasi Tahap 8 melihat halaman masuk yang rapi.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`LoginView.spec.ts`, `ActivateView.spec.ts`, `ResetPasswordView.spec.ts`): **3/3 file uji (23/23 skenario) LULUS**.
  - Commit `5e94581` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-06 — Meringkas Label `Status Awal Hari (Initial Daily Status)` Menjadi `Status Awal Hari`

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 2 Langkah 6: `/daily/morning` (`frontend/src/views/daily/MorningCommitmentView.vue`) — berlaku untuk tampilan desktop maupun mobile.
- **Kenapa Diubah (Alasan):**
  - Label `Status Awal Hari (Initial Daily Status)` terlalu panjang sehingga melipat menjadi 2 baris di kartu *Jadwal & Batas Pengisian Hari Ini* pada layar HP dan mencampur istilah bahasa Inggris yang tidak diperlukan.
- **Kondisi Sebelumnya:**
  - Kolom kanan bawah kartu *Jadwal & Batas Pengisian Hari Ini* menampilkan label `Status Awal Hari (Initial Daily Status)`.
- **Apa yang Diubah (Detail File & Kode):**
  - `frontend/src/views/daily/MorningCommitmentView.vue`: mengganti teks `<span class="context-label">Status Awal Hari (Initial Daily Status)</span>` menjadi `<span class="context-label">Status Awal Hari</span>`.
  - `frontend/src/views/daily/MorningCommitmentView.spec.ts`: menyesuaikan pemeriksaan unit test dari `'Initial Daily Status'` menjadi `'Status Awal Hari'`.
- **Hasil Setelahnya:**
  - Label tampil ringkas dalam 1 baris (`Status Awal Hari`) sejajar dengan `Status Waktu` baik di layar HP maupun desktop.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tangkapan layar `03-my-today-morning-commitment.png` pada 2 Buku Panduan PDF dapat ikut diperbarui saat peremajaan tangkapan layar akhir Tahap 5 / awal Tahap 6.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`MorningCommitmentView.spec.ts`): **1/1 file uji (30/30 skenario) LULUS**.
  - Commit `113d351` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-07 — Perbaikan Overflow Horizontal `7px` pada `/login` di Layar `360px` & Kunci Kolom Grid Mobile 3 Halaman Autentikasi

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 1 Langkah 1–3 pada layar mobile/tablet (`≤ 900px` dan `≤ 380px`):
    - `frontend/src/views/auth/LoginView.vue`
    - `frontend/src/views/auth/ActivateView.vue`
    - `frontend/src/views/auth/ResetPasswordView.vue`
- **Kenapa Diubah (Alasan):**
  1. Pada perbaikan `T5-05` sebelumnya, aturan global `label { font-size: 13px; font-weight: 700; }` di `LoginView.vue` menimpa `.form-options-row { font-size: 11.5px; }`, sehingga `.checkbox-label` (*"Ingat email di perangkat ini"*) tetap `13px` tebal (`186,75px`). Digabung dengan `Belum aktivasi akun?` (`114,24px`) dan `gap: 8px`, lebarnya mencapai `308,99px` pada ruang `302px` (meluap `6,99px`).
  2. Karena `.app-container` memakai `grid-template-columns: 1fr` (tanpa `minmax(0, 1fr)`), kelebihan `7px` itu memaksa kolom melar menjadi `366,59px` di layar `360px`.
- **Kondisi Sebelumnya:**
  - Di `LoginView.vue` (`≤ 380px`), `.checkbox-label` belum mengatur `font-size` dan `font-weight` secara langsung.
  - Di ketiga halaman autentikasi (`≤ 900px`), `.app-container` memakai `grid-template-columns: 1fr` dan `.interactive-main` / `.card-wrapper` / `.form-card` belum dibatasi `min-width: 0; max-width: ...`.
- **Apa yang Diubah (Detail File & Kode):**
  - `frontend/src/views/auth/LoginView.vue`: menambahkan `font-size: 11.5px; font-weight: 500;` langsung pada `.checkbox-label` serta `gap: 6px;` pada `.form-options-row` di `@media (max-width: 380px)`.
  - `LoginView.vue`, `ActivateView.vue`, dan `ResetPasswordView.vue`: mengubah `grid-template-columns: 1fr;` menjadi `grid-template-columns: minmax(0, 1fr);`, menambahkan `min-width: 0; max-width: 100%;` pada `.interactive-main` dan `.form-card`, serta `min-width: 0; max-width: min(440px, 100%);` pada `.card-wrapper` di `@media (max-width: 900px)` (sehingga di tablet tetap maksimal `440px` dan di HP tidak pernah melewati `100%`).
- **Hasil Setelahnya:**
  - Baris `[ ] Ingat email di perangkat ini` dan `Belum aktivasi akun?` tampil utuh 1 baris pada layar `360×800` dengan sisa ruang lega, dan seluruh halaman `/login`, `/activate`, `/reset-password` memiliki `scrollWidth === clientWidth` (`0px` meluap) di `360×800` maupun `393×852`.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tidak mengubah tampilan desktop maupun tangkapan layar Buku Panduan PDF; memastikan akses HP Android `360px` saat sosialisasi Tahap 8 100% bersih tanpa geser samping.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`LoginView.spec.ts`, `ActivateView.spec.ts`, `ResetPasswordView.spec.ts`): **3/3 file uji (23/23 skenario) LULUS**.
  - Verifikasi langsung Chrome DevTools pada `https://dutamedia-workpulse.vercel.app` (`360×800` & `393×852`, commit `3a98874`): **5/5 PASS**, `scrollWidth === clientWidth`, `0` elemen meluap.

---

### T5-08 — Hentikan Pemanggilan Berulang `/api/v1/auth/me` (`401`) Saat Berpindah Tab Login ↔ Aktivasi

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 1 — navigasi antar halaman tamu (`/login`, `/activate`, `/reset-password`) melalui `frontend/src/stores/auth.ts` dan `frontend/src/router/index.ts`.
- **Kenapa Diubah (Alasan):**
  - Sebelumnya `router.beforeEach` terus memanggil `GET /api/v1/auth/me` setiap kali pengguna belum login berpindah antara `/login`, `/activate`, dan `/reset-password`. Hal ini menyebabkan panggilan jaringan berulang, perpindahan tab terasa menunggu respons server, dan Console menumpuk banyak log merah `401 (Unauthorized)`.
- **Kondisi Sebelumnya:**
  - `useAuthStore` belum memiliki penanda `hasCheckedSession`, sehingga `router.beforeEach` hanya memeriksa `!authStore.isAuthenticated` pada setiap perpindahan rute tamu.
- **Apa yang Diubah (Detail File & Kode):**
  - `frontend/src/stores/auth.ts`: menambahkan state `hasCheckedSession` (bernilai `true` setelah `fetchMe()`, `login()`, atau `logout()` selesai).
  - `frontend/src/router/index.ts`: menambahkan syarat `!authStore.hasCheckedSession` pada blok pemulihan sesi halaman tamu/akar/404.
  - `frontend/src/router/navigation.spec.ts`: menambahkan pengujian unit yang memastikan navigasi `/login` → `/activate` → `/login` → `/reset-password` hanya memanggil `fetchMe()` tepat 1 kali.
- **Hasil Setelahnya:**
  - Pengecekan sesi untuk pengguna tamu berjalan maksimal 1 kali saat awal buka situs; perpindahan tab `Masuk Sistem` ↔ `Aktivasi Akun` ↔ `Atur Ulang Kata Sandi` maupun halaman masuk setelah `logout` berjalan instan tanpa panggilan `/api/v1/auth/me` tambahan.
  - Perlindungan rute internal (`requiresAuth`) tetap memeriksa sesi penuh saat pengguna mengakses halaman internal.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Transisi pindah tab pada video demo Tahap 6 menjadi instan tanpa jeda jaringan.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`navigation.spec.ts`, `LoginView.spec.ts`, `ActivateView.spec.ts`, `ResetPasswordView.spec.ts`): **4/4 file uji (44/44 skenario) LULUS**.
  - Commit `2b00762` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-09 — Tombol `Laporkan Blocker` Bernuansa Merah Genting & Ikon Cepat `[⚠]` di Header Mobile

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - 4 Halaman *My Today* (`MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `EodOutcomeView.vue`, `OvertimeReportView.vue`).
  - Header mobile seluruh halaman internal (`frontend/src/App.vue`).
- **Kenapa Diubah (Alasan):**
  1. Tombol `Laporkan Blocker` sebelumnya berwarna putih dengan hover hijau sehingga tidak mencerminkan sifat genting/kendala operasional.
  2. Setelah tombol tersebut disembunyikan di bar tab HP pada `T5-04`, pengguna HP membutuhkan akses 1 ketuk yang cepat tanpa memakan baris tambahan.
- **Kondisi Sebelumnya:**
  - `.btn-report-blocker` di 4 halaman *My Today* memakai latar `var(--color-surface)` (putih), teks hitam, dan `:hover` hijau (`var(--color-brand-primary)`).
  - Header mobile di `App.vue` hanya memuat tombol lonceng notifikasi dan inisial profil di sisi kanan.
- **Apa yang Diubah (Detail File & Kode):**
  - Pada 4 file `frontend/src/views/daily/{MorningCommitmentView,AdditionalWorkView,EodOutcomeView,OvertimeReportView}.vue`: mengubah `.btn-report-blocker` menjadi latar merah lembut (`#FEF2F2`), garis tepi `#FCA5A5`, ikon & teks `#B91C1C`, serta `:hover` merah solid (`#DC2626`) dengan teks putih (`#FFFFFF`).
  - Pada `frontend/src/App.vue`: menambahkan tombol ikon segitiga peringatan merah (`AlertTriangle`) di sebelah kiri lonceng notifikasi (`.mobile-header-right`, `gap: 8px`) menuju `/raise-blockers`, dengan pengaman hak akses `canAccessRoute('/raise-blockers', auth.user)` agar hanya tampil untuk peran operasional yang berhak melapor Blocker.
  - Pada `frontend/src/App.spec.ts`: menambahkan verifikasi unit test bahwa ikon cepat Lapor Blocker tampil untuk karyawan (`EMPLOYEE`) dan tersembunyi untuk `SYSTEM_ADMIN`.
- **Hasil Setelahnya:**
  - Di desktop, tombol `Laporkan Blocker` di 4 halaman *My Today* langsung terlihat sebagai tombol kendala berwarna merah lembut yang berubah menjadi merah tegas saat diarahkan kursor.
  - Di HP (`360px`–`992px`), pengguna operasional dapat mengetuk ikon merah `[⚠]` di pojok kanan atas (sebelah kiri lonceng) dari halaman mana pun untuk langsung membuka `Lapor Blocker`, sambil tetap menyisakan ruang tengah yang lega di layar `360px`.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tangkapan layar `03-my-today-morning-commitment.png` dan `04-my-today-eod-dan-lembur.png` pada 2 Buku Panduan PDF perlu diambil ulang pada akhir Tahap 5 / awal Tahap 6 agar menampilkan warna tombol `Laporkan Blocker` terbaru.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`App.spec.ts`, `MorningCommitmentView.spec.ts`, `AdditionalWorkView.spec.ts`, `EodOutcomeView.spec.ts`, `OvertimeReportView.spec.ts`): **5/5 file uji (80/80 skenario) LULUS**.
  - Commit `a843be9` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-10 — Perapian Kartu Ringkasan Komitmen Pagi, Perbaikan Overflow `Bukti Pekerjaan`, & Tombol `Ke Atas` Ringkas di Layar HP (`≤ 640px`)

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - `frontend/src/views/daily/MorningCommitmentView.vue` (kartu ringkasan komitmen terkunci di HP `≤ 640px`).
  - `frontend/src/components/EvidenceBeforeAfterCard.vue` (berdampak positif ke seluruh halaman ber-bukti: Komitmen Pagi, Pekerjaan Tambahan, Evaluasi Sore, Laporan Lembur, Riwayat Saya, Pemeriksaan Poin Tim).
  - `frontend/src/views/daily/AdditionalWorkView.vue` (kartu `.work-card` di HP).
  - `frontend/src/components/BackToTopButton.vue` (tombol `Ke Atas` di HP `≤ 640px`).
- **Kenapa Diubah (Alasan):**
  1. Pada `/daily/morning` di layar HP (`360px`–`440px`), tulisan `Komitmen #1` terlipat jadi 2 baris (`Komitmen` / `#1`) dan baris metadata (`Proyek:`, `Terhambat Blocker:`, `Potensi Hambatan:`) terjepit di sisi kanan karena kolom label kiri `min-width: 125px`.
  2. Pada `/daily/additional-work` di layar `360px`, kotak `BUKTI PEKERJAAN` dengan tautan URL panjang melar melewati batas kartu dan layar kanan karena `grid-template-columns: 1fr` (tanpa `minmax(0, 1fr)`) dan kolom tidak memiliki `min-width: 0`.
  3. Akibat halaman melar ke kanan, tombol `Ke Atas` ikut terdorong keluar layar, dan di layar HP kapsul lebar `↑ Ke Atas` mudah menutupi tombol di kanan bawah.
- **Kondisi Sebelumnya:**
  - `.summary-card-top`, `.meta-field`, dan `.callout-entry` di `MorningCommitmentView.vue` tetap berjajar horizontal di layar HP `≤ 640px`.
  - `.ebac-grid` di `EvidenceBeforeAfterCard.vue` memakai `1fr` tanpa `minmax(0, 1fr)` dan `.ebac-wrapper` / `.ebac-col` / `.ebac-items` belum memakai `min-width: 0; max-width: 100%; overflow: hidden;`.
  - `.back-to-top-btn` di layar `≤ 640px` tetap berupa kapsul lebar bertuliskan `Ke Atas`.
- **Apa yang Diubah (Detail File & Kode):**
  - `MorningCommitmentView.vue` (`@media (max-width: 640px)`): menyusun vertikal `.summary-card-top` (`Komitmen #1` utuh 1 baris di atas, 3 lencana rapi di bawahnya) serta `.meta-field` & `.callout-entry` (label di atas, isi lebar penuh 100% di bawahnya tanpa `min-width: 125px`).
  - `EvidenceBeforeAfterCard.vue`: mengubah `1fr` → `minmax(0, 1fr)` dan menambahkan `min-width: 0; max-width: 100%; overflow: hidden;` pada `.ebac-wrapper`, `.ebac-col`, `.ebac-items`, dan `.ebac-item`.
  - `AdditionalWorkView.vue`: menambahkan `min-width: 0; max-width: 100%;` pada `.work-card` dan `.work-main`, serta jarak tepi mobile `12px 14px`.
  - `BackToTopButton.vue` (`@media (max-width: 640px)`): mengubah tombol menjadi bulat ringkas `40×40px` (`right: 14px; bottom: 14px;`) hanya ikon panah `↑` (teks `Ke Atas` disembunyikan khusus di HP, tetap penuh di desktop).
- **Hasil Setelahnya:**
  - Kartu komitmen di `/daily/morning` pada HP jauh lebih rapi dan lega dibaca.
  - Kotak `BUKTI PEKERJAAN` (termasuk tautan URL panjang) 100% terpotong elipsis rapi di dalam batas kartu pada layar `360px` tanpa pernah meluap ke kanan.
  - Tombol `Ke Atas` tampil ringkas bulat `↑` tepat di pojok kanan bawah layar HP tanpa terdorong keluar maupun menutupi konten.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tampilan desktop dan tangkapan layar Buku Panduan PDF tidak berubah; tampilan HP di seluruh alur harian kini 100% bebas meluap.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`MorningCommitmentView.spec.ts`, `AdditionalWorkView.spec.ts`, `BackToTopButton.spec.ts`): **3/3 file uji (51/51 skenario) LULUS**.
  - Commit `5731b71` didorong ke `origin/main` untuk pembaruan otomatis Vercel, dan terverifikasi live di Chrome DevTools (`360×800` & `440×956` — tombol `Ke Atas` bulat `40×40px` muncul tepat di pojok kanan bawah saat digulir turun).

---

### T5-11 — Penyelarasan Teks Spanduk Terkunci Pasca-EOD di `Additional Work` ke Tab **Laporan Lembur**

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 2 Langkah 7: `/daily/additional-work` (`frontend/src/views/daily/AdditionalWorkView.vue`).
- **Kenapa Diubah (Alasan):**
  - Kalimat lama di spanduk kuning terkunci pasca-EOD masih mengatakan *"silakan catat pada hari kerja berikutnya"* tanpa mengarahkan ke tab ke-4 **Laporan Lembur** (`/daily/overtime`), padahal lembur pasca-EOD sekarang sudah bisa langsung dicatat hari itu juga (atau maksimal hari kerja berikutnya) melalui tab **Laporan Lembur**.
- **Kondisi Sebelumnya:**
  - Spanduk kuning hanya memuat tautan ke `Lapor Blocker` dan menyarankan pencatatan lembur pada hari kerja berikutnya tanpa tautan ke `/daily/overtime`.
- **Apa yang Diubah (Detail File & Kode):**
  - `frontend/src/views/daily/AdditionalWorkView.vue`: memperbarui isi `.locked-banner-desc` agar menyertakan tautan klik `<AccessLink to="/daily/overtime" class="alert-link-inline">Laporan Lembur</AccessLink>` dengan keterangan *"hari ini atau maksimal hari kerja berikutnya"*.
- **Hasil Setelahnya:**
  - Pengguna yang membuka `Additional Work` setelah EOD ditutup langsung mendapat arahan akurat dan bisa klik 1 kali menuju tab **Laporan Lembur**.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Selaras dengan penjelasan alur **Laporan Lembur** pada 2 Buku Panduan PDF & video demo Tahap 6.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`AdditionalWorkView.spec.ts`): **1/1 file uji (16/16 skenario) LULUS**.
  - Commit `1f16281` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-12 — Menggeser Sedikit Lebih Atas Posisi Tombol `Ke Atas` di Layar HP (`≤ 640px`)

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Seluruh halaman yang memakai komponen `frontend/src/components/BackToTopButton.vue` pada tampilan HP (`≤ 640px`).
- **Kenapa Diubah (Alasan):**
  - Posisi `bottom: 14px` di layar HP terlalu mepet dengan tepi bawah layar / garis gestur ponsel.
- **Kondisi Sebelumnya:**
  - `@media (max-width: 640px)` menempatkan `.back-to-top-btn` pada `right: 14px; bottom: 14px;`.
- **Apa yang Diubah (Detail File & Kode):**
  - `frontend/src/components/BackToTopButton.vue`: mengubah posisi mobile menjadi `right: 16px; bottom: calc(26px + env(safe-area-inset-bottom, 0px));`.
- **Hasil Setelahnya:**
  - Tombol bulat `↑` naik sedikit (`+12px` + area aman bawah HP) sehingga lebih seimbang dan mudah disentuh tanpa mengganggu tampilan desktop.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tidak berdampak pada tangkapan layar maupun rekaman video demo desktop.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`BackToTopButton.spec.ts`): **1/1 file uji (5/5 skenario) LULUS**.
  - Commit `5415470` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-13 — Memperbaiki Variabel CSS `--color-border` yang Hilang pada Pembatas Kartu Ringkasan EOD Terkunci (`/daily/eod`)

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 2 Langkah 8: `/daily/eod` (`frontend/src/views/daily/EodOutcomeView.vue`).
- **Kenapa Diubah (Alasan):**
  - Saat EOD sudah terkunci, kartu Komitmen #1, Komitmen #2, Pekerjaan Tambahan, Status Akhir Hari, dan Prioritas Besok tampak tidak memiliki batas kartu maupun pembatas antar item karena CSS memakai variabel `var(--color-border)` yang tidak terdefinisi di `main.css`.
- **Kondisi Sebelumnya:**
  - 5 aturan CSS di `EodOutcomeView.vue` (`.eod-summary-card`, `.summary-card-neutral`, `.summary-meta-grid`, `.final-status-summary-card`, `.tomorrow-priority-readonly`) merujuk `var(--color-border)` sehingga seluruh garis tepi dan garis warna kiri `4px` diabaikan browser; `.eod-summary-card` juga memakai latar putih `var(--color-surface)` di atas panel putih.
- **Apa yang Diubah (Detail File & Kode):**
  - `frontend/src/views/daily/EodOutcomeView.vue`: mengganti ke-5 kemunculan `var(--color-border)` menjadi `var(--color-border-subtle)` (`#DCE7E2`) dan mengganti latar `.eod-summary-card` menjadi `var(--color-canvas)` (`#F7FAF9`, seragam dengan kartu ringkasan `MorningCommitmentView.vue`).
- **Hasil Setelahnya:**
  - Tiap komitmen & pekerjaan tambahan pada ringkasan EOD terkunci kini terpisah jelas dalam kotak kartu lembut bergaris tepi rapi lengkap dengan garis aksen warna `4px` di sisi kiri (hijau untuk *Selesai Penuh*, kuning untuk *Selesai Sebagian*, merah untuk *Belum Selesai*), serta garis pemisah putus-putus metadata dan batas kotak Status Akhir / Prioritas Besok kembali tampil utuh.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Tangkapan layar `04-my-today-eod-dan-lembur.png` pada 2 Buku Panduan PDF perlu ikut diperbarui saat penutupan Tahap 5 / awal Tahap 6.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`EodOutcomeView.spec.ts`): **1/1 file uji (25/25 skenario) LULUS**.
  - Commit `2e94596` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-14 — Menghapus Garis Warna Tebal di Sisi Kiri Kartu Ringkasan EOD Terkunci (`/daily/eod`)

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Kelompok 2 Langkah 8: `/daily/eod` (`frontend/src/views/daily/EodOutcomeView.vue`).
- **Kenapa Diubah (Alasan):**
  - Setelah pembatas sekeliling kartu tampil jelas pada `T5-13`, garis warna tebal `4px` di sisi kiri kartu ringkasan komitmen, pekerjaan tambahan, dan status akhir hari dinilai tidak diperlukan lagi karena status capaian sudah terlihat jelas dari lencana di kanan atas kartu.
- **Kondisi Sebelumnya:**
  - `.eod-summary-card` dan `.final-status-summary-card` memiliki `border-left-width: 4px` dengan warna status (`summary-card-green`, `summary-card-amber`, `summary-card-red`, `summary-card-neutral`).
- **Apa yang Diubah (Detail File & Kode):**
  - `frontend/src/views/daily/EodOutcomeView.vue`: menghapus `border-left-width: 4px` pada `.eod-summary-card` dan `.final-status-summary-card`, menghapus 4 kelas warna sisi kiri (`.summary-card-green/amber/red/neutral`), serta membersihkan fungsi bantu `getSummaryBorderClass` dan properti `cardClass` yang tidak dipakai lagi.
- **Hasil Setelahnya:**
  - Seluruh kartu ringkasan pada halaman `/daily/eod` terkunci tampil bersih dan rata dengan garis batas tipis seragam `1px solid var(--color-border-subtle)` di keempat sisi tanpa garis warna tebal di sisi kiri.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Termasuk dalam pembaruan tangkapan layar `04-my-today-eod-dan-lembur.png` pada 2 Buku Panduan PDF.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (`EodOutcomeView.spec.ts`): **1/1 file uji (25/25 skenario) LULUS**.
  - Commit `e5e3750` didorong ke `origin/main` untuk pembaruan otomatis Vercel.

---

### T5-15 — Penyeragaman Nama Grup, Menu Sidebar, 4 Tab Harian, & Jalur Halaman Atas (Breadcrumb) ke Bahasa Indonesia

- **Tanggal:** 30 Desember 2026
- **Kelompok & Halaman Terdampak:**
  - Seluruh halaman internal aplikasi (`frontend/src/router/navigation.ts`, `frontend/src/components/EnterpriseSidebar.vue`, 4 halaman kerja harian, serta 26 halaman internal lainnya).
- **Kenapa Diubah (Alasan):**
  - Frasa `My Today` kurang tepat secara bahasa dan janggal karena 27 dari 29 menu di bilah samping sudah berbahasa Indonesia; 4 tab harian dan judulnya juga campur antara Inggris (`Morning Commitment`, `EOD Outcome & Daily Reflection`), campuran (`Additional Work (Pekerjaan Tambahan)`), dan Indonesia (`Laporan Lembur`); serta beberapa jalur halaman atas (`breadcrumb`) tidak sinkron dengan nama menu di bilah samping (`My History`, `Notifications`, `Pemetaan Organisasi`, `Antrean Eskalasi Blocker`, `Blocker`).
- **Kondisi Sebelumnya:**
  - Grup sidebar: `Workspace`, `Management`, `Administration`.
  - Menu sidebar: `My Today`, `Pulse Dashboard`.
  - 4 tab & judul harian: `Morning Commitment`, `Additional Work` / `Additional Work (Pekerjaan Tambahan)`, `EOD Outcome` / `EOD Outcome & Daily Reflection`, `Laporan Lembur`.
  - Judul halaman `/dashboard`: `Management Dashboard`.
  - Jalur atas halaman memakai prefix `Workspace /`, `Management /`, `Administration /` serta 5 nama halaman yang tidak seragam dengan sidebar.
- **Apa yang Diubah (Detail File & Kode):**
  - `frontend/src/router/navigation.ts` & `frontend/src/components/EnterpriseSidebar.vue`: menambah `key` tetap (`workspace` / `management` / `administration`) untuk menjaga logika RBAC & `data-testid`, mengubah judul 3 grup menjadi **`Ruang Kerja`**, **`Manajemen`**, **`Administrasi`**, serta mengubah menu `My Today` → **`Hari Ini`** dan `Pulse Dashboard` → **`Dasbor WorkPulse`** (seluruh menu `Blocker` tetap dipertahankan sebagai istilah fitur resmi).
  - `MorningCommitmentView.vue`, `AdditionalWorkView.vue`, `EodOutcomeView.vue`, `OvertimeReportView.vue`: menyeragamkan 4 tab, judul `<h1>`, jalur atas, tombol utama, dan pesan internal menjadi **`Komitmen Pagi`**, **`Pekerjaan Tambahan`**, **`Evaluasi Sore`**, dan **`Laporan Lembur`**.
  - `PulseDashboardView.vue`: menyelaraskan jalur atas dan `<h1>` menjadi **`Manajemen / Dasbor WorkPulse`** dan **`Dasbor WorkPulse`**.
  - Seluruh 26 halaman internal lainnya: menyeragamkan prefix jalur atas menjadi `Ruang Kerja /`, `Manajemen /`, `Administrasi /` dan menyamakan 5 nama jalur atas (`Riwayat Saya`, `Notifikasi`, `Struktur Organisasi`, `Antrean Blocker`, `Lapor Blocker`) beserta label tombol aksi terkait di `NotificationCenterView.vue` dan tautan kembali di `RaiseBlockerView.vue` / halaman koreksi.
  - 11 file uji otomatis frontend diperbarui agar menguji label Bahasa Indonesia yang baru.
- **Hasil Setelahnya:**
  - Seluruh bilah samping, 4 tab kerja harian, judul halaman terkait, dan jalur halaman atas 100% seragam dalam Bahasa Indonesia yang mudah dipahami seluruh karyawan kantor, dengan istilah kerja khusus (`Blocker`, `Coaching`, `Reviewer`, `AI`, `WorkPulse`) tetap dipertahankan secara konsisten.
- **Dampak ke Tahap 6 (Buku Panduan & Video Demo):**
  - Seluruh tangkapan layar buku panduan dan 5 dokumen launch yang masih menyebut istilah lama (`My Today`, `Morning Commitment`, `Additional Work`, `EOD Outcome`, `Pulse Dashboard`) wajib diselaraskan dan dirender ulang ke 2 PDF Buku Panduan pada Tahap 6 sebelum rekaman video demo.
- **Verifikasi & Commit:**
  - `vue-tsc --noEmit && vite build`: **LULUS (0 galat)**.
  - `vitest run` (seluruh suite frontend): **51/51 file uji (405/405 skenario) LULUS**.
  - Didorong ke `origin/main` untuk pembaruan otomatis Vercel.
