import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { USER_ROLES } from '@flashcheck/shared';
import { STORAGE_PATHS } from '../config/env.js';
import { closeDatabase, initializeDatabase, prisma } from '../config/prisma.js';
import { recordAuditLog } from '../services/audit.service.js';
import { hashPassword } from '../utils/crypto.js';

export async function initAdmin(options: { closeOnFinish?: boolean } = {}): Promise<void> {
  const closeOnFinish = options.closeOnFinish ?? true;
  await initializeDatabase();

  const existingAdmin = await prisma.user.findFirst({
    where: { role: USER_ROLES.MANAGEMENT, isDemo: false },
  });

  if (existingAdmin) {
    console.log(
      `Initial institutional management account already exists (${existingAdmin.erpId} / ${existingAdmin.email}). Existing password was NOT modified.`,
    );
    if (closeOnFinish) await closeDatabase();
    return;
  }

  const email = (process.env.INIT_ADMIN_EMAIL ?? 'admin@institution.local').trim().toLowerCase();
  const erpId = (process.env.INIT_ADMIN_ERP_ID ?? 'ADM-LOCAL-0001').trim().toUpperCase();
  const fullName = (process.env.INIT_ADMIN_NAME ?? 'Institutional Administrator').trim();
  const providedPassword = process.env.INIT_ADMIN_PASSWORD?.trim();
  const generatedPassword =
    providedPassword && providedPassword.length >= 8
      ? providedPassword
      : `FC2-${crypto.randomBytes(9).toString('base64url')}!`;

  const existingIdentity = await prisma.user.findFirst({
    where: { OR: [{ email }, { erpId }] },
  });
  if (existingIdentity) {
    console.log(
      `User with ERP ID ${erpId} or email ${email} already exists. Existing password was NOT modified.`,
    );
    if (closeOnFinish) await closeDatabase();
    return;
  }

  const passwordHash = await hashPassword(generatedPassword);
  const created = await prisma.user.create({
    data: {
      erpId,
      email,
      fullName,
      passwordHash,
      role: USER_ROLES.MANAGEMENT,
      isActive: true,
      isDemo: false,
    },
  });

  await recordAuditLog({
    actorUserId: created.id,
    actorRole: USER_ROLES.MANAGEMENT,
    actorErpId: created.erpId,
    action: 'INIT_ADMIN_CREATED',
    targetType: 'User',
    targetId: created.id,
  });

  const summary = [
    'FlashCheck V2 — Initial Management Account',
    `Created At: ${new Date().toISOString()}`,
    `ERP ID: ${erpId}`,
    `Email: ${email}`,
    `Temporary Password: ${generatedPassword}`,
    'IMPORTANT: Change this password after first sign-in.',
  ].join('\n');

  try {
    const credFile = path.join(STORAGE_PATHS.data, 'INIT_CREDENTIALS.txt');
    fs.writeFileSync(credFile, summary, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Non-fatal on ephemeral filesystems
  }

  console.log(`\n${summary}\n`);
  if (closeOnFinish) await closeDatabase();
}

const entrypointPath = process.argv[1];
const isEntrypoint =
  typeof entrypointPath === 'string' &&
  entrypointPath.length > 0 &&
  pathToFileURL(path.resolve(entrypointPath)).href === import.meta.url;

if (isEntrypoint) {
  initAdmin().catch(async (error) => {
    console.error('Failed to initialize admin account:', error);
    await closeDatabase();
    process.exit(1);
  });
}
