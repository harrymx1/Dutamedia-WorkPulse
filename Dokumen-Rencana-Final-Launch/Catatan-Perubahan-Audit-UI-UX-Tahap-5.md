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
| **T5-03** | Kelompok 2–6 (Seluruh Halaman Internal di HP/Tablet `≤ 992px`) | Gabungkan ikon Lonceng Notifikasi + Inisial Profil sejajar di kanan atas `WorkPulse` pada header mobile & sembunyikan baris breadcrumb `TopBar` di layar HP/tablet (`≤ 992px`) | Tampilan layar HP seluruh halaman (terutama 4 halaman *My Today*) menjadi jauh lebih lega tanpa 2 bar header bertumpuk; tampilan desktop tidak berubah | Selesai & Teruji |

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
  - Didorong ke `origin/main` untuk pembaruan otomatis Vercel.
