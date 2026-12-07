import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { STORAGE_PATHS } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './audit.service.js';

export interface BackupMetadata {
  filename: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  engine: 'postgresql-snapshot';
  counts: {
    users: number;
    sessions: number;
    records: number;
  };
}

export interface SnapshotDocument {
  version: 2;
  engine: 'postgresql-snapshot';
  createdAt: string;
  sha256?: string;
  data: {
    applicationSettings: Awaited<ReturnType<typeof prisma.applicationSetting.findMany>>;
    classes: Awaited<ReturnType<typeof prisma.class.findMany>>;
    divisions: Awaited<ReturnType<typeof prisma.division.findMany>>;
    subjects: Awaited<ReturnType<typeof prisma.subject.findMany>>;
    users: Awaited<ReturnType<typeof prisma.user.findMany>>;
    teachers: Awaited<ReturnType<typeof prisma.teacher.findMany>>;
    students: Awaited<ReturnType<typeof prisma.student.findMany>>;
    enrollments: Awaited<ReturnType<typeof prisma.enrollment.findMany>>;
    teachingAssignments: Awaited<ReturnType<typeof prisma.teachingAssignment.findMany>>;
    attendanceSessions: Awaited<ReturnType<typeof prisma.attendanceSession.findMany>>;
    sessionRosters: Awaited<ReturnType<typeof prisma.sessionRoster.findMany>>;
    attendanceRecords: Awaited<ReturnType<typeof prisma.attendanceRecord.findMany>>;
    attendanceCorrections: Awaited<ReturnType<typeof prisma.attendanceCorrection.findMany>>;
    auditLogs: Awaited<ReturnType<typeof prisma.auditLog.findMany>>;
  };
}

function computeSnapshotChecksum(data: SnapshotDocument['data']): string {
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

export async function createLocalBackup(actor?: {
  userId: string;
  erpId: string;
  role: string;
  ipAddress?: string | null;
}): Promise<BackupMetadata & { snapshot: SnapshotDocument }> {
  const [
    applicationSettings,
    classes,
    divisions,
    subjects,
    users,
    teachers,
    students,
    enrollments,
    teachingAssignments,
    attendanceSessions,
    sessionRosters,
    attendanceRecords,
    attendanceCorrections,
    auditLogs,
  ] = await Promise.all([
    prisma.applicationSetting.findMany(),
    prisma.class.findMany(),
    prisma.division.findMany(),
    prisma.subject.findMany(),
    prisma.user.findMany(),
    prisma.teacher.findMany(),
    prisma.student.findMany(),
    prisma.enrollment.findMany(),
    prisma.teachingAssignment.findMany(),
    prisma.attendanceSession.findMany(),
    prisma.sessionRoster.findMany(),
    prisma.attendanceRecord.findMany(),
    prisma.attendanceCorrection.findMany(),
    prisma.auditLog.findMany(),
  ]);

  const data: SnapshotDocument['data'] = {
    applicationSettings,
    classes,
    divisions,
    subjects,
    users,
    teachers,
    students,
    enrollments,
    teachingAssignments,
    attendanceSessions,
    sessionRosters,
    attendanceRecords,
    attendanceCorrections,
    auditLogs,
  };

  const createdAt = new Date().toISOString();
  const sha256 = computeSnapshotChecksum(data);
  const snapshot: SnapshotDocument = {
    version: 2,
    engine: 'postgresql-snapshot',
    createdAt,
    sha256,
    data,
  };

  const serialized = JSON.stringify(snapshot, null, 2);
  const stamp = createdAt.replace(/[:.]/g, '-');
  const filename = `flashcheck_snapshot_${stamp}.json`;
  const destPath = path.join(STORAGE_PATHS.backups, filename);

  // Best-effort local disk cache (note: Render free filesystem is ephemeral across restarts)
  try {
    fs.writeFileSync(destPath, serialized, 'utf8');
  } catch {
    // Ignore disk write failure on constrained environments; snapshot is still returned to caller
  }

  const metadata: BackupMetadata = {
    filename,
    createdAt,
    sizeBytes: Buffer.byteLength(serialized, 'utf8'),
    sha256,
    engine: 'postgresql-snapshot',
    counts: {
      users: users.length,
      sessions: attendanceSessions.length,
      records: attendanceRecords.length,
    },
  };

  if (actor) {
    await recordAuditLog({
      actorUserId: actor.userId,
      actorRole: actor.role,
      actorErpId: actor.erpId,
      action: 'BACKUP_CREATED',
      targetType: 'Database',
      targetId: filename,
      newState: metadata,
      ipAddress: actor.ipAddress,
    });
  }

  return { ...metadata, snapshot };
}

export function listLocalBackups(): BackupMetadata[] {
  try {
    if (!fs.existsSync(STORAGE_PATHS.backups)) return [];
    const files = fs.readdirSync(STORAGE_PATHS.backups).filter((f) => f.endsWith('.json'));
    return files
      .map((filename) => {
        const fullPath = path.join(STORAGE_PATHS.backups, filename);
        const raw = fs.readFileSync(fullPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<SnapshotDocument>;
        const stats = fs.statSync(fullPath);
        return {
          filename,
          createdAt: parsed.createdAt ?? stats.mtime.toISOString(),
          sizeBytes: stats.size,
          sha256: parsed.sha256 ?? '',
          engine: 'postgresql-snapshot' as const,
          counts: {
            users: parsed.data?.users?.length ?? 0,
            sessions: parsed.data?.attendanceSessions?.length ?? 0,
            records: parsed.data?.attendanceRecords?.length ?? 0,
          },
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export function readSnapshotFile(filename: string): SnapshotDocument {
  const safeName = path.basename(filename);
  if (safeName !== filename || !safeName.endsWith('.json')) {
    throw new AppError(400, 'Invalid snapshot filename', 'INVALID_BACKUP_FILENAME');
  }

  const fullPath = path.join(STORAGE_PATHS.backups, safeName);
  if (!fs.existsSync(fullPath)) {
    throw new AppError(
      404,
      'Snapshot file not found on ephemeral disk. Upload a previously downloaded JSON snapshot to restore.',
      'BACKUP_NOT_FOUND',
    );
  }

  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as SnapshotDocument;
  } catch {
    throw new AppError(400, 'Corrupted snapshot JSON file', 'CORRUPT_BACKUP');
  }
}

export async function restoreSnapshotDocument(
  snapshot: SnapshotDocument,
  sourceLabel: string,
  actor?: {
    userId: string;
    erpId: string;
    role: string;
    ipAddress?: string | null;
  },
): Promise<{ restoredFrom: string }> {
  if (!snapshot || snapshot.version !== 2 || !snapshot.data) {
    throw new AppError(400, 'Invalid FlashCheck V2 snapshot format', 'CORRUPT_BACKUP');
  }

  if (snapshot.sha256) {
    const actual = computeSnapshotChecksum(snapshot.data);
    if (actual !== snapshot.sha256) {
      throw new AppError(
        400,
        'Snapshot integrity check failed (SHA-256 mismatch).',
        'BACKUP_CHECKSUM_MISMATCH',
      );
    }
  }

  const d = snapshot.data;

  await prisma.$transaction(async (tx) => {
    await tx.attendanceCorrection.deleteMany();
    await tx.attendanceRecord.deleteMany();
    await tx.sessionRoster.deleteMany();
    await tx.attendanceSession.deleteMany();
    await tx.enrollment.deleteMany();
    await tx.teachingAssignment.deleteMany();
    await tx.student.deleteMany();
    await tx.teacher.deleteMany();
    await tx.division.deleteMany();
    await tx.class.deleteMany();
    await tx.subject.deleteMany();
    await tx.notification.deleteMany();
    await tx.authSession.deleteMany();
    await tx.auditLog.deleteMany();
    await tx.user.deleteMany();
    await tx.applicationSetting.deleteMany();

    if (d.applicationSettings.length > 0) {
      await tx.applicationSetting.createMany({ data: d.applicationSettings });
    }
    if (d.classes.length > 0) {
      await tx.class.createMany({ data: d.classes });
    }
    if (d.divisions.length > 0) {
      await tx.division.createMany({ data: d.divisions });
    }
    if (d.subjects.length > 0) {
      await tx.subject.createMany({ data: d.subjects });
    }
    if (d.users.length > 0) {
      await tx.user.createMany({ data: d.users });
    }
    if (d.teachers.length > 0) {
      await tx.teacher.createMany({ data: d.teachers });
    }
    if (d.students.length > 0) {
      await tx.student.createMany({ data: d.students });
    }
    if (d.enrollments.length > 0) {
      await tx.enrollment.createMany({ data: d.enrollments });
    }
    if (d.teachingAssignments.length > 0) {
      await tx.teachingAssignment.createMany({ data: d.teachingAssignments });
    }
    if (d.attendanceSessions.length > 0) {
      await tx.attendanceSession.createMany({ data: d.attendanceSessions });
    }
    if (d.sessionRosters.length > 0) {
      await tx.sessionRoster.createMany({ data: d.sessionRosters });
    }
    if (d.attendanceRecords.length > 0) {
      await tx.attendanceRecord.createMany({ data: d.attendanceRecords });
    }
    if (d.attendanceCorrections.length > 0) {
      await tx.attendanceCorrection.createMany({ data: d.attendanceCorrections });
    }
    if (d.auditLogs.length > 0) {
      await tx.auditLog.createMany({ data: d.auditLogs });
    }

    if (actor) {
      await recordAuditLog(
        {
          actorUserId: actor.userId,
          actorRole: actor.role,
          actorErpId: actor.erpId,
          action: 'BACKUP_RESTORED',
          targetType: 'Database',
          targetId: sourceLabel,
          newState: { restoredFrom: sourceLabel },
          ipAddress: actor.ipAddress,
        },
        tx,
      );
    }
  });

  return { restoredFrom: sourceLabel };
}

export async function restoreLocalBackup(
  filename: string,
  actor?: {
    userId: string;
    erpId: string;
    role: string;
    ipAddress?: string | null;
  },
): Promise<{ restoredFrom: string }> {
  const snapshot = readSnapshotFile(filename);
  return restoreSnapshotDocument(snapshot, filename, actor);
}
