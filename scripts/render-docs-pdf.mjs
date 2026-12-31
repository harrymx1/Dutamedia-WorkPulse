#!/usr/bin/env node
/**
 * WorkPulse — Skrip Cetak Profesional Diagram Teknis, Infografis, & Buku Panduan A4 PDF
 * CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA)
 *
 * Memanfaatkan HTML/SVG terdesain (100% lokal tanpa bergantung CDN internet)
 * dan Google Chrome / Microsoft Edge Headless untuk menghasilkan:
 * 1. 7 gambar Diagram Teknis resolusi tinggi (.png) + Dokumen-Diagram-Teknis-WorkPulse.pdf
 * 2. 2 Infografis Sosialisasi (.png & .pdf) siap bagikan di WhatsApp/Telegram & cetak
 * 3. 2 Buku Panduan Manual A4 (.pdf) dengan kop resmi, daftar isi, & aturan anti-potong tabel
 *
 * Penggunaan:
 *   node scripts/render-docs-pdf.mjs --all
 *   node scripts/render-docs-pdf.mjs --diagrams
 *   node scripts/render-docs-pdf.mjs --infographics
 *   node scripts/render-docs-pdf.mjs --manuals
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_ROOT = path.join(REPO_ROOT, 'Dokumen-Final-Launch-WorkPulse');
const DIAGRAM_DIR = path.join(OUT_ROOT, '01-Diagram-Teknis');
const DIAGRAM_IMG_DIR = path.join(DIAGRAM_DIR, 'gambar');
const INFOGRAFIK_DIR = path.join(OUT_ROOT, '02-Infografis-Sosialisasi');
const MANUAL_DIR = path.join(OUT_ROOT, '03-Buku-Panduan-Manual');

function findBrowserExecutable() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(
    'Google Chrome atau Microsoft Edge tidak ditemukan. Pasang salah satunya untuk mencetak PDF/PNG.',
  );
}

const BROWSER_BIN = findBrowserExecutable();

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function renderHtmlToPng(htmlContent, outPngPath, width, height) {
  ensureDir(path.dirname(outPngPath));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-render-png-'));
  const htmlPath = path.join(tmpDir, 'page.html');
  fs.writeFileSync(htmlPath, htmlContent, 'utf8');
  try {
    execFileSync(
      BROWSER_BIN,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--hide-scrollbars',
        '--force-device-scale-factor=2',
        `--window-size=${width},${height}`,
        `--screenshot=${outPngPath}`,
        pathToFileURL(htmlPath).href,
      ],
      { stdio: 'pipe', timeout: 60000 },
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function renderHtmlToPdf(htmlContent, outPdfPath) {
  ensureDir(path.dirname(outPdfPath));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-render-pdf-'));
  const htmlPath = path.join(tmpDir, 'doc.html');
  fs.writeFileSync(htmlPath, htmlContent, 'utf8');
  try {
    execFileSync(
      BROWSER_BIN,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--no-pdf-header-footer',
        `--print-to-pdf=${outPdfPath}`,
        pathToFileURL(htmlPath).href,
      ],
      { stdio: 'pipe', timeout: 90000 },
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const BASE_DIAGRAM_STYLE = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
    background: #F8FAFC;
    color: #0F172A;
    padding: 28px 34px;
  }
  .canvas {
    background: #FFFFFF;
    border: 1.5px solid #CBD5E1;
    border-radius: 16px;
    padding: 26px 30px;
    box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
  }
  .hdr {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2.5px solid #065F46;
    padding-bottom: 14px;
    margin-bottom: 22px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .wp-logo {
    width: 44px; height: 44px; border-radius: 11px;
    background: #065F46; color: #FFFFFF;
    font-weight: 800; font-size: 18px;
    display: flex; align-items: center; justify-content: center;
    letter-spacing: 0.5px;
  }
  .hdr h1 { font-size: 21px; color: #064E3B; font-weight: 800; }
  .hdr .sub { font-size: 12.5px; color: #475569; margin-top: 2px; }
  .badge-top {
    background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0;
    padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 700;
  }
  .ftr {
    margin-top: 18px;
    padding-top: 10px;
    border-top: 1px solid #E2E8F0;
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: #64748B;
  }
`;

function diagramShell({ title, subtitle, tag, bodyHtml, extraCss = '' }) {
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><style>${BASE_DIAGRAM_STYLE}${extraCss}</style></head><body>
  <div class="canvas">
    <div class="hdr">
      <div class="brand">
        <div class="wp-logo">WP</div>
        <div>
          <h1>${title}</h1>
          <div class="sub">${subtitle}</div>
        </div>
      </div>
      <div class="badge-top">${tag}</div>
    </div>
    ${bodyHtml}
    <div class="ftr">
      <span>WorkPulse — CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA)</span>
      <span>Dokumentasi Teknis Aktual (41 Tabel Database · 28 Migrasi)</span>
    </div>
  </div>
  </body></html>`;
}

// ============================================================================
// 1. GENERATOR 7 GAMBAR DIAGRAM TEKNIS (.PNG)
// ============================================================================

function generateTechnicalDiagrams() {
  ensureDir(DIAGRAM_IMG_DIR);

  // 1A. DFD Level 0 (Context Diagram)
  const dfd0Html = diagramShell({
    title: 'DFD Level 0 — Diagram Konteks Sistem WorkPulse',
    subtitle: 'Aliran data utama antara 5 peran internal perusahaan, sistem WorkPulse, dan 3 layanan eksternal',
    tag: 'DIAGRAM 1A · DFD LEVEL 0',
    extraCss: `
      .svg-wrap { width: 100%; display: flex; justify-content: center; }
      svg text { font-family: 'Segoe UI', Arial, sans-serif; }
    `,
    bodyHtml: `
    <div class="svg-wrap">
      <svg width="1360" height="700" viewBox="0 0 1360 700" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="arrG" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#065F46"/>
          </marker>
          <marker id="arrB" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#1D4ED8"/>
          </marker>
          <marker id="arrO" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#B45309"/>
          </marker>
        </defs>

        <!-- Pusat Sistem WorkPulse -->
        <rect x="495" y="195" width="370" height="310" rx="22" fill="#ECFDF5" stroke="#065F46" stroke-width="3"/>
        <rect x="495" y="195" width="370" height="54" rx="18" fill="#065F46"/>
        <text x="680" y="229" text-anchor="middle" fill="#FFFFFF" font-size="17" font-weight="800">0.0 SISTEM WORKPULSE</text>
        <text x="680" y="276" text-anchor="middle" fill="#064E3B" font-size="13" font-weight="700">CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA)</text>
        <text x="680" y="308" text-anchor="middle" fill="#334155" font-size="12">• Laporan Harian 4 Tab &amp; Bukti Before-After</text>
        <text x="680" y="334" text-anchor="middle" fill="#334155" font-size="12">• Tiket Blocker (16 Kategori, 9 Dampak, SLA)</text>
        <text x="680" y="360" text-anchor="middle" fill="#334155" font-size="12">• Mesin Poin Pasti (3 Mode Validasi)</text>
        <text x="680" y="386" text-anchor="middle" fill="#334155" font-size="12">• Pengawasan Tim, Cuti/Dispensasi &amp; Tutup Buku</text>
        <text x="680" y="412" text-anchor="middle" fill="#334155" font-size="12">• Penjadwal 24 Jam (Cron 5m &amp; 00:15 WIB)</text>
        <text x="680" y="448" text-anchor="middle" fill="#065F46" font-size="11.5" font-weight="700">39 Tabel PostgreSQL + Object Storage Privat</text>

        <!-- KIRI: 5 Peran Internal -->
        <rect x="10" y="20" width="230" height="96" rx="12" fill="#FFFFFF" stroke="#065F46" stroke-width="2"/>
        <text x="125" y="52" text-anchor="middle" fill="#064E3B" font-size="14.5" font-weight="800">Karyawan &amp; Magang</text>
        <text x="125" y="74" text-anchor="middle" fill="#475569" font-size="11">Tetap · Kontrak · Probation · Magang</text>
        <text x="125" y="96" text-anchor="middle" fill="#065F46" font-size="10.8" font-weight="600">Pelaksana Laporan Harian</text>

        <rect x="10" y="158" width="230" height="96" rx="12" fill="#FFFFFF" stroke="#065F46" stroke-width="2"/>
        <text x="125" y="190" text-anchor="middle" fill="#064E3B" font-size="14.5" font-weight="800">Atasan / Lead / PM / Head</text>
        <text x="125" y="212" text-anchor="middle" fill="#475569" font-size="11">Supervisor · PM · Head · Reviewer</text>
        <text x="125" y="234" text-anchor="middle" fill="#065F46" font-size="10.8" font-weight="600">Pemeriksa Poin, Blocker &amp; Pembinaan</text>

        <rect x="10" y="296" width="230" height="96" rx="12" fill="#FFFFFF" stroke="#065F46" stroke-width="2"/>
        <text x="125" y="328" text-anchor="middle" fill="#064E3B" font-size="14.5" font-weight="800">HRGA &amp; Corporate Legal</text>
        <text x="125" y="350" text-anchor="middle" fill="#475569" font-size="11">Satu Pintu Cuti, Dispensasi Shift &amp; Akun</text>
        <text x="125" y="372" text-anchor="middle" fill="#065F46" font-size="10.8" font-weight="600">Pengelola Kepatuhan &amp; Struktur</text>

        <rect x="10" y="434" width="230" height="96" rx="12" fill="#FFFFFF" stroke="#065F46" stroke-width="2"/>
        <text x="125" y="466" text-anchor="middle" fill="#064E3B" font-size="14.5" font-weight="800">Direktur (CEO)</text>
        <text x="125" y="488" text-anchor="middle" fill="#475569" font-size="11">Pucuk Pimpinan Lintas 7 Divisi</text>
        <text x="125" y="510" text-anchor="middle" fill="#065F46" font-size="10.8" font-weight="600">Keputusan -50, Kebijakan &amp; Tutup Buku</text>

        <rect x="10" y="572" width="230" height="96" rx="12" fill="#FFFFFF" stroke="#065F46" stroke-width="2"/>
        <text x="125" y="604" text-anchor="middle" fill="#064E3B" font-size="14.5" font-weight="800">Admin Sistem</text>
        <text x="125" y="626" text-anchor="middle" fill="#475569" font-size="11">Pengelola Teknis &amp; Keamanan</text>
        <text x="125" y="648" text-anchor="middle" fill="#065F46" font-size="10.8" font-weight="600">Konfigurasi AI, SMTP, Telegram &amp; Backup</text>

        <!-- Panah Kiri <-> Pusat (jalur lurus bertingkat dengan label latar putih agar 0 tumpang tindih) -->
        <path d="M 240 54 L 460 54 L 495 235" fill="none" stroke="#065F46" stroke-width="2" marker-end="url(#arrG)"/>
        <rect x="252" y="36" width="206" height="20" rx="4" fill="#FFFFFF"/>
        <text x="355" y="50" text-anchor="middle" fill="#064E3B" font-size="10.5" font-weight="700">Komitmen, EOD, Lembur, Bukti, Blocker</text>
        <path d="M 495 255 L 448 86 L 240 86" fill="none" stroke="#1D4ED8" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#arrB)"/>
        <rect x="262" y="74" width="180" height="19" rx="4" fill="#FFFFFF"/>
        <text x="352" y="87" text-anchor="middle" fill="#1D4ED8" font-size="10.2" font-weight="600">Rapor Poin, Riwayat Saya, Notifikasi</text>

        <path d="M 240 192 L 456 192 L 495 288" fill="none" stroke="#065F46" stroke-width="2" marker-end="url(#arrG)"/>
        <rect x="252" y="174" width="204" height="20" rx="4" fill="#FFFFFF"/>
        <text x="354" y="188" text-anchor="middle" fill="#064E3B" font-size="10.5" font-weight="700">Persetujuan Poin, Contoh Bobot, Coaching</text>
        <path d="M 495 308 L 446 224 L 240 224" fill="none" stroke="#1D4ED8" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#arrB)"/>
        <rect x="256" y="212" width="192" height="19" rx="4" fill="#FFFFFF"/>
        <text x="352" y="225" text-anchor="middle" fill="#1D4ED8" font-size="10.2" font-weight="600">Antrean Blocker, Pulse Tim, Rekap Poin</text>

        <line x1="240" y1="334" x2="495" y2="334" stroke="#065F46" stroke-width="2" marker-end="url(#arrG)"/>
        <rect x="258" y="316" width="212" height="20" rx="4" fill="#FFFFFF"/>
        <text x="364" y="330" text-anchor="middle" fill="#064E3B" font-size="10.5" font-weight="700">Akun, Struktur, Cuti, Dispensasi Shift</text>
        <line x1="495" y1="360" x2="240" y2="360" stroke="#1D4ED8" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#arrB)"/>
        <rect x="262" y="363" width="204" height="19" rx="4" fill="#FFFFFF"/>
        <text x="364" y="376" text-anchor="middle" fill="#1D4ED8" font-size="10.2" font-weight="600">Antrean Kepatuhan &amp; Ekspor Laporan</text>

        <path d="M 240 468 L 456 468 L 495 405" fill="none" stroke="#065F46" stroke-width="2" marker-end="url(#arrG)"/>
        <rect x="256" y="450" width="200" height="20" rx="4" fill="#FFFFFF"/>
        <text x="356" y="464" text-anchor="middle" fill="#064E3B" font-size="10.5" font-weight="700">Kebijakan, Keputusan -50, Tutup Buku</text>
        <path d="M 495 426 L 448 500 L 240 500" fill="none" stroke="#1D4ED8" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#arrB)"/>
        <rect x="266" y="488" width="180" height="19" rx="4" fill="#FFFFFF"/>
        <text x="356" y="501" text-anchor="middle" fill="#1D4ED8" font-size="10.2" font-weight="600">Laporan Eksekutif &amp; Statistik AI</text>

        <path d="M 240 606 L 460 606 L 495 456" fill="none" stroke="#065F46" stroke-width="2" marker-end="url(#arrG)"/>
        <rect x="256" y="588" width="200" height="20" rx="4" fill="#FFFFFF"/>
        <text x="356" y="602" text-anchor="middle" fill="#064E3B" font-size="10.5" font-weight="700">Kunci AI/SMTP/Telegram &amp; Kategori</text>
        <path d="M 495 478 L 448 638 L 240 638" fill="none" stroke="#1D4ED8" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#arrB)"/>
        <rect x="256" y="626" width="200" height="19" rx="4" fill="#FFFFFF"/>
        <text x="356" y="639" text-anchor="middle" fill="#1D4ED8" font-size="10.2" font-weight="600">Status Kesehatan &amp; Riwayat Pengiriman</text>

        <!-- KANAN: 3 Sistem Eksternal -->
        <rect x="1100" y="75" width="250" height="125" rx="14" fill="#FFFBEB" stroke="#B45309" stroke-width="2"/>
        <text x="1225" y="110" text-anchor="middle" fill="#92400E" font-size="14.5" font-weight="800">Layanan AI API (Opsional)</text>
        <text x="1225" y="133" text-anchor="middle" fill="#475569" font-size="11.2">Gemini / DeepSeek / OpenAI / Groq</text>
        <text x="1225" y="156" text-anchor="middle" fill="#78350F" font-size="10.8">Kunci terenkripsi AES-256-GCM</text>
        <text x="1225" y="178" text-anchor="middle" fill="#78350F" font-size="10.8">Tanpa data pribadi (PII disaring)</text>

        <rect x="1100" y="285" width="250" height="125" rx="14" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2"/>
        <text x="1225" y="320" text-anchor="middle" fill="#1E3A8A" font-size="14.5" font-weight="800">Layanan Email Kantor</text>
        <text x="1225" y="343" text-anchor="middle" fill="#475569" font-size="11.2">SMTP / Brevo API / Resend API</text>
        <text x="1225" y="366" text-anchor="middle" fill="#1E40AF" font-size="10.8">Undangan Aktivasi (Email Pribadi)</text>
        <text x="1225" y="388" text-anchor="middle" fill="#1E40AF" font-size="10.8">Reset Sandi &amp; Peringatan Kritis</text>

        <rect x="1100" y="495" width="250" height="125" rx="14" fill="#F0FDF4" stroke="#047857" stroke-width="2"/>
        <text x="1225" y="530" text-anchor="middle" fill="#065F46" font-size="14.5" font-weight="800">Telegram Bot API</text>
        <text x="1225" y="553" text-anchor="middle" fill="#475569" font-size="11.2">Bot Resmi Kantor (@BotFather)</text>
        <text x="1225" y="576" text-anchor="middle" fill="#065F46" font-size="10.8">Tautan 1 Klik via Webhook Rahasia</text>
        <text x="1225" y="598" text-anchor="middle" fill="#065F46" font-size="10.8">Pengingat Pagi/Sore &amp; Eskalasi</text>

        <!-- Panah Pusat <-> Kanan (bersih dengan latar putih) -->
        <path d="M 865 258 L 910 120 L 1100 120" fill="none" stroke="#B45309" stroke-width="2" marker-end="url(#arrO)"/>
        <rect x="916" y="102" width="174" height="20" rx="4" fill="#FFFFFF"/>
        <text x="1003" y="116" text-anchor="middle" fill="#92400E" font-size="10.5" font-weight="700">Uraian Tugas + Contoh Divisi</text>
        <path d="M 1100 156 L 920 156 L 865 282" fill="none" stroke="#B45309" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#arrO)"/>
        <rect x="920" y="144" width="170" height="19" rx="4" fill="#FFFFFF"/>
        <text x="1005" y="157" text-anchor="middle" fill="#92400E" font-size="10.2" font-weight="600">Saran Bobot + Skor Keyakinan</text>

        <line x1="865" y1="334" x2="1100" y2="334" stroke="#1D4ED8" stroke-width="2" marker-end="url(#arrB)"/>
        <rect x="886" y="316" width="194" height="20" rx="4" fill="#FFFFFF"/>
        <text x="983" y="330" text-anchor="middle" fill="#1E3A8A" font-size="10.5" font-weight="700">Kirim Email + Tautan Token 72j</text>
        <line x1="1100" y1="364" x2="865" y2="364" stroke="#1D4ED8" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#arrB)"/>
        <rect x="886" y="367" width="194" height="19" rx="4" fill="#FFFFFF"/>
        <text x="983" y="380" text-anchor="middle" fill="#1E3A8A" font-size="10.2" font-weight="600">Status Terkirim / Gagal + Latensi</text>

        <path d="M 865 426 L 910 538 L 1100 538" fill="none" stroke="#047857" stroke-width="2" marker-end="url(#arrG)"/>
        <rect x="916" y="520" width="174" height="20" rx="4" fill="#FFFFFF"/>
        <text x="1003" y="534" text-anchor="middle" fill="#065F46" font-size="10.5" font-weight="700">Pesan Notifikasi &amp; Pengingat</text>
        <path d="M 1100 574 L 920 574 L 865 454" fill="none" stroke="#047857" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#arrG)"/>
        <rect x="916" y="562" width="176" height="19" rx="4" fill="#FFFFFF"/>
        <text x="1004" y="575" text-anchor="middle" fill="#065F46" font-size="10.2" font-weight="600">Webhook /start (Tautkan Akun)</text>
      </svg>
    </div>`,
  });
  renderHtmlToPng(dfd0Html, path.join(DIAGRAM_IMG_DIR, 'DFD-Level-0.png'), 1460, 880);

  // 1B. DFD Level 1 (7 Proses Utama + Data Stores)
  const dfd1Html = diagramShell({
    title: 'DFD Level 1 — 7 Proses Utama & Penyimpanan Data WorkPulse',
    subtitle: 'Dekomposisi fungsional lengkap dari otentikasi, laporan 4 tab, blocker, mesin poin, modul AI, notifikasi luar, hingga tutup buku',
    tag: 'DIAGRAM 1B · DFD LEVEL 1',
    extraCss: `
      .grid-7 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 18px; }
      .proc { border: 2px solid #065F46; border-radius: 12px; background: #FFFFFF; overflow: hidden; }
      .proc-h { background: #065F46; color: #FFFFFF; padding: 8px 12px; font-size: 13px; font-weight: 800; }
      .proc-b { padding: 10px 12px; font-size: 11.5px; line-height: 1.48; color: #1E293B; }
      .proc-b .io { margin-top: 6px; padding-top: 6px; border-top: 1px dashed #CBD5E1; font-size: 10.8px; color: #065F46; font-weight: 600; }
      .proc-b .ds { margin-top: 4px; font-size: 10.5px; color: #1D4ED8; font-weight: 600; }
      .stores { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; background: #F1F5F9; padding: 14px; border-radius: 12px; border: 1.5px solid #CBD5E1; }
      .store { background: #FFFFFF; border-left: 4px solid #1D4ED8; padding: 8px 10px; border-radius: 6px; font-size: 11px; }
      .store strong { color: #1E3A8A; display: block; font-size: 11.5px; margin-bottom: 2px; }
      .flow-bar { margin: 14px 0; padding: 10px 14px; background: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 10px; font-size: 12px; color: #064E3B; font-weight: 600; text-align: center; }
    `,
    bodyHtml: `
      <div class="grid-7">
        <div class="proc">
          <div class="proc-h">1.0 Otentikasi &amp; Organisasi</div>
          <div class="proc-b">
            Kelola akun (Tetap/Kontrak/Probation/Magang), undangan 72j ke Email Pribadi, reset sandi, struktur 8 divisi, proyek, Reviewer Sementara, &amp; 8 Kebijakan.
            <div class="io">Masuk: HRGA, Admin, Direktur, Karyawan</div>
            <div class="ds">Simpan: D1 (User, Org, Policy, Holiday)</div>
          </div>
        </div>
        <div class="proc">
          <div class="proc-h">2.0 Laporan Harian 4 Tab &amp; Bukti</div>
          <div class="proc-b">
            Morning Commitment (1-3 tugas + bukti Before), Additional Work (batas 5 mandiri / 10 total), EOD Outcome (bukti After), Laporan Lembur terpisah, &amp; Koreksi.
            <div class="io">Masuk: Karyawan &amp; Magang → Atasan</div>
            <div class="ds">Simpan: D2 (DailyRecord, WorkEvidence) + Storage</div>
          </div>
        </div>
        <div class="proc">
          <div class="proc-h">3.0 Pengelolaan &amp; Eskalasi Blocker</div>
          <div class="proc-b">
            Lapor 16 kategori &amp; 1-3 dampak, rute otomatis ke PIC Kategori/PM/Atasan, Jeda SLA sah, Beri Bantuan (termasuk magang), &amp; eskalasi bertingkat otomatis.
            <div class="io">Masuk: Pelapor, PIC, Penolong, Atasan</div>
            <div class="ds">Simpan: D3 (BlockerTicket, Pause, Support)</div>
          </div>
        </div>
        <div class="proc">
          <div class="proc-h">4.0 Mesin Hitung &amp; Persetujuan Poin</div>
          <div class="proc-b">
            Hitung poin dasar (S/M/L/XL), Bonus Prioritas/Lembur/Tanggal Merah, Blocker, Disiplin +2, &amp; pengurangan pasti (-5/-10/-20/-25/-50). Pemeriksaan atasan &amp; klarifikasi 2 hari kerja.
            <div class="io">Masuk: P2.0, P3.0, P5.0, Atasan, Direktur</div>
            <div class="ds">Simpan: D4 (PointLedger, Dispute, Alert)</div>
          </div>
        </div>
        <div class="proc">
          <div class="proc-h">5.0 Modul Rekomendasi Bobot AI</div>
          <div class="proc-b">
            Opsional 3 Mode (Mode 1 Manual / Shadow Mode / Mode 2 AI). Saring data pribadi, cek cache 24 jam, panggil penyedia AI, jaga batas harian, &amp; auto-fallback ke Mode 1 saat gangguan.
            <div class="io">Eksternal: Layanan AI API (HTTPS)</div>
            <div class="ds">Simpan: D5 (AiConfig, AiEval, WeightExample)</div>
          </div>
        </div>
        <div class="proc">
          <div class="proc-h">6.0 Notifikasi Luar &amp; Pengingat</div>
          <div class="proc-b">
            Matriks 12 pemicu resmi ke In-App, Email (SMTP/Brevo/Resend), &amp; Telegram Bot (Webhook 1 klik). Pengingat pagi/sore otomatis mengecualikan cuti, dispensasi, akhir pekan, &amp; libur.
            <div class="io">Eksternal: Email SMTP/API &amp; Telegram API</div>
            <div class="ds">Simpan: D6 (Notification, ChannelConfig, Token)</div>
          </div>
        </div>
        <div class="proc">
          <div class="proc-h">7.0 Laporan, Kepatuhan &amp; Tutup Buku</div>
          <div class="proc-b">
            Pulse Dashboard, Laporan Eksekutif 4 tab + CSV, Pencatatan Cuti Resmi &amp; Dispensasi Shift HRGA, Catatan Coaching, Cron 00:15 WIB, &amp; Tutup Buku Bulanan Hari Kerja ke-3.
            <div class="io">Keluar: Head, HRGA, Direktur, Karyawan</div>
            <div class="ds">Simpan: D7 (Compliance, Leave, Exemption, Closing)</div>
          </div>
        </div>
        <div class="proc" style="border-color:#1D4ED8; background:#EFF6FF;">
          <div class="proc-h" style="background:#1D4ED8;">Penjadwal 24 Jam (Cron &amp; Lock)</div>
          <div class="proc-b">
            • Tiap 5 menit: Pengingat Pagi/Sore, Eskalasi Blocker SLA, &amp; Cek Jeda Lewat Janji.<br/>
            • Tiap 00:15 WIB: Rekap Tidak Lapor, Pengurangan Carry-Over, &amp; Auto-Sah Blocker 2 Hari Kerja.<br/>
            • Pengunci atomik <code>SystemJobLock</code> cegah eksekusi ganda.
          </div>
        </div>
      </div>

      <div class="flow-bar">
        Alur Terpadu Lintas Proses: &nbsp; [1.0 Struktur &amp; Kebijakan] → [2.0 Laporan 4 Tab] + [3.0 Blocker] → [5.0 Saran AI (Opsional)] → [4.0 Mesin Poin &amp; Persetujuan] → [6.0 Email/Telegram] &amp; [7.0 Rapor &amp; Tutup Buku]
      </div>

      <div class="stores">
        <div class="store"><strong>D1 · Master Akun &amp; Struktur</strong>users, user_invitations, sessions, password_reset_tokens, organization_divisions, organization_positions, organizational_assignments, project_authority_mappings, temporary_reviewer_assignments, policies, policy_owner_assignments, company_holidays</div>
        <div class="store"><strong>D2 · Laporan Harian &amp; Bukti</strong>daily_accountability_records, commitments, additional_work, overtime_reports, work_evidences (+ Supabase/S3 Object Storage), correction_requests</div>
        <div class="store"><strong>D3 · Kendala (Blocker)</strong>blocker_categories, blocker_impacts, blocker_category_owners, blocker_tickets, blocker_dependencies, blocker_pause_logs, support_contributions</div>
        <div class="store"><strong>D4–D7 · Poin, AI, Notif &amp; Audit</strong>work_weight_examples, point_ledger_entries, point_disputes, point_integrity_alerts, monthly_point_closings, ai_provider_configs, ai_weight_evaluations, notifications, notification_channel_configs, telegram_link_tokens, leave_requests, bounded_exemptions, compliance_events, manager_notes, audit_logs, system_job_locks</div>
      </div>
    `,
  });
  renderHtmlToPng(dfd1Html, path.join(DIAGRAM_IMG_DIR, 'DFD-Level-1.png'), 1440, 880);

  // 1C. Arsitektur Produksi 24 Jam
  const archHtml = diagramShell({
    title: 'Diagram Arsitektur Produksi 24 Jam — Dutamedia WorkPulse',
    subtitle: 'Topologi deployment, keamanan enkripsi AES-256-GCM, penyimpanan berkas Object Storage privat, dan penjadwal otomatis',
    tag: 'DIAGRAM 2 · ARSITEKTUR PRODUKSI',
    extraCss: `
      .arch-grid { display: grid; grid-template-columns: 230px 1fr 270px; gap: 20px; align-items: stretch; }
      .col { display: flex; flex-direction: column; gap: 14px; }
      .box { border-radius: 12px; padding: 14px 16px; border: 2px solid #CBD5E1; background: #FFFFFF; }
      .box.green { border-color: #065F46; background: #ECFDF5; }
      .box.blue { border-color: #1D4ED8; background: #EFF6FF; }
      .box.amber { border-color: #B45309; background: #FFFBEB; }
      .box.slate { border-color: #334155; background: #F8FAFC; }
      .box h3 { font-size: 14px; font-weight: 800; margin-bottom: 6px; color: #0F172A; }
      .box.green h3 { color: #064E3B; }
      .box.blue h3 { color: #1E3A8A; }
      .box.amber h3 { color: #92400E; }
      .box ul { padding-left: 16px; font-size: 11.5px; line-height: 1.55; color: #334155; }
      .sub-boxes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
      .mini { background: #FFFFFF; border: 1px solid #A7F3D0; border-radius: 8px; padding: 9px 11px; font-size: 11px; line-height: 1.45; }
      .mini strong { display: block; color: #065F46; margin-bottom: 3px; font-size: 11.5px; }
      .arrow-banner { text-align: center; font-size: 11.5px; font-weight: 700; color: #065F46; background: #D1FAE5; padding: 6px 10px; border-radius: 8px; }
      .sec-strip { margin-top: 16px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
      .sec-pill { background: #0F172A; color: #F8FAFC; padding: 10px 12px; border-radius: 10px; font-size: 11px; line-height: 1.4; }
      .sec-pill strong { color: #34D399; display: block; font-size: 11.5px; margin-bottom: 2px; }
    `,
    bodyHtml: `
      <div class="arch-grid">
        <!-- Kiri: Klien & Frontend -->
        <div class="col">
          <div class="box slate">
            <h3>1. Perangkat Pengguna</h3>
            <ul>
              <li>Browser Desktop &amp; Ponsel (30 akun aktif CV Cipta Duta Teknologi)</li>
              <li>Aplikasi Telegram (tautan 1 klik &amp; notifikasi)</li>
              <li>Kotak Surat Email (kantor &amp; Gmail pribadi)</li>
            </ul>
          </div>
          <div class="arrow-banner">HTTPS TLS 1.3 ↓</div>
          <div class="box blue">
            <h3>2. Frontend SPA (Nginx Server Kantor / Cloud)</h3>
            <ul>
              <li>Domain: <code>workpulse.dutamedia.com</code></li>
              <li>Vue 3 + TypeScript + Vite + Proxy <code>/api/</code></li>
              <li>Klien API dengan cookie sesi <code>HttpOnly</code></li>
              <li>CORS ketat (preview Vercel diblokir)</li>
            </ul>
          </div>
          <div class="box slate">
            <h3>Pemantau 24 Jam</h3>
            <ul>
              <li>Endpoint <code>GET /api/health/ready</code> &amp; <code>/api/health/live</code></li>
              <li>Cek koneksi DB (<code>up</code>) + Storage (<code>up</code>) + Cron</li>
            </ul>
          </div>
        </div>

        <!-- Tengah: Backend Core & Data Tier -->
        <div class="col">
          <div class="box green">
            <h3>3. Backend API &amp; Penjadwal 24 Jam (Render / Server Kantor)</h3>
            <div style="font-size:11.5px; color:#065F46; font-weight:600;">NestJS + Prisma ORM v7 + Argon2id + Helmet + Rate Limiter</div>
            <div class="sub-boxes">
              <div class="mini">
                <strong>Modul Inti Bisnis</strong>
                Auth &amp; Invitations · Organization &amp; Temp Reviewer · Daily 4 Tab · Blockers &amp; SLA · Leave &amp; Exemptions · Coaching · Reports CSV
              </div>
              <div class="mini">
                <strong>Mesin Poin &amp; AI (Fase 3–4)</strong>
                Point Engine (aturan pasti) · Point Review &amp; Dispute · Integrity Alerts · Monthly Closing · AI Weight Service (3 Mode + Cache 24j + Circuit Breaker)
              </div>
              <div class="mini">
                <strong>StorageService Adaptor (Fase 5)</strong>
                Validasi magic bytes &amp; ukuran ≤ 5 MB · Streaming unduhan berizin RBAC · Ganti driver via env (<code>SUPABASE</code> / <code>S3</code> / <code>LOCAL_DISK</code>)
              </div>
              <div class="mini">
                <strong>Penjadwal Cron &amp; Notifikasi (Fase 5–6)</strong>
                Cron 5-menitan (pengingat &amp; eskalasi) · Cron 00:15 WIB (rekap harian + catch-up) · Pengunci atomik <code>SystemJobLock</code> · Email/Telegram Dispatcher
              </div>
            </div>
          </div>

          <div class="arrow-banner">Pool Koneksi TLS + Enkripsi Kunci AES-256-GCM ↕</div>

          <div class="sub-boxes" style="margin-top:0;">
            <div class="box blue">
              <h3>4A. PostgreSQL (Supabase / Server DB)</h3>
              <ul>
                <li><strong>41 Tabel Relasional</strong> (26 transaksi, 10 master, 5 konfigurasi)</li>
                <li>6 Trigger <code>trg_no_backdating</code></li>
                <li>Ledger poin <em>append-only</em> + <code>idempotency_key</code></li>
                <li><em>Backup</em> harian terenkripsi &amp; uji pulih berkala</li>
              </ul>
            </div>
            <div class="box blue">
              <h3>4B. Object Storage Privat</h3>
              <ul>
                <li>Bucket <code>workpulse-evidence</code> (100% privat, bukan publik)</li>
                <li>Menyimpan foto/PDF bukti <em>Before–After</em></li>
                <li>Diakses hanya lewat backend <code>/daily/evidences/:id/file</code></li>
                <li>Siap pindah ke MinIO/S3 lokal kantor tanpa ubah kode</li>
              </ul>
            </div>
          </div>
        </div>

        <!-- Kanan: Integrasi Eksternal -->
        <div class="col">
          <div class="box amber">
            <h3>5A. Layanan AI (Opsional)</h3>
            <ul>
              <li>Gemini / DeepSeek / OpenAI / Anthropic / Groq / Lokal</li>
              <li>Hanya menerima uraian tugas + contoh divisi (PII disaring)</li>
              <li>Auto-Fallback ke Mode 1 bila gagal 5x beruntun (jeda 10 menit)</li>
            </ul>
          </div>
          <div class="box blue">
            <h3>5B. Layanan Email Kantor</h3>
            <ul>
              <li>SMTP Kantor / Gmail / Microsoft 365 / Brevo API / Resend API</li>
              <li>Undangan aktivasi akun ke Email Pribadi, Reset Sandi, &amp; Peringatan</li>
              <li>Tercatat lengkap di Riwayat Pengiriman (alamat tersamar)</li>
            </ul>
          </div>
          <div class="box green">
            <h3>5C. Telegram Bot API</h3>
            <ul>
              <li>Webhook terverifikasi header rahasia <code>X-Telegram-Bot-Api-Secret-Token</code></li>
              <li>Tautan 1 klik dari Profil Saya</li>
              <li>Pengingat pagi/sore &amp; eskalasi kendala kritis seketika</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="sec-strip">
        <div class="sec-pill"><strong>Enkripsi Rahasia</strong>Kunci API AI, sandi SMTP, &amp; token Telegram dienkripsi AES-256-GCM; tidak pernah dikirim balik ke frontend.</div>
        <div class="sec-pill"><strong>Otentikasi &amp; RBAC</strong>Cookie sesi HttpOnly, sandi Argon2id, isolasi cakupan per peran/divisi, &amp; anti self-approval.</div>
        <div class="sec-pill"><strong>Ketahanan Gangguan</strong>Circuit breaker independen pada AI, Email, &amp; Telegram; gangguan pihak luar tidak mematikan aplikasi inti.</div>
        <div class="sec-pill"><strong>Portabilitas Server</strong>100% siap pindah ke server internal kantor (Node.js + PostgreSQL + MinIO/Local Disk) cukup via variabel <code>.env</code>.</div>
      </div>
    `,
  });
  renderHtmlToPng(archHtml, path.join(DIAGRAM_IMG_DIR, 'Arsitektur-Produksi-24-Jam.png'), 1440, 900);

  // 1D. Helper ERD Cards
  function erdTable(name, tableName, pk, cols, rels) {
    return `
      <div class="tbl">
        <div class="tbl-h"><span>${name}</span><code>${tableName}</code></div>
        <div class="tbl-b">
          <div class="pk">PK: ${pk}</div>
          <div class="cols">${cols}</div>
          ${rels ? `<div class="rel">Relasi: ${rels}</div>` : ''}
        </div>
      </div>`;
  }

  const erdCss = `
    .erd-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .erd-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .tbl { border: 1.5px solid #94A3B8; border-radius: 10px; overflow: hidden; background: #FFFFFF; }
    .tbl-h { background: #065F46; color: #FFFFFF; padding: 7px 10px; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .tbl-h span { font-size: 12px; font-weight: 800; }
    .tbl-h code { font-size: 9.8px; background: rgba(255,255,255,0.18); padding: 1px 6px; border-radius: 4px; color: #ECFDF5; }
    .tbl-b { padding: 8px 10px; font-size: 10.8px; line-height: 1.42; color: #1E293B; }
    .pk { color: #B45309; font-weight: 700; margin-bottom: 3px; }
    .cols { color: #334155; }
    .rel { margin-top: 5px; padding-top: 5px; border-top: 1px dashed #CBD5E1; color: #1D4ED8; font-weight: 600; font-size: 10.3px; }
    .legend { margin-top: 14px; background: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 10px; padding: 10px 14px; font-size: 11.5px; color: #064E3B; }
  `;

  // ERD Domain 1 (15 Tabel)
  const erd1Html = diagramShell({
    title: 'ERD Domain 1 — Pengguna, Struktur Organisasi, Kebijakan, & Audit (15 Tabel)',
    subtitle: 'Skema aktual Prisma PostgreSQL — fondasi identitas akun, divisi dinamis, struktur posisi berjenjang, delegasi Reviewer Sementara, cuti/dispensasi, & audit',
    tag: 'DIAGRAM 3A · ERD DOMAIN 1 (15/41)',
    extraCss: erdCss,
    bodyHtml: `
      <div class="erd-grid">
        ${erdTable('User', 'users', 'id (UUID)', 'full_name, email (UQ), personal_email, telegram_chat_id (UQ), telegram_status, password_hash, status (INVITED/ACTIVE/INACTIVE), must_reset_password', 'Induk utama seluruh 40 tabel lain')}
        ${erdTable('UserInvitation', 'user_invitations', 'id (UUID)', 'user_id (FK), token_hash (UQ), status, expires_at (72j), used_at, revoked_at, created_by_user_id', 'N:1 → User (target & pembuat)')}
        ${erdTable('PasswordResetToken', 'password_reset_tokens', 'id (UUID)', 'user_id (FK), token_hash (UQ), status, expires_at (72j), used_at, revoked_at, created_by_user_id', 'N:1 → User (target & pembuat)')}
        ${erdTable('Session', 'sessions', 'id (UUID)', 'user_id (FK), session_token_hash (UQ), issued_at, expires_at, revoked_at, ip_address, user_agent', 'N:1 → User (Cascade)')}

        ${erdTable('OrganizationDivision', 'organization_divisions', 'id (UUID)', 'code (UQ VarChar 64), name, short_code, description, sort_order, is_active, is_system_protected, created_by_user_id, updated_by_user_id', 'Master divisi dinamis (bawaan 8 divisi resmi; Management dilindungi)')}
        ${erdTable('OrganizationPosition', 'organization_positions', 'id (UUID)', 'code (UQ VarChar 64), title, division_code (VarChar 64), default_role (7 peran), parent_position_id (FK?), description, sort_order, is_active', 'Relasi kode → OrganizationDivision · Self-relation pohon atasan-bawahan (Restrict)')}
        ${erdTable('OrganizationalAssignment', 'organizational_assignments', 'id (UUID)', 'user_id (FK), position_id (FK?), job_title, role (7 peran), function (VarChar 64), employment_status (4 nilai), point_target_tier, direct_manager_id, effective_date, end_date', 'N:1 → User, OrganizationPosition? & directManager · Trigger trg_no_backdating')}
        ${erdTable('ProjectAuthorityMapping', 'project_authority_mappings', 'id (UUID)', 'project_code, project_name, project_manager_id (FK), escalation_reviewer_id (FK), involved_function (VarChar 64), involved_functions[], effective_date, end_date', 'N:1 → User (PM & Pengarah) · Trigger trg_no_backdating')}

        ${erdTable('TemporaryReviewerAssignment', 'temporary_reviewer_assignments', 'id (UUID)', 'delegate_user_id (FK), target_function (VarChar 64), delegation_reason, effective_date, expiry_date, created_by_user_id', 'N:1 → User (delegasi divisi) · Trigger trg_no_backdating')}
        ${erdTable('Policy', 'policies', 'id (UUID)', 'category (8 PolicyCategory), configuration_values (JSONB), is_illustrative, effective_date, end_date, created_by_user_id (Restrict)', 'N:1 → User · Trigger trg_no_backdating')}
        ${erdTable('PolicyOwnerAssignment', 'policy_owner_assignments', 'id (UUID)', 'user_id (FK), policy_category, effective_date, end_date, created_by_user_id', 'N:1 → User · Trigger trg_no_backdating')}
        ${erdTable('CompanyHoliday', 'company_holidays', 'id (UUID)', 'holiday_date (UQ), holiday_name, expected_work_override (JSONB), created_by_user_id', 'N:1 → User · Referensi Cron & target bulanan')}

        ${erdTable('LeaveRequest', 'leave_requests', 'id (UUID)', 'user_id (FK), start_date, end_date, leave_type, reason, status, reviewed_by_user_id, review_note', 'N:1 → User (dicatat satu pintu HRGA)')}
        ${erdTable('BoundedExemption', 'bounded_exemptions', 'id (UUID)', 'user_id (FK), start_date, end_date, exemption_category (incl. Libur Pengganti Jadwal Shift), official_reference_number, reason', 'N:1 → User (hapus otomatis Tidak Lapor)')}
        ${erdTable('AuditLog', 'audit_logs', 'id (UUID)', 'actor_user_id (FK?), action_code, related_entity_type, related_entity_id, value_before (JSONB), value_after (JSONB), ip_address, timestamp', 'N:1 → User (jejak audit permanen lintas modul)')}
      </div>
      <div class="legend">
        <strong>Catatan Lintas Domain:</strong> Tabel <code>users</code> menjadi referensi kunci asing bagi tabel operasional Domain 2 &amp; Domain 3. Daftar divisi kini bersifat <strong>dinamis</strong> di <code>organization_divisions</code> (bawaan 8 divisi: <code>Engineering</code>, <code>OperationsInfrastructure</code>, <code>RnD</code>, <code>Delivery</code>, <code>Sales</code>, <code>Finance</code>, <code>HRGA</code>, <code>Management</code>), dilengkapi struktur posisi berjenjang pada <code>organization_positions</code> sebelum maupun sesudah pendaftaran karyawan.
      </div>
    `,
  });
  renderHtmlToPng(erd1Html, path.join(DIAGRAM_IMG_DIR, 'ERD-Domain-1-Organisasi-dan-Kebijakan.png'), 1440, 1080);

  // ERD Domain 2 (15 Tabel)
  const erd2Html = diagramShell({
    title: 'ERD Domain 2 — Laporan Harian 4 Tab, Bukti Kerja, Kepatuhan, & Blocker (15 Tabel)',
    subtitle: 'Skema aktual operasional harian, penyimpanan Object Storage privat, koreksi, pembinaan, serta 16 kategori & 9 dampak Blocker',
    tag: 'DIAGRAM 3B · ERD DOMAIN 2 (15/41)',
    extraCss: erdCss,
    bodyHtml: `
      <div class="erd-grid">
        ${erdTable('DailyAccountabilityRecord', 'daily_accountability_records', 'id (UUID)', 'user_id (FK), work_date, morning_submitted_at, morning_timing, eod_submitted_at, eod_timing, initial_daily_status, final_daily_status, zero_commitment_reason, zero_commitment_review_status, org_context_snapshot (JSONB)', 'UQ(user_id, work_date) · 1:N → Commitment, AdditionalWork, OvertimeReport')}
        ${erdTable('Commitment', 'commitments', 'id (UUID)', 'daily_record_id (FK), sequence_no, task_text, initial_risk, outcome, continuation, chain_root_id, carry_over_days_count, weight, approved_weight, weight_approval_status, priority_level, holiday_work_claim, ai_recommended_weight', 'N:1 → DailyRecord · 1:N → WorkEvidence, CorrectionRequest, BlockerTicket')}
        ${erdTable('AdditionalWork', 'additional_work', 'id (UUID)', 'daily_record_id (FK), task_text, reason_category, assigned_by_user_id, outcome, continuation, chain_root_id, linked_blocker_id, weight, approved_weight, weight_approval_status, priority_level, is_overtime, overtime_approval_status', 'N:1 → DailyRecord, BlockerTicket · 1:N → WorkEvidence')}
        ${erdTable('OvertimeReport', 'overtime_reports', 'id (UUID)', 'daily_record_id (FK), user_id (FK), work_date, report_type (3 jenis), source_commitment_id, source_additional_work_id, linked_blocker_id, start_time, end_time, duration_minutes, outcome, weight_approval_status, overtime_approval_status', 'N:1 → DailyRecord, Commitment?, AdditionalWork?, Blocker? · 1:N → WorkEvidence')}

        ${erdTable('WorkEvidence', 'work_evidences', 'id (UUID)', 'commitment_id?, additional_work_id?, overtime_report_id?, stage (BEFORE/AFTER), file_name, mime_type, file_size, storage_provider (SUPABASE/S3/LOCAL_DISK), storage_bucket, storage_key, uploaded_by_user_id', 'N:1 → Commitment / AdditionalWork / OvertimeReport (Cascade)')}
        ${erdTable('CorrectionRequest', 'correction_requests', 'id (UUID)', 'target_commitment_id (FK), requested_by_user_id, scope_type (MORNING/EOD), classification (MINOR/MATERIAL), reason, value_before, value_requested, status, reviewed_by_user_id', 'N:1 → Commitment, User (pemohon & peninjau)')}
        ${erdTable('ComplianceEvent', 'compliance_events', 'id (UUID)', 'user_id (FK), event_date, stage (NO_SUBMISSION / PATTERN_FLAG_3X / COACHING / WARNING / HR_ESCALATION), related_daily_record_id, follow_up_status, follow_up_manager_note_id', 'N:1 → User, DailyRecord?, ManagerNote?')}
        ${erdTable('ManagerNote', 'manager_notes', 'id (UUID)', 'subject_user_id (FK), author_user_id (FK), note_type (COACHING/RECOGNITION/CORRECTIVE), visibility (CONFIDENTIAL/SHARED/HRGA), content, related_entity_type', 'N:1 → User (subjek & atasan) · 1:N → ComplianceEvent')}

        ${erdTable('BlockerCategory', 'blocker_categories', 'id (UUID)', 'code (UQ — 16 kategori), group_name, group_order, name, examples, default_division (8 divisi?), default_division_label, is_active', 'Referensi dinamis 16 kategori kendala')}
        ${erdTable('BlockerImpactConfig', 'blocker_impacts', 'id (UUID)', 'code (UQ — 9 dampak), name, meaning, examples, sort_order, is_active', 'Referensi dinamis 9 dampak kendala (pilih 1-3)')}
        ${erdTable('BlockerCategoryOwner', 'blocker_category_owners', 'id (UUID)', 'blocker_type, owner_user_id (FK), effective_date, end_date, assignment_reason, created_by_user_id', 'N:1 → User (PIC Kategori DEC-017) · Trigger trg_no_backdating')}
        ${erdTable('BlockerTicket', 'blocker_tickets', 'id (UUID)', 'raised_by_user_id, linked_commitment_id?, type, severity, impact, impacts[], waiting_for_function?, owner_needed_type, assigned_owner_id, project_code_reference, status, target_resolution_at, sla_clock_mode, is_paused, total_paused_seconds, auto_escalation_level', 'N:1 → User (Pelapor & PIC), Commitment? · 1:N → PauseLog, Support, Dependency')}

        ${erdTable('BlockerDependency', 'blocker_dependencies', 'id (UUID)', 'blocker_id (FK), depends_on_blocker_id (FK), relation_type (BLOCKS/RELATED), note, created_by_user_id', 'UQ(blocker_id, depends_on_blocker_id) · Relasi antar BlockerTicket')}
        ${erdTable('BlockerPauseLog', 'blocker_pause_logs', 'id (UUID)', 'blocker_id (FK), category (INTERNAL/EXTERNAL), reason, external_party_name, expected_resume_at, paused_by_user_id, paused_at, resumed_at, duration_seconds, is_auto_resumed', 'N:1 → BlockerTicket (Cascade) · Bekukan jam SLA secara sah')}
        ${erdTable('SupportContribution', 'support_contributions', 'id (UUID)', 'blocker_id (FK), supporter_user_id (FK), action_taken, result_note, reporter_decision (PENDING/RESOLVE_AND_CLOSE/ACCEPT_AS_SUPPORT/REJECT_SUPPORT), decided_at', 'N:1 → BlockerTicket, User (penolong termasuk magang)')}
      </div>
      <div class="legend">
        <strong>Keterkaitan ke Domain 3:</strong> Setiap <code>Commitment</code>, <code>AdditionalWork</code>, <code>OvertimeReport</code>, <code>BlockerTicket</code>, dan <code>SupportContribution</code> menjadi sumber pencatatan poin pada <code>point_ledger_entries</code> melalui pasangan <code>(source_entity_type, source_entity_id)</code> dan kunci anti-ganda <code>idempotency_key</code>.
      </div>
    `,
  });
  renderHtmlToPng(erd2Html, path.join(DIAGRAM_IMG_DIR, 'ERD-Domain-2-Laporan-Harian-dan-Blocker.png'), 1440, 1020);

  // ERD Domain 3 (11 Tabel)
  const erd3Html = diagramShell({
    title: 'ERD Domain 3 — Sistem Poin, Modul AI, Saluran Notifikasi, & Penjadwal (11 Tabel)',
    subtitle: 'Skema aktual buku besar poin append-only, klarifikasi, peringatan integritas, tutup buku, AI 3 mode, Email/Telegram, & pengunci Cron',
    tag: 'DIAGRAM 3C · ERD DOMAIN 3 (11/41)',
    extraCss: erdCss,
    bodyHtml: `
      <div class="erd-grid">
        ${erdTable('WorkWeightExample', 'work_weight_examples', 'id (UUID)', 'function (8 divisi), role_title_scope, weight (LOW/MEDIUM/HIGH/VERY_HIGH), example_text, hint_note, sort_order, is_active, is_system_default, source_task_id', 'N:1 → User · Acuan layar harian & petunjuk baca AI (8/8 Siap)')}
        ${erdTable('PointLedgerEntry', 'point_ledger_entries', 'id (UUID)', 'user_id (FK), work_date, period_month, source_type (17 jenis), source_entity_type, source_entity_id, chain_root_id, idempotency_key (UQ), points_delta, status, reason_category, reason_note, actor_user_id, approved_by_user_id, created_at', 'Append-Only (tidak menimpa sejarah) · 2 tanggal: work_date & created_at')}
        ${erdTable('PointDispute', 'point_disputes', 'id (UUID)', 'ledger_entry_id?, related_entity_type, related_entity_id, requester_user_id, work_date, period_month, dispute_reason, evidence_url, status, assigned_reviewer_id, escalated_to_user_id, points_adjustment_delta', 'N:1 → User (pemohon, atasan, & eskalasi N+2/HRGA) · Batas 2 hari kerja')}
        ${erdTable('PointIntegrityAlert', 'point_integrity_alerts', 'id (UUID)', 'subject_user_id, work_date, period_month, alert_type (5 jenis sorotan), status (OPEN/DISMISSED/PENALIZED_20/25/50/PENDING_DIRECTOR_50), idempotency_key (UQ), summary_title, detail_payload, reviewed_by_user_id, director_decided_by_id', 'N:1 → User · Tidak pernah memotong poin otomatis tanpa keputusan manusia')}

        ${erdTable('MonthlyPointClosing', 'monthly_point_closings', 'id (UUID)', 'period_month, user_id (FK), target_tier_summary, active_workdays, monthly_target_points, is_exempt, gross_positive_points, total_penalty_points, net_points, achievement_percent, performance_category, weight_distribution (JSONB), locked_at', 'UQ(period_month, user_id) · Kunci permanen Hari Kerja ke-3 bulan berikutnya')}
        ${erdTable('AiProviderConfig', 'ai_provider_configs', 'id (UUID)', 'singleton_key (DEFAULT), preset_code, adapter_type (OPENAI_COMPATIBLE/GEMINI/ANTHROPIC), base_url, model_name, encrypted_api_key (AES-256-GCM), api_key_last4, timeout_ms, daily_global_quota, is_enabled, consecutive_failures, circuit_open_until', 'Singleton Konfigurasi AI (Fase 4) · 0 kunci dikirim ke frontend')}
        ${erdTable('AiWeightEvaluation', 'ai_weight_evaluations', 'id (UUID)', 'input_hash (SHA-256), user_id (FK), work_date, division (8 divisi), source_stage, provider_preset, model_name, examples_version, recommended_weight, confidence, reason, status (OK/FALLBACK_*), from_cache, employee_chosen_weight, manager_final_weight, matched_manager_decision, expires_at (24j)', 'Cache 24 jam & audit akurasi nyata AI vs keputusan final atasan')}
        ${erdTable('Notification', 'notifications', 'id (UUID)', 'recipient_user_id (FK), trigger_type (12 pemicu), channel (IN_APP/PUSH/EMAIL/TELEGRAM), title, message, action_url, recipient_address (tersamar), error_message, latency_ms, idempotency_key (UQ), status, sent_at, read_at', 'N:1 → User · Riwayat pengiriman semua saluran & anti-duplikat')}

        ${erdTable('NotificationChannelConfig', 'notification_channel_configs', 'id (UUID)', 'singleton_key (DEFAULT), email_enabled, email_transport (SMTP/BREVO/RESEND), smtp_host/port, encrypted_email_secret, telegram_enabled, encrypted_telegram_bot_token, telegram_bot_username, encrypted_webhook_secret, telegram_webhook_active, trigger_matrix_json (12 pemicu)', 'Singleton Konfigurasi Email & Telegram Bot (Fase 6)')}
        ${erdTable('TelegramLinkToken', 'telegram_link_tokens', 'id (UUID)', 'user_id (FK), token_hash (UQ SHA-256), expires_at (15 menit), used_at', 'N:1 → User · Token sekali pakai tombol Hubungkan Telegram 1 klik')}
        ${erdTable('SystemJobLock', 'system_job_locks', 'job_name (PK)', 'locked_by, locked_until, last_success_run_date, last_success_at, last_run_summary (JSONB)', 'Pengunci atomik penjadwal Cron 24 jam & catch-up otomatis (Fase 5)')}
      </div>
      <div class="legend">
        <strong>Ringkasan Total Skema:</strong> Domain 1 (<strong>15 tabel</strong>) + Domain 2 (<strong>15 tabel</strong>) + Domain 3 (<strong>11 tabel</strong>) = <strong>41 Model Tabel Aktif</strong> (terdiri atas 26 tabel transaksi/operasional yang dibersihkan saat reset uji, 10 tabel master perusahaan, dan 5 tabel konfigurasi sistem yang dipertahankan saat <em>Go-Live</em>).
      </div>
    `,
  });
  renderHtmlToPng(erd3Html, path.join(DIAGRAM_IMG_DIR, 'ERD-Domain-3-Sistem-Poin-AI-dan-Notifikasi.png'), 1440, 920);

  // 1E. Diagram Alur Persetujuan Sistem Poin (3 Mode Lengkap)
  const flowHtml = diagramShell({
    title: 'Diagram Alur Persetujuan Sistem Poin (3 Mode Validasi Lengkap)',
    subtitle: 'Alur keputusan end-to-end dari pengiriman EOD / Laporan Lembur, cabang Mode 1 / Uji Bayangan / Mode 2, hingga Tutup Buku Bulanan',
    tag: 'DIAGRAM 4 · ALUR POIN 3 MODE',
    extraCss: `
      .step-row { display: grid; grid-template-columns: 1fr 30px 1fr 30px 1fr; align-items: center; gap: 6px; margin-bottom: 14px; }
      .arr { text-align: center; font-size: 22px; font-weight: 900; color: #065F46; }
      .node { border: 2px solid #065F46; border-radius: 12px; padding: 12px 14px; background: #FFFFFF; }
      .node h4 { font-size: 13px; font-weight: 800; color: #064E3B; margin-bottom: 4px; }
      .node p { font-size: 11.2px; line-height: 1.45; color: #334155; }
      .modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 14px 0; }
      .mode { border-radius: 14px; border: 2px solid #CBD5E1; overflow: hidden; background: #FFFFFF; }
      .mode-h { padding: 10px 14px; color: #FFFFFF; font-weight: 800; font-size: 13px; }
      .mode.m1 { border-color: #065F46; } .mode.m1 .mode-h { background: #065F46; }
      .mode.ms { border-color: #B45309; } .mode.ms .mode-h { background: #B45309; }
      .mode.m2 { border-color: #1D4ED8; } .mode.m2 .mode-h { background: #1D4ED8; }
      .mode-b { padding: 12px 14px; font-size: 11.3px; line-height: 1.5; color: #1E293B; }
      .mode-b ul { padding-left: 16px; margin-top: 4px; }
      .guard-box { background: #FEF2F2; border: 1.5px solid #FECACA; border-radius: 10px; padding: 10px 14px; font-size: 11.5px; color: #7F1D1D; margin-bottom: 14px; }
      .guard-box strong { color: #991B1B; }
      .end-row { display: grid; grid-template-columns: 1.2fr 28px 1.1fr 28px 1fr 28px 0.9fr; align-items: center; gap: 4px; }
      .end-box { border: 1.5px solid #334155; background: #F8FAFC; border-radius: 10px; padding: 10px 12px; font-size: 11px; line-height: 1.42; }
      .end-box strong { display: block; color: #0F172A; font-size: 12px; margin-bottom: 3px; }
    `,
    bodyHtml: `
      <div class="step-row">
        <div class="node" style="background:#ECFDF5;">
          <h4>1. Karyawan Mengirim Laporan</h4>
          <p><strong>EOD Outcome</strong> (Selesai / Sebagian + bukti After) atau <strong>Laporan Lembur</strong> terpisah (Senin–Jumat pasca-EOD) atau <strong>Klaim Tanggal Merah</strong>.</p>
        </div>
        <div class="arr">→</div>
        <div class="node">
          <h4>2. Pemeriksaan Syarat Dasar</h4>
          <p>• Status <code>Belum Selesai / Dibatalkan</code> → <strong>0 poin</strong> (tidak dikirim ke antrean atasan).<br/>• <code>Carry-Over</code> memakai bobot hari pertama (tanpa panggil AI ulang).</p>
        </div>
        <div class="arr">→</div>
        <div class="node" style="background:#EFF6FF; border-color:#1D4ED8;">
          <h4 style="color:#1E3A8A;">3. Cek Mode Validasi di Kebijakan</h4>
          <p>Sistem membaca <code>weightValidationMode</code> pada Kebijakan Poin aktif: <strong>Mode 1</strong>, <strong>Uji Bayangan</strong>, atau <strong>Mode 2 AI</strong>.</p>
        </div>
      </div>

      <div class="modes">
        <div class="mode m1">
          <div class="mode-h">MODE 1 — Pemeriksaan Penuh Atasan (Bawaan)</div>
          <div class="mode-b">
            <strong>Berjalan 100% tanpa bergantung pada AI.</strong>
            <ul>
              <li>Seluruh tugas berpotensi poin masuk status <strong>Menunggu Pemeriksaan Atasan</strong>.</li>
              <li>Atasan menerima <strong>1 kartu gabungan per karyawan</strong> beserta bukti <em>Before–After</em>.</li>
              <li>Atasan dapat klik <strong>Setujui Sekaligus</strong> atau merevisi bobot per tugas.</li>
              <li>Keputusan bobot &amp; klaim Lembur/Tanggal Merah (+5) tetap <strong>terpisah</strong>.</li>
            </ul>
          </div>
        </div>
        <div class="mode ms">
          <div class="mode-h">MODE 1 + UJI BAYANGAN AI (Shadow Mode)</div>
          <div class="mode-b">
            <strong>Evaluasi akurasi jujur sebelum Mode 2.</strong>
            <ul>
              <li>Tombol saran AI <strong>tersembunyi</strong> dari karyawan; kotak pembanding <strong>tersembunyi</strong> dari atasan (nol bias).</li>
              <li>Di belakang layar, AI menilai tugas memakai <em>cache</em> 24 jam &amp; mencatat ke <code>ai_weight_evaluations</code>.</li>
              <li>Setelah atasan memutuskan bobot, Kartu 3 menghitung <strong>Akurasi Nyata AI vs Atasan</strong> (target ≥ 85%).</li>
            </ul>
          </div>
        </div>
        <div class="mode m2">
          <div class="mode-h">MODE 2 — Rekomendasi AI (Sah Otomatis Bersyarat)</div>
          <div class="mode-b">
            <strong>Hanya sah otomatis jika SEMUA 6 syarat terpenuhi:</strong>
            <ul>
              <li>Pilihan bobot karyawan <strong>sama persis</strong> dengan saran AI.</li>
              <li>Skor keyakinan AI <strong>≥ ambang batas</strong> (bawaan 75%).</li>
              <li>Bobot <strong>bukan <code>Very High</code></strong> &amp; <strong>bukan <code>Laporan Lembur</code></strong>.</li>
              <li>Tidak melanggar kuota Prioritas Tinggi, pola bobot tinggi &gt;60%, atau pecahan tugas <code>Low</code>.</li>
              <li>Jika gagal 1 syarat saja atau AI gangguan → <strong>otomatis masuk antrean atasan</strong>.</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="guard-box">
        <strong>Pengaman Gangguan AI (Auto-Fallback) &amp; Revisi Pasca-Sah:</strong> Jika penyedia AI gagal 5x beruntun, sistem mengaktifkan <strong>jeda 10 menit</strong>, mengirim notifikasi gangguan ke Direktur/Admin, menyembunyikan tombol AI, dan mengalihkan seluruh tugas baru otomatis ke pemeriksaan manual atasan. Tugas yang sudah sah otomatis di Mode 2 tetap dapat dikoreksi atasan pada sub-tab <strong>Sudah Diperiksa (Bulan Ini)</strong>.
      </div>

      <div class="end-row">
        <div class="end-box" style="border-color:#065F46; background:#ECFDF5;">
          <strong>4. Pemeriksaan Poin Tim</strong>
          Atasan menyetujui, merevisi bobot (+ opsional simpan ke <em>Contoh Acuan Divisi</em>), atau menolak klaim Lembur/Tanggal Merah secara terpisah.
        </div>
        <div class="arr">→</div>
        <div class="end-box">
          <strong>5. Catatan Riwayat Poin</strong>
          Tercatat permanen (<em>append-only</em>) dengan <strong>2 tanggal</strong>: tanggal kerja dinilai (<code>work_date</code>) &amp; waktu pencatatan resmi (<code>created_at</code>).
        </div>
        <div class="arr">→</div>
        <div class="end-box" style="border-color:#B45309; background:#FFFBEB;">
          <strong>6. Hak Klarifikasi 2 Hari Kerja</strong>
          Karyawan dapat mengajukan banding berbukti dalam 2 hari kerja sejak waktu pencatatan; bisa eskalasi ke N+2 / Head / HRGA.
        </div>
        <div class="arr">→</div>
        <div class="end-box" style="border-color:#1D4ED8; background:#EFF6FF;">
          <strong>7. Tutup Buku Bulanan</strong>
          Dikunci permanen pada <strong>Hari Kerja ke-3 bulan berikutnya</strong> sebagai rapor resmi bulanan.
        </div>
      </div>
    `,
  });
  renderHtmlToPng(flowHtml, path.join(DIAGRAM_IMG_DIR, 'Alur-Persetujuan-Sistem-Poin-3-Mode.png'), 1440, 880);
  console.log('✓ 7 gambar diagram teknis (.png) berhasil dicetak ke:', DIAGRAM_IMG_DIR);
}

// ============================================================================
// 2. GENERATOR 2 INFOGRAFIS SOSIALISASI (.PNG & .PDF)
// ============================================================================

function generateInfographics() {
  ensureDir(INFOGRAFIK_DIR);

  const infoCss = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @page { size: A4 portrait; margin: 8mm; }
    body {
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      background: #F1F5F9;
      color: #0F172A;
      padding: 18px;
    }
    .sheet {
      max-width: 1080px;
      margin: 0 auto;
      background: #FFFFFF;
      border-radius: 18px;
      overflow: hidden;
      border: 2px solid #065F46;
      box-shadow: 0 8px 24px rgba(6, 95, 70, 0.12);
    }
    .hero {
      background: linear-gradient(135deg, #064E3B 0%, #065F46 60%, #047857 100%);
      color: #FFFFFF;
      padding: 24px 30px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
    }
    .hero-left { display: flex; align-items: center; gap: 16px; }
    .hero-logo {
      width: 58px; height: 58px; border-radius: 14px;
      background: #FFFFFF; color: #065F46;
      font-size: 24px; font-weight: 900;
      display: flex; align-items: center; justify-content: center;
      flex-shrink: 0;
    }
    .hero h1 { font-size: 24px; font-weight: 900; letter-spacing: -0.3px; }
    .hero p { font-size: 13.5px; color: #D1FAE5; margin-top: 4px; }
    .hero-pill {
      background: rgba(255,255,255,0.16);
      border: 1.5px solid rgba(255,255,255,0.45);
      padding: 10px 16px;
      border-radius: 12px;
      text-align: right;
      font-size: 12px;
      line-height: 1.45;
      flex-shrink: 0;
    }
    .hero-pill strong { display: block; font-size: 13.5px; color: #FFFFFF; }
    .content { padding: 22px 26px; display: flex; flex-direction: column; gap: 16px; }
    .sec-title {
      font-size: 14.5px; font-weight: 800; color: #064E3B;
      background: #ECFDF5; border-left: 5px solid #065F46;
      padding: 7px 12px; border-radius: 6px; margin-bottom: 10px;
    }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
    .card {
      border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 12px 14px; background: #FFFFFF;
    }
    .card.mint { background: #ECFDF5; border-color: #6EE7B7; }
    .card.amber { background: #FFFBEB; border-color: #FCD34D; }
    .card.blue { background: #EFF6FF; border-color: #93C5FD; }
    .card h3 { font-size: 13.5px; font-weight: 800; color: #0F172A; margin-bottom: 5px; }
    .card .time { display: inline-block; background: #065F46; color: #FFFFFF; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; margin-bottom: 6px; }
    .card p, .card li { font-size: 12px; line-height: 1.48; color: #334155; }
    .card ul { padding-left: 16px; }
    .weight-pill {
      display: flex; justify-content: space-between; align-items: center;
      padding: 8px 12px; border-radius: 10px; border: 1.5px solid #CBD5E1; background: #F8FAFC;
    }
    .weight-pill strong { font-size: 13.5px; color: #0F172A; }
    .weight-pill .pts { font-size: 16px; font-weight: 900; color: #065F46; }
    .weight-pill small { display: block; font-size: 11px; color: #475569; margin-top: 2px; }
    .foot {
      background: #0F172A; color: #E2E8F0;
      padding: 14px 26px; font-size: 11.8px;
      display: flex; justify-content: space-between; align-items: center;
    }
    .foot strong { color: #34D399; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .sheet { box-shadow: none; border-width: 1.5px; }
    }
  `;

  // Infografis 1 — Karyawan & Magang
  const info1Html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><style>${infoCss}</style></head><body>
  <div class="sheet">
    <div class="hero">
      <div class="hero-left">
        <div class="hero-logo">WP</div>
        <div>
          <h1>Panduan Cepat Harian WorkPulse</h1>
          <p>Untuk Seluruh Karyawan Tetap, Kontrak, Masa Percobaan, &amp; Magang — CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA)</p>
        </div>
      </div>
      <div class="hero-pill">
        <strong>Cukup ± 3 Menit/Hari</strong>
        Terukur · Berbukti Nyata · Bukan Adu Peringkat
      </div>
    </div>

    <div class="content">
      <!-- Bagian 1: 4 Tab My Today -->
      <div>
        <div class="sec-title">1. Alur Harian 4 Tab di Menu "My Today" &amp; Jam Batas (WIB)</div>
        <div class="grid-4">
          <div class="card mint">
            <span class="time">Pagi · Tepat ≤ 09:00 · Kunci 09:30</span>
            <h3>Tab 1: Morning Commitment</h3>
            <p>Isi 1–3 target tugas hari ini, pilih bobot (lihat <strong>Contoh Divisi</strong>), lampirkan bukti <em>Before</em> bila ada, &amp; pilih risiko (Hijau/Kuning/Merah). Tidak ada tugas? Pilih <strong>0 Komitmen</strong> + alasan.</p>
          </div>
          <div class="card">
            <span class="time">Sepanjang Hari Kerja</span>
            <h3>Tab 2: Additional Work</h3>
            <p>Catat tugas baru di luar rencana pagi: <strong>Penugasan Atasan</strong> (wajib pilih nama atasan) atau <strong>Error/Bug Kritis</strong> (otomatis Prioritas Tinggi). Batas 5 tugas buatan sendiri / 10 total per hari.</p>
          </div>
          <div class="card mint">
            <span class="time">Sore · Tepat ≤ 18:00 · Kunci 21:00</span>
            <h3>Tab 3: EOD Outcome</h3>
            <p>Laporkan hasil (<strong>Selesai / Sebagian / Belum Selesai / Dibatalkan</strong>), unggah <strong>bukti After wajib</strong>, dan tautkan tiket Blocker bila tugas tertahan agar bebas pengurangan keterlambatan.</p>
          </div>
          <div class="card amber">
            <span class="time">Pasca-EOD · s.d. Hari Kerja Berikutnya</span>
            <h3>Tab 4: Laporan Lembur</h3>
            <p>Khusus kerja lembur di <strong>Senin–Jumat</strong> setelah EOD terkirim (+5 poin tetap jika disetujui). <strong>Sabtu–Minggu</strong> dicatat lewat Tab 1–3 s.d. 21:00 WIB (poin penuh tanpa Laporan Lembur).</p>
          </div>
        </div>
      </div>

      <!-- Bagian 2: 4 Bobot & Aturan Poin Utama -->
      <div>
        <div class="sec-title">2. Empat Ukuran Bobot Pekerjaan &amp; Tambahan Poin Resmi</div>
        <div class="grid-4" style="margin-bottom:10px;">
          <div class="weight-pill"><div><strong>Low (Ringan)</strong><small>Rutin, langkah jelas, kerjakan sendiri</small></div><div class="pts">+5</div></div>
          <div class="weight-pill"><div><strong>Medium (Sedang)</strong><small>Butuh analisis, 1 hasil kerja utuh</small></div><div class="pts">+10</div></div>
          <div class="weight-pill"><div><strong>High (Berat)</strong><small>Rumit, berdampak besar ke proyek</small></div><div class="pts">+20</div></div>
          <div class="weight-pill"><div><strong>Very High</strong><small>Lintas divisi / risiko tinggi klien</small></div><div class="pts">+30</div></div>
        </div>
        <div class="grid-3">
          <div class="card blue">
            <h3>Bonus &amp; Disiplin</h3>
            <ul>
              <li><strong>Prioritas Tinggi:</strong> +5 (Low/Med) · +10 (High/Very High), maks. 2 pilihan mandiri/hari.</li>
              <li><strong>Disiplin Harian:</strong> +2/hari jika Pagi &amp; Sore tepat waktu berbukti.</li>
              <li><strong>Lembur / Tanggal Merah:</strong> +5 poin tetap (disetujui terpisah oleh atasan).</li>
            </ul>
          </div>
          <div class="card">
            <h3>Melapor &amp; Membantu Blocker</h3>
            <ul>
              <li>Jujur membuka tiket Blocker sejak awal <strong>tidak pernah mengurangi poin</strong>.</li>
              <li>Pilih dari 16 kategori &amp; 1–3 dampak; tiket otomatis menuju penanggung jawabnya.</li>
              <li><strong>Khusus Magang:</strong> tetap bisa bantu lewat <strong>Beri Bantuan</strong> (saat diundang) atau menautkan <strong>Blocker yang Dikerjakan</strong> di tugas harian.</li>
            </ul>
          </div>
          <div class="card amber">
            <h3>Yang Perlu Dihindari</h3>
            <ul>
              <li><strong>Tidak Lapor:</strong> ke-1 = 0 (pengingat), ke-2 dst. = -5 (1 sesi) / -10 (seharian).</li>
              <li><strong>Tugas Berlanjut Tanpa Blocker:</strong> -5 poin/hari setelah batas wajar.</li>
              <li><strong>Kerja Malam &gt; 21:00 WIB (Sabtu/Minggu):</strong> catat di hari kerja berikutnya + bukti <em>Before–After</em>.</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Bagian 3: Rapor, Cuti/Shift, & Telegram 1 Klik -->
      <div class="grid-3">
        <div class="card mint">
          <h3>3. Rapor Poin &amp; 2 Tanggal Riwayat</h3>
          <ul>
            <li>Tampil 3 angka jujur: <strong>Poin Kinerja (+)</strong>, <strong>Pengurangan (-)</strong>, &amp; <strong>Skor Bersih (% Target)</strong>.</li>
            <li>Target bulanan otomatis menyesuaikan cuti, tanggal merah, dispensasi shift, &amp; masuk tengah bulan.</li>
            <li><strong>2 Tanggal Riwayat:</strong> kiri = hari kerja dinilai; <em>"dicatat ... WIB"</em> = patokan <strong>Hak Klarifikasi 2 Hari Kerja</strong>.</li>
          </ul>
        </div>
        <div class="card">
          <h3>4. Cuti Resmi &amp; Jadwal Shift Ops</h3>
          <ul>
            <li><strong>Riwayat Cuti &amp; Dispensasi</strong> di <strong>Riwayat Saya</strong> bersifat <em>hanya baca</em> — pencatatan cuti resmi dilakukan satu pintu oleh <strong>HRGA</strong>.</li>
            <li><strong>Tim Ops &amp; Infra (Shift):</strong> saat ambil libur pengganti Senin–Jumat, HRGA mencatatnya di <strong>Manajemen Dispensasi (Libur Pengganti Jadwal Shift)</strong> agar otomatis bebas Tidak Lapor.</li>
            <li><strong>Security &amp; OB:</strong> tetap dapat lapor Sabtu sampai 21:00 WIB berpoin penuh.</li>
          </ul>
        </div>
        <div class="card blue">
          <h3>5. Aktivasi &amp; Telegram (1 Klik)</h3>
          <ul>
            <li>Aktivasi akun lewat tautan email undangan (berlaku 72 jam) di <strong>Email Pribadi</strong> atau Email Kerja.</li>
            <li>Masuk menggunakan alamat email terdaftar (mendukung <code>@dutamedia.com</code> maupun Gmail aktif).</li>
            <li>Buka <strong>Profil Saya → Hubungkan Telegram → Start</strong> untuk menerima pengingat &amp; status kendala seketika.</li>
          </ul>
        </div>
      </div>
    </div>

    <div class="foot">
      <span><strong>Masa Uji Coba Bulan ke-1:</strong> Rapor terlihat sebagai pembelajaran bersama &amp; belum dipakai untuk sanksi resmi.</span>
      <span>Bantuan: HRGA / Admin Sistem (admin@dutamedia.com) · dutamedia.com</span>
    </div>
  </div>
  </body></html>`;

  renderHtmlToPng(info1Html, path.join(INFOGRAFIK_DIR, 'Infografis-Panduan-Harian-Karyawan-dan-Magang.png'), 1120, 980);
  renderHtmlToPdf(info1Html, path.join(INFOGRAFIK_DIR, 'Infografis-Panduan-Harian-Karyawan-dan-Magang.pdf'));

  // Infografis 2 — Atasan, PM, HRGA, & Pimpinan
  const info2Html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><style>${infoCss}</style></head><body>
  <div class="sheet">
    <div class="hero">
      <div class="hero-left">
        <div class="hero-logo">WP</div>
        <div>
          <h1>Panduan Cepat Pengawasan WorkPulse</h1>
          <p>Untuk Supervisor, Technical Lead, Project Manager, Kepala Divisi, HRGA, &amp; Direktur — CV CIPTA DUTA TEKNOLOGI</p>
        </div>
      </div>
      <div class="hero-pill">
        <strong>Rutinitas ≤ 10 Menit/Hari</strong>
        Berbasis Bukti · Hemat Waktu · Transparan
      </div>
    </div>

    <div class="content">
      <!-- Bagian 1: Rutinitas Harian 10 Menit -->
      <div>
        <div class="sec-title">1. Rutinitas Harian Atasan (Cukup ≤ 10 Menit per Hari)</div>
        <div class="grid-3">
          <div class="card mint">
            <span class="time">Langkah 1 · Pagi / Siang (3 Menit)</span>
            <h3>Antrean Blocker &amp; Penuaan</h3>
            <p>Buka <strong>Antrean Blocker</strong> untuk menanggapi kendala tim sebelum batas waktu terlewati. Gunakan <strong>Jeda Sah</strong> jika menunggu pihak luar, <strong>Alihkan PIC</strong> bila perlu, atau <strong>Undang Rekan Bantu</strong> (maks. 3 orang).</p>
          </div>
          <div class="card blue">
            <span class="time">Langkah 2 · Sore / Pagi Berikutnya (5 Menit)</span>
            <h3>Pemeriksaan Poin Tim</h3>
            <p>Semua tugas 1 karyawan tampil dalam <strong>1 kartu gabungan</strong> lengkap dengan bukti <em>Before–After</em>. Klik <strong>Setujui Sekaligus</strong> jika wajar, atau revisi bobot (+ centang <strong>Simpan ke Contoh Acuan Divisi</strong>).</p>
          </div>
          <div class="card">
            <span class="time">Langkah 3 · Mingguan / Sesuai Kebutuhan (2 Menit)</span>
            <h3>Review Koreksi &amp; Coaching</h3>
            <p>Tinjau <strong>Koreksi Material</strong>, ajuan <strong>0 Komitmen</strong>, serta <strong>Klarifikasi Poin (2 Hari Kerja)</strong>. Catat pembinaan resmi pada <strong>Catatan Coaching</strong> agar riwayat bimbingan terdokumentasi rapi.</p>
          </div>
        </div>
      </div>

      <!-- Bagian 2: Rekap Tim, Penyesuaian Poin, & Integritas -->
      <div>
        <div class="sec-title">2. Membaca Rekap Poin Tim, Penyesuaian Manual, &amp; Peringatan Integritas</div>
        <div class="grid-3">
          <div class="card">
            <h3>Rekap Poin &amp; Beban Kerja Tim</h3>
            <ul>
              <li>Urut alfabetis per divisi — <strong>bukan peringkat adu skor (#1, #2, #3)</strong>.</li>
              <li>Lihat kolom <strong>Komposisi Bobot (Low–Very High)</strong> untuk membaca beban kerja nyata (didukung pantauan kendala di <strong>Pulse Dashboard</strong>).</li>
              <li>Tutup Buku Bulanan dikunci otomatis <strong>Hari Kerja ke-3 bulan berikutnya</strong>.</li>
            </ul>
          </div>
          <div class="card amber">
            <h3>Penyesuaian Poin Manual (±30 / ±20)</h3>
            <ul>
              <li><strong>Head/Atasan:</strong> ±30 poin · <strong>PM Proyek:</strong> ±20 poin · <strong>Direktur:</strong> &gt; ±30 poin.</li>
              <li>Wajib <strong>terikat objek pekerjaan</strong>, wajib kategori + alasan tertulis (min. 15 karakter), &amp; berkuota bulanan.</li>
              <li><strong>Anti Self-Approval:</strong> dilarang menyetujui atau mengubah poin sendiri.</li>
            </ul>
          </div>
          <div class="card mint">
            <h3>Peringatan Integritas &amp; Keputusan -50</h3>
            <ul>
              <li>Sistem <strong>tidak pernah memotong otomatis</strong> peringatan integritas (<em>Indikasi Risiko Disembunyikan</em>, pecah tugas <code>Low</code>, dll.).</li>
              <li>Head dapat klik <strong>Tutup Peringatan (Wajar) = 0</strong>, tetapkan <strong>-20 / -25</strong>, atau ajukan <strong>-50 ke Direktur</strong>.</li>
              <li>Karyawan selalu memiliki hak <strong>Klarifikasi 2 Hari Kerja</strong>.</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Bagian 3: 3 Mode AI, HRGA Satu Pintu, & Saluran Notifikasi -->
      <div class="grid-2">
        <div class="card blue">
          <h3>3. Tiga Mode Layanan AI (Opsional) &amp; Contoh Bobot</h3>
          <ul>
            <li><strong>Mode 1 (Manual Penuh — Bawaan):</strong> 100% aturan pasti tanpa bergantung AI.</li>
            <li><strong>Mode 1 + Uji Bayangan (Shadow Mode):</strong> ukur <strong>Akurasi Nyata AI vs Atasan</strong> di Kartu 3 (<code>/admin/ai-settings</code>) selama 2–4 minggu tanpa memengaruhi tampilan karyawan.</li>
            <li><strong>Mode 2 (Rekomendasi AI):</strong> aktifkan hanya setelah seluruh <strong>8/8 divisi Siap Contoh</strong> &amp; akurasi nyata stabil <strong>≥ 85%</strong>. <em>Very High</em>, <em>Laporan Lembur</em>, &amp; pilihan berbeda tetap diperiksa atasan.</li>
            <li><strong>Spanduk Kuning Gangguan AI:</strong> otomatis mengalihkan semua tugas ke pemeriksaan manual tanpa poin hilang.</li>
          </ul>
        </div>
        <div class="card mint">
          <h3>4. Administrasi Satu Pintu HRGA &amp; Saluran Notifikasi</h3>
          <ul>
            <li><strong>Pencatatan Cuti Resmi:</strong> dicatat satu pintu oleh HRGA/Direktur/Admin (karyawan melihat riwayat <em>hanya baca</em> di <strong>Riwayat Saya</strong>).</li>
            <li><strong>Jadwal Shift Ops &amp; Infra:</strong> Head Ops kirim jadwal libur pengganti mingguan tiap Jumat sore → HRGA catat di <strong>Manajemen Dispensasi</strong> kategori <strong>Libur Pengganti Jadwal Shift</strong> (otomatis menghapus Tidak Lapor &amp; membatalkan pengurangan poin).</li>
            <li><strong>Kelola Akun &amp; Struktur:</strong> isi <strong>Email Pribadi</strong> untuk undangan aktivasi, atur status <strong>Masa Percobaan (Probation)</strong>, <strong>Reviewer Sementara</strong>, &amp; <strong>16 PIC Kategori Blocker</strong>.</li>
            <li><strong>Saluran Notifikasi:</strong> atur Email (SMTP/Brevo/Resend), Bot Telegram, &amp; <strong>Matriks 12 Pemicu</strong> di <code>/admin/notifications</code>.</li>
          </ul>
        </div>
      </div>
    </div>

    <div class="foot">
      <span><strong>Prinsip Tata Kelola:</strong> Jujur melapor kendala tidak dihukum · Keputusan akhir tetap di tangan manusia · Riwayat tercatat permanen.</span>
      <span>CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA) · WorkPulse Final Launch</span>
    </div>
  </div>
  </body></html>`;

  renderHtmlToPng(info2Html, path.join(INFOGRAFIK_DIR, 'Infografis-Panduan-Pengawasan-Atasan-HRGA-dan-PM.png'), 1120, 920);
  renderHtmlToPdf(info2Html, path.join(INFOGRAFIK_DIR, 'Infografis-Panduan-Pengawasan-Atasan-HRGA-dan-PM.pdf'));
  console.log('✓ 2 infografis sosialisasi (.png & .pdf) berhasil dicetak ke:', INFOGRAFIK_DIR);
}

// ============================================================================
// 3. KONVERTER MARKDOWN -> HTML A4 PROFESIONAL -> PDF
// ============================================================================

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderInlineMarkdown(text) {
  let s = escapeHtml(text);
  // Inline code
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold + italic
  s = s.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold (izinkan *italic* di dalam **bold**)
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic
  s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
  // Links [label](url)
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  return s;
}

function stripMarkdownForToc(text) {
  return String(text).replace(/`([^`]+)`/g, '$1').replace(/\*\*/g, '').replace(/\*/g, '');
}

function markdownToHtml(mdContent, baseDir) {
  const lines = mdContent.replace(/\r\n/g, '\n').split('\n');
  const htmlParts = [];
  const tocItems = [];
  let i = 0;
  let inCode = false;
  let codeBuf = [];

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code blocks
    if (line.trim().startsWith('```')) {
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        htmlParts.push(`<pre class="code-block"><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        inCode = false;
      }
      i++;
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      i++;
      continue;
    }

    // Slot gambar HTML comment -> kotak penanda rapi jika gambar belum diisi
    const slotMatch = line.match(/<!--\s*SLOT-GAMBAR:\s*(.+?)\s*-->/);
    if (slotMatch) {
      const slotInfo = slotMatch[1].trim();
      const [fileRef, ...descParts] = slotInfo.split('|').map((x) => x.trim());
      const desc = descParts.join(' — ') || fileRef;
      const candidatePath = path.resolve(baseDir, fileRef);
      if (fileRef && /\.(png|jpg|jpeg|webp)$/i.test(fileRef) && fs.existsSync(candidatePath)) {
        const imgUrl = pathToFileURL(candidatePath).href;
        htmlParts.push(
          `<figure class="doc-figure"><img src="${imgUrl}" alt="${escapeHtml(desc)}" /><figcaption>${escapeHtml(desc)}</figcaption></figure>`,
        );
      } else {
        htmlParts.push(
          `<div class="slot-box"><span class="slot-tag">SLOT TANGKAPAN LAYAR FINAL</span><div class="slot-title">${escapeHtml(desc)}</div><div class="slot-file">Berkas target: <code>${escapeHtml(fileRef)}</code> (dimasukkan otomatis saat cetak ulang final Siklus 7.6)</div></div>`,
        );
      }
      i++;
      continue;
    }

    // Markdown image ![alt](relpath)
    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const alt = imgMatch[1].trim();
      const relSrc = imgMatch[2].trim();
      const absSrc = path.resolve(baseDir, relSrc);
      if (fs.existsSync(absSrc)) {
        htmlParts.push(
          `<figure class="doc-figure"><img src="${pathToFileURL(absSrc).href}" alt="${escapeHtml(alt)}" /><figcaption>${escapeHtml(alt)}</figcaption></figure>`,
        );
      } else {
        htmlParts.push(`<div class="slot-box">Gambar belum ditemukan: <code>${escapeHtml(relSrc)}</code></div>`);
      }
      i++;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      htmlParts.push('<hr class="sep" />');
      i++;
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const title = hMatch[2].trim();
      const id = `sec-${tocItems.length + 1}`;
      if (level === 2) {
        tocItems.push({ id, title });
      }
      htmlParts.push(`<h${level} id="${id}">${renderInlineMarkdown(title)}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      htmlParts.push(
        `<blockquote class="callout">${quoteLines.map((q) => renderInlineMarkdown(q)).join('<br/>')}</blockquote>`,
      );
      continue;
    }

    // Markdown table
    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())
    ) {
      const parseCells = (row) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseCells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseCells(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInlineMarkdown(h)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${renderInlineMarkdown(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      htmlParts.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      htmlParts.push(`<ul>${items.map((it) => `<li>${renderInlineMarkdown(it)}</li>`).join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      htmlParts.push(`<ol>${items.map((it) => `<li>${renderInlineMarkdown(it)}</li>`).join('')}</ol>`);
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !lines[i].trim().startsWith('|') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('<!--') &&
      !/^!\[/.test(lines[i].trim()) &&
      !/^---+$/.test(lines[i].trim()) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    htmlParts.push(`<p>${renderInlineMarkdown(paraLines.join(' '))}</p>`);
  }

  return { bodyHtml: htmlParts.join('\n'), tocItems };
}

function renderMarkdownDocToPdf(mdPath, outPdfPath, meta) {
  const mdContent = fs.readFileSync(mdPath, 'utf8');
  const { bodyHtml, tocItems } = markdownToHtml(mdContent, path.dirname(mdPath));
  const tocHtml =
    tocItems.length > 0
      ? `<div class="toc-box">
          <div class="toc-title">Daftar Isi Dokumen</div>
          <ol class="toc-list">${tocItems
            .map((t) => `<li><a href="#${t.id}">${escapeHtml(stripMarkdownForToc(t.title))}</a></li>`)
            .join('')}</ol>
        </div>`
      : '';

  const fullHtml = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><style>
    @page {
      size: A4 portrait;
      margin: 18mm 15mm 18mm 15mm;
      @top-left {
        content: "WorkPulse — CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA)";
        font-family: 'Segoe UI', Arial, sans-serif;
        font-size: 8.5pt;
        color: #64748B;
      }
      @top-right {
        content: "${escapeHtml(meta.docCode)}";
        font-family: 'Segoe UI', Arial, sans-serif;
        font-size: 8.5pt;
        font-weight: 700;
        color: #065F46;
      }
      @bottom-left {
        content: "Dokumen Resmi Operasional WorkPulse · ${escapeHtml(meta.dateLabel)}";
        font-family: 'Segoe UI', Arial, sans-serif;
        font-size: 8pt;
        color: #64748B;
      }
      @bottom-right {
        content: "Halaman " counter(page) " dari " counter(pages);
        font-family: 'Segoe UI', Arial, sans-serif;
        font-size: 8.5pt;
        font-weight: 600;
        color: #334155;
      }
    }
    @page :first {
      @top-left { content: none; }
      @top-right { content: none; }
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      color: #0F172A;
      font-size: 9.8pt;
      line-height: 1.56;
      margin: 0;
    }
    .cover-banner {
      background: linear-gradient(135deg, #064E3B 0%, #065F46 65%, #047857 100%);
      color: #FFFFFF;
      border-radius: 14px;
      padding: 22px 26px;
      margin-bottom: 18px;
    }
    .cover-top { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; }
    .cover-logo {
      width: 48px; height: 48px; border-radius: 12px;
      background: #FFFFFF; color: #065F46;
      font-weight: 900; font-size: 20px;
      display: flex; align-items: center; justify-content: center;
    }
    .cover-org { font-size: 10pt; font-weight: 700; color: #A7F3D0; letter-spacing: 0.4px; }
    .cover-title { font-size: 18pt; font-weight: 900; line-height: 1.25; margin: 2px 0 0; color: #FFFFFF; }
    .cover-sub { font-size: 10pt; color: #ECFDF5; margin-top: 6px; }
    .cover-meta {
      margin-top: 12px; padding-top: 10px;
      border-top: 1px solid rgba(255,255,255,0.28);
      display: flex; justify-content: space-between;
      font-size: 8.5pt; color: #D1FAE5;
    }
    .toc-box {
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-left: 4px solid #065F46;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 18px;
      break-inside: avoid;
    }
    .toc-title { font-weight: 800; font-size: 10.5pt; color: #064E3B; margin-bottom: 6px; }
    .toc-list { margin: 0; padding-left: 20px; columns: 2; column-gap: 24px; font-size: 9pt; }
    .toc-list li { margin-bottom: 3px; break-inside: avoid; }
    .toc-list a { color: #0F172A; text-decoration: none; }
    h1 { display: none; }
    h2 {
      font-size: 13pt; font-weight: 800; color: #064E3B;
      border-bottom: 2px solid #065F46;
      padding-bottom: 4px; margin: 20px 0 10px;
      break-after: avoid;
    }
    h3 {
      font-size: 10.8pt; font-weight: 800; color: #0F172A;
      margin: 14px 0 6px;
      break-after: avoid;
    }
    h4 {
      font-size: 10pt; font-weight: 700; color: #065F46;
      margin: 10px 0 4px;
      break-after: avoid;
    }
    p { margin: 0 0 8px; }
    ul, ol { margin: 0 0 10px; padding-left: 20px; }
    li { margin-bottom: 4px; }
    code {
      font-family: Consolas, 'Courier New', monospace;
      font-size: 8.8pt;
      background: #F1F5F9;
      color: #065F46;
      padding: 1px 4px;
      border-radius: 4px;
    }
    .code-block {
      background: #0F172A; color: #E2E8F0;
      padding: 10px 12px; border-radius: 8px;
      font-size: 8.3pt; line-height: 1.45;
      overflow-x: auto; margin: 10px 0;
      break-inside: avoid;
    }
    .code-block code { background: transparent; color: #E2E8F0; padding: 0; }
    .callout {
      margin: 10px 0 12px;
      padding: 10px 14px;
      background: #ECFDF5;
      border-left: 4px solid #065F46;
      border-radius: 6px;
      font-size: 9.3pt;
      color: #064E3B;
      break-inside: avoid;
    }
    .table-wrap { margin: 10px 0 14px; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.6pt;
      line-height: 1.42;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th {
      background: #065F46; color: #FFFFFF;
      text-align: left; font-weight: 700;
      padding: 6px 8px; border: 1px solid #064E3B;
    }
    td {
      padding: 6px 8px; border: 1px solid #CBD5E1;
      vertical-align: top;
    }
    tbody tr:nth-child(even) td { background: #F8FAFC; }
    .doc-figure {
      margin: 12px 0 16px;
      padding: 8px;
      border: 1px solid #CBD5E1;
      border-radius: 10px;
      background: #FFFFFF;
      text-align: center;
      break-inside: avoid;
    }
    .doc-figure img {
      max-width: 100%;
      max-height: 225mm;
      height: auto;
      border-radius: 6px;
      display: block;
      margin: 0 auto;
    }
    .doc-figure figcaption {
      margin-top: 6px;
      font-size: 8.5pt;
      font-weight: 600;
      color: #475569;
    }
    .slot-box {
      margin: 10px 0 12px;
      padding: 10px 14px;
      border: 1.5px dashed #065F46;
      border-radius: 8px;
      background: #F0FDF4;
      break-inside: avoid;
    }
    .slot-tag {
      display: inline-block;
      background: #065F46; color: #FFFFFF;
      font-size: 7.5pt; font-weight: 800;
      padding: 2px 7px; border-radius: 4px;
      margin-bottom: 4px;
    }
    .slot-title { font-size: 9.2pt; font-weight: 700; color: #064E3B; }
    .slot-file { font-size: 8.2pt; color: #475569; margin-top: 2px; }
    hr.sep { border: none; border-top: 1px solid #E2E8F0; margin: 14px 0; }
    a { color: #065F46; text-decoration: none; }
  </style></head><body>
    <div class="cover-banner">
      <div class="cover-top">
        <div class="cover-logo">WP</div>
        <div>
          <div class="cover-org">CV CIPTA DUTA TEKNOLOGI (DUTAMEDIA)</div>
          <div class="cover-title">${escapeHtml(meta.title)}</div>
        </div>
      </div>
      <div class="cover-sub">${escapeHtml(meta.subtitle)}</div>
      <div class="cover-meta">
        <span>Kode Dokumen: ${escapeHtml(meta.docCode)}</span>
        <span>Ruko Permata Tunggulwulung, Kota Malang · dutamedia.com</span>
        <span>${escapeHtml(meta.dateLabel)}</span>
      </div>
    </div>
    ${tocHtml}
    ${bodyHtml}
  </body></html>`;

  renderHtmlToPdf(fullHtml, outPdfPath);
  console.log(`✓ PDF dicetak: ${path.relative(REPO_ROOT, outPdfPath)}`);
}

function renderDiagramDocumentPdf() {
  const mdPath = path.join(DIAGRAM_DIR, 'Dokumen-Diagram-Teknis-WorkPulse.md');
  const pdfPath = path.join(DIAGRAM_DIR, 'Dokumen-Diagram-Teknis-WorkPulse.pdf');
  if (!fs.existsSync(mdPath)) {
    console.warn('! Melewati PDF diagram (Markdown belum ada):', mdPath);
    return;
  }
  renderMarkdownDocToPdf(mdPath, pdfPath, {
    docCode: 'WP-DOC-TECH-2026',
    title: 'Dokumen Diagram Teknis Sistem WorkPulse',
    subtitle: 'DFD Level 0 & Level 1 · Arsitektur Produksi 24 Jam · ERD 41 Tabel (3 Domain) · Alur Persetujuan Poin 3 Mode',
    dateLabel: 'Desember 2026 (Pasca-Fase 6)',
  });
}

function renderManualPdfs() {
  const manuals = [
    {
      md: path.join(MANUAL_DIR, 'Buku-Panduan-WorkPulse-Karyawan-dan-Magang.md'),
      pdf: path.join(MANUAL_DIR, 'Buku-Panduan-WorkPulse-Karyawan-dan-Magang.pdf'),
      docCode: 'WP-MANUAL-EMP-v1.0',
      title: 'Buku Panduan Penggunaan WorkPulse — Karyawan & Magang',
      subtitle: 'Panduan lengkap harian untuk Karyawan Tetap, Kontrak, Masa Percobaan (Probation), & Magang (PKL)',
      dateLabel: 'Desember 2026 (Final Launch)',
    },
    {
      md: path.join(MANUAL_DIR, 'Buku-Panduan-WorkPulse-Atasan-HRGA-dan-Pimpinan.md'),
      pdf: path.join(MANUAL_DIR, 'Buku-Panduan-WorkPulse-Atasan-HRGA-dan-Pimpinan.pdf'),
      docCode: 'WP-MANUAL-MGR-v1.0',
      title: 'Buku Panduan Pengawasan & Administrasi WorkPulse — Atasan, HRGA, & Pimpinan',
      subtitle: 'Panduan Supervisor, Technical Lead, Project Manager, Kepala Divisi, HRGA, Direktur, & Admin Sistem (termasuk Alasan 12 Aturan Utama)',
      dateLabel: 'Desember 2026 (Final Launch)',
    },
  ];

  for (const m of manuals) {
    if (!fs.existsSync(m.md)) {
      console.warn('! Melewati PDF manual (Markdown belum ada):', m.md);
      continue;
    }
    renderMarkdownDocToPdf(m.md, m.pdf, m);
  }
}

const args = new Set(process.argv.slice(2));
const runAll = args.size === 0 || args.has('--all');

if (runAll || args.has('--diagrams')) {
  generateTechnicalDiagrams();
  renderDiagramDocumentPdf();
}
if (runAll || args.has('--infographics')) {
  generateInfographics();
}
if (runAll || args.has('--manuals')) {
  renderManualPdfs();
}
