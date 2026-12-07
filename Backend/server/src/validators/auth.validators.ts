import { z } from 'zod';
import { USER_ROLES } from '@flashcheck/shared';

export const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'ERP ID or institutional email is required').max(160),
  password: z.string().min(1, 'Password is required').max(200),
  role: z.enum([USER_ROLES.STUDENT, USER_ROLES.TEACHER, USER_ROLES.MANAGEMENT]).optional(),
  rememberMe: z.boolean().optional().default(false),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters long')
    .max(128, 'Password too long'),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(32).nullable().optional(),
});

export const uploadAvatarSchema = z.object({
  dataUrl: z
    .string()
    .regex(/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/, 'Invalid image data URL'),
});
