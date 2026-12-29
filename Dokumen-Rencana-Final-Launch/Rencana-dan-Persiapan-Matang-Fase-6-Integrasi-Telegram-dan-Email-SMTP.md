# Rencana & Persiapan Matang Fase 6 — Integrasi Telegram Bot, Email (SMTP / HTTP API), Pengiriman Undangan ke Email Pribadi, & Pengingat Harian

**Proyek:** Dutamedia WorkPulse — PT Dutamedia Mandiri Pratama  
**Tanggal Penyusunan:** Selasa, 29 Desember 2026  
**Status Dokumen:** **SELESAI & TERUJI PENUH (FASE 6 DITUTUP RESMI — 29 DESEMBER 2026)** *(commit `f1e470c`; backend 71/71 berkas uji / 579 tes, frontend 51/51 berkas uji / 400 tes, build 0 galat, 2 migrasi DB aktif di Supabase, seluruh uji live Kelompok A `U6-A1`–`U6-A8` dan Kelompok B `U6-B1`–`U6-B9` di Vercel + Render + Brevo + Telegram Bot lulus 100%)*  
**Dokumen Acuan Terkait:**
- `Dokumen-Rencana-Final-Launch/Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md` (`R-02`, `L-02`, Fase 6)
- `Dokumen-Rencana-Final-Launch/Rencana-dan-Persiapan-Matang-Fase-4-Modul-AI-Rekomendasi-Bobot.md` *(acuan pola keamanan enkripsi `AES-256-GCM`, anti-`SSRF`, *Circuit Breaker*, & format 7 siklus)*
- `Dokumen-Sistem-Poin/Proposal-Metode-dan-Aturan-Sistem-Poin-WorkPulse.md` (**v2.0**)

---

## 1. Posisi Fase 6 & Modal Teknis yang Sudah Tersedia dari Fase 4 dan Fase 5

Fase 6 adalah fase terakhir pembangunan fitur sistem sebelum **Fase 7** (pemasukan data asli perusahaan dari Excel HR, diagram teknis, infografis, 2 versi Buku Panduan Manual, dan simulasi uji nyata pra-*launch*).

Dari audit langsung terhadap kode proyek per 29 Desember 2026, terdapat **4 modal penting yang sudah siap dipakai di Fase 6**:
1. **Pola enkripsi kredensial rahasia `AES-256-GCM`:** sudah matang di `backend/src/ai/utils/ai-secret-crypto.util.ts` (penyamaran `****...`, pendeteksi perubahan kunci enkripsi server `NEEDS_REKEY`, dan larangan membocorkan rahasia di `AuditLog` atau log server).
2. **Pengunci jadwal otomatis `SystemJobLockService` (dari Fase 5):** sudah tersedia di `backend/src/common/concurrency/system-job-lock.service.ts` (`withJobLease`, `hasSucceededOnDate`, `recordDailySuccess`), sehingga penjadwal pengingat harian di Fase 6 aman dari pengiriman ganda walaupun server memiliki lebih dari 1 proses aktif.
3. **Kesiapan halaman aktivasi penerima (`ActivateView.vue`):** halaman `/activate` sudah mendukung tautan langsung `/activate?token=...` (otomatis mengisi token dan menampilkan pratinjau nama + email perusahaan) maupun tempel kode token manual, serta otomatis mengisi kotak email perusahaan saat berpindah ke halaman `/login`.
4. **Kondisi yang perlu dibangun/dibenahi di Fase 6:**
   - `notification.service.ts` dan `NotificationChannelSetupView.vue` (`/admin/notifications`) masih berupa kerangka simulasi lama (`BREVO_API_KEY` + `VAPID`, uji kirim palsu `142 ms`, tanpa Telegram, tanpa form konfigurasi SMTP/Bot, dan matriks pemicu lama).
   - `admin-users.service.ts` dan `AdminUsersView.vue` baru membuat token mentah tanpa pengiriman otomatis dan belum memiliki kolom `Email Pribadi`.
   - `MORNING_REMINDER` dan `EOD_REMINDER` sudah tercantum di kebijakan `NOTIFICATION_REMINDER_THRESHOLD` (`60 menit` sebelum batas tepat waktu), tetapi belum memiliki penjadwal cron yang mengeksekusinya.

---

## 2. Tujuan, Fungsi, & Batasan Integrasi Notifikasi Luar Fase 6

1. **Pengiriman otomatis kredensial akses awal & pemulihan akun (`R-02`, `L-02`):**
   - Mengirim otomatis undangan akun baru (berisi **Email Perusahaan untuk login**, **tombol/tautan aktivasi**, dan **kode token undangan 72 jam**) langsung ke **Email Pribadi** calon karyawan yang diundang (atau ke Email Perusahaan bila Email Pribadi dikosongkan), serta ke Telegram bila `Chat ID` sudah diisi.
   - Mengirim otomatis tautan **Atur Ulang Kata Sandi** (`Reset Kata Sandi`) untuk karyawan aktif ke Email Perusahaan (+ Telegram jika terhubung, serta opsional ke Email Pribadi atas pilihan Admin).
2. **Peringatan operasional penting & kritis ke luar aplikasi (anti-terlewat):**
   - Memastikan kejadian berisiko tinggi tidak hanya menunggu karyawan membuka browser WorkPulse: kendala `Blocker Critical / High / Darurat 24/7`, eskalasi otomatis Blocker macet, pengajuan `0 Komitmen` pagi, ringkasan sore `Pemeriksaan Poin Tim`, pengajuan `Koreksi Material` & `Cuti`, `Gangguan Layanan AI`, serta `Pengingat Komitmen Pagi` dan `Pengingat Evaluasi Sore`.
3. **Prinsip anti-banjir notifikasi (*anti-spam*) & *non-blocking*:**
   - Tidak semua dari 40+ notifikasi `In-App` dikirim ke Email dan Telegram. Hanya kejadian penting yang terdaftar dan dicentang di **Matriks Pemicu Saluran** yang dikirim keluar.
   - Pengiriman saluran luar **selalu berjalan di luar transaksi database** dan **tidak pernah menggagalkan aksi utama pengguna** (seperti kirim EOD, lapor Blocker, atau membuat akun) meskipun server email atau Telegram sedang gangguan.

---

## 3. Arsitektur Fleksibel Saluran Email & Telegram di `/admin/notifications` (Tanpa Ubah Kode)

Agar perusahaan bebas memilih layanan email maupun mengganti akun bot Telegram kapan pun tanpa mengubah kode, seluruh pengaturan diletakkan di halaman **`Saluran Notifikasi`** (`/admin/notifications`) dengan rancangan berikut:

### A. Tiga Saluran Resmi WorkPulse *(100% Nyata, Tanpa Mode Simulasi Palsu)*
1. **`Notifikasi Dalam Aplikasi (In-App)`** — selalu aktif untuk seluruh kejadian sistem.
2. **`Email (SMTP / HTTP API)`** — mendukung **3 metode sambungan di balik 1 penyedia aktif**:
   - **`SMTP Standar` (`nodemailer`, port aman `587` STARTTLS / `465` SSL/TLS):** cocok untuk Google Workspace/Gmail (App Password), Microsoft 365, Zoho Mail, Brevo SMTP, Mailgun SMTP, maupun server email internal kantor.
   - **`Brevo HTTP API` (`HTTPS` port `443`):** cepat, tahan terhadap pemblokiran port SMTP oleh server cloud seperti Render, dan punya kuota uji gratis.
   - **`Resend HTTP API` (`HTTPS` port `443`):** alternatif modern berbasis `HTTPS` yang cepat dan bersih untuk domain kantor.
   - *Dilengkapi pilihan cepat (*preset*) di layar Admin, namun tetap 1 penyedia Email aktif (tanpa penyedia cadangan ke-2 agar sederhana dan tidak membingungkan).*
3. **`Telegram Bot`** — menyambung langsung ke Telegram Bot API resmi (`https://api.telegram.org`) memakai **Bot Token** dari `@BotFather`, dengan tombol **`Uji Koneksi Bot`** (`getMe` untuk menampilkan `@username_bot` resmi kantor), pendaftaran *Webhook* otomatis/terkelola (dengan `X-Telegram-Bot-Api-Secret-Token`), serta tombol cadangan **`Sinkronkan Pesan Bot (Manual)`** (`getUpdates`) khusus untuk lingkungan lokal tanpa domain HTTPS publik.

### B. Pembersihan Tampilan Dummy `Browser Push (VAPID)`
- Kartu simulasi **`Browser Push (VAPID)`** dihapus dari tampilan `/admin/notifications` dan digantikan penuh oleh **`Telegram Bot`**.
- Tombol dummy **`Aktifkan Browser Push`** (yang sebelumnya mengirim `https://fcm.googleapis.com/simulated-push-token`) dibersihkan dari `NotificationCenterView.vue` dan `ProfileView.vue`.
- **Keamanan migrasi DB:** nilai enum `BROWSER_PUSH` di PostgreSQL **tidak dihapus** (hanya menambahkan nilai `TELEGRAM` lewat `ALTER TYPE ... ADD VALUE IF NOT EXISTS 'TELEGRAM'`) agar migrasi 100% non-destruktif dan aman terhadap data lama.

### C. Pemisahan 2 Tingkat Hak Akses di `/admin/notifications`
- **`Admin Sistem` & `Direktur`:** wewenang penuh — menyimpan/menghapus kredensial teknis (Password SMTP, API Key Email, Bot Token Telegram, pengaturan *Webhook*), mengubah sakelar aktif/nonaktif saluran, mengatur Matriks Pemicu, melakukan uji kirim, dan memantau riwayat pengiriman.
- **`HRGA`:** tetap dapat membuka `/admin/notifications` untuk **melihat status saluran (`Aktif` / `Belum Diatur` / `Gangguan`), memantau riwayat & kegagalan pengiriman, melakukan uji kirim, serta mengatur centang Matriks Pemicu** — namun seluruh formulir kredensial rahasia (Password SMTP, API Key, Bot Token) **dikunci dan disembunyikan** agar selaras dengan standar keamanan `/admin/ai-settings` (Fase 4).

---

## 4. Alur Lengkap Pengiriman Undangan ke Email Pribadi (`personalEmail`) & Reset Kata Sandi (`L-02`)

Rancangan ini menyelaraskan permintaan resmi atasan dengan kondisi aktual `AdminUsersView.vue`, `create-user.dto.ts`, `admin-users.service.ts`, dan `ActivateView.vue`:

### A. Perbandingan Input Modal 1 (`Undang Pengguna Baru` — dipakai di `/admin/users` & `/admin/invitations`)

| No | Kolom Input | Status | Keterangan & Perilaku Fase 6 |
|---|---|---|---|
| 1 | **`Nama Lengkap`** | Wajib | Tetap |
| 2 | **`Alamat Email Perusahaan (Akun Login WorkPulse)`** | Wajib & Unik | Tetap (`users.email`) — dipakai masuk ke WorkPulse dan seluruh notifikasi harian |
| **Baru** | **`Email Pribadi (Tujuan Pengiriman Undangan)`** | **Opsional** | `users.personalEmail` (nullable, tidak dipaksa unik untuk mengantisipasi mantan magang yang direkrut kembali dengan email kantor baru). Bila diisi → email undangan dikirim ke **Email Pribadi**; bila dikosongkan → dikirim ke **Email Perusahaan** |
| 3 | **`Status Karyawan`** (`Tetap / Kontrak / Magang`) | Wajib | Tetap |
| 4 | **`Peran`** *(otomatis `Karyawan` jika `Magang`)* | Wajib | Tetap |
| 5 | **`Divisi`** *(10 divisi WorkPulse)* | Wajib | Tetap |
| 6 | **`Jabatan`** | Opsional | Tetap |
| 7 | **`Tanggal Selesai Magang` / `Tanggal Berakhir Kontrak`** | Kondisional | Tetap (wajib jika `Magang`, opsional jika `Kontrak`) |
| **Baru** | **`Telegram Chat ID`** | **Opsional** | Bila sudah diketahui dari data HR bisa langsung diisi; bila kosong, karyawan cukup klik 1 tombol **`Hubungkan Telegram`** dari `Profil Saya` setelah aktif |

- **Tombol kirim:** **`Terbitkan & Kirim Undangan (72 Jam)`** *(1 langkah saja: simpan akun + penugasan awal + token 72 jam di DB → langsung kirim email undangan di luar transaksi DB dengan timeout maks. 6–8 detik agar modal langsung menampilkan status pengiriman nyata)*.
- **Layar Hasil Modal 1 (sesudah dibuat / kirim ulang):**
  1. **Kotak Status Pengiriman Nyata:**
     - **Berhasil (kotak hijau):** `Undangan berhasil dikirim otomatis ke Email Pribadi: budi.santoso@gmail.com (memuat akun email perusahaan budi.santoso@dutamedia.com, tautan aktivasi, dan kode token).` *(ditambah info Telegram jika terkirim juga ke Telegram)*
     - **Gagal / belum aktif (kotak kuning):** `Akun dan token berhasil dibuat, namun pengiriman email otomatis belum berhasil ([sebab singkat]). Silakan salin undangan di bawah untuk dikirim manual ke karyawan.`
  2. **Kotak Token Aktivasi + 3 Tombol Cadangan:**
     - **`Salin Tautan Aktivasi`** (`/activate?token=...`)
     - **`Salin Token Aktivasi`** (kode token mentah)
     - **`Salin Pesan Undangan Lengkap`** (1 klik menyalin teks siap tempel ke WhatsApp berisi Email Perusahaan + Tautan + Token + batas waktu 72 jam)

### B. Alur `Kirim Ulang Undangan` (Modal 2) & Pemantauan di Tabel
- Di tabel `/admin/invitations` & `/admin/users`: pada baris akun `INVITED`, tampilkan baris kecil `Email Pribadi: ...` (jika terisi) di bawah `Email Perusahaan` agar pengundang bisa langsung mengecek bila terjadi salah ketik.
- Di modal **`Kirim Ulang Undangan Aktivasi`**: tambahkan kolom **`Email Pribadi Tujuan Pengiriman (Opsional)`** (otomatis terisi dari data sebelumnya dan **dapat langsung dikoreksi** sebelum mengirim ulang). Saat dikirim ulang, token lama langsung hangus (`REVOKED`), `personalEmail` diperbarui jika diubah (tercatat di `AuditLog`), token baru 72 jam diterbitkan, dan email undangan baru langsung dikirim.

### C. Isi Email Undangan Resmi yang Diterima Karyawan Baru
Email yang masuk ke `Email Pribadi` (atau `Email Perusahaan`) wajib memuat 4 bagian yang jelas:
1. **Header & sapaan resmi:** PT Dutamedia Mandiri Pratama — Undangan Aktivasi Akun WorkPulse (menyebut nama karyawan, divisi/jabatan bila ada).
2. **Kotak Sorotan `Akun Email Perusahaan Anda`:** menampilkan alamat `user.email` dengan kalimat tegas: *"Gunakan alamat email perusahaan ini untuk masuk (login) ke WorkPulse setelah aktivasi selesai."*
3. **Tombol Utama `Aktifkan Akun WorkPulse`** (mengarah ke `<APP_PUBLIC_URL>/activate?token=<rawToken>`) **dan Kotak `Token Undangan / Aktivasi`** berisi kode token mentah + tautan teks lengkap.
4. **Masa Berlaku 72 Jam** (beserta tanggal & jam WIB kedaluwarsa) serta catatan keamanan agar tidak membagikan tautan/token kepada pihak lain.

### D. Aturan Tegas untuk `Reset Kata Sandi` (`L-02`) & Notifikasi Kerja Harian
- **`Reset Kata Sandi` karyawan `ACTIVE`:**
  - Tujuan bawaan: **`Email Perusahaan`** (`user.email`) + **`Telegram`** (bila terhubung).
  - Pada modal konfirmasi `Reset Kata Sandi`, apabila karyawan memiliki `personalEmail` tercatat, tampilkan kotak centang opsional **`Kirim juga ke Email Pribadi (budi...@gmail.com)`** untuk berjaga-jaga jika karyawan juga sedang tidak bisa membuka email kantor.
  - Layar hasil tetap menampilkan status pengiriman nyata + tombol **`Salin Tautan`** cadangan (beserta perlindungan anti-tutup tak sengaja jika pengiriman otomatis gagal dan tautan belum disalin).
- **Notifikasi kerja harian (Pengingat Pagi/Sore, Blocker, Poin, Cuti, Koreksi, AI):**
  - **Hanya dikirim ke `Email Perusahaan` dan `Telegram`**, **TIDAK PERNAH** ke `Email Pribadi` — demi menjaga kerahasiaan data pekerjaan internal dan tidak mengganggu email pribadi karyawan setiap hari.

---

## 5. Cara Praktis Menghubungkan Telegram Karyawan (2 Jalur Saling Melengkapi)

Karena Telegram Bot API **wajib memakai angka `chat_id`** dan karyawan **wajib pernah menekan `Start` pada Bot kantor** sebelum bot bisa mengirim pesan (jika tidak, Telegram menolak dengan `403 Forbidden`), sistem menyediakan 2 jalur:

### A. Jalur Utama (1 Klik Mudah untuk Karyawan Non-IT di `Profil Saya` `/profile`)
1. Di halaman **`Profil Saya`**, kartu dummy Browser Push diganti menjadi kartu **`Koneksi Notifikasi Telegram`** yang menampilkan 1 dari 3 status:
   - **`Belum Terhubung`** + tombol **`Hubungkan Telegram`**,
   - **`Terhubung`** (menampilkan `@username_telegram` & waktu terhubung) + tombol **`Uji Kirim Pesan`** & **`Putuskan Tautan`**,
   - **`Terputus (Bot Diblokir)`** (otomatis berubah bila bot menerima kode `403` dari Telegram) + tombol **`Hubungkan Ulang Telegram`**.
2. Saat karyawan klik **`Hubungkan Telegram`**:
   - Backend menerbitkan kode tautan acak sekali pakai (di-hash `SHA-256`, berlaku **15 menit**, terikat pada `userId`), lalu mengembalikan tautan resmi `https://t.me/<botUsername>?start=<rawCode>`.
   - Karyawan mengklik tautan → aplikasi Telegram terbuka langsung di chat Bot WorkPulse → karyawan cukup tekan **`Start`**.
   - Telegram mengirim payload ke endpoint **`POST /api/v1/webhooks/telegram`** (dilindungi header rahasia `X-Telegram-Bot-Api-Secret-Token` dibandingkan dengan `timingSafeEqual`).
   - Backend memvalidasi kode aktif, memeriksa bahwa `chat_id` belum dipakai akun WorkPulse lain (`@unique`), menyimpan `telegramChatId`, `telegramUsername`, `telegramConnectedAt`, `telegramStatus = 'CONNECTED'`, menandai token tautan sudah terpakai, dan membalas otomatis di chat Telegram: *"Halo [Nama], akun Telegram Anda berhasil terhubung dengan Dutamedia WorkPulse!"*
3. **Cadangan untuk pengujian di komputer lokal (`localhost`) tanpa URL HTTPS publik:** di `/admin/notifications`, Admin memiliki tombol **`Sinkronkan Pesan Bot (Manual)`** yang memanggil `getUpdates` (hanya saat mode webhook belum dipasang) untuk memproses pesan `/start <kode>` yang baru masuk.

### B. Jalur Cadangan Admin/HRGA (`/admin/users` & Impor Excel Fase 7)
- Di `/admin/users`, Admin/HRGA dapat melihat indikator keterhubungan Telegram tiap karyawan, mengisi/mengubah `telegramChatId` secara manual bila diperlukan, atau mengklik **`Putuskan Tautan Telegram`** (misalnya jika HP karyawan hilang atau akun Telegram berganti).

---

## 6. Penjadwal Pengingat Harian (`MORNING_REMINDER` & `EOD_REMINDER`)

Untuk menjamin pengingat selalu akurat walaupun jam batas di menu `Kebijakan` diubah sewaktu-waktu:
1. **Pola eksekusi:** cron ringan berjalan setiap **5 menit** sepanjang jam `06:00–21:00 WIB`, dikunci secara atomik memakai **`SystemJobLockService.withJobLease('daily_reminder_5m', 240)`**.
2. **Pembacaan kebijakan dinamis per putaran:** membaca `CHECKIN_TIMING`, `HOLIDAY_WORK_POLICY`, `NOTIFICATION_REMINDER_THRESHOLD` (`morningReminderMinutesBefore`, `eodReminderMinutesBefore`, bawaan `60 menit`), dan `CompanyHoliday` hari ini (`Asia/Jakarta`).
3. **Aturan 4 kondisi hari kerja:**
   - **`REGULAR_WORKDAY` (Senin–Jumat bukan Tanggal Merah):**
     - Pengingat Pagi: `now >= (morningOnTimeCutoff - morningReminderMinutesBefore)` dan `now < morningLockCutoff`.
     - Pengingat Sore: `now >= (eodOnTimeCutoff - eodReminderMinutesBefore)` dan `now < eodLockCutoff`.
   - **`HOLIDAY_EXPECTED_WORK` (Tanggal Merah — Kelompok Diwajarkan Masuk):**
     - Pengingat Pagi mengikuti `holidayExpectedMorningOnTimeCutoff - morningReminderMinutesBefore` s.d. `holidayExpectedMorningLockCutoff`.
     - Pengingat Sore mengikuti jam sore.
   - **`WEEKEND` (Sabtu/Minggu) & `HOLIDAY_OPTIONAL_WORK` (Tanggal Merah karyawan biasa):** **dilewati total (`0` pengingat)**.
4. **Saringan penerima ketat (nol salah kirim):**
   - Hanya akun berstatus **`ACTIVE`**.
   - Mengecualikan `CEO_MANAGEMENT`, `SYSTEM_ADMIN`, dan pemegang **`Dispensasi Permanen`**.
   - Mengecualikan karyawan yang hari itu memiliki **`Cuti Resmi (APPROVED)`** atau **`Dispensasi Resmi`** aktif.
   - Untuk Pengingat Pagi: hanya bagi yang belum memiliki `morningSubmittedAt` hari ini.
   - Untuk Pengingat Sore: hanya bagi yang belum memiliki `eodSubmittedAt` hari ini **dan** bukan `0 Komitmen` yang sudah `APPROVED` tanpa `Pekerjaan Tambahan`.
   - **Anti-dobel mutlak:** pengecekan unik per `(userId, workDate, triggerType)` di tabel catatan pengingat/notifikasi — setiap karyawan maksimal menerima **1x pengingat pagi** dan **1x pengingat sore** per hari kerja, sekaligus tahan apabila server baru menyala kembali beberapa menit melewati jam pengingat.

---

## 7. Evaluasi Kritis 10 Risiko di Luar Alur Normal & Solusi Antisipasinya

| No | Risiko / Celah Kritis | Solusi Wajib di Kode Fase 6 |
|---|---|---|
| **1** | **Bug nyata duplikasi lonceng `In-App` & hapus log audit Blocker:** `getUserNotifications`, `unreadCount`, `markAsRead`, & `markAllAsRead` di `notification.service.ts` saat ini **tidak menyaring `channel: IN_APP_CENTER`**, dan `blocker.service.ts` baris `5513` (`deleteMany`) menghapus semua notifikasi terkait tiket tanpa filter channel | Kunci filter **`channel: NotificationChannel.IN_APP_CENTER`** di seluruh metode pembacaan/baca-tanda `notification.service.ts` **serta di ketiga titik `blocker.service.ts` (baris `2658` `findMany`, `4828` `findMany`, dan `5513` `deleteMany`)** agar lonceng tidak terduplikasi dan log audit `EMAIL`/`TELEGRAM` tidak terhapus saat tiket dihapus. |
| **2** | **Port SMTP diblokir cloud / *Spam* / celah `SSRF`:** port 25 diblokir, SMTP kadang lambat di Render, input `smtpHost` / URL API bebas berisiko `SSRF` | Dukung **SMTP (`587`/`465`) + HTTP Email API (`Brevo` / `Resend` lewat `HTTPS` 443)** + penjaga host/IP anti-`SSRF` (`dns.lookup(..., { all: true })`, blokir IP privat/metadata cloud kecuali terdaftar di `OUTBOUND_ALLOWED_PRIVATE_HOSTS`) + timeout `8 detik`. |
| **3** | **Kendala Telegram (`403`, `429`, HTML rusak, `chat_id` ganda, *Webhook* palsu / salah domain / retry 24 jam)** | Tangkap `403` → otomatis ubah status user ke `BLOCKED`; kirim batch pengingat bertahap (`~60–100 ms/pesan`, hormati `retry_after` saat `429`); wajib `escapeTelegramHtml()` & potong aman `< 4000` karakter; kolom `telegramChatId` wajib **`@unique`**; *Webhook* didaftarkan ke **`BACKEND_PUBLIC_URL`** (server backend Render, bukan domain frontend Vercel), memakai **`@Public()` + `@BypassEnvelope()` + `@HttpCode(HttpStatus.OK)`**, verifikasi header **`X-Telegram-Bot-Api-Secret-Token`** dengan `timingSafeEqual`, selalu balas `200 OK` (`{ ok: true }`) untuk pesan valid non-`/start` agar Telegram tidak mengulang 24 jam, dan token `/start` hash `SHA-256` berlaku 15 menit sekali pakai. |
| **4** | **Kebocoran token aktivasi/reset atau kredensial di log Pino & jebakan `FRONTEND_URL` berkoma** | **0 karakter token rahasia** boleh tertulis di `notifications.message`, `AuditLog`, atau log Pino (hanya ringkasan aman + alamat tujuan tersamar). Tambahkan sensor header `req.headers["x-telegram-bot-api-secret-token"]` serta field `emailSecret`, `smtpPassword`, `botToken`, `telegramBotToken`, `apiKey` pada `PINO_REDACT_PATHS` di `pino-logger.config.ts`. Pisahkan tegas **`APP_PUBLIC_URL`** (URL frontend tunggal bersih untuk tautan di email/Telegram, cadangan URL pertama `FRONTEND_URL`) dari **`BACKEND_PUBLIC_URL`** (URL backend untuk *Webhook*), divalidasi formatnya di `production-env.validator.ts`. |
| **5** | **Pengingat harian salah waktu / dobel atau bentrok `@unique` `idempotencyKey` (`P2002`) antar-saluran** | Cron 5 menitan dinamis membaca kebijakan terbaru + `SystemJobLockService` + idempotensi menyertakan saluran **`reminder:<triggerType>:<workDate>:<userId>:<channel>`** (mencegah bentrok `P2002` antara baris `IN_APP_CENTER`, `EMAIL`, dan `TELEGRAM`) + filter ketat 4 kondisi hari kerja, cuti, dispensasi, `0 Komitmen` disetujui. |
| **6** | **Pengiriman ke akun `INACTIVE` atau mengganggu karyawan `Cuti Resmi`** | `OutboundNotificationService` selalu menolak pengiriman untuk akun `INACTIVE`; notifikasi persetujuan saat atasan cuti mengikuti penerima pengganti `DEC-014` (`Reviewer Sementara` / N+1). |
| **7** | **Aksi utama lambat saat SMTP/Telegram mati & pembengkakan log** | Pengiriman operasional berjalan **asinkron di luar transaksi DB** (timeout `8 detik`); khusus Undangan & Reset Sandi dijalankan sinkron di luar transaksi DB (timeout `6–8 detik`) agar modal Admin menampilkan status nyata; ***Circuit Breaker* terpisah Email vs Telegram** (`5x` gagal beruntun → jeda `10 menit` + 1 notifikasi `In-App` ke Admin & Direktur); cron `00:15 WIB` menghapus log pengiriman `EMAIL`/`TELEGRAM` `> 90 hari`. |
| **8** | **Ketergantungan melingkar NestJS di 40+ titik notifikasi** | `NotificationModule` dijaga tetap ringan & satu arah (hanya impor `PrismaModule`, `AuthModule`, `PolicyModule`, **`SystemJobLockModule`** — **tidak mengimpor** `DailyModule`, `PointsModule`, `AdminModule`, dll.). `OutboundNotificationService` disuntikkan `@Optional()` hanya pada ±10 titik pemicu resmi yang masuk Matriks Saluran Luar. |
| **9** | **Pemisahan hak akses kredensial rahasia di `/admin/notifications`** | Kredensial teknis (Password SMTP, API Key Email, Bot Token, *Webhook*) khusus `SYSTEM_ADMIN` & `CEO_MANAGEMENT`; `HRGA` tetap bisa memantau status, melihat log pengiriman, uji kirim, dan mengatur Matriks Pemicu. |
| **10** | **Tampilan simulasi palsu `Browser Push (VAPID)` & standar QA (`L-01`)** | Bersihkan tampilan dummy `Browser Push` di 3 halaman (`NotificationChannelSetupView`, `NotificationCenterView`, `ProfileView`); nol kode simulasi pengiriman palsu di produksi (`L-01`); QA langsung memakai Bot Telegram uji asli gratis (`@BotFather`) & Email uji asli gratis (Brevo API / Gmail App Password), lalu dibersihkan sebelum serah terima. |

---

## 8. Lima Keputusan Strategis yang Dikunci untuk Fase 6

| No | Pokok Keputusan | Keputusan Final |
|---|---|---|
| **1** | **Pola Sambungan Email** | Mendukung **SMTP Standar (`nodemailer`) + Brevo HTTP API + Resend HTTP API** di balik **1 penyedia Email aktif** (tanpa penyedia cadangan ke-2). |
| **2** | **Cara Hubungkan Telegram Karyawan** | **2 jalur saling melengkapi:** tombol 1 klik **`Hubungkan Telegram`** di `Profil Saya` (`/start <kode-15-menit>` + *Webhook* aman; + tombol sinkronisasi manual untuk localhost) **dan** kolom `Telegram Chat ID` + **`Putuskan Tautan`** di `/admin/users`. |
| **3** | **Pengiriman Undangan ke Email Pribadi *(Permintaan Atasan)*** | Tambah kolom opsional `users.personalEmail`. Saat buat/kirim ulang undangan, bila `Email Pribadi` diisi maka email dikirim ke `Email Pribadi` (memuat **Email Perusahaan untuk login**, **tombol aktivasi**, **kode token**, & **masa berlaku 72 jam**). `Reset Kata Sandi` bawaannya ke `Email Perusahaan` (+ Telegram) dengan opsi centang kirim juga ke `Email Pribadi`. Notifikasi harian operasional **tidak pernah** dikirim ke `Email Pribadi`. |
| **4** | **Nasib `Browser Push (VAPID)`** | Dihapus dari tampilan UI (digantikan penuh oleh **`Telegram Bot`** sehingga 3 saluran resmi: `In-App`, `Email`, `Telegram` 100% nyata). Nilai enum `BROWSER_PUSH` dibiarkan di PostgreSQL agar migrasi 100% non-destruktif. |
| **5** | **Hak Akses `/admin/notifications` & Strategi QA** | Kredensial teknis khusus **`Admin Sistem` & `Direktur`**; **`HRGA`** dapat melihat status, riwayat pengiriman, uji kirim, & mengatur Matriks Pemicu. QA memakai simulasi unit test di `*.spec.ts` + Bot Telegram & Email uji asli gratis di Vercel + Render (tanpa kode simulasi palsu di produksi). |

---

## 9. Peta Penyesuaian Kode & Daftar Parameter `Configurable`

### A. Daftar Lengkap Parameter yang Tetap `Configurable` (Tanpa Ubah Kode)

| Kelompok | Pengaturan yang Dapat Diatur di Layar | Lokasi | Nilai Awal Disarankan |
|---|---|---|---|
| **Saluran Email** | Metode (`SMTP` / `Brevo API` / `Resend API`), Preset cepat, Host & Port (`587`/`465`), Keamanan TLS/SSL, Username & Password / API Key (terenkripsi), Nama & Alamat Pengirim, Alamat Balas (*Reply-To*), Timeout, Sakelar Aktif/Nonaktif | `/admin/notifications` (`Admin Sistem` & `Direktur`) | Nonaktif sampai diisi |
| **Saluran Telegram** | Bot Token (terenkripsi), Mode *Webhook* (pratinjau/validasi `BACKEND_PUBLIC_URL` + daftar/hapus *Webhook* 1 klik dengan secret token otomatis), Timeout, Sakelar Aktif/Nonaktif | `/admin/notifications` (`Admin Sistem` & `Direktur`) | Nonaktif sampai diisi |
| **Matriks Pemicu Saluran (12 Pemicu Resmi)** | Centang per pemicu untuk saluran **Email** dan **Telegram** (`In-App` selalu aktif untuk kejadian operasional; `Undangan Akun` & `Reset Kata Sandi` selalu aktif untuk Email saat saluran Email aktif) | `/admin/notifications` (`Admin Sistem`, `Direktur`, & `HRGA`) | Lihat tabel Matriks di Siklus 6.3 |
| **Jadwal Pengingat Harian** | Menit sebelum batas tepat waktu pagi (`morningReminderMinutesBefore`) & sore (`eodReminderMinutesBefore`), jam batas pagi/sore & Tanggal Merah | `/admin/policies` *(sudah ada!)* | `60 menit` sebelum batas tepat waktu |
| **Koneksi Telegram Karyawan** | Hubungkan/Putuskan Telegram mandiri (`Profil Saya`) & isi/putuskan `Telegram Chat ID` + `Email Pribadi` (`/admin/users`) | `/profile` & `/admin/users` | Kosong sampai dihubungkan |

### B. Daftar 12 Pemicu Resmi pada Matriks Saluran Notifikasi

| No | Kode Pemicu | Nama di Layar | Bawaan `In-App` | Bawaan `Email` | Bawaan `Telegram` |
|---|---|---|---|---|---|
| 1 | `ACCOUNT_INVITATION` | Undangan & Aktivasi Akun Baru *(ke Email Pribadi bila diisi)* | — *(akun belum aktif)* | **Aktif (Wajib)** | **Aktif** *(jika Chat ID diisi)* |
| 2 | `PASSWORD_RESET` | Atur Ulang Kata Sandi (*Reset Password*) | — *(sesi dicabut)* | **Aktif (Wajib)** | **Aktif** *(jika terhubung)* |
| 3 | `MORNING_REMINDER` | Pengingat Komitmen Pagi *(dinamis sesuai Kebijakan)* | Aktif | Nonaktif *(bisa dicentang)* | **Aktif** |
| 4 | `EOD_REMINDER` | Pengingat Evaluasi Sore (EOD) *(dinamis sesuai Kebijakan)* | Aktif | Nonaktif *(bisa dicentang)* | **Aktif** |
| 5 | `BLOCKER_CRITICAL_HIGH` | Kendala Baru Prioritas Tinggi / Kritis / Darurat 24/7 | Aktif | **Aktif** | **Aktif** |
| 6 | `BLOCKER_ESCALATED` | Eskalasi Otomatis Kendala Melewati Batas Waktu | Aktif | **Aktif** | **Aktif** |
| 7 | `BLOCKER_RESOLVED_REOPENED` | Kendala Tuntas / Dikembalikan Pelapor | Aktif | Nonaktif *(bisa dicentang)* | **Aktif** |
| 8 | `ZERO_COMMITMENT_SUBMITTED` | Pengajuan & Keputusan `0 Komitmen` | Aktif | Nonaktif *(bisa dicentang)* | **Aktif** |
| 9 | `POINT_REVIEW_REQUIRED` | Ringkasan Sore `Pemeriksaan Poin Tim` | Aktif | **Aktif** | **Aktif** |
| 10 | `CORRECTION_MATERIAL_SUBMITTED` | Pengajuan & Keputusan Koreksi Material | Aktif | **Aktif** | **Aktif** |
| 11 | `LEAVE_WORKFLOW` | Permohonan & Keputusan Cuti Resmi | Aktif | **Aktif** | **Aktif** |
| 12 | `AI_SERVICE_CIRCUIT_OPEN` | Peringatan Gangguan Layanan AI *(Admin & Direktur)* | Aktif | **Aktif** | **Aktif** |

*(Catatan: seluruh centang Email/Telegram pada pemicu #3 s.d. #12 dapat diubah kapan saja oleh `Admin Sistem`, `Direktur`, atau `HRGA` di `/admin/notifications` tanpa ubah kode.)*

---

## 10. Rencana Langkah Kerja Detail & Terstruktur Fase 6 (`Siklus 6.1` s.d. `Siklus 6.7`)

Seluruh pengerjaan Fase 6 dipecah menjadi **7 siklus berurutan (`6.1` → `6.7`)**. Setiap siklus wajib lulus **100% unit test & build (`0` gagal, `0` error)**, mematuhi bahasa kantor sederhana (`0` kata kiasan, `0` kode enum mentah di layar, `0` kata `"Transaksi"`), menjaga seluruh 6 aturan inti sistem (`DEC-014`, `DEC-017`, `DEC-018`, `DEC-019`, `DEC-020`, `trg_no_backdating`), serta tidak menyentuh satu pun berkas terlindungi.

### A. Peta Urutan 7 Siklus Fase 6

| Siklus | Fokus Utama | Ketergantungan | Status |
|---|---|---|---|
| **Siklus 6.1** | Skema Database (`schema.prisma`), Migrasi Non-Destruktif, Instalasi `nodemailer`, & Referensi `.env` | Fase 5 selesai | `SELESAI & TERUJI` |
| **Siklus 6.2** | Utilitas Inti & Adapter Pengirim: Enkripsi Kredensial, Anti-`SSRF`, Format Email HTML & Escape Telegram HTML, 3 Adapter Email (`SMTP`, `Brevo`, `Resend`), & `TelegramBotClient` | Siklus 6.1 | `SELESAI & TERUJI` |
| **Siklus 6.3** | `NotificationChannelConfigService`, `OutboundNotificationService` (Matriks 12 Pemicu, *Circuit Breaker* Terpisah, & Perbaikan Filter `IN_APP_CENTER`), serta `TelegramLinkService` & Webhook Aman | Siklus 6.2 | `SELESAI & TERUJI` |
| **Siklus 6.4** | Integrasi Alur Pengiriman Otomatis: `AdminUsersService` (`personalEmail` + Undangan + Kirim Ulang + Reset Sandi), ±10 Titik Pemicu Operasional, Penjadwal Pengingat Harian (`5 Menit` + `SystemJobLockService`), & Retensi Log `90 Hari` | Siklus 6.3 | `SELESAI & TERUJI` |
| **Siklus 6.5** | Frontend Admin: Perombakan Halaman `/admin/notifications` (`Email` + `Telegram` + Matriks 12 Pemicu + Log + Hak Akses 2 Tingkat) & Pembersihan `Browser Push` di `NotificationCenterView.vue` | Siklus 6.3 & 6.4 | `SELESAI & TERUJI` |
| **Siklus 6.6** | Frontend Pengguna & Undangan: Kartu `Koneksi Telegram` 1 Klik di `ProfileView.vue` + Input `Email Pribadi`, Status Kirim Nyata, & 3 Tombol Cadangan di `AdminUsersView.vue` | Siklus 6.4 & 6.5 | `SELESAI & TERUJI` |
| **Siklus 6.7** | Gerbang Kualitas Penuh (`test` + `build` Backend & Frontend), Audit Keamanan & Bahasa, Commit/Push, & Panduan Uji Nyata 10 Skenario (Vercel + Render) | Siklus 6.1 s.d. 6.6 | `SELESAI & TERUJI` |

---

### B. Rincian Langkah Konkret, Berkas, & Syarat Selesai (DoD) per Siklus

---

#### Siklus 6.1 — Skema Database, Migrasi Non-Destruktif, Paket `nodemailer`, & Referensi `.env`
**Tujuan:** Menyiapkan struktur penyimpanan konfigurasi saluran, tautan Telegram, `personalEmail`, dan enum `TELEGRAM` tanpa merusak data atau enum lama.

**Langkah konkret:**
1. **Pasang paket email di `backend` & sinkronkan 2 berkas lockfile:** `nodemailer` + `@types/nodemailer` pada workspace `backend`, lalu sinkronkan **`backend/package-lock.json` dan `package-lock.json` root** agar deploy Render dan build Docker kantor (`npm ci`) berjalan mulus.
2. **Perbarui `backend/prisma/schema.prisma`:**
   - Tambahkan nilai `TELEGRAM` pada `enum NotificationChannel` (`IN_APP_CENTER`, `BROWSER_PUSH`, `EMAIL`, `TELEGRAM`).
   - Tambahkan 2 enum baru:
     - `enum EmailTransportType { SMTP BREVO_API RESEND_API }` (`@@map("email_transport_type_enum")`)
     - `enum TelegramLinkStatus { UNLINKED CONNECTED BLOCKED }` (`@@map("telegram_link_status_enum")`)
   - Tambahkan 5 kolom baru nullable pada model `User` (`users`):
     - `personalEmail String? @map("personal_email") @db.VarChar(255)`
     - `telegramChatId String? @unique @map("telegram_chat_id") @db.VarChar(64)`
     - `telegramUsername String? @map("telegram_username") @db.VarChar(100)`
     - `telegramStatus TelegramLinkStatus @default(UNLINKED) @map("telegram_status")`
     - `telegramConnectedAt DateTime? @map("telegram_connected_at") @db.Timestamptz()`
   - Tambahkan kolom opsional pelacakan pada model `Notification` (`notifications`):
     - `recipientAddress String? @map("recipient_address") @db.VarChar(255)` *(alamat email tersamar atau chat ID tersamar, khusus `EMAIL`/`TELEGRAM`)*
     - `errorMessage String? @map("error_message") @db.VarChar(300)`
     - `latencyMs Int? @map("latency_ms")`
     - `idempotencyKey String? @unique @map("idempotency_key") @db.VarChar(180)` *(anti-dobel mutlak dengan format menyertakan saluran `...:<channel>` agar baris `IN_APP_CENTER`, `EMAIL`, & `TELEGRAM` tidak saling bentrok)*
     - Indeks performa: `(recipientUserId, channel, readAt)` & `(channel, createdAt)`.
   - Tambahkan model `NotificationChannelConfig` (`@@map("notification_channel_configs")`, `singletonKey = 'DEFAULT'` `@unique`):
     - **Email:** `emailEnabled`, `emailTransport` (`EmailTransportType`), `emailPresetCode`, `smtpHost`, `smtpPort`, `smtpSecure`, `smtpUsername`, `encryptedEmailSecret`, `emailSecretLast4`, `emailFromName`, `emailFromAddress`, `emailReplyTo`, `emailTimeoutMs` (default `8000`), `emailLastTestStatus`, `emailLastTestMessage`, `emailLastTestLatencyMs`, `emailLastTestedAt`, `emailConsecutiveFailures`, `emailCircuitOpenUntil`, `emailLastCircuitAlertAt`.
     - **Telegram:** `telegramEnabled`, `encryptedTelegramBotToken`, `telegramBotTokenLast4`, `telegramBotUsername`, `encryptedWebhookSecret`, `telegramWebhookActive`, `telegramWebhookUrl`, `telegramTimeoutMs` (default `8000`), `telegramLastTestStatus`, `telegramLastTestMessage`, `telegramLastTestLatencyMs`, `telegramLastTestedAt`, `telegramConsecutiveFailures`, `telegramCircuitOpenUntil`, `telegramLastCircuitAlertAt`.
     - **Bersama:** `encryptionKeyFingerprint`, `triggerMatrixJson` (`Json`, menyimpan centang 12 pemicu untuk `email` & `telegram`), `updatedByUserId`, `createdAt`, `updatedAt`.
   - Tambahkan model `TelegramLinkToken` (`@@map("telegram_link_tokens")`):
     - `id` (`Uuid`), `userId` (`Uuid`, cascade delete), `tokenHash` (`VarChar(64)`, `@unique`), `expiresAt` (`Timestamptz`), `usedAt` (`Timestamptz?`), `createdAt` (`Timestamptz`).
3. **Buat 2 berkas migrasi SQL non-destruktif** *(sesuai aturan PostgreSQL, penambahan nilai enum dipisah atau dijalankan aman sebelum dipakai)*:
   - Migrasi A: `ALTER TYPE "notification_channel_enum" ADD VALUE IF NOT EXISTS 'TELEGRAM';`
   - Migrasi B: buat enum & tabel baru + `ALTER TABLE ... ADD COLUMN` + indeks pada `users` & `notifications`.
   - Jalankan `npx prisma validate`, `npx prisma migrate deploy`, dan `npx prisma generate`.
4. **Perbarui `.env.example` dan `.env.production.example`:**
   - Tambahkan `APP_PUBLIC_URL` (URL frontend tunggal bersih untuk tautan halaman web karyawan di Email/Telegram; cadangan URL pertama `FRONTEND_URL`), **`BACKEND_PUBLIC_URL`** (URL publik server backend Render untuk pendaftaran *Webhook* Telegram `<BACKEND_PUBLIC_URL>/api/v1/webhooks/telegram`; bila kosong pada pemasangan server kantor 1 domain di belakang Nginx, jatuh cadangan ke `APP_PUBLIC_URL` sambil menampilkan pratinjau penuh URL target di layar Admin), **`COMPANY_DISPLAY_NAME`** (sumber tunggal nama perusahaan untuk seluruh template Email & Telegram agar mudah diganti serentak di Fase 7 `R-03`), `NOTIFICATION_ENCRYPTION_KEY` (dengan cadangan otomatis ke `AI_CONFIG_ENCRYPTION_KEY` jika belum dipisah agar konfigurasi Render tetap ringkas), dan `OUTBOUND_ALLOWED_PRIVATE_HOSTS` (opsional, kosong di produksi).

**Syarat Selesai (DoD) Siklus 6.1:**
- `npx prisma validate`, `npx prisma migrate deploy`, `npx prisma generate`, `npm run build:backend`, dan seluruh unit test eksisting lulus 100%.

---

#### Siklus 6.2 — Utilitas Inti, Template Pesan Aman, 3 Adapter Email, & `TelegramBotClient`
**Tujuan:** Membangun seluruh komponen pengiriman luar yang bersih, aman dari `SSRF` & kerusakan HTML, dan sepenuhnya teruji secara terisolasi.

**Berkas yang dibuat di `backend/src/notification/`:**
- `constants/notification-presets.ts` *(preset cepat Gmail/Google Workspace SMTP, Microsoft 365 SMTP, Zoho SMTP, Brevo SMTP, Brevo HTTP API, Resend HTTP API, SMTP Kustom + definisi baku 12 pemicu Matriks)*
- `utils/notification-secret-crypto.util.ts` + `.spec.ts` *(memakai `AES-256-GCM`, membaca `NOTIFICATION_ENCRYPTION_KEY || AI_CONFIG_ENCRYPTION_KEY`, tahan kunci kosong / `NEEDS_REKEY`)*
- `utils/outbound-host-guard.util.ts` + `.spec.ts` *(validasi URL/hostname SMTP & HTTP API + `dns.lookup(..., { all: true })` anti-`SSRF` & *DNS Rebinding*)*
- `utils/public-app-url.util.ts` + `.spec.ts` *(memisahkan tegas `resolveFrontendPublicUrl()` dari `APP_PUBLIC_URL` / entri pertama `FRONTEND_URL` untuk tautan web karyawan vs `resolveBackendWebhookBaseUrl()` dari `BACKEND_PUBLIC_URL` untuk pendaftaran Webhook Telegram, menolak URL rusak berkoma)*
- **Pembaruan `backend/src/common/logging/pino-logger.config.ts` + `.spec.ts`:** tambahkan ke `PINO_REDACT_PATHS` untuk menyensor header `req.headers["x-telegram-bot-api-secret-token"]` serta field body `emailSecret`, `smtpPassword`, `botToken`, `telegramBotToken`, dan `apiKey` agar tidak ada kredensial yang bocor ke log HTTP server.
- **Pembaruan `backend/src/common/config/production-env.validator.ts` + `.spec.ts`:** tambahkan validasi format `https://...` (tunggal, tanpa koma, non-placeholder) apabila `APP_PUBLIC_URL` atau `BACKEND_PUBLIC_URL` diisi di lingkungan produksi.
- `utils/notification-templates.util.ts` + `.spec.ts`:
  - `escapeTelegramHtml()` & pemotong aman `< 4000` karakter,
  - Template HTML & teks biasa untuk **Undangan Akun Baru** (memuat nama, **kotak sorotan Email Perusahaan untuk login**, **tombol `Aktifkan Akun WorkPulse`**, **kotak kode Token Aktivasi + tautan lengkap**, dan **batas 72 jam WIB**),
  - Template **Reset Kata Sandi** (tombol + tautan + batas 72 jam WIB),
  - Template ringkas & rapi untuk **Peringatan Operasional & Pengingat Harian** (Email HTML & Telegram HTML).
- `adapters/email-provider.adapter.interface.ts`
- `adapters/smtp-email.adapter.ts` *(memakai `nodemailer`, port `587`/`465`, timeout koneksi & socket ketat)*
- `adapters/brevo-http-email.adapter.ts` *(`https://api.brevo.com/v3/smtp/email`, `AbortSignal.timeout`, `redirect: 'error'`)*
- `adapters/resend-http-email.adapter.ts` *(`https://api.resend.com/emails`, `AbortSignal.timeout`, `redirect: 'error'`)*
- `adapters/telegram-bot.client.ts` *(`getMe`, `sendMessage` [tangkap `403` blocked & `429` `retry_after`], `setWebhook`, `deleteWebhook`, `getUpdates`, `AbortSignal.timeout`, `redirect: 'error'`)*
- `adapters/notification-adapters.spec.ts`

**Syarat Selesai (DoD) Siklus 6.2:**
- Seluruh unit test utilitas, template (verifikasi isi email undangan memuat email perusahaan + token + link + 72 jam; verifikasi `escapeTelegramHtml` untuk `<>&"`), anti-`SSRF`, sensor log `pino-logger.config.spec.ts`, validasi `production-env.validator.spec.ts`, 3 adapter Email, dan `TelegramBotClient` (`403`, `429`, timeout) lulus 100%.
- `npm run build:backend` lulus `0` error.

---

#### Siklus 6.3 — `NotificationChannelConfigService`, `OutboundNotificationService`, Perbaikan Filter `IN_APP_CENTER`, & `TelegramLinkService` + Webhook
**Tujuan:** Membangun pusat kendali konfigurasi, pengirim luar terpusat (*Circuit Breaker* terpisah Email vs Telegram), perbaikan bug duplikasi lonceng `In-App`, serta alur tautan Telegram 1 klik.

**Berkas yang dibuat & diperbarui:**
- `backend/src/notification/dto/notification-channel-config.dto.ts`
- `backend/src/notification/services/notification-channel-config.service.ts` + `.spec.ts`
- `backend/src/notification/services/outbound-notification.service.ts` + `.spec.ts`
- `backend/src/notification/services/telegram-link.service.ts` + `.spec.ts`
- `backend/src/notification/services/notification.service.ts` + `.spec.ts`
- `backend/src/notification/controllers/notification.controller.ts`
- `backend/src/notification/controllers/telegram-webhook.controller.ts`
- `backend/src/notification/notification.module.ts`
- `backend/src/daily/services/blocker.service.ts` *(kunci filter `channel: NotificationChannel.IN_APP_CENTER` di ketiga titik: baris `2658` `findMany`, baris `4828` `findMany`, dan baris `5513` `deleteMany` agar penghapusan tiket tidak ikut menghapus riwayat audit `EMAIL`/`TELEGRAM`)*

**Rincian wajib:**
1. **Perbaikan bug lonceng di `notification.service.ts` & kompatibilitas `/push-subscription`:**
   - Tambahkan `channel: NotificationChannel.IN_APP_CENTER` pada `getUserNotifications`, `unreadCount`, `markAsRead`, dan `markAllAsRead` agar log `EMAIL` & `TELEGRAM` tidak pernah menggandakan lonceng atau angka merah belum dibaca.
   - Ubah handler `POST /notifications/push-subscription` menjadi respons kompatibilitas aman `{ success: false, message: 'Saluran Browser Push telah digantikan oleh Telegram Bot.' }` (tidak error `404` bila masih ada cache browser lama).
2. **`NotificationChannelConfigService` & endpoint di `NotificationController`:**
   - `GET /notifications/channels` (`SYSTEM_ADMIN`, `CEO_MANAGEMENT`, `HRGA`): status nyata 3 saluran (`In-App`, `Email`, `Telegram`), kredensial tersamar (`****...`), daftar preset, status `encryptionReady` / `needsRekey`, pratinjau `webhookTargetUrl` dari `BACKEND_PUBLIC_URL`, status *Circuit Breaker*, Matriks 12 Pemicu, penanda `canEditCredentials` (`true` hanya untuk `SYSTEM_ADMIN` & `CEO_MANAGEMENT`), serta 30 log pengiriman terakhir (`EMAIL` & `TELEGRAM`, dengan alamat tersamar dan nol token mentah).
   - `PUT /notifications/channels/email` & `DELETE /notifications/channels/email/secret` (**khusus `SYSTEM_ADMIN` & `CEO_MANAGEMENT`**): validasi `OutboundHostGuardUtil`, enkripsi secret, **tolak `emailEnabled = true` saat status `NEEDS_REKEY` tanpa mengisi sandi/API key baru**, catat `AuditLog` **tanpa satu pun karakter sandi/API key**.
   - `PUT /notifications/channels/telegram` & `DELETE /notifications/channels/telegram/secret` (**khusus `SYSTEM_ADMIN` & `CEO_MANAGEMENT`**): **tolak `telegramEnabled = true` saat `NEEDS_REKEY` tanpa Bot Token baru**; simpan Bot Token terenkripsi dulu ke DB, lalu panggil `getMe` (*best-effort*, timeout `5 detik`) untuk mengisi `telegramBotUsername` (bila jaringan ke Telegram lambat, konfigurasi tetap tersimpan dengan status `telegramLastTestStatus = 'FAILED'` agar bisa diuji ulang); pada `DELETE /telegram/secret`, panggil `deleteWebhook` (*best-effort*) terlebih dahulu sebelum menghapus token di DB agar Telegram berhenti mengirim request ke server; sediakan `POST /notifications/channels/telegram/webhook/register` (memakai **`BACKEND_PUBLIC_URL`**, menolak bila kosong/bukan `https://` di produksi) & `DELETE /webhook` + `POST /telegram/sync-manual` (`getUpdates` khusus bila webhook nonaktif).
   - `PUT /notifications/channels/trigger-matrix` (`SYSTEM_ADMIN`, `CEO_MANAGEMENT`, & **`HRGA`**): simpan centang 12 pemicu (menjaga `ACCOUNT_INVITATION` & `PASSWORD_RESET` Email tetap terkunci aktif selama saluran Email aktif).
   - `POST /notifications/channels/test` (`SYSTEM_ADMIN`, `CEO_MANAGEMENT`, & `HRGA`): **uji kirim sungguhan** ke alamat Email atau Telegram Chat ID tujuan (menggantikan simulasi palsu `142 ms`!), mencatat hasil ke riwayat pengiriman & memperbarui `lastTestStatus` / `lastTestLatencyMs`.
3. **`OutboundNotificationService`:**
   - Metode `sendAccountInvitation(...)` & `sendPasswordReset(...)` *(dipanggil tepat setelah commit DB dengan timeout 6–8 detik agar mengembalikan `{ email: { status, target, reason? }, telegram: { status, reason? } }` untuk layar hasil modal Admin; log `notifications` **tidak pernah menyimpan token mentah**)*.
   - Metode `dispatchOperationalEvent(...)` *(asinkron *non-blocking*, mengecek Matriks Pemicu, menolak user `INACTIVE`, menangani batch ter-throttle `~80 ms/pesan` untuk Telegram, menangkap `403` Telegram → set `users.telegramStatus = 'BLOCKED'`, menjalankan *Circuit Breaker* terpisah Email vs Telegram pada gagal ke-5 beruntun + kirim 1 notifikasi `In-App` ke `SYSTEM_ADMIN` & `CEO_MANAGEMENT` dengan `triggerType: 'NOTIFICATION_CHANNEL_CIRCUIT_OPEN'`)*.
4. **`TelegramLinkService` & `TelegramWebhookController`:**
   - User login (`Profil Saya`): `GET /notifications/telegram/status`, `POST /notifications/telegram/link-token` (terbitkan kode 15 menit hash `SHA-256` + `deepLinkUrl`), `POST /notifications/telegram/test-me` (uji kirim ke Telegram sendiri), `DELETE /notifications/telegram/unlink`.
   - Publik Webhook (`@Public()`, **`@BypassEnvelope()`**, **`@HttpCode(HttpStatus.OK)`** — lewati `CsrfGuard` & pembungkus envelope): `POST /api/v1/webhooks/telegram` — wajib memverifikasi header `X-Telegram-Bot-Api-Secret-Token` dengan `timingSafeEqual` (tolak `401`/`403` **hanya** jika header tidak cocok); memproses `/start <kode>`, menolak penautan bila `chat_id` sudah dipakai akun lain, menautkan akun, mengirim pesan balasan konfirmasi, dan **selalu mengembalikan `200 OK` (`{ ok: true }`)** termasuk untuk teks biasa non-`/start` agar Telegram tidak mengulang pengiriman selama 24 jam.
5. Pastikan `NotificationModule` hanya mengimpor **`[PrismaModule, AuthModule, PolicyModule, SystemJobLockModule]`** (nol ketergantungan melingkar) dan mengekspor `OutboundNotificationService`, `NotificationChannelConfigService`, & `TelegramLinkService`.

**Syarat Selesai (DoD) Siklus 6.3:**
- Seluruh unit test (`notification.service.spec.ts`, `notification-channel-config.service.spec.ts`, `outbound-notification.service.spec.ts`, `telegram-link.service.spec.ts`, `blocker.service.spec.ts`) lulus 100%, termasuk verifikasi `IN_APP_CENTER` tidak tercampur `EMAIL`/`TELEGRAM`, hapus tiket Blocker mempertahankan log audit `EMAIL`/`TELEGRAM`, `NEEDS_REKEY` menolak aktivasi tanpa secret baru, `DELETE /telegram/secret` memanggil `deleteWebhook` *best-effort*, *Circuit Breaker* terpisah, `403` → `BLOCKED`, webhook tolak secret palsu namun balas `200 OK` `{ ok: true }` untuk teks non-`/start`, dan nol token mentah di log.
- `npm run build:backend` lulus `0` error.

---

#### Siklus 6.4 — Integrasi `AdminUsersService` (`personalEmail`), ±10 Titik Pemicu Operasional, Penjadwal Pengingat Harian, & Retensi Log 90 Hari
**Tujuan:** Menyambungkan mesin pengiriman ke seluruh alur bisnis resmi dan mengaktifkan cron pengingat pagi & sore yang akurat.

**Berkas yang dibuat & diperbarui:**
- `backend/src/admin/dto/create-user.dto.ts`, `backend/src/admin/dto/user-status.dto.ts`
- `backend/src/admin/admin-users.service.ts`, `backend/src/admin/admin-users.controller.ts`, `backend/src/admin/admin.module.ts`, & `admin-users.service.spec.ts`
- `backend/src/notification/services/daily-reminder-scheduler.service.ts` + `.spec.ts`
- `backend/src/points/services/point-daily-scheduler.service.ts` + `.spec.ts` *(tambah pembersihan log `EMAIL`/`TELEGRAM` `> 90 hari` di cron `00:15 WIB`)*
- `backend/src/daily/services/blocker.service.ts`, `blocker-escalation.worker.ts`, `daily.service.ts`, `daily.module.ts`
- `backend/src/points/services/point-ledger-engine.service.ts`, `points.module.ts`
- `backend/src/correction/services/correction.service.ts`, `correction.module.ts`
- `backend/src/leave/services/leave.service.ts`, `leave.module.ts`
- `backend/src/ai/services/ai-weight-recommendation.service.ts`, `ai.module.ts`

**Rincian wajib:**
1. **`AdminUsersService` & `AdminUsersController`:**
   - `CreateUserDto`: tambah `personalEmail` (opsional, validasi email) dan `telegramChatId` (opsional, validasi angka/`@unique`).
   - `InvitationActionDto`: tambah `personalEmail` (opsional — untuk koreksi alamat saat `resend-invitation`) dan `alsoSendToPersonalEmail?: boolean` (opsional — khusus `reset-password`).
   - Tambah endpoint `PATCH /api/v1/admin/users/:userId/contact-channels` (`SYSTEM_ADMIN`, `HRGA`, `CEO_MANAGEMENT`) untuk memperbarui `personalEmail`, mengisi/mengubah `telegramChatId`, atau memutus tautan Telegram (`unlinkTelegram: true`) + catat `AuditLog`.
   - `listUsers`: sertakan `personalEmail`, `telegramStatus`, `telegramUsername`, dan `hasTelegramChatId`.
   - Pada `createUser` & `resendInvitation`: setelah transaksi DB selesai, panggil `outboundNotificationService.sendAccountInvitation(...)` ke **`personalEmail || email`** (+ Telegram bila `telegramChatId` ada) dan kembalikan objek `delivery` bersama `activationLink` & `token` agar modal Admin langsung menampilkan status pengiriman nyata.
   - Pada `issuePasswordResetToken`: setelah transaksi DB selesai, panggil `outboundNotificationService.sendPasswordReset(...)` ke **`email`** (+ Telegram bila `CONNECTED` + `personalEmail` bila `alsoSendToPersonalEmail === true`) dan kembalikan objek `delivery`.
2. **±10 Titik Pemicu Operasional (injeksi `@Optional() outboundNotifier?: OutboundNotificationService`, non-blocking di luar transaksi DB):**
   - `BlockerService`: `BLOCKER_CRITICAL_HIGH` (saat tiket baru `HIGH`/`CRITICAL`/`EMERGENCY_24_7`) & `BLOCKER_RESOLVED_REOPENED`.
   - `BlockerEscalationWorkerService`: `BLOCKER_ESCALATED`.
   - `DailyService`: `ZERO_COMMITMENT_SUBMITTED` (pengajuan & keputusan `0 Komitmen`).
   - `PointLedgerEngineService`: `POINT_REVIEW_REQUIRED` (ringkasan sore gabungan `K-01`, hanya saat ada item `PENDING`).
   - `CorrectionService`: `CORRECTION_MATERIAL_SUBMITTED`.
   - `LeaveService`: `LEAVE_WORKFLOW`.
   - `AiWeightRecommendationService`: `AI_SERVICE_CIRCUIT_OPEN`.
3. **`DailyReminderSchedulerService` (Cron 5 Menitan `*/5 6-21 * * *` `Asia/Jakarta`):**
   - Memakai `SystemJobLockService.withJobLease('daily_reminder_5m', 240)`.
   - Menerapkan seluruh aturan 4 kondisi hari kerja, cuti, dispensasi, `CEO/Admin`, `0 Komitmen` disetujui tanpa tugas tambahan, serta idempotensi menyertakan saluran **`reminder:<triggerType>:<workDate>:<userId>:<channel>`** (`IN_APP_CENTER`, `EMAIL`, `TELEGRAM` terpisah unik tanpa bentrok `P2002`).
   - Mencatat notifikasi `IN_APP_CENTER` dan langsung memicu `OutboundNotificationService` (Email/Telegram sesuai Matriks) dengan jeda throttle Telegram.
4. **Cron Pemeliharaan `00:15 WIB` (`point-daily-scheduler.service.ts`):**
   - Tambahkan penghapusan otomatis baris `notifications` ber-channel `EMAIL` / `TELEGRAM` yang `createdAt < now - 90 hari` dan token `telegram_link_tokens` kedaluwarsa `> 7 hari`.

**Syarat Selesai (DoD) Siklus 6.4:**
- Seluruh unit test backend (termasuk `createUser` kirim ke `personalEmail` vs fallback ke `email`, `resendInvitation` koreksi `personalEmail`, `resetPassword` default `email` + opsi `personalEmail`, `DailyReminderSchedulerService` pada `REGULAR_WORKDAY`, `WEEKEND`, `HOLIDAY_OPTIONAL_WORK`, `HOLIDAY_EXPECTED_WORK`, cuti, dispensasi, `0 Komitmen`, anti-dobel, dan retensi 90 hari) lulus 100%.
- `npm run build:backend` lulus `0` error tanpa ketergantungan melingkar NestJS.

---

#### Siklus 6.5 — Frontend Admin: Perombakan `/admin/notifications` & Pembersihan `NotificationCenterView.vue`
**Tujuan:** Mengganti seluruh kerangka simulasi lama menjadi halaman pengaturan Email & Telegram yang nyata, rapi, aman 2 tingkat hak akses, serta membersihkan jejak dummy `Browser Push`.

**Berkas yang diperbarui:**
- `frontend/src/views/admin/NotificationChannelSetupView.vue` + `NotificationChannelSetupView.spec.ts`
- `frontend/src/views/notifications/NotificationCenterView.vue` + `NotificationCenterView.spec.ts`

**Rincian tampilan wajib:**
1. **`NotificationChannelSetupView.vue` (`/admin/notifications`):**
   - **Tata letak 3 tab rapi & bahasa ramah pengguna:** pisahkan halaman menjadi 3 tab jelas (*Pengaturan & Uji Saluran*, *Matriks Pemicu*, *Riwayat Pengiriman*) agar tidak memanjang berlebihan dan akun `HRGA` langsung melihat tampilan rapi tanpa ruang kosong. Gunakan label ramah pengguna (mis. **`Pilihan Penyedia Email`**, bukan *"Preset Cepat"*; penjelasan 1 kalimat sederhana pada tombol pendaftaran *Webhook*; serta tombol mata lihat/sembunyikan sandi/token hanya tampil saat mengetik nilai baru, selaras dengan `/admin/ai-settings` Fase 4).
   - **3 Kartu Status Saluran Nyata:** `Notifikasi Dalam Aplikasi (Aktif)`, `Email (SMTP / HTTP API)`, dan `Telegram Bot` (tidak ada lagi kartu `Browser Push` dan tidak ada lagi teks `"Mode Simulasi Aktif"`).
   - **Spanduk Peringatan Cerdas:** tampilkan peringatan jelas bila `NOTIFICATION_ENCRYPTION_KEY` / `AI_CONFIG_ENCRYPTION_KEY` belum diatur, status `NEEDS_REKEY`, atau *Circuit Breaker* Email/Telegram sedang jeda gangguan.
   - **Panel Konfigurasi Email (`Admin Sistem` & `Direktur`; tersembunyi/hanya-status untuk `HRGA`):** pilihan preset (`Gmail / Google Workspace`, `Microsoft 365`, `Zoho Mail`, `Brevo SMTP`, `Brevo HTTP API`, `Resend HTTP API`, `SMTP Kustom`), field dinamis sesuai metode (`SMTP` vs `HTTP API`), sandi/API key tersamar + tombol **`Hapus Kredensial Email`**, pengirim, sakelar aktif/nonaktif, dan tombol **`Simpan Konfigurasi Email`**.
   - **Panel Konfigurasi Telegram Bot (`Admin Sistem` & `Direktur`; tersembunyi/hanya-status untuk `HRGA`):** Bot Token tersamar + tombol **`Hapus Token Bot`**, tampil `@username_bot` otomatis setelah valid, tampil pratinjau alamat *Webhook* backend dari **`BACKEND_PUBLIC_URL`**, tombol **`Daftarkan Webhook`** / **`Hapus Webhook`** (+ tombol cadangan **`Sinkronkan Pesan Bot (Manual)`** untuk localhost), sakelar aktif/nonaktif, dan tombol **`Simpan Konfigurasi Telegram`**.
   - **Panel Uji Kirim Nyata (`Admin Sistem`, `Direktur`, & `HRGA`):** pilih saluran (`Email` atau `Telegram`), isi alamat Email tujuan atau `Chat ID` tujuan, klik **`Kirim Pesan Uji Nyata`** → tampilkan hasil asli (`Terkirim` + `ms` atau pesan sebab gagal yang jujur).
   - **Panel Matriks 12 Pemicu Saluran (`Admin Sistem`, `Direktur`, & `HRGA`):** tabel rapi 12 pemicu dengan centang per kolom `Email` & `Telegram` + tombol **`Simpan Matriks Pemicu`**.
   - **Panel Riwayat Pengiriman Saluran Luar (30 Terakhir):** menampilkan waktu WIB, saluran, jenis pemicu, penerima tersamar, status (`Terkirim` / `Gagal`), waktu respon (`ms`), dan ringkasan sebab bila gagal (0 token rahasia).
2. **`NotificationCenterView.vue` (`/notifications`):**
   - Hapus seluruh blok tombol dummy `Aktifkan Browser Push` dan kode `https://fcm.googleapis.com/simulated-push-token`.
   - Tambahkan pemetaan label notifikasi baru pada `formatNotificationTypeLabel`: `NOTIFICATION_CHANNEL_CIRCUIT_OPEN` → **`Gangguan Saluran Notifikasi`**, `MORNING_REMINDER` → **`Pengingat Komitmen Pagi`**, `EOD_REMINDER` → **`Pengingat Evaluasi Sore`**, dan `ACTION_BUTTON_LABELS['/admin/notifications']` → **`Buka Pengaturan Saluran Notifikasi`**.

**Syarat Selesai (DoD) Siklus 6.5:**
- `NotificationChannelSetupView.spec.ts` dan `NotificationCenterView.spec.ts` lulus 100% (termasuk verifikasi `HRGA` tidak melihat form password/bot token tetapi tetap bisa mengubah Matriks Pemicu & melihat log, serta `0` jejak `Browser Push` dummy).
- `npm run build:frontend` lulus `0` error.

---

#### Siklus 6.6 — Frontend Pengguna & Pengundang: `ProfileView.vue` (`Hubungkan Telegram`) & `AdminUsersView.vue` (`Email Pribadi` + Status Pengiriman Nyata)
**Tujuan:** Menyajikan pengalaman 1 klik yang ramah bagi karyawan non-IT di `Profil Saya` serta alur pengundang yang mulus dan transparan di `Kelola Pengguna` / `Undangan Karyawan`.

**Berkas yang diperbarui:**
- `frontend/src/views/profile/ProfileView.vue` + `ProfileView.spec.ts`
- `frontend/src/views/admin/AdminUsersView.vue` + `AdminUsersView.spec.ts` *(atau `AdminUserInvitationView.spec.ts`)*

**Rincian interaksi wajib:**
1. **`ProfileView.vue` (`/profile`):**
   - Hapus state `pushPermission` / kartu dummy Browser Push, ganti dengan kartu **`Notifikasi Telegram`**.
   - Tampilkan status nyata (`Belum Terhubung` · `Terhubung sebagai @username` · `Terputus — Bot Diblokir`).
   - Tombol **`Hubungkan Telegram`** → memanggil `POST /notifications/telegram/link-token` → membuka tautan `https://t.me/<bot>?start=<kode>` di tab baru + menampilkan petunjuk singkat *"Tekan tombol Start di Telegram, lalu klik Muat Ulang Status."*
   - Saat sudah terhubung: tampilkan tombol **`Uji Pesan Telegram`** (kirim pesan uji ke diri sendiri) dan tombol **`Putuskan Tautan`** (dengan konfirmasi).
2. **`AdminUsersView.vue` (`/admin/users` & `/admin/invitations`):**
   - **Modal 1 (`Undang Pengguna Baru`):** tambah input opsional **`Email Pribadi (Tujuan Pengiriman Undangan)`** tepat di bawah `Alamat Email Perusahaan` (+ keterangan 1 baris) dan input opsional **`Telegram Chat ID`**; ubah label tombol menjadi **`Terbitkan & Kirim Undangan (72 Jam)`**.
   - **Layar Hasil Modal 1:** tampilkan **Kotak Status Pengiriman Nyata** (hijau jika berhasil ke `Email Pribadi` / `Email Perusahaan`, kuning jika gagal/belum aktif) + kotak token + **3 tombol cadangan**: **`Salin Tautan Aktivasi`**, **`Salin Token Aktivasi`**, dan **`Salin Pesan Undangan Lengkap`**.
   - **Modal 2 (`Kirim Ulang Undangan`):** tambah input **`Email Pribadi Tujuan Pengiriman (Opsional)`** (otomatis terisi & dapat dikoreksi bila salah ketik).
   - **Modal 2 (`Reset Kata Sandi`) & Tombol Cepat `Buat Tautan Baru` (`handleQuickRegenResetPassword`):** bila `personalEmail` tercatat, tampilkan kotak centang opsional **`Kirim juga ke Email Pribadi (...)`** pada Modal 2; pastikan baik Modal 2 maupun tombol cepat **`Buat Tautan Baru`** menampilkan **Kotak Status Pengiriman Nyata** pada layar hasil Modal 1; dan tampilkan peringatan *"Anda belum menyalin tautan ini"* (`showUnCopiedCloseWarning`) **hanya bila pengiriman otomatis gagal atau saluran belum aktif** (bila sudah terkirim otomatis ke Email/Telegram, pengundang bisa langsung klik **`Selesai`** tanpa tertahan).
   - **Tabel & Aksi Kontak:** tampilkan keterangan kecil `Email Pribadi` pada akun `INVITED`, lencana kecil status Telegram (`Telegram Terhubung` / `Bot Diblokir`), serta tombol/modal kecil **`Atur Kontak & Telegram`** untuk mengubah `Email Pribadi`, mengisi manual `Telegram Chat ID`, atau memutus tautan Telegram.

**Syarat Selesai (DoD) Siklus 6.6:**
- Seluruh unit test `ProfileView.spec.ts` dan `AdminUsersView.spec.ts` lulus 100%.
- `npm run build:frontend` lulus `0` error.

---

#### Siklus 6.7 — Gerbang Kualitas Penuh, Audit Keamanan & Bahasa, & Panduan Uji Nyata Fase 6 (10 Skenario)
**Tujuan:** Memastikan seluruh sistem (Fase 1–6) lulus 100% tanpa cacat, tanpa regresi, dan siap diuji langsung di Vercel + Render dengan Email & Telegram sungguhan.

**Langkah verifikasi wajib sebelum commit & push:**
1. **Gerbang Kualitas Otomatis Penuh:**
   - `npm run test:backend` → **100% lulus (`0` gagal)**
   - `npm run build:backend` → **`0` error**
   - `npm run test:frontend` → **100% lulus (`0` gagal)**
   - `npm run build:frontend` → **`0` error**
2. **Audit `git diff` & Checklist Keamanan/Bahasa:**
   - `0` berkas terlindungi tersentuh,
   - `0` mode simulasi pengiriman palsu / `simulated-push-token` di kode produksi (`L-01`),
   - `0` kebocoran Password SMTP, API Key Email, Bot Token Telegram, maupun Token Aktivasi/Reset di `notifications.message`, `AuditLog`, atau log server,
   - `0` kode enum mentah, kata kiasan, atau kata `"Transaksi"` di teks layar baru,
   - `0` ketergantungan melingkar NestJS.
3. **Persetujuan Commit, Push, & Pengaturan Server:**
   - Setelah disetujui Harry, commit dan push ke `origin/main`.
   - Pastikan **`APP_PUBLIC_URL`** (domain Frontend Vercel, atau URL pertama `FRONTEND_URL`), **`BACKEND_PUBLIC_URL`** (domain Backend Render untuk *Webhook* Telegram), dan `AI_CONFIG_ENCRYPTION_KEY` / `NOTIFICATION_ENCRYPTION_KEY` sudah terpasang di **Render**, lalu deploy ulang Render + Vercel.
4. **Sepuluh Skenario Wajib pada Panduan Uji Langsung Fase 6 (Vercel + Render):**
   1. **Konfigurasi & Uji Kirim Nyata Email (`/admin/notifications`):** login `Admin Sistem` → isi akun Email uji asli (Brevo HTTP API / Gmail App Password SMTP) → cek sandi/kunci tampil tersamar (`****...`) → klik **`Kirim Pesan Uji Nyata`** → pastikan email sungguhan masuk ke kotak masuk!
   2. **Konfigurasi Bot Telegram & Daftar *Webhook* (`/admin/notifications`):** isi Bot Token uji dari `@BotFather` → cek `@username_bot` terdeteksi otomatis → klik **`Daftarkan Webhook`** → uji kirim ke `Chat ID` Admin → pastikan pesan Telegram sungguhan masuk ke HP!
   3. **Pemisahan Hak Akses `HRGA`:** login `HRGA` → buka `/admin/notifications` → form Password SMTP & Bot Token tidak tampil/terkunci, namun `HRGA` tetap bisa melihat status saluran, melihat riwayat pengiriman, dan menyimpan perubahan **Matriks 12 Pemicu**.
   4. **Hubungkan Telegram 1 Klik dari `Profil Saya`:** login karyawan (`Aditya Nugroho`) → buka `/profile` → klik **`Hubungkan Telegram`** → klik **`Start`** di Telegram → terima balasan konfirmasi otomatis di Telegram → muat ulang `/profile` (status **`Terhubung`**) → uji **`Uji Pesan Telegram`**!
   5. **Undang Karyawan Baru ke `Email Pribadi` *(Permintaan Atasan)*:** login `HRGA` → `/admin/invitations` → klik **`Undang Pengguna Baru`** → isi `Email Perusahaan` + **`Email Pribadi`** uji Anda → klik **`Terbitkan & Kirim Undangan (72 Jam)`** → pastikan modal menampilkan kotak hijau status terkirim, cek **Email Pribadi** menerima email resmi berisi **Email Perusahaan untuk login + tombol Aktivasi + kode Token + 72 jam**, lalu klik tombol aktivasi sampai akun berhasil masuk memakai Email Perusahaan!
   6. **Koreksi `Email Pribadi` di `Kirim Ulang Undangan`:** buat 1 akun undangan lagi → klik **`Kirim Ulang`** → ubah alamat `Email Pribadi` → kirim ulang → pastikan token lama hangus (`REVOKED`) dan email baru terkirim ke alamat `Email Pribadi` yang baru.
   7. **Reset Kata Sandi (`L-02`):** klik **`Reset Kata Sandi`** pada akun `ACTIVE` (uji opsi kirim ke Email Perusahaan + Telegram, dan uji centang kirim juga ke `Email Pribadi`) → cek tautan masuk ke Telegram/Email dan berhasil mengganti kata sandi; cek tabel `notifications` / log riwayat Admin **tidak pernah memuat kode token mentah**.
   8. **Peringatan Operasional & Nol Duplikasi Lonceng:** laporkan 1 tiket `Blocker Critical` dan kirim `EOD Outcome` → pastikan notifikasi masuk ke Telegram & Email sesuai Matriks, **dan di lonceng `In-App` hanya muncul 1 kali** (tidak terduplikasi 2–3x).
   9. **Pengingat Harian & Uji *Circuit Breaker* / `403`:** uji penjadwal pengingat (memastikan hari libur/cuti/yang sudah lapor dilewati, tidak dobel) + uji skenario gangguan (matikan saluran / ganti token sementara → pastikan tombol `Kirim EOD` & `Lapor Blocker` tetap sukses cepat tanpa error `500`, serta gagal ke-5 memicu peringatan `Gangguan Saluran Notifikasi` di `In-App` Admin & Direktur).
   10. **Pembersihan Pasca-QA & Penutupan Fase 6:** hapus kredensial Email & Bot Telegram uji dari `/admin/notifications` (bila kantor akan mengisi akun resminya saat *Go-Live*), lalu perbarui status **Fase 6** menjadi `SELESAI & TERUJI` di `Rencana-Master-7-Fase-dan-Aturan-Wajib-Menuju-Launch.md` setelah disetujui Harry.
