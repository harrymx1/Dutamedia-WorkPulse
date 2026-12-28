#!/usr/bin/env bash
# =============================================================================
# WorkPulse — Skrip Backup PostgreSQL Otomatis (Linux / VPS / Server Kantor)
# Menjalankan pg_dump format custom (.dump), memverifikasi ukuran berkas > 0,
# dan menghapus otomatis arsip yang lebih lama dari BACKUP_RETENTION_DAYS (bawaan 14 hari).
#
# Contoh jadwal cron (harian pukul 02:00 WIB):
#   0 2 * * * /opt/workpulse/scripts/backup-db.sh >> /var/log/workpulse-backup.log 2>&1
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${ENV_FILE:-${PROJECT_ROOT}/.env.production}"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

TARGET_DB_URL="${DIRECT_URL:-${DATABASE_URL:-}}"
if [[ -z "${TARGET_DB_URL}" ]]; then
  echo "[ERROR] DIRECT_URL atau DATABASE_URL belum diatur." >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-${PROJECT_ROOT}/backups/postgres}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(TZ='Asia/Jakarta' date +%Y%m%d-%H%M%S)"
OUT_FILE="${BACKUP_DIR}/workpulse-${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"
echo "[$(TZ='Asia/Jakarta' date '+%Y-%m-%d %H:%M:%S WIB')] Memulai backup PostgreSQL ke ${OUT_FILE}..."

if command -v pg_dump >/dev/null 2>&1; then
  pg_dump "${TARGET_DB_URL}" \
    --format=custom \
    --no-owner \
    --no-privileges \
    --file="${OUT_FILE}"
elif command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q '^workpulse-postgres-prod$'; then
  docker exec workpulse-postgres-prod pg_dump \
    -U "${POSTGRES_USER:?POSTGRES_USER wajib diisi}" \
    -d "${POSTGRES_DB:?POSTGRES_DB wajib diisi}" \
    --format=custom \
    --no-owner \
    --no-privileges > "${OUT_FILE}"
else
  echo "[ERROR] pg_dump maupun kontainer workpulse-postgres-prod tidak ditemukan." >&2
  exit 1
fi

if [[ ! -s "${OUT_FILE}" ]]; then
  echo "[ERROR] Berkas backup kosong atau gagal dibuat: ${OUT_FILE}" >&2
  rm -f "${OUT_FILE}"
  exit 1
fi

FILE_SIZE_BYTES="$(wc -c < "${OUT_FILE}")"
echo "[OK] Backup berhasil (${FILE_SIZE_BYTES} byte): ${OUT_FILE}"

# Rotasi otomatis berkas lebih lama dari RETENTION_DAYS hari
DELETED_COUNT="$(find "${BACKUP_DIR}" -type f -name 'workpulse-*.dump' -mtime +"${RETENTION_DAYS}" -print -delete | wc -l)"
echo "[OK] Pembersihan arsip > ${RETENTION_DAYS} hari selesai (${DELETED_COUNT} berkas dihapus)."
