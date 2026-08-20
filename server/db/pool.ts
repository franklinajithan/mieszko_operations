import dotenv from 'dotenv';
import { Pool, type PoolConfig } from 'pg';

dotenv.config();

let pool: Pool | null = null;

export function databaseUrl(): string {
  return process.env.DATABASE_URL || 'postgres://mieszko:mieszko@127.0.0.1:5433/mieszko';
}

export function useDbSsl(): boolean {
  return process.env.DB_SSL === 'true';
}

function connectionString(): string {
  let url = databaseUrl();
  if (!useDbSsl()) {
    url = url.replace(/[?&]sslmode=[^&]*/gi, '');
    url = url.replace(/\?&/, '?').replace(/[?&]$/, '');
  }
  return url;
}

export function postgresPoolConfig(): PoolConfig {
  return {
    connectionString: connectionString(),
    max: 10,
    ssl: useDbSsl() ? { rejectUnauthorized: false } : false,
  };
}

export function getPool(): Pool {
  if (!pool) {
    if (!useDbSsl()) {
      delete process.env.PGSSLMODE;
    }
    pool = new Pool(postgresPoolConfig());
  }
  return pool;
}

export async function dbReady(): Promise<boolean> {
  try {
    await getPool().query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
