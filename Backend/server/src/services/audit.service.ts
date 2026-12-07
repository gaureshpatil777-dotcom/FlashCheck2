import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../config/prisma.js';

export interface AuditInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  actorErpId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  previousState?: unknown;
  newState?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
}

type DbExecutor = Prisma.TransactionClient | typeof prisma;

export async function recordAuditLog(
  input: AuditInput,
  db: DbExecutor = prisma,
): Promise<void> {
  await db.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      actorRole: input.actorRole ?? null,
      actorErpId: input.actorErpId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      previousState: input.previousState !== undefined ? JSON.stringify(input.previousState) : null,
      newState: input.newState !== undefined ? JSON.stringify(input.newState) : null,
      reason: input.reason ?? null,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
