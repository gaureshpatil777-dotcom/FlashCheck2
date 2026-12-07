import { z } from 'zod';

export const updateSettingsSchema = z.object({
  institutionName: z.string().trim().min(2).max(160).optional(),
  campusLatitude: z.number().min(-90).max(90).optional(),
  campusLongitude: z.number().min(-180).max(180).optional(),
  permittedRadiusMeters: z.number().int().min(10).max(10000).optional(),
  geolocationEnabled: z.boolean().optional(),
  qrRotationSeconds: z.number().int().min(5).max(120).optional(),
  lowAttendanceThreshold: z.number().int().min(10).max(100).optional(),
});

export const restoreBackupSchema = z
  .object({
    filename: z.string().trim().min(1).max(200).optional(),
    snapshot: z
      .object({
        version: z.literal(2),
        engine: z.literal('postgresql-snapshot'),
        createdAt: z.string(),
        sha256: z.string().optional(),
        data: z.record(z.unknown()),
      })
      .optional(),
    confirm: z.literal(true, {
      errorMap: () => ({ message: 'Explicit confirmation is required before restoring a database snapshot.' }),
    }),
  })
  .refine((val) => Boolean(val.filename || val.snapshot), {
    message: 'Provide either a snapshot filename or an uploaded snapshot JSON document.',
  });
