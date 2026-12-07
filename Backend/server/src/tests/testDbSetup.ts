import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(currentDir, '../..');
const migrationSqlPath = path.join(
  serverRoot,
  'prisma',
  'migrations',
  '20261208000000_init',
  'migration.sql',
);

export async function createIsolatedTestEnv(): Promise<{
  schemaName: string;
  cleanup: () => Promise<void>;
}> {
  const baseUrl =
    process.env.TEST_DATABASE_URL ??
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/flashcheck';

  const schemaName = `fc_test_${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'flashcheck-test-'));

  const parsedUrl = new URL(baseUrl);
  parsedUrl.searchParams.set('schema', schemaName);

  process.env.NODE_ENV = 'test';
  process.env.VITEST = 'true';
  process.env.DATABASE_URL = parsedUrl.toString();
  process.env.STORAGE_DIR = tempStorageDir;
  process.env.SESSION_SECRET = 'test-session-secret-at-least-32-characters-long-1234';
  process.env.QR_SECRET = 'test-qr-hmac-secret-at-least-32-characters-long-5678';

  const adminPool = new Pool({ connectionString: baseUrl });
  await adminPool.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);
  await adminPool.query(`SET search_path TO "${schemaName}"`);

  const sql = fs.readFileSync(migrationSqlPath, 'utf8');
  await adminPool.query(sql);
  await adminPool.end();

  return {
    schemaName,
    cleanup: async () => {
      const cleanupPool = new Pool({ connectionString: baseUrl });
      try {
        await cleanupPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      } finally {
        await cleanupPool.end();
      }
      try {
        fs.rmSync(tempStorageDir, { recursive: true, force: true });
      } catch {
        // Ignore temp dir lock
      }
    },
  };
}
