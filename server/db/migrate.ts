import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { getPool } from './pool';

dotenv.config();

export async function migrateDb(): Promise<void> {
  const dir = path.join(process.cwd(), 'server', 'db', 'migrations');
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const pool = getPool();
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  const applied = new Set((await pool.query('SELECT filename FROM schema_migrations')).rows.map((r) => r.filename as string));
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await pool.query(sql);
    await pool.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
    console.log(`[db] applied ${file}`);
  }
}

if (process.argv[1]?.includes('migrate.ts')) {
  migrateDb()
    .then(() => {
      console.log('[db] migrations complete');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[db] migration failed', err);
      process.exit(1);
    });
}
