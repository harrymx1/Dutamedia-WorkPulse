# WorkPulse — CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)

Aplikasi akuntabilitas kerja harian, pengelolaan kendala (*Blocker*), sistem poin berbasis bobot bukti *Before–After*, rekomendasi bobot AI opsional (3 mode), serta notifikasi terpadu Email & Telegram Bot milik **CV CIPTA DUTA TEKNOLOGI (`DUTAMEDIA`)**.

- **Domain Produksi Resmi:** `https://workpulse.dutamedia.com`
- **Tumpukan Teknologi:** Backend NestJS 11 + Prisma ORM 7 + PostgreSQL 16 (`backend/`), Frontend Vue 3 + TypeScript + Vite + Nginx (`frontend/`), Docker Compose Produksi 24 Jam (`docker-compose.prod.yml`).

---

## 1. Peta Folder Utama

| Folder / Berkas | Fungsi |
|---|---|
| `backend/` | Layanan API NestJS, 41 model tabel PostgreSQL (`prisma/schema.prisma`), 28 migrasi, penjadwal Cron (`00:15 WIB` & eskalasi 5-menitan), serta skrip *seed* produksi resmi (`prisma/seed-production-company.ts`). |
| `frontend/` | Antarmuka web Vue 3 SPA dan konfigurasi reverse proxy produksi (`frontend/nginx.conf` meneruskan `/api/` dan `/health/` ke `backend:3000`). |
| `docker-compose.prod.yml` | Paket deploy mandiri server kantor (`postgres` + `backend` + `frontend` Nginx + volume berkas bukti `evidence_storage_prod`). |
| `.env.production.example` | Templat lengkap variabel lingkungan produksi untuk `https://workpulse.dutamedia.com`. |
| `Dokumen-Final-Launch-WorkPulse/` | Paket dokumentasi final siap edar: 4 Diagram Teknis (41 tabel ERD + DFD + Arsitektur), 2 Infografis (PNG/PDF), 2 Buku Panduan Manual (MD/PDF dengan 12 tangkapan layar aplikasi nyata), Panduan Simulasi 12 Skenario, dan Daftar Periksa *Cutover* & *Go-Live*. |
| `Dokumen-Rencana-Final-Launch/Panduan-Operasi-Server-Produksi-dan-Backup-WorkPulse.md` | Panduan rinci pemasangan server Linux, *backup* database harian, dan pemulihan gangguan. |
| `scripts/render-docs-pdf.mjs` | Skrip cetak ulang otomatis seluruh Diagram Teknis, Infografis, dan Buku Panduan PDF. |

---

## 2. Panduan Cepat Deploy Produksi 24 Jam (Docker Compose Kantor)

### A. Siapkan `.env.production`
```bash
cp .env.production.example .env.production
chmod 600 .env.production
```
Bangkitkan kunci rahasia acak (`openssl rand -hex 32`) dan pastikan variabel wajib berikut terisi sesuai validasi *startup* (`backend/src/common/config/production-env.validator.ts`):
- `NODE_ENV=production`
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DATABASE_URL`
- `JWT_SECRET` *(minimal 32 karakter acak, tidak boleh memakai teks contoh)*
- `AI_CONFIG_ENCRYPTION_KEY` *(64 karakter hex acak permanen — dipakai juga untuk mengenkripsi kredensial Email & Telegram bila `NOTIFICATION_ENCRYPTION_KEY` dikosongkan; simpan salinannya di tempat aman)*
- `FRONTEND_URL="https://workpulse.dutamedia.com"`
- `APP_PUBLIC_URL="https://workpulse.dutamedia.com"` *(satu alamat `https://` tanpa koma)*
- `BACKEND_PUBLIC_URL="https://workpulse.dutamedia.com"` *(satu alamat `https://` tanpa koma)*
- `COMPANY_DISPLAY_NAME="CV Cipta Duta Teknologi (Dutamedia)"`
- `STORAGE_DRIVER="LOCAL_DISK"` *(atau `SUPABASE` / `S3` sesuai kebutuhan infrastruktur)*
- `ALLOW_VERCEL_PREVIEW_CORS=false`

### B. Build, Migrasi Database, & Jalankan Layanan
```bash
# 1. Build seluruh image produksi
docker compose -f docker-compose.prod.yml --env-file .env.production build

# 2. Nyalakan PostgreSQL lalu jalankan seluruh migrasi Prisma
docker compose -f docker-compose.prod.yml --env-file .env.production up -d postgres
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm backend npx prisma migrate deploy

# 3. Jalankan penuh (postgres + backend + frontend) 24 jam
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
```
Arahkan reverse proxy HTTPS kantor (Nginx host + SSL / Caddy / Cloudflare Tunnel) dari `https://workpulse.dutamedia.com` ke `http://127.0.0.1:${APP_HTTP_PORT:-8080}` dengan meneruskan header `Host`, `X-Forwarded-For`, dan `X-Forwarded-Proto: https`.

### C. Impor Data Asli Perusahaan (30 Akun CV CIPTA DUTA TEKNOLOGI) di Dalam Container Docker
Di dalam image produksi Docker, `devDependencies` (termasuk `ts-node`) telah dipangkas sehingga skrip *seed* dijalankan memakai hasil kompilasi **`node dist/prisma/seed-production-company.js`**:

```bash
# 1. Cek validasi data tanpa mengubah database (--dry-run)
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm backend \
  node dist/prisma/seed-production-company.js --dry-run

# 2. Impor 30 akun asli (3 inti ACTIVE + 27 INVITED), 11 PIC kategori, 17 hari libur 2027, & 109 contoh bobot
#    Pasang -v /tmp:/host-tmp agar berkas sandi sementara 3 akun inti tersimpan di /tmp host (di luar repositori)
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm -v /tmp:/host-tmp backend \
  node dist/prisma/seed-production-company.js --confirm-wipe-dummy --export-credentials-out /host-tmp/wp-core-creds.json

# 3. (Opsional pasca-uji coba pra-launch) Bersihkan transaksi uji sambil mempertahankan 30 akun & pengaturan
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm backend \
  node dist/prisma/seed-production-company.js --confirm-wipe-transactions-only

# 4. (Hari-H Go-Live, setelah Email aktif di /admin/notifications) Kirim undangan aktivasi ke 27 akun INVITED
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm -v /tmp:/host-tmp backend \
  node dist/prisma/seed-production-company.js --send-go-live-invitations --export-credentials-out /host-tmp/wp-invite-backup.json
```
> **Keamanan:** Segera serahkan 3 sandi awal dari `/tmp/wp-core-creds.json` secara pribadi kepada Admin, Direktur, dan HR & GA, hapus berkas sementara tersebut, dan pasang **`PRODUCTION_LOCKED="true"`** di `.env.production` setelah *Go-Live* agar perintah hapus data terkunci permanen.

---

## 3. Endpoint Pemantauan & Integrasi Resmi

| Keperluan | Endpoint / Alamat | Respons Sehat |
|---|---|---|
| **Kesiapan Layanan (DB + Storage)** | `GET https://workpulse.dutamedia.com/api/health/ready` | `HTTP 200` dengan `"status": "ok"`, `"database": "up"`, `"storage": "up"` |
| **Status Hidup Proses** | `GET https://workpulse.dutamedia.com/api/health/live` | `HTTP 200` |
| **Webhook Telegram Bot** | `POST https://workpulse.dutamedia.com/api/v1/webhooks/telegram` | Didaftarkan otomatis dari menu `/admin/notifications` |

---

## 4. Pengembangan Lokal & Gerbang Kualitas Otomatis

```bash
npm ci
npm --prefix backend run prisma:generate
npm run lint
npm run typecheck
npm run test
npm run build
```

Untuk mencetak ulang seluruh PDF dokumentasi resmi setelah ada perubahan berkas Markdown:
```bash
node scripts/render-docs-pdf.mjs --all
```
