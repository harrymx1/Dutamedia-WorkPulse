const { Pool } = require('pg');

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/markdown',
];

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB sesuai WORK_EVIDENCE_MAX_FILE_SIZE

const pool = new Pool({
  connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function setupStorage() {
  try {
    const bucketName = (process.env.STORAGE_BUCKET || 'workpulse-evidence').trim();
    console.log(`Menyiapkan Supabase Private Storage Bucket: ${bucketName}...`);

    const query = `
      INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      VALUES ($1, $1, false, $2, $3::text[])
      ON CONFLICT (id) DO UPDATE SET
        public = false,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types
      RETURNING id, name, public, file_size_limit, allowed_mime_types, created_at;
    `;

    const res = await pool.query(query, [bucketName, MAX_FILE_SIZE_BYTES, ALLOWED_MIME_TYPES]);
    console.log('Bucket berhasil dikonfigurasi:');
    console.log('  ID           :', res.rows[0].id);
    console.log('  Public Access:', res.rows[0].public ? 'AKTIF (Bahaya)' : 'NONAKTIF (Aman / Privat)');
    console.log('  Size Limit   :', Number(res.rows[0].file_size_limit) / 1024 / 1024, 'MB');
    console.log('  Allowed Mime :', res.rows[0].allowed_mime_types.join(', '));
  } catch (err) {
    console.error('Gagal menyiapkan storage bucket:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

setupStorage();
