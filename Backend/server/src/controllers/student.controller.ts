import type { Request, Response } from 'express';
import { scanQrAttendance } from '../services/attendance.service.js';
import {
  getStudentActiveSessions,
  getStudentDashboard,
  getStudentHistory,
} from '../services/student.service.js';

export async function studentDashboardHandler(req: Request, res: Response): Promise<void> {
  const data = await getStudentDashboard(req.auth!.user.id);
  res.json(data);
}

export async function studentActiveSessionsHandler(req: Request, res: Response): Promise<void> {
  const data = await getStudentActiveSessions(req.auth!.user.id);
  res.json(data);
}

export async function studentHistoryHandler(req: Request, res: Response): Promise<void> {
  const subjectId = typeof req.query.subjectId === 'string' ? req.query.subjectId : undefined;
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  const month = typeof req.query.month === 'string' ? req.query.month : undefined;

  const data = await getStudentHistory(req.auth!.user.id, { subjectId, from, to, month });
  res.json(data);
}

export async function studentScanQrHandler(req: Request, res: Response): Promise<void> {
  const body = req.body as {
    qrToken: string;
    idempotencyKey?: string;
    latitude?: number;
    longitude?: number;
  };

  const result = await scanQrAttendance({
    studentUserId: req.auth!.user.id,
    actorErpId: req.auth!.user.erpId,
    qrToken: body.qrToken,
    idempotencyKey: body.idempotencyKey,
    latitude: body.latitude,
    longitude: body.longitude,
    ipAddress: req.ip ?? null,
  });

  res.status(result.alreadyProcessed ? 200 : 201).json(result);
}
