import { Router } from 'express';
import { USER_ROLES } from '@flashcheck/shared';
import {
  studentActiveSessionsHandler,
  studentDashboardHandler,
  studentHistoryHandler,
  studentScanQrHandler,
} from '../controllers/student.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { scanQrSchema } from '../validators/attendance.validators.js';

export const studentRouter = Router();

studentRouter.use(requireAuth, requireRole(USER_ROLES.STUDENT));

studentRouter.get('/dashboard', studentDashboardHandler);
studentRouter.get('/active-sessions', studentActiveSessionsHandler);
studentRouter.get('/history', studentHistoryHandler);
studentRouter.post('/scan', validateBody(scanQrSchema), studentScanQrHandler);
