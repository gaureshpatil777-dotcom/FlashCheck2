import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from './env.js';

const { Pool } = pg;

function parsePoolConfig(rawUrl: string, useSsl: boolean): {
  connectionString: string;
  schema?: string;
} {
  try {
    const parsed = new URL(rawUrl);
    const schema = parsed.searchParams.get('schema') ?? undefined;
    if (schema) {
      parsed.searchParams.delete('schema');
    }
    if (useSsl && parsed.searchParams.has('sslmode')) {
      parsed.searchParams.delete('sslmode');
    }
    return { connectionString: parsed.toString(), schema };
  } catch {
    return { connectionString: rawUrl };
  }
}

const poolParams = parsePoolConfig(env.databaseUrl, env.databaseSsl);

export const pgPool = new Pool({
  connectionString: poolParams.connectionString,
  ...(poolParams.schema ? { options: `-c search_path=${poolParams.schema}` } : {}),
  ssl: env.databaseSsl
    ? { rejectUnauthorized: env.databaseSslRejectUnauthorized }
    : undefined,
  max: env.isProduction ? 5 : 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

const adapter = new PrismaPg(pgPool, poolParams.schema ? { schema: poolParams.schema } : undefined);

export const prisma = new PrismaClient({ adapter });

let initialized = false;

export async function initializeDatabase(): Promise<void> {
  if (initialized) return;
  await prisma.$queryRaw`SELECT 1`;
  initialized = true;
}

export async function reconnectDatabase(): Promise<void> {
  initialized = false;
  await initializeDatabase();
}

export async function closeDatabase(): Promise<void> {
  await prisma.$disconnect();
  await pgPool.end();
}

export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    initialized = true;
    return true;
  } catch {
    return false;
  }
}
