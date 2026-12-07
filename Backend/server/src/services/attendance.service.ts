import crypto from 'node:crypto';
import {
  ATTENDANCE_STATUSES,
  MARK_METHODS,
  QR_SCAN_ERROR_CODES,
  ROSTER_STATUSES,
  SESSION_STATUSES,
  SOCKET_EVENTS,
  type ActivityFeedItemDTO,
  type AttendanceStatus,
  type MarkMethod,
  type RosterItemDTO,
  type RosterStatus,
  type SessionStatus,
  type SessionSummaryDTO,
} from '@flashcheck/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { getSocketServer } from '../sockets/io.js';
import { generateQrNonce, verifyQrTokenSignature } from '../utils/crypto.js';
import { calculateDistanceMeters, isValidCoordinatePair } from '../utils/geo.js';
import { recordAuditLog } from './audit.service.js';
import { createNotification } from './notification.service.js';
import {
  getCurrentSessionQr,
  startQrRotation,
  stopQrRotation,
} from './qrRotation.service.js';

export interface SessionSnapshot {
  summary: SessionSummaryDTO;
  roster: RosterItemDTO[];
  activity: ActivityFeedItemDTO[];
}

export async function getOrCreateAppSettings() {
  const existing = await prisma.applicationSetting.findUnique({ where: { id: 'default' } });
  if (existing) return existing;
  return prisma.applicationSetting.create({
    data: {
      id: 'default',
      qrRotationSeconds: env.qrRotationSeconds,
    },
  });
}

export async function buildSessionSnapshot(sessionId: string): Promise<SessionSnapshot> {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: {
      class: true,
      division: true,
      subject: true,
      teacher: { include: { user: true } },
      rosters: {
        include: {
          student: { include: { user: true } },
        },
        orderBy: {
          student: { erpId: 'asc' },
        },
      },
      attendanceRecords: {
        include: {
          student: { include: { user: true } },
        },
        orderBy: { markedAt: 'desc' },
        take: 25,
      },
    },
  });

  if (!session) {
    throw new AppError(404, 'Attendance session not found', 'SESSION_NOT_FOUND');
  }

  let present = 0;
  let pending = 0;
  let absent = 0;
  let excused = 0;

  const roster: RosterItemDTO[] = session.rosters.map((entry) => {
    if (entry.status === ROSTER_STATUSES.PRESENT) present += 1;
    else if (entry.status === ROSTER_STATUSES.PENDING) pending += 1;
    else if (entry.status === ROSTER_STATUSES.ABSENT) absent += 1;
    else if (entry.status === ROSTER_STATUSES.EXCUSED) excused += 1;

    return {
      id: entry.id,
      studentId: entry.studentId,
      erpId: entry.student.erpId,
      fullName: entry.student.user.fullName,
      rollNumber: entry.student.rollNumber,
      status: entry.status as RosterStatus,
      markedMethod: (entry.markedMethod as MarkMethod | null) ?? null,
      markedAt: entry.markedAt ? entry.markedAt.toISOString() : null,
      overrideReason: entry.overrideReason ?? null,
    };
  });

  const total = roster.length;
  const attendancePercentage =
    total > 0 ? Math.round(((present + excused) / total) * 1000) / 10 : 0;

  const summary: SessionSummaryDTO = {
    id: session.id,
    sessionCode: session.sessionCode,
    status: session.status as SessionStatus,
    room: session.room,
    qrRotationIntervalSec: session.qrRotationIntervalSec,
    startedAt: session.startedAt.toISOString(),
    closedAt: session.closedAt ? session.closedAt.toISOString() : null,
    finalizedAt: session.finalizedAt ? session.finalizedAt.toISOString() : null,
    classInfo: {
      id: session.class.id,
      code: session.class.code,
      name: session.class.name,
      semester: session.class.semester,
    },
    divisionInfo: {
      id: session.division.id,
      name: session.division.name,
      code: session.division.code,
    },
    subjectInfo: {
      id: session.subject.id,
      code: session.subject.code,
      name: session.subject.name,
    },
    teacherInfo: {
      id: session.teacher.id,
      fullName: session.teacher.user.fullName,
      erpId: session.teacher.erpId,
    },
    counts: {
      total,
      present,
      pending,
      absent,
      excused,
      attendancePercentage,
    },
  };

  const activity: ActivityFeedItemDTO[] = session.attendanceRecords.map((record) => ({
    id: record.id,
    studentId: record.studentId,
    erpId: record.student.erpId,
    fullName: record.student.user.fullName,
    status: record.status as AttendanceStatus,
    method: record.source as MarkMethod,
    timestamp: record.markedAt.toISOString(),
    note: record.note,
  }));

  return { summary, roster, activity };
}

function broadcastSessionSnapshot(sessionId: string, snapshot: SessionSnapshot): void {
  const io = getSocketServer();
  if (!io) return;
  io.to(`session:${sessionId}`).emit(SOCKET_EVENTS.ROSTER_UPDATED, snapshot);
}

export async function startAttendanceSession(params: {
  teacherUserId: string;
  actorErpId: string;
  teachingAssignmentId: string;
  room?: string;
  ipAddress?: string | null;
}) {
  const teacher = await prisma.teacher.findUnique({
    where: { userId: params.teacherUserId },
  });
  if (!teacher) {
    throw new AppError(403, 'Teacher profile not found', 'FORBIDDEN');
  }

  const assignment = await prisma.teachingAssignment.findUnique({
    where: { id: params.teachingAssignmentId },
    include: {
      class: true,
      division: true,
      subject: true,
    },
  });

  if (!assignment || !assignment.isActive) {
    throw new AppError(404, 'Teaching assignment not found or inactive', 'ASSIGNMENT_NOT_FOUND');
  }

  if (assignment.teacherId !== teacher.id) {
    throw new AppError(
      403,
      'You are not authorized to start a session for this class and subject.',
      'UNAUTHORIZED_ASSIGNMENT',
    );
  }

  const settings = await getOrCreateAppSettings();
  const eligibleEnrollments = await prisma.enrollment.findMany({
    where: {
      classId: assignment.classId,
      divisionId: assignment.divisionId,
      subjectId: assignment.subjectId,
      isActive: true,
      student: {
        user: { isActive: true },
      },
    },
    select: {
      studentId: true,
    },
  });

  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const sessionCode = `FC-${dateStamp}-${assignment.subject.code}-${assignment.division.code}-${randomSuffix}`;

  const session = await prisma.$transaction(async (tx) => {
    const created = await tx.attendanceSession.create({
      data: {
        sessionCode,
        teacherId: teacher.id,
        teachingAssignmentId: assignment.id,
        classId: assignment.classId,
        divisionId: assignment.divisionId,
        subjectId: assignment.subjectId,
        room: params.room ?? `Room ${assignment.division.code}-101`,
        status: SESSION_STATUSES.ACTIVE,
        qrRotationIntervalSec: settings.qrRotationSeconds,
        qrNonce: generateQrNonce(),
      },
    });

    if (eligibleEnrollments.length > 0) {
      await tx.sessionRoster.createMany({
        data: eligibleEnrollments.map((enrollment) => ({
          sessionId: created.id,
          studentId: enrollment.studentId,
          status: ROSTER_STATUSES.PENDING,
        })),
      });
    }

    await recordAuditLog(
      {
        actorUserId: params.teacherUserId,
        actorRole: 'TEACHER',
        actorErpId: params.actorErpId,
        action: 'SESSION_START',
        targetType: 'AttendanceSession',
        targetId: created.id,
        newState: {
          sessionCode: created.sessionCode,
          classId: assignment.classId,
          divisionId: assignment.divisionId,
          subjectId: assignment.subjectId,
          rosterCount: eligibleEnrollments.length,
        },
        ipAddress: params.ipAddress,
      },
      tx,
    );

    return created;
  });

  const qr = await startQrRotation(session.id);
  const snapshot = await buildSessionSnapshot(session.id);
  return { ...snapshot, qr };
}

export async function scanQrAttendance(params: {
  studentUserId: string;
  actorErpId: string;
  qrToken: string;
  idempotencyKey?: string;
  latitude?: number;
  longitude?: number;
  ipAddress?: string | null;
}) {
  const sigResult = verifyQrTokenSignature(params.qrToken);
  if (!sigResult.valid) {
    await recordAuditLog({
      actorUserId: params.studentUserId,
      actorRole: 'STUDENT',
      actorErpId: params.actorErpId,
      action: 'QR_SCAN_REJECTED',
      targetType: 'AttendanceSession',
      reason: `Signature verification failed: ${sigResult.reason}`,
      ipAddress: params.ipAddress,
    });
    throw new AppError(400, 'Invalid or tampered QR code.', QR_SCAN_ERROR_CODES.INVALID_QR);
  }

  const { payload } = sigResult;
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.exp < nowSec) {
    await recordAuditLog({
      actorUserId: params.studentUserId,
      actorRole: 'STUDENT',
      actorErpId: params.actorErpId,
      action: 'QR_SCAN_REJECTED',
      targetType: 'AttendanceSession',
      targetId: payload.sid,
      reason: 'QR token window expired',
      ipAddress: params.ipAddress,
    });
    throw new AppError(
      400,
      'Dynamic QR code has expired. Please scan the refreshed QR code.',
      QR_SCAN_ERROR_CODES.EXPIRED_QR,
    );
  }

  const student = await prisma.student.findUnique({
    where: { userId: params.studentUserId },
    include: { user: true },
  });

  if (!student || !student.user.isActive) {
    throw new AppError(
      403,
      'Student account is inactive or missing.',
      QR_SCAN_ERROR_CODES.ACCOUNT_INACTIVE,
    );
  }

  // Idempotency replay protection before status rejection so safe retries return consistent state
  if (params.idempotencyKey) {
    const existingByKey = await prisma.attendanceRecord.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
      include: {
        session: { include: { subject: true } },
      },
    });
    if (existingByKey) {
      if (existingByKey.studentId === student.id && existingByKey.sessionId === payload.sid) {
        return {
          status: 'VERIFIED' as const,
          alreadyProcessed: true,
          recordId: existingByKey.id,
          sessionId: existingByKey.sessionId,
          sessionCode: existingByKey.session.sessionCode,
          subjectName: existingByKey.session.subject.name,
          markedAt: existingByKey.markedAt.toISOString(),
          distanceMeters: existingByKey.distanceMeters,
        };
      }
      throw new AppError(409, 'Conflicting idempotency key.', QR_SCAN_ERROR_CODES.INVALID_QR);
    }
  }

  const session = await prisma.attendanceSession.findUnique({
    where: { id: payload.sid },
    include: {
      subject: true,
      class: true,
      division: true,
      teacher: { include: { user: true } },
    },
  });

  if (!session) {
    throw new AppError(404, 'Attendance session does not exist.', QR_SCAN_ERROR_CODES.INVALID_QR);
  }

  if (session.status !== SESSION_STATUSES.ACTIVE) {
    await recordAuditLog({
      actorUserId: params.studentUserId,
      actorRole: 'STUDENT',
      actorErpId: params.actorErpId,
      action: 'QR_SCAN_REJECTED',
      targetType: 'AttendanceSession',
      targetId: session.id,
      reason: `Session status is ${session.status}`,
      ipAddress: params.ipAddress,
    });
    throw new AppError(
      409,
      'This attendance session has already been closed.',
      QR_SCAN_ERROR_CODES.SESSION_CLOSED,
    );
  }

  if (session.qrNonce !== payload.nonce) {
    await recordAuditLog({
      actorUserId: params.studentUserId,
      actorRole: 'STUDENT',
      actorErpId: params.actorErpId,
      action: 'QR_SCAN_REJECTED',
      targetType: 'AttendanceSession',
      targetId: session.id,
      reason: 'Session QR nonce invalidated',
      ipAddress: params.ipAddress,
    });
    throw new AppError(
      400,
      'This QR token is no longer valid.',
      QR_SCAN_ERROR_CODES.EXPIRED_QR,
    );
  }

  // Verify student belongs to session roster AND active enrollment
  const [rosterEntry, enrollment] = await Promise.all([
    prisma.sessionRoster.findUnique({
      where: {
        sessionId_studentId: {
          sessionId: session.id,
          studentId: student.id,
        },
      },
    }),
    prisma.enrollment.findUnique({
      where: {
        studentId_subjectId: {
          studentId: student.id,
          subjectId: session.subjectId,
        },
      },
    }),
  ]);

  if (
    !rosterEntry ||
    !enrollment ||
    !enrollment.isActive ||
    student.classId !== session.classId ||
    student.divisionId !== session.divisionId
  ) {
    await recordAuditLog({
      actorUserId: params.studentUserId,
      actorRole: 'STUDENT',
      actorErpId: params.actorErpId,
      action: 'QR_SCAN_REJECTED',
      targetType: 'AttendanceSession',
      targetId: session.id,
      reason: 'Student not eligible for this session',
      ipAddress: params.ipAddress,
    });
    throw new AppError(
      403,
      'You are not enrolled in this class/division/subject session.',
      QR_SCAN_ERROR_CODES.UNAUTHORIZED_SESSION,
    );
  }

  const existingRecord = await prisma.attendanceRecord.findUnique({
    where: {
      sessionId_studentId: {
        sessionId: session.id,
        studentId: student.id,
      },
    },
  });

  if (existingRecord || rosterEntry.status === ROSTER_STATUSES.PRESENT) {
    throw new AppError(
      409,
      'Your attendance has already been marked for this session.',
      QR_SCAN_ERROR_CODES.ALREADY_MARKED,
    );
  }

  // Geolocation validation when enabled by Management
  const settings = await getOrCreateAppSettings();
  let distanceMeters: number | null = null;
  let geoVerified = false;

  if (settings.geolocationEnabled) {
    if (!isValidCoordinatePair(params.latitude, params.longitude)) {
      throw new AppError(
        400,
        'Campus geolocation verification is enabled. Please allow location access and try again.',
        QR_SCAN_ERROR_CODES.LOCATION_REQUIRED,
      );
    }

    distanceMeters = calculateDistanceMeters(
      params.latitude!,
      params.longitude!,
      settings.campusLatitude,
      settings.campusLongitude,
    );

    if (distanceMeters > settings.permittedRadiusMeters) {
      await recordAuditLog({
        actorUserId: params.studentUserId,
        actorRole: 'STUDENT',
        actorErpId: params.actorErpId,
        action: 'QR_SCAN_REJECTED',
        targetType: 'AttendanceSession',
        targetId: session.id,
        reason: `Outside permitted campus radius (${distanceMeters}m > ${settings.permittedRadiusMeters}m)`,
        newState: {
          distanceMeters,
          permittedRadiusMeters: settings.permittedRadiusMeters,
        },
        ipAddress: params.ipAddress,
      });
      throw new AppError(
        403,
        `Location verification failed: you appear to be ${Math.round(distanceMeters)}m away (limit: ${settings.permittedRadiusMeters}m).`,
        QR_SCAN_ERROR_CODES.LOCATION_FAILED,
        { distanceMeters, permittedRadiusMeters: settings.permittedRadiusMeters },
      );
    }
    geoVerified = true;
  } else if (isValidCoordinatePair(params.latitude, params.longitude)) {
    distanceMeters = calculateDistanceMeters(
      params.latitude!,
      params.longitude!,
      settings.campusLatitude,
      settings.campusLongitude,
    );
  }

  const now = new Date();
  const createdRecord = await prisma.$transaction(async (tx) => {
    const freshSession = await tx.attendanceSession.findUnique({
      where: { id: session.id },
      select: { status: true, qrNonce: true },
    });
    if (!freshSession || freshSession.status !== SESSION_STATUSES.ACTIVE || freshSession.qrNonce !== payload.nonce) {
      throw new AppError(409, 'Session closed before attendance could be committed.', QR_SCAN_ERROR_CODES.SESSION_CLOSED);
    }

    const record = await tx.attendanceRecord.create({
      data: {
        sessionId: session.id,
        studentId: student.id,
        status: ATTENDANCE_STATUSES.PRESENT,
        source: MARK_METHODS.QR,
        idempotencyKey: params.idempotencyKey ?? null,
        qrTokenId: payload.jti,
        latitude: params.latitude ?? null,
        longitude: params.longitude ?? null,
        distanceMeters,
        geoVerified,
        markedAt: now,
        markedByUserId: params.studentUserId,
        note: 'Verified via dynamic QR token',
      },
    });

    await tx.sessionRoster.update({
      where: {
        sessionId_studentId: {
          sessionId: session.id,
          studentId: student.id,
        },
      },
      data: {
        status: ROSTER_STATUSES.PRESENT,
        markedMethod: MARK_METHODS.QR,
        markedAt: now,
        markedByUserId: params.studentUserId,
      },
    });

    await recordAuditLog(
      {
        actorUserId: params.studentUserId,
        actorRole: 'STUDENT',
        actorErpId: params.actorErpId,
        action: 'QR_SCAN_VERIFIED',
        targetType: 'AttendanceRecord',
        targetId: record.id,
        newState: {
          sessionId: session.id,
          sessionCode: session.sessionCode,
          studentId: student.id,
          qrTokenId: payload.jti,
          geoVerified,
          distanceMeters,
        },
        ipAddress: params.ipAddress,
      },
      tx,
    );

    await createNotification(
      {
        userId: params.studentUserId,
        title: 'Attendance Verified',
        message: `Present recorded for ${session.subject.code} (${session.subject.name}) in ${session.room ?? session.division.name}.`,
        type: 'SUCCESS',
        metadata: { sessionId: session.id, recordId: record.id },
      },
      tx,
    );

    return record;
  });

  const snapshot = await buildSessionSnapshot(session.id);
  const io = getSocketServer();
  if (io) {
    io.to(`session:${session.id}`).emit(SOCKET_EVENTS.ATTENDANCE_RECORDED, {
      sessionId: session.id,
      studentId: student.id,
      erpId: student.erpId,
      fullName: student.user.fullName,
      status: ATTENDANCE_STATUSES.PRESENT,
      method: MARK_METHODS.QR,
      timestamp: now.toISOString(),
    });
  }
  broadcastSessionSnapshot(session.id, snapshot);

  return {
    status: 'VERIFIED' as const,
    alreadyProcessed: false,
    recordId: createdRecord.id,
    sessionId: session.id,
    sessionCode: session.sessionCode,
    subjectName: `${session.subject.code}: ${session.subject.name}`,
    room: session.room,
    markedAt: now.toISOString(),
    distanceMeters,
    geoVerified,
  };
}

export async function manualMarkAttendance(params: {
  teacherUserId: string;
  actorErpId: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  reason: string;
  ipAddress?: string | null;
}) {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: params.sessionId },
    include: {
      teacher: true,
      subject: true,
    },
  });

  if (!session) {
    throw new AppError(404, 'Attendance session not found', 'SESSION_NOT_FOUND');
  }
  if (session.teacher.userId !== params.teacherUserId) {
    throw new AppError(403, 'You are not authorized to modify this session roster.', 'FORBIDDEN');
  }
  if (session.status === SESSION_STATUSES.FINALIZED) {
    throw new AppError(
      409,
      'Finalized sessions cannot be altered by teachers. Contact management for an audited correction.',
      'SESSION_FINALIZED',
    );
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const roster = await tx.sessionRoster.findUnique({
      where: {
        sessionId_studentId: {
          sessionId: session.id,
          studentId: params.studentId,
        },
      },
      include: {
        student: { include: { user: true } },
      },
    });

    if (!roster) {
      throw new AppError(404, 'Student is not on this session roster', 'ROSTER_STUDENT_NOT_FOUND');
    }

    const previousStatus = roster.status;

    await tx.sessionRoster.update({
      where: { id: roster.id },
      data: {
        status: params.status as RosterStatus,
        markedMethod: MARK_METHODS.MANUAL,
        markedAt: now,
        markedByUserId: params.teacherUserId,
        overrideReason: params.reason,
      },
    });

    const record = await tx.attendanceRecord.upsert({
      where: {
        sessionId_studentId: {
          sessionId: session.id,
          studentId: params.studentId,
        },
      },
      create: {
        sessionId: session.id,
        studentId: params.studentId,
        status: params.status,
        source: MARK_METHODS.MANUAL,
        markedAt: now,
        markedByUserId: params.teacherUserId,
        note: params.reason,
      },
      update: {
        status: params.status,
        source: MARK_METHODS.MANUAL,
        markedAt: now,
        markedByUserId: params.teacherUserId,
        note: params.reason,
      },
    });

    await recordAuditLog(
      {
        actorUserId: params.teacherUserId,
        actorRole: 'TEACHER',
        actorErpId: params.actorErpId,
        action: 'MANUAL_OVERRIDE',
        targetType: 'AttendanceRecord',
        targetId: record.id,
        previousState: { status: previousStatus },
        newState: { status: params.status, source: MARK_METHODS.MANUAL },
        reason: params.reason,
        ipAddress: params.ipAddress,
      },
      tx,
    );

    await createNotification(
      {
        userId: roster.student.userId,
        title: `Attendance Marked ${params.status}`,
        message: `${session.subject.code} attendance manually set to ${params.status}. Reason: ${params.reason}`,
        type: params.status === ATTENDANCE_STATUSES.ABSENT ? 'WARNING' : 'INFO',
        metadata: { sessionId: session.id, recordId: record.id },
      },
      tx,
    );

    return { record, student: roster.student };
  });

  const snapshot = await buildSessionSnapshot(session.id);
  const io = getSocketServer();
  if (io) {
    io.to(`session:${session.id}`).emit(SOCKET_EVENTS.ATTENDANCE_RECORDED, {
      sessionId: session.id,
      studentId: result.student.id,
      erpId: result.student.erpId,
      fullName: result.student.user.fullName,
      status: params.status,
      method: MARK_METHODS.MANUAL,
      timestamp: now.toISOString(),
    });
  }
  broadcastSessionSnapshot(session.id, snapshot);

  return snapshot;
}

export async function closeSessionForReview(params: {
  teacherUserId: string;
  actorErpId: string;
  sessionId: string;
  ipAddress?: string | null;
}) {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: params.sessionId },
    include: { teacher: true },
  });

  if (!session) {
    throw new AppError(404, 'Session not found', 'SESSION_NOT_FOUND');
  }
  if (session.teacher.userId !== params.teacherUserId) {
    throw new AppError(403, 'Unauthorized to close this session', 'FORBIDDEN');
  }
  if (session.status === SESSION_STATUSES.FINALIZED) {
    throw new AppError(409, 'Session is already finalized', 'SESSION_FINALIZED');
  }

  stopQrRotation(session.id);

  if (session.status === SESSION_STATUSES.ACTIVE) {
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.attendanceSession.update({
        where: { id: session.id },
        data: {
          status: SESSION_STATUSES.CLOSED,
          closedAt: now,
          qrNonce: generateQrNonce(), // Invalidate all active QR tokens immediately
        },
      });

      await recordAuditLog(
        {
          actorUserId: params.teacherUserId,
          actorRole: 'TEACHER',
          actorErpId: params.actorErpId,
          action: 'SESSION_CLOSED',
          targetType: 'AttendanceSession',
          targetId: session.id,
          previousState: { status: SESSION_STATUSES.ACTIVE },
          newState: { status: SESSION_STATUSES.CLOSED },
          ipAddress: params.ipAddress,
        },
        tx,
      );
    });
  }

  const snapshot = await buildSessionSnapshot(session.id);
  const io = getSocketServer();
  if (io) {
    io.to(`session:${session.id}`).emit(SOCKET_EVENTS.SESSION_CLOSED, snapshot.summary);
  }
  broadcastSessionSnapshot(session.id, snapshot);

  return snapshot;
}

export async function finalizeSession(params: {
  teacherUserId: string;
  actorErpId: string;
  sessionId: string;
  ipAddress?: string | null;
}) {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: params.sessionId },
    include: { teacher: true, subject: true },
  });

  if (!session) {
    throw new AppError(404, 'Session not found', 'SESSION_NOT_FOUND');
  }
  if (session.teacher.userId !== params.teacherUserId) {
    throw new AppError(403, 'Unauthorized to finalize this session', 'FORBIDDEN');
  }
  if (session.status === SESSION_STATUSES.FINALIZED) {
    throw new AppError(409, 'Session is already finalized', 'SESSION_FINALIZED');
  }

  stopQrRotation(session.id);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const pendingRosters = await tx.sessionRoster.findMany({
      where: {
        sessionId: session.id,
        status: ROSTER_STATUSES.PENDING,
      },
      include: {
        student: true,
      },
    });

    for (const item of pendingRosters) {
      await tx.sessionRoster.update({
        where: { id: item.id },
        data: {
          status: ROSTER_STATUSES.ABSENT,
          markedMethod: MARK_METHODS.AUTO_FINALIZE,
          markedAt: now,
          markedByUserId: params.teacherUserId,
          overrideReason: 'Pending at session finalization',
        },
      });

      await tx.attendanceRecord.upsert({
        where: {
          sessionId_studentId: {
            sessionId: session.id,
            studentId: item.studentId,
          },
        },
        create: {
          sessionId: session.id,
          studentId: item.studentId,
          status: ATTENDANCE_STATUSES.ABSENT,
          source: MARK_METHODS.AUTO_FINALIZE,
          markedAt: now,
          markedByUserId: params.teacherUserId,
          note: 'Marked absent upon session finalization',
        },
        update: {},
      });
    }

    await tx.attendanceSession.update({
      where: { id: session.id },
      data: {
        status: SESSION_STATUSES.FINALIZED,
        closedAt: session.closedAt ?? now,
        finalizedAt: now,
        qrNonce: generateQrNonce(),
      },
    });

    const allRosters = await tx.sessionRoster.findMany({
      where: { sessionId: session.id },
      select: { status: true },
    });

    await recordAuditLog(
      {
        actorUserId: params.teacherUserId,
        actorRole: 'TEACHER',
        actorErpId: params.actorErpId,
        action: 'SESSION_FINALIZE',
        targetType: 'AttendanceSession',
        targetId: session.id,
        previousState: { status: session.status },
        newState: {
          status: SESSION_STATUSES.FINALIZED,
          autoMarkedAbsent: pendingRosters.length,
          totalRoster: allRosters.length,
          presentCount: allRosters.filter((r) => r.status === ROSTER_STATUSES.PRESENT).length,
          absentCount: allRosters.filter((r) => r.status === ROSTER_STATUSES.ABSENT).length,
        },
        ipAddress: params.ipAddress,
      },
      tx,
    );
  });

  const snapshot = await buildSessionSnapshot(session.id);
  const io = getSocketServer();
  if (io) {
    io.to(`session:${session.id}`).emit(SOCKET_EVENTS.SESSION_FINALIZED, snapshot.summary);
  }
  broadcastSessionSnapshot(session.id, snapshot);

  return snapshot;
}

export async function correctAttendanceRecord(params: {
  adminUserId: string;
  actorErpId: string;
  recordId: string;
  status: AttendanceStatus;
  reason: string;
  ipAddress?: string | null;
}) {
  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const record = await tx.attendanceRecord.findUnique({
      where: { id: params.recordId },
      include: {
        student: { include: { user: true } },
        session: { include: { subject: true } },
      },
    });

    if (!record) {
      throw new AppError(404, 'Attendance record not found', 'RECORD_NOT_FOUND');
    }

    const previousStatus = record.status;

    const correction = await tx.attendanceCorrection.create({
      data: {
        attendanceRecordId: record.id,
        sessionId: record.sessionId,
        studentId: record.studentId,
        previousStatus,
        newStatus: params.status,
        reason: params.reason,
        correctedByUserId: params.adminUserId,
      },
    });

    const updatedRecord = await tx.attendanceRecord.update({
      where: { id: record.id },
      data: {
        status: params.status,
        source: MARK_METHODS.ADMIN_CORRECTION,
        markedAt: now,
        markedByUserId: params.adminUserId,
        note: params.reason,
      },
    });

    await tx.sessionRoster.updateMany({
      where: {
        sessionId: record.sessionId,
        studentId: record.studentId,
      },
      data: {
        status: params.status as RosterStatus,
        markedMethod: MARK_METHODS.ADMIN_CORRECTION,
        markedAt: now,
        markedByUserId: params.adminUserId,
        overrideReason: params.reason,
      },
    });

    await recordAuditLog(
      {
        actorUserId: params.adminUserId,
        actorRole: 'MANAGEMENT',
        actorErpId: params.actorErpId,
        action: 'ATTENDANCE_CORRECTION',
        targetType: 'AttendanceRecord',
        targetId: record.id,
        previousState: { status: previousStatus, source: record.source },
        newState: { status: params.status, source: MARK_METHODS.ADMIN_CORRECTION },
        reason: params.reason,
        ipAddress: params.ipAddress,
      },
      tx,
    );

    await createNotification(
      {
        userId: record.student.userId,
        title: 'Attendance Record Corrected',
        message: `Administration updated ${record.session.subject.code} attendance from ${previousStatus} to ${params.status}. Reason: ${params.reason}`,
        type: 'INFO',
        metadata: {
          recordId: record.id,
          correctionId: correction.id,
          sessionId: record.sessionId,
        },
      },
      tx,
    );

    return { record: updatedRecord, correction };
  });

  const snapshot = await buildSessionSnapshot(updated.record.sessionId);
  broadcastSessionSnapshot(updated.record.sessionId, snapshot);

  return updated;
}

export async function getTeacherSessionDetails(teacherUserId: string, sessionId: string) {
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: { teacher: true },
  });
  if (!session) {
    throw new AppError(404, 'Attendance session not found', 'SESSION_NOT_FOUND');
  }
  if (session.teacher.userId !== teacherUserId) {
    throw new AppError(403, 'You do not have access to this attendance session.', 'FORBIDDEN');
  }

  const snapshot = await buildSessionSnapshot(session.id);
  const qr = session.status === SESSION_STATUSES.ACTIVE ? await getCurrentSessionQr(session.id) : null;
  return { ...snapshot, qr };
}
