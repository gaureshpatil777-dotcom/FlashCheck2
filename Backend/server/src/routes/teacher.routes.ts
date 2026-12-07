import { Router } from 'express';
import { USER_ROLES } from '@flashcheck/shared';
import {
  closeSessionHandler,
  exportSessionCsvHandler,
  finalizeSessionHandler,
  getSessionQrHandler,
  getTeacherSessionHandler,
  manualMarkHandler,
  startSessionHandler,
  teacherAssignmentsHandler,
  teacherDashboardHandler,
  teacherSessionsListHandler,
} from '../controllers/teacher.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  finalizeSessionSchema,
  manualMarkSchema,
  startSessionSchema,
} from '../validators/attendance.validators.js';

export const teacherRouter = Router();

teacherRouter.use(requireAuth, requireRole(USER_ROLES.TEACHER));

teacherRouter.get('/dashboard', teacherDashboardHandler);
teacherRouter.get('/assignments', teacherAssignmentsHandler);
teacherRouter.get('/sessions', teacherSessionsListHandler);
teacherRouter.post('/sessions/start', validateBody(startSessionSchema), startSessionHandler);
teacherRouter.get('/sessions/:id', getTeacherSessionHandler);
teacherRouter.get('/sessions/:id/qr', getSessionQrHandler);
teacherRouter.post('/sessions/:id/manual-mark', validateBody(manualMarkSchema), manualMarkHandler);
teacherRouter.post('/sessions/:id/close', closeSessionHandler);
teacherRouter.post('/sessions/:id/finalize', validateBody(finalizeSessionSchema), finalizeSessionHandler);
teacherRouter.get('/sessions/:id/export', exportSessionCsvHandler);
