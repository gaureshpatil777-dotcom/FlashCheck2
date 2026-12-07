import { z } from 'zod';
import { ATTENDANCE_STATUSES } from '@flashcheck/shared';

export const startSessionSchema = z.object({
  teachingAssignmentId: z.string().min(1, 'Teaching assignment is required'),
  room: z.string().trim().min(1, 'Room or hall is required').max(64).optional(),
});

export const scanQrSchema = z.object({
  qrToken: z.string().min(10, 'QR token is required').max(2048),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracyMeters: z.number().min(0).max(50000).optional(),
});

export const manualMarkSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
  status: z.enum([
    ATTENDANCE_STATUSES.PRESENT,
    ATTENDANCE_STATUSES.ABSENT,
    ATTENDANCE_STATUSES.EXCUSED,
  ]),
  reason: z.string().trim().min(3, 'A reason of at least 3 characters is required').max(300),
});

export const finalizeSessionSchema = z.object({
  confirm: z.literal(true, {
    errorMap: () => ({ message: 'Explicit confirmation is required to finalize a session.' }),
  }),
});

export const adminCorrectionSchema = z.object({
  status: z.enum([
    ATTENDANCE_STATUSES.PRESENT,
    ATTENDANCE_STATUSES.ABSENT,
    ATTENDANCE_STATUSES.EXCUSED,
  ]),
  reason: z.string().trim().min(5, 'An administrative explanation of at least 5 characters is required').max(500),
});
