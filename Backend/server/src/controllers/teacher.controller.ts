import type { Request, Response } from 'express';
import {
  closeSessionForReview,
  finalizeSession,
  getTeacherSessionDetails,
  manualMarkAttendance,
  startAttendanceSession,
} from '../services/attendance.service.js';
import { getCurrentSessionQr } from '../services/qrRotation.service.js';
import {
  exportTeacherSessionCsv,
  getTeacherAssignments,
  getTeacherDashboard,
  getTeacherSessions,
} from '../services/teacher.service.js';
import { AppError } from '../middleware/errorHandler.js';
import { prisma } from '../config/prisma.js';

export async function teacherDashboardHandler(req: Request, res: Response): Promise<void> {
  const data = await getTeacherDashboard(req.auth!.user.id);
  res.json(data);
}

export async function teacherAssignmentsHandler(req: Request, res: Response): Promise<void> {
  const assignments = await getTeacherAssignments(req.auth!.user.id);
  res.json({ assignments });
}

export async function teacherSessionsListHandler(req: Request, res: Response): Promise<void> {
  const classId = typeof req.query.classId === 'string' ? req.query.classId : undefined;
  const subjectId = typeof req.query.subjectId === 'string' ? req.query.subjectId : undefined;
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;

  const sessions = await getTeacherSessions(req.auth!.user.id, {
    classId,
    subjectId,
    status,
    from,
    to,
  });
  res.json({ sessions });
}

export async function startSessionHandler(req: Request, res: Response): Promise<void> {
  const { teachingAssignmentId, room } = req.body as {
    teachingAssignmentId: string;
    room?: string;
  };

  const result = await startAttendanceSession({
    teacherUserId: req.auth!.user.id,
    actorErpId: req.auth!.user.erpId,
    teachingAssignmentId,
    room,
    ipAddress: req.ip ?? null,
  });

  res.status(201).json(result);
}

export async function getTeacherSessionHandler(req: Request, res: Response): Promise<void> {
  const sessionId = String(req.params.id);
  const data = await getTeacherSessionDetails(req.auth!.user.id, sessionId);
  res.json(data);
}

export async function getSessionQrHandler(req: Request, res: Response): Promise<void> {
  const sessionId = String(req.params.id);
  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    include: { teacher: true },
  });
  if (!session) throw new AppError(404, 'Session not found', 'SESSION_NOT_FOUND');
  if (session.teacher.userId !== req.auth!.user.id) {
    throw new AppError(403, 'Unauthorized to access session QR', 'FORBIDDEN');
  }
  const qr = await getCurrentSessionQr(sessionId);
  if (!qr) {
    throw new AppError(409, 'Session is not active', 'SESSION_NOT_ACTIVE');
  }
  res.json({ qr });
}

export async function manualMarkHandler(req: Request, res: Response): Promise<void> {
  const sessionId = String(req.params.id);
  const { studentId, status, reason } = req.body as {
    studentId: string;
    status: 'PRESENT' | 'ABSENT' | 'EXCUSED';
    reason: string;
  };

  const snapshot = await manualMarkAttendance({
    teacherUserId: req.auth!.user.id,
    actorErpId: req.auth!.user.erpId,
    sessionId,
    studentId,
    status,
    reason,
    ipAddress: req.ip ?? null,
  });

  res.json(snapshot);
}

export async function closeSessionHandler(req: Request, res: Response): Promise<void> {
  const sessionId = String(req.params.id);
  const snapshot = await closeSessionForReview({
    teacherUserId: req.auth!.user.id,
    actorErpId: req.auth!.user.erpId,
    sessionId,
    ipAddress: req.ip ?? null,
  });
  res.json(snapshot);
}

export async function finalizeSessionHandler(req: Request, res: Response): Promise<void> {
  const sessionId = String(req.params.id);
  const snapshot = await finalizeSession({
    teacherUserId: req.auth!.user.id,
    actorErpId: req.auth!.user.erpId,
    sessionId,
    ipAddress: req.ip ?? null,
  });
  res.json(snapshot);
}

export async function exportSessionCsvHandler(req: Request, res: Response): Promise<void> {
  const sessionId = String(req.params.id);
  const { filename, csvContent } = await exportTeacherSessionCsv(req.auth!.user.id, sessionId);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csvContent);
}
