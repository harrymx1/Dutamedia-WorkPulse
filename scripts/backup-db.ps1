# =============================================================================
# WorkPulse — Skrip Backup PostgreSQL Otomatis (Windows PowerShell 5.1+)
# Menjalankan pg_dump format custom (.dump), memverifikasi ukuran > 0 byte,
# dan menghapus arsip lama di atas BACKUP_RETENTION_DAYS (bawaan 14 hari).
# Mendukung pg_dump lokal maupun cadangan otomatis via container workpulse-postgres-prod.
# =============================================================================
param(
  [string]$EnvFile = "",
  [string]$BackupDir = "",
  [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
if (-not $EnvFile) { $EnvFile = Join-Path $ProjectRoot ".env.production" }

if (Test-Path $EnvFile) {
  Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^\s*([^#=]+)=(.*)$') {
      $key = $matches[1].Trim()
      $val = $matches[2].Trim().Trim('"').Trim("'")
      if (-not [Environment]::GetEnvironmentVariable($key)) {
        [Environment]::SetEnvironmentVariable($key, $val)
      }
    }
  }
}

$targetDbUrl = if ($env:DIRECT_URL) { $env:DIRECT_URL } else { $env:DATABASE_URL }
if (-not $targetDbUrl) {
  throw "DIRECT_URL atau DATABASE_URL belum diatur."
}

if (-not $BackupDir) {
  $BackupDir = if ($env:BACKUP_DIR) { $env:BACKUP_DIR } else { Join-Path $ProjectRoot "backups\postgres" }
}
if ($env:BACKUP_RETENTION_DAYS) {
  $RetentionDays = [int]$env:BACKUP_RETENTION_DAYS
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $BackupDir "workpulse-$timestamp.dump"

Write-Host "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Memulai backup PostgreSQL ke $outFile..."

$pgDumpCmd = Get-Command pg_dump -ErrorAction SilentlyContinue
if ($pgDumpCmd) {
  & pg_dump $targetDbUrl --format=custom --no-owner --no-privileges --file=$outFile
  if ($LASTEXITCODE -ne 0) {
    if (Test-Path $outFile) { Remove-Item $outFile -Force }
    throw "pg_dump gagal dengan exit code $LASTEXITCODE."
  }
} else {
  $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
  $runningContainers = @()
  if ($dockerCmd) {
    $runningContainers = (& docker ps --format "{{.Names}}" 2>$null)
  }

  if ($dockerCmd -and ($runningContainers -contains "workpulse-postgres-prod")) {
    if (-not $env:POSTGRES_USER -or -not $env:POSTGRES_DB) {
      throw "POSTGRES_USER dan POSTGRES_DB wajib diisi di .env.production untuk backup via container Docker."
    }
    $containerTmpFile = "/tmp/workpulse-backup-$timestamp.dump"
    try {
      & docker exec workpulse-postgres-prod pg_dump -U $env:POSTGRES_USER -d $env:POSTGRES_DB --format=custom --no-owner --no-privileges --file=$containerTmpFile
      if ($LASTEXITCODE -ne 0) {
        throw "docker exec pg_dump gagal dengan exit code $LASTEXITCODE."
      }
      & docker cp "workpulse-postgres-prod:$containerTmpFile" $outFile
      if ($LASTEXITCODE -ne 0) {
        if (Test-Path $outFile) { Remove-Item $outFile -Force }
        throw "docker cp gagal menyalin hasil backup dengan exit code $LASTEXITCODE."
      }
    } finally {
      & docker exec workpulse-postgres-prod rm -f $containerTmpFile 2>$null | Out-Null
    }
  } else {
    throw "Perintah pg_dump maupun kontainer Docker workpulse-postgres-prod tidak ditemukan."
  }
}

$fileInfo = Get-Item $outFile
if (-not $fileInfo -or $fileInfo.Length -le 0) {
  if (Test-Path $outFile) { Remove-Item $outFile -Force }
  throw "Berkas backup kosong: $outFile"
}

Write-Host "[OK] Backup berhasil ($($fileInfo.Length) byte): $outFile"

$cutoff = (Get-Date).AddDays(-$RetentionDays)
$expired = Get-ChildItem -Path $BackupDir -Filter "workpulse-*.dump" | Where-Object { $_.LastWriteTime -lt $cutoff }
$deletedCount = 0
foreach ($f in $expired) {
  Remove-Item $f.FullName -Force
  $deletedCount++
}
Write-Host "[OK] Pembersihan arsip > $RetentionDays hari selesai ($deletedCount berkas dihapus)."
