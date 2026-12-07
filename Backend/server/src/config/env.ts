import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(currentDir, '../..');
export const MONOREPO_ROOT = path.resolve(SERVER_ROOT, '..');

// Load .env from monorepo root or server root in local development when present
for (const envCandidate of [path.join(MONOREPO_ROOT, '.env'), path.join(SERVER_ROOT, '.env')]) {
  if (fs.existsSync(envCandidate)) {
    dotenv.config({ path: envCandidate });
  }
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test' || Boolean(process.env.VITEST);
const isRender = Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL);

function resolveStorageDir(): string {
  const configured = process.env.STORAGE_DIR;
  if (!configured) {
    return path.join(SERVER_ROOT, 'storage');
  }
  return path.isAbsolute(configured) ? configured : path.resolve(SERVER_ROOT, configured);
}

export const STORAGE_ROOT = resolveStorageDir();
export const STORAGE_PATHS = {
  root: STORAGE_ROOT,
  data: path.join(STORAGE_ROOT, 'data'),
  uploads: path.join(STORAGE_ROOT, 'uploads'),
  exports: path.join(STORAGE_ROOT, 'exports'),
  backups: path.join(STORAGE_ROOT, 'backups'),
  logs: path.join(STORAGE_ROOT, 'logs'),
} as const;

export function ensureStorageDirectories(): void {
  for (const dirPath of Object.values(STORAGE_PATHS)) {
    try {
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }
    } catch {
      // Render or read-only ephemeral mounts should not crash startup if non-critical dirs fail
    }
  }
}

ensureStorageDirectories();

const PLACEHOLDER_PREFIX = 'replace-with-';

function isValidSecret(value: string | undefined): value is string {
  return Boolean(value && !value.startsWith(PLACEHOLDER_PREFIX) && value.trim().length >= 32);
}

function resolveDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    if (isProduction) {
      throw new Error(
        'Missing required environment variable DATABASE_URL in production. Provide a valid PostgreSQL connection string.',
      );
    }
    return 'postgresql://postgres:postgres@localhost:5432/flashcheck';
  }

  if (!raw.startsWith('postgres://') && !raw.startsWith('postgresql://')) {
    throw new Error(
      `Invalid DATABASE_URL protocol. FlashCheck V2 requires a PostgreSQL URL (postgresql://... or postgres://...).`,
    );
  }

  return raw;
}

function resolveSecrets(): { sessionSecret: string; qrSecret: string } {
  const envSession = process.env.SESSION_SECRET?.trim();
  const envQr = (process.env.QR_SECRET ?? process.env.QR_HMAC_SECRET)?.trim();

  if (isProduction) {
    if (!isValidSecret(envSession)) {
      throw new Error(
        'Missing or insecure SESSION_SECRET in production. Provide at least 32 random characters via environment variables.',
      );
    }
    if (!isValidSecret(envQr)) {
      throw new Error(
        'Missing or insecure QR_SECRET (or QR_HMAC_SECRET) in production. Provide at least 32 random characters via environment variables.',
      );
    }
    return { sessionSecret: envSession, qrSecret: envQr };
  }

  // Non-production convenience: allow ephemeral or local dev secrets without hardcoding static secrets
  if (isValidSecret(envSession) && isValidSecret(envQr)) {
    return { sessionSecret: envSession, qrSecret: envQr };
  }

  const secretsFile = path.join(STORAGE_PATHS.data, '.local-secrets.json');
  if (fs.existsSync(secretsFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(secretsFile, 'utf8')) as {
        sessionSecret?: string;
        qrSecret?: string;
        qrHmacSecret?: string;
      };
      const fileQr = parsed.qrSecret ?? parsed.qrHmacSecret;
      if (isValidSecret(parsed.sessionSecret) && isValidSecret(fileQr)) {
        return {
          sessionSecret: isValidSecret(envSession) ? envSession : parsed.sessionSecret,
          qrSecret: isValidSecret(envQr) ? envQr : fileQr,
        };
      }
    } catch {
      // Regenerate below
    }
  }

  const generated = {
    sessionSecret: isValidSecret(envSession) ? envSession : crypto.randomBytes(48).toString('hex'),
    qrSecret: isValidSecret(envQr) ? envQr : crypto.randomBytes(48).toString('hex'),
  };

  try {
    fs.writeFileSync(secretsFile, JSON.stringify(generated, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Ignore if storage/data is non-writable
  }

  return generated;
}

function resolveAllowedOrigins(): string[] {
  const origins = new Set<string>();

  const configuredClient = process.env.CLIENT_URL;
  if (configuredClient) {
    for (const part of configuredClient.split(',')) {
      const trimmed = part.trim().replace(/\/$/, '');
      if (trimmed) origins.add(trimmed);
    }
  }

  if (process.env.RENDER_EXTERNAL_URL) {
    origins.add(process.env.RENDER_EXTERNAL_URL.trim().replace(/\/$/, ''));
  }

  const port = Number(process.env.PORT ?? 4000);
  if (!isProduction) {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
    origins.add(`http://localhost:${port}`);
    origins.add(`http://127.0.0.1:${port}`);
  }

  return Array.from(origins);
}

const databaseUrl = resolveDatabaseUrl();
const secrets = resolveSecrets();
const allowLan = process.env.ALLOW_LAN === 'true';
const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? (isProduction || isRender || allowLan ? '0.0.0.0' : '127.0.0.1');

const isLocalDbHost =
  databaseUrl.includes('localhost') ||
  databaseUrl.includes('127.0.0.1') ||
  databaseUrl.includes('::1');

const databaseSsl =
  process.env.DATABASE_SSL === 'true' ||
  databaseUrl.includes('sslmode=require') ||
  databaseUrl.includes('render.com') ||
  ((isProduction || isRender) && !isLocalDbHost && process.env.DATABASE_SSL !== 'false');

export const env = {
  nodeEnv,
  isProduction,
  isTest,
  isRender,
  port,
  host,
  allowLan,
  clientUrl: (process.env.CLIENT_URL ?? process.env.RENDER_EXTERNAL_URL ?? 'http://localhost:5173').replace(
    /\/$/,
    '',
  ),
  allowedOrigins: resolveAllowedOrigins(),
  databaseUrl,
  databaseSsl,
  databaseSslRejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true',
  sessionSecret: secrets.sessionSecret,
  qrSecret: secrets.qrSecret,
  qrHmacSecret: secrets.qrSecret,
  sessionTtlHours: Math.max(1, Number(process.env.SESSION_TTL_HOURS ?? 12)),
  qrRotationSeconds: Math.max(5, Number(process.env.QR_ROTATION_SECONDS ?? 15)),
  seedDemoOnStartup: process.env.SEED_DEMO_ON_STARTUP === 'true',
} as const;
