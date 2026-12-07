import { Router } from 'express';
import { USER_ROLES } from '@flashcheck/shared';
import {
  adminListSessionsHandler,
  adminSessionDetailHandler,
  auditLogsHandler,
  correctAttendanceHandler,
  createAssignmentHandler,
  createBackupHandler,
  createClassHandler,
  createDivisionHandler,
  createEnrollmentHandler,
  createStudentHandler,
  createSubjectHandler,
  createTeacherHandler,
  downloadBackupHandler,
  getAcademicsHandler,
  getSettingsHandler,
  listBackupsHandler,
  listStudentsHandler,
  listTeachersHandler,
  managementDashboardHandler,
  notifyStudentHandler,
  reportsExportHandler,
  reportsPreviewHandler,
  restoreBackupHandler,
  searchAttendanceHandler,
  studentAdminHistoryHandler,
  toggleAssignmentHandler,
  toggleEnrollmentHandler,
  toggleUserStatusHandler,
  updateClassHandler,
  updateDivisionHandler,
  updateSettingsHandler,
  updateStudentHandler,
  updateSubjectHandler,
  updateTeacherHandler,
} from '../controllers/management.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createClassSchema,
  createDivisionSchema,
  createEnrollmentSchema,
  createStudentSchema,
  createSubjectSchema,
  createTeacherSchema,
  createTeachingAssignmentSchema,
  toggleUserStatusSchema,
  updateClassSchema,
  updateDivisionSchema,
  updateStudentSchema,
  updateSubjectSchema,
  updateTeacherSchema,
} from '../validators/academic.validators.js';
import { adminCorrectionSchema } from '../validators/attendance.validators.js';
import { restoreBackupSchema, updateSettingsSchema } from '../validators/settings.validators.js';

export const managementRouter = Router();

managementRouter.use(requireAuth, requireRole(USER_ROLES.MANAGEMENT));

managementRouter.get('/dashboard', managementDashboardHandler);
managementRouter.get('/analytics', managementDashboardHandler);

managementRouter.get('/students', listStudentsHandler);
managementRouter.post('/students', validateBody(createStudentSchema), createStudentHandler);
managementRouter.patch('/students/:id', validateBody(updateStudentSchema), updateStudentHandler);
managementRouter.get('/students/:id/history', studentAdminHistoryHandler);
managementRouter.post('/students/:id/notify', notifyStudentHandler);

managementRouter.get('/teachers', listTeachersHandler);
managementRouter.post('/teachers', validateBody(createTeacherSchema), createTeacherHandler);
managementRouter.patch('/teachers/:id', validateBody(updateTeacherSchema), updateTeacherHandler);

managementRouter.patch('/users/:id/status', validateBody(toggleUserStatusSchema), toggleUserStatusHandler);

managementRouter.get('/academics', getAcademicsHandler);
managementRouter.post('/academics/classes', validateBody(createClassSchema), createClassHandler);
managementRouter.patch('/academics/classes/:id', validateBody(updateClassSchema), updateClassHandler);
managementRouter.post('/academics/divisions', validateBody(createDivisionSchema), createDivisionHandler);
managementRouter.patch('/academics/divisions/:id', validateBody(updateDivisionSchema), updateDivisionHandler);
managementRouter.post('/academics/subjects', validateBody(createSubjectSchema), createSubjectHandler);
managementRouter.patch('/academics/subjects/:id', validateBody(updateSubjectSchema), updateSubjectHandler);
managementRouter.post('/academics/enrollments', validateBody(createEnrollmentSchema), createEnrollmentHandler);
managementRouter.patch('/academics/enrollments/:id', toggleEnrollmentHandler);
managementRouter.post('/academics/assignments', validateBody(createTeachingAssignmentSchema), createAssignmentHandler);
managementRouter.patch('/academics/assignments/:id', toggleAssignmentHandler);

managementRouter.get('/sessions', adminListSessionsHandler);
managementRouter.get('/sessions/:id', adminSessionDetailHandler);
managementRouter.get('/attendance', searchAttendanceHandler);
managementRouter.post('/attendance/:recordId/correct', validateBody(adminCorrectionSchema), correctAttendanceHandler);

managementRouter.get('/audit-logs', auditLogsHandler);
managementRouter.get('/reports', reportsPreviewHandler);
managementRouter.post('/reports/export', reportsExportHandler);

managementRouter.get('/settings', getSettingsHandler);
managementRouter.patch('/settings', validateBody(updateSettingsSchema), updateSettingsHandler);

managementRouter.get('/storage/backups', listBackupsHandler);
managementRouter.post('/storage/backups', createBackupHandler);
managementRouter.get('/storage/backups/:filename/download', downloadBackupHandler);
managementRouter.post('/storage/backups/restore', validateBody(restoreBackupSchema), restoreBackupHandler);
