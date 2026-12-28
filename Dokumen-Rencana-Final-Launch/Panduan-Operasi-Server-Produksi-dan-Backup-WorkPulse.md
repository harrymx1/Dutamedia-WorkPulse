# Panduan Operasi Server Produksi 24 Jam, Penyimpanan Berkas, & Cadangan Database — WorkPulse

**Tanggal Penyusunan:** 29 Desember 2026  
**Cakupan:** Panduan operasional hasil **Fase 5 (`L-03` & `L-04`)** — difokuskan pada pemasangan mandiri di **Server / VPS Kantor 24 Jam (Docker Compose + Nginx + PostgreSQL 16 + Disk Lokal Persisten)** tanpa bergantung pada Render, Vercel, maupun Supabase, sekaligus tetap mendukung mode `SUPABASE` dan `S3` bila dibutuhkan.

---

## 1. Pilihan Arsitektur Server Produksi Mandiri (Disarankan untuk Kantor)

Seluruh komponen WorkPulse berjalan dalam 1 paket Docker Compose (`docker-compose.prod.yml`):
1. **`postgres` (PostgreSQL 16 Alpine):** menyimpan seluruh data transaksi, akun, proyek, Blocker, dan poin pada volume persisten `pgdata_prod`.
2. **`backend` (NestJS 11 + Node 22 Alpine):** menjalankan API, validasi keamanan, penjadwal eskalasi Blocker tiap 5 menit, dan penjadwal harian Sistem Poin `00:15 WIB` (lengkap dengan pengunci atomik `system_job_locks` dan pemulihan otomatis *startup catch-up* jika server sempat mati melewati `00:15 WIB`).
3. **`frontend` (Nginx 1.27 Alpine):** melayani antarmuka web sekaligus meneruskan `/api/` dan `/health/` ke backend dalam 1 domain yang sama (agar cookie login `HttpOnly` + `SameSite=Strict` bekerja optimal).
4. **Volume Berkas Bukti (`evidence_storage_prod`):** menyimpan seluruh berkas bukti kerja (`JPG`, `PNG`, `WEBP`, `PDF`, `DOCX`, `XLSX`, `TXT`, `MD`, maks. 5 MB) secara privat di luar tabel PostgreSQL.

---

## 2. Langkah Pemasangan di Server / VPS Linux Kantor

### Langkah 1 — Siapkan Berkas `.env.production`
1. Salin templat resmi:
   ```bash
   cp .env.production.example .env.production
   chmod 600 .env.production
   ```
2. Bangkitkan kunci rahasia acak (jangan pernah memakai teks contoh):
   ```bash
   openssl rand -hex 32   # pakai untuk JWT_SECRET
   openssl rand -hex 32   # pakai untuk AI_CONFIG_ENCRYPTION_KEY (simpan salinan aman!)
   ```
3. Isi nilai wajib pada `.env.production`:
   - `FRONTEND_URL` = domain resmi HTTPS kantor (contoh: `https://workpulse.perusahaan.com`).
   - `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, serta `DATABASE_URL` yang sesuai.
   - `JWT_SECRET` = hasil `openssl rand -hex 32` (minimal 32 karakter; server akan menolak menyala bila kosong/lemah).
   - `STORAGE_DRIVER=LOCAL_DISK` (untuk penyimpanan persisten di server kantor).
   - `AI_CONFIG_ENCRYPTION_KEY` = hasil `openssl rand -hex 32` (wajib tetap, jangan diubah setelah Kunci API AI disimpan).

### Langkah 2 — Build, Migrasi Database, & Jalankan 24 Jam
```bash
# 1. Build seluruh image produksi
docker compose -f docker-compose.prod.yml --env-file .env.production build

# 2. Nyalakan PostgreSQL terlebih dahulu lalu terapkan seluruh migrasi Prisma
docker compose -f docker-compose.prod.yml --env-file .env.production up -d postgres
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm backend npx prisma migrate deploy

# 3. Jalankan seluruh layanan (postgres + backend + frontend) 24 jam
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
```

### Langkah 3 — Pasang HTTPS di Depan Port `APP_HTTP_PORT` (8080)
- Arahkan reverse proxy HTTPS kantor (Nginx host + Certbot Let's Encrypt, Caddy, atau Cloudflare Tunnel) dari `https://workpulse.perusahaan.com` ke `http://127.0.0.1:8080`.
- Pastikan proxy meneruskan header `Host`, `X-Forwarded-For`, dan `X-Forwarded-Proto: https` agar pembatasan rate-limit dan cookie `Secure` bekerja tepat.

### Langkah 4 — Verifikasi Kesehatan Layanan
```bash
curl -s http://127.0.0.1:8080/api/health/ready
```
Hasil sehat yang harus muncul (`HTTP 200`):
```json
{
  "status": "ok",
  "checks": {
    "database": "up",
    "storage": "up"
  }
}
```

---

## 3. Cara Mengganti Penyimpanan Berkas (`STORAGE_DRIVER`) Tanpa Ubah Kode

| Pilihan `STORAGE_DRIVER` | Variabel Wajib di `.env.production` | Kapan Dipakai |
|---|---|---|
| **`LOCAL_DISK`** *(Bawaan Server Kantor)* | `LOCAL_STORAGE_DIR=/app/uploads/workpulse-evidence` | Server/VPS kantor tunggal dengan volume Docker persisten; biaya tambahan Rp 0. |
| **`S3`** | `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_BUCKET`, `STORAGE_FORCE_PATH_STYLE` | Jika kantor memakai MinIO internal, Cloudflare R2, AWS S3, atau server terpisah lebih dari 1 node. |
| **`SUPABASE`** | `SUPABASE_URL` *(atau `SUPABASE_PROJECT_REF`)*, `SUPABASE_SERVICE_ROLE_KEY`, `STORAGE_BUCKET` | Untuk lingkungan uji/staging atau produksi yang memakai Supabase Storage. Pastikan menjalankan `node scripts/setup-storage.js` sekali agar bucket privat mengizinkan ke-8 tipe berkas resmi. |

*Catatan keamanan:* seluruh berkas bukti kerja diunggah dengan validasi **byte awal berkas asli (*magic bytes*)**, disimpan di bucket/folder privat, dan hanya dapat diunduh melalui `/api/daily/evidences/:id/file` yang dilindungi pemeriksaan sesi login dan struktur organisasi (`ScopeResolverService`). Draf berkas yang tidak ditautkan ke laporan lebih dari `24 jam` otomatis dihapus pada jadwal harian `00:15 WIB`.

---

## 4. Jadwal *Backup* Otomatis & Prosedur *Restore* Database

### A. Mengaktifkan *Backup* Harian Otomatis (Linux Cron, Pukul `02:00 WIB`)
1. Beri izin eksekusi pada skrip backup:
   ```bash
   chmod +x /opt/workpulse/scripts/backup-db.sh
   ```
2. Tambahkan jadwal di `crontab -e`:
   ```cron
   0 2 * * * /opt/workpulse/scripts/backup-db.sh >> /var/log/workpulse-backup.log 2>&1
   ```
3. Skrip otomatis menyimpan berkas `.dump` berformat terkompresi (`pg_dump --format=custom`), memastikan ukuran file `> 0 byte`, dan menghapus arsip yang lebih lama dari `14 hari` (`BACKUP_RETENTION_DAYS`).
4. **Penting untuk `STORAGE_DRIVER=LOCAL_DISK`:** selain database PostgreSQL, ikut cadangkan secara berkala volume berkas bukti `evidence_storage_prod` (misalnya `rsync` harian ke server cadangan atau drive luar kantor).

### B. Prosedur *Restore* Database dari Arsip `.dump`
```bash
# Hentikan backend sementara agar tidak ada penulisan saat pemulihan
docker compose -f docker-compose.prod.yml --env-file .env.production stop backend

# Pulihkan ke database PostgreSQL
docker exec -i workpulse-postgres-prod pg_restore \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  --clean --if-exists --no-owner --no-privileges < /var/backups/workpulse/workpulse-YYYYMMDD-HHMMSS.dump

# Nyalakan kembali backend & cek /api/health/ready
docker compose -f docker-compose.prod.yml --env-file .env.production start backend
```

*(Untuk server Windows, skrip yang setara tersedia pada `scripts/backup-db.ps1` dan dapat dijalankan lewat Windows Task Scheduler setiap pukul `02:00 WIB`.)*

---

## 5. Pengaturan Lingkungan Uji Live Saat Ini (Render + Supabase)

Jika ingin menguji penyimpanan berkas langsung ke bucket privat Supabase pada server uji Render saat ini:
1. Pastikan variabel wajib di Render sudah terisi: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET` (minimal 32 karakter), `FRONTEND_URL=https://dutamedia-workpulse.vercel.app`.
2. Tambahkan 3 variabel penyimpanan berikut pada Environment Render:
   - `STORAGE_DRIVER` = `SUPABASE`
   - `SUPABASE_URL` = `https://<PROJECT_REF>.supabase.co` *(ambil dari Supabase → Settings → API → Project URL)*
   - `SUPABASE_SERVICE_ROLE_KEY` = *service_role key* *(ambil dari Supabase → Settings → API → `service_role` secret)*
3. Setelah Render selesai restart, buka `https://dutamedia-workpulse.vercel.app/api/health/ready` dan pastikan mengembalikan `"database": "up"` dan `"storage": "up"`.
