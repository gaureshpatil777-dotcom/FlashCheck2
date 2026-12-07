import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { getInstitutionalAnalytics } from '../services/analytics.service.js';
import {
  buildSessionSnapshot,
  correctAttendanceRecord,
  getOrCreateAppSettings,
} from '../services/attendance.service.js';
import { recordAuditLog } from '../services/audit.service.js';
import {
  createLocalBackup,
  listLocalBackups,
  readSnapshotFile,
  restoreLocalBackup,
  restoreSnapshotDocument,
  type SnapshotDocument,
} from '../services/backup.service.js';
import {
  createEnrollment,
  createStudentAccount,
  createTeacherAccount,
  createTeachingAssignment,
  generateManagementReport,
  getAcademicStructure,
  getStudentAttendanceHistoryForAdmin,
  listAuditLogs,
  listStudents,
  listTeachers,
  searchAttendanceRecords,
  toggleUserAccountStatus,
  updateAppSettings,
  updateStudentAccount,
  updateTeacherAccount,
} from '../services/management.service.js';
import { createNotification } from '../services/notification.service.js';
import { AppError } from '../middleware/errorHandler.js';

function actorOf(req: Request) {
  return {
    userId: req.auth!.user.id,
    erpId: req.auth!.user.erpId,
    role: req.auth!.user.role,
    ipAddress: req.ip ?? null,
  };
}

export async function managementDashboardHandler(req: Request, res: Response): Promise<void> {
  const data = await getInstitutionalAnalytics({
    range: (typeof req.query.range === 'string' ? req.query.range : '30d') as
      | '7d'
      | '30d'
      | '90d'
      | 'all',
    granularity: (typeof req.query.granularity === 'string' ? req.query.granularity : 'daily') as
      | 'daily'
      | 'weekly'
      | 'monthly',
    classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
    subjectId: typeof req.query.subjectId === 'string' ? req.query.subjectId : undefined,
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    month: typeof req.query.month === 'string' ? req.query.month : undefined,
  });
  res.json(data);
}

export async function listStudentsHandler(req: Request, res: Response): Promise<void> {
  const students = await listStudents({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
    divisionId: typeof req.query.divisionId === 'string' ? req.query.divisionId : undefined,
    isActive: typeof req.query.isActive === 'string' ? req.query.isActive : undefined,
  });
  res.json({ students });
}

export async function createStudentHandler(req: Request, res: Response): Promise<void> {
  const student = await createStudentAccount(actorOf(req), req.body);
  res.status(201).json({ student });
}

export async function updateStudentHandler(req: Request, res: Response): Promise<void> {
  const student = await updateStudentAccount(actorOf(req), String(req.params.id), req.body);
  res.json({ student });
}

export async function studentAdminHistoryHandler(req: Request, res: Response): Promise<void> {
  const data = await getStudentAttendanceHistoryForAdmin(String(req.params.id));
  res.json(data);
}

export async function notifyStudentHandler(req: Request, res: Response): Promise<void> {
  const student = await prisma.student.findUnique({
    where: { id: String(req.params.id) },
    include: { user: true },
  });
  if (!student) throw new AppError(404, 'Student not found', 'STUDENT_NOT_FOUND');

  const notification = await createNotification({
    userId: student.userId,
    title: 'Attendance Threshold Advisory',
    message:
      typeof req.body?.message === 'string' && req.body.message.trim().length > 0
        ? req.body.message.trim()
        : 'Your cumulative attendance is below the institutional target. Please meet your faculty advisor.',
    type: 'ALERT',
    metadata: { sentBy: req.auth!.user.erpId },
  });

  await recordAuditLog({
    actorUserId: req.auth!.user.id,
    actorRole: 'MANAGEMENT',
    actorErpId: req.auth!.user.erpId,
    action: 'LOW_ATTENDANCE_ALERT_SENT',
    targetType: 'Student',
    targetId: student.id,
    ipAddress: req.ip ?? null,
  });

  res.status(201).json({ notification });
}

export async function listTeachersHandler(req: Request, res: Response): Promise<void> {
  const teachers = await listTeachers({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    isActive: typeof req.query.isActive === 'string' ? req.query.isActive : undefined,
  });
  res.json({ teachers });
}

export async function createTeacherHandler(req: Request, res: Response): Promise<void> {
  const teacher = await createTeacherAccount(actorOf(req), req.body);
  res.status(201).json({ teacher });
}

export async function updateTeacherHandler(req: Request, res: Response): Promise<void> {
  const teacher = await updateTeacherAccount(actorOf(req), String(req.params.id), req.body);
  res.json({ teacher });
}

export async function toggleUserStatusHandler(req: Request, res: Response): Promise<void> {
  const { isActive, reason } = req.body as { isActive: boolean; reason?: string };
  const result = await toggleUserAccountStatus(
    actorOf(req),
    String(req.params.id),
    isActive,
    reason,
  );
  res.json({ user: result });
}

export async function getAcademicsHandler(_req: Request, res: Response): Promise<void> {
  const data = await getAcademicStructure();
  res.json(data);
}

export async function createClassHandler(req: Request, res: Response): Promise<void> {
  const created = await prisma.class.create({ data: req.body });
  await recordAuditLog({
    actorUserId: req.auth!.user.id,
    actorRole: 'MANAGEMENT',
    actorErpId: req.auth!.user.erpId,
    action: 'CLASS_CREATED',
    targetType: 'Class',
    targetId: created.id,
    newState: created,
    ipAddress: req.ip ?? null,
  });
  res.status(201).json({ class: created });
}

export async function updateClassHandler(req: Request, res: Response): Promise<void> {
  const updated = await prisma.class.update({
    where: { id: String(req.params.id) },
    data: req.body,
  });
  res.json({ class: updated });
}

export async function createDivisionHandler(req: Request, res: Response): Promise<void> {
  const cls = await prisma.class.findUnique({ where: { id: req.body.classId } });
  if (!cls) throw new AppError(404, 'Parent class not found', 'CLASS_NOT_FOUND');

  const created = await prisma.division.create({ data: req.body });
  await recordAuditLog({
    actorUserId: req.auth!.user.id,
    actorRole: 'MANAGEMENT',
    actorErpId: req.auth!.user.erpId,
    action: 'DIVISION_CREATED',
    targetType: 'Division',
    targetId: created.id,
    newState: created,
    ipAddress: req.ip ?? null,
  });
  res.status(201).json({ division: created });
}

export async function updateDivisionHandler(req: Request, res: Response): Promise<void> {
  const updated = await prisma.division.update({
    where: { id: String(req.params.id) },
    data: req.body,
  });
  res.json({ division: updated });
}

export async function createSubjectHandler(req: Request, res: Response): Promise<void> {
  const created = await prisma.subject.create({ data: req.body });
  await recordAuditLog({
    actorUserId: req.auth!.user.id,
    actorRole: 'MANAGEMENT',
    actorErpId: req.auth!.user.erpId,
    action: 'SUBJECT_CREATED',
    targetType: 'Subject',
    targetId: created.id,
    newState: created,
    ipAddress: req.ip ?? null,
  });
  res.status(201).json({ subject: created });
}

export async function updateSubjectHandler(req: Request, res: Response): Promise<void> {
  const updated = await prisma.subject.update({
    where: { id: String(req.params.id) },
    data: req.body,
  });
  res.json({ subject: updated });
}

export async function createEnrollmentHandler(req: Request, res: Response): Promise<void> {
  const enrollment = await createEnrollment(
    actorOf(req),
    req.body.studentId,
    req.body.subjectId,
  );
  res.status(201).json({ enrollment });
}

export async function toggleEnrollmentHandler(req: Request, res: Response): Promise<void> {
  const updated = await prisma.enrollment.update({
    where: { id: String(req.params.id) },
    data: { isActive: Boolean(req.body.isActive) },
  });
  res.json({ enrollment: updated });
}

export async function createAssignmentHandler(req: Request, res: Response): Promise<void> {
  const assignment = await createTeachingAssignment(actorOf(req), req.body);
  res.status(201).json({ assignment });
}

export async function toggleAssignmentHandler(req: Request, res: Response): Promise<void> {
  const updated = await prisma.teachingAssignment.update({
    where: { id: String(req.params.id) },
    data: { isActive: Boolean(req.body.isActive) },
  });
  res.json({ assignment: updated });
}

export async function searchAttendanceHandler(req: Request, res: Response): Promise<void> {
  const records = await searchAttendanceRecords({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
    subjectId: typeof req.query.subjectId === 'string' ? req.query.subjectId : undefined,
    studentId: typeof req.query.studentId === 'string' ? req.query.studentId : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
  });
  res.json({ records });
}

export async function adminSessionDetailHandler(req: Request, res: Response): Promise<void> {
  const snapshot = await buildSessionSnapshot(String(req.params.id));
  res.json(snapshot);
}

export async function adminListSessionsHandler(req: Request, res: Response): Promise<void> {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const sessions = await prisma.attendanceSession.findMany({
    where: status ? { status: status as 'ACTIVE' | 'CLOSED' | 'FINALIZED' } : undefined,
    include: {
      class: true,
      division: true,
      subject: true,
      teacher: { include: { user: true } },
      rosters: { select: { status: true } },
    },
    orderBy: { startedAt: 'desc' },
    take: 100,
  });

  res.json({
    sessions: sessions.map((s) => {
      const total = s.rosters.length;
      const present = s.rosters.filter((r) => r.status === 'PRESENT' || r.status === 'EXCUSED').length;
      return {
        id: s.id,
        sessionCode: s.sessionCode,
        status: s.status,
        room: s.room,
        className: s.class.name,
        divisionName: s.division.name,
        subjectCode: s.subject.code,
        subjectName: s.subject.name,
        teacherName: s.teacher.user.fullName,
        teacherErpId: s.teacher.erpId,
        startedAt: s.startedAt.toISOString(),
        present,
        total,
        percentage: total > 0 ? Math.round((present / total) * 1000) / 10 : 0,
      };
    }),
  });
}

export async function correctAttendanceHandler(req: Request, res: Response): Promise<void> {
  const result = await correctAttendanceRecord({
    adminUserId: req.auth!.user.id,
    actorErpId: req.auth!.user.erpId,
    recordId: String(req.params.recordId),
    status: req.body.status,
    reason: req.body.reason,
    ipAddress: req.ip ?? null,
  });
  res.json(result);
}

export async function auditLogsHandler(req: Request, res: Response): Promise<void> {
  const logs = await listAuditLogs({
    userId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
    role: typeof req.query.role === 'string' ? req.query.role : undefined,
    action: typeof req.query.action === 'string' ? req.query.action : undefined,
    targetType: typeof req.query.targetType === 'string' ? req.query.targetType : undefined,
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  });
  res.json({ logs });
}

export async function reportsPreviewHandler(req: Request, res: Response): Promise<void> {
  const reportType = (
    typeof req.query.type === 'string' ? req.query.type : 'daily'
  ) as 'daily' | 'monthly' | 'class' | 'subject' | 'student' | 'teacher';

  const result = await generateManagementReport(actorOf(req), {
    reportType,
    classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
    subjectId: typeof req.query.subjectId === 'string' ? req.query.subjectId : undefined,
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    saveExport: false,
  });
  res.json(result);
}

export async function reportsExportHandler(req: Request, res: Response): Promise<void> {
  const reportType = (
    typeof req.body?.type === 'string'
      ? req.body.type
      : typeof req.query.type === 'string'
        ? req.query.type
        : 'daily'
  ) as 'daily' | 'monthly' | 'class' | 'subject' | 'student' | 'teacher';

  const result = await generateManagementReport(actorOf(req), {
    reportType,
    classId: req.body?.classId ?? (typeof req.query.classId === 'string' ? req.query.classId : undefined),
    subjectId: req.body?.subjectId ?? (typeof req.query.subjectId === 'string' ? req.query.subjectId : undefined),
    from: req.body?.from ?? (typeof req.query.from === 'string' ? req.query.from : undefined),
    to: req.body?.to ?? (typeof req.query.to === 'string' ? req.query.to : undefined),
    saveExport: true,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  res.setHeader('X-Export-Filename', result.filename ?? '');
  res.send(result.csvContent);
}

export async function getSettingsHandler(_req: Request, res: Response): Promise<void> {
  const settings = await getOrCreateAppSettings();
  res.json({ settings });
}

export async function updateSettingsHandler(req: Request, res: Response): Promise<void> {
  const settings = await updateAppSettings(actorOf(req), req.body);
  res.json({ settings });
}

export async function listBackupsHandler(_req: Request, res: Response): Promise<void> {
  const backups = listLocalBackups();
  res.json({ backups });
}

export async function createBackupHandler(req: Request, res: Response): Promise<void> {
  const { snapshot, ...backup } = await createLocalBackup(actorOf(req));
  res.status(201).json({ backup, snapshot });
}

export async function downloadBackupHandler(req: Request, res: Response): Promise<void> {
  const filename = String(req.params.filename);
  const snapshot = readSnapshotFile(filename);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(JSON.stringify(snapshot, null, 2));
}

export async function restoreBackupHandler(req: Request, res: Response): Promise<void> {
  const body = req.body as { filename?: string; snapshot?: SnapshotDocument };
  const result = body.snapshot
    ? await restoreSnapshotDocument(body.snapshot, body.filename ?? 'uploaded_snapshot.json', actorOf(req))
    : await restoreLocalBackup(body.filename!, actorOf(req));
  res.json(result);
}
