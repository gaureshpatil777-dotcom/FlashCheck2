import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { clearSessionCookie, setSessionCookie } from '../middleware/auth.js';
import {
  changeUserPassword,
  loginUser,
  logoutSession,
  saveUserAvatar,
  updateOwnProfile,
} from '../services/auth.service.js';

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const { identifier, password, role, rememberMe } = req.body as {
    identifier: string;
    password: string;
    role?: 'STUDENT' | 'TEACHER' | 'MANAGEMENT';
    rememberMe?: boolean;
  };

  const result = await loginUser({
    identifier,
    password,
    role,
    rememberMe,
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  });

  setSessionCookie(res, result.rawToken, result.expiresAt, req);
  res.json({
    user: result.user,
    expiresAt: result.expiresAt.toISOString(),
  });
}

export async function logoutHandler(req: Request, res: Response): Promise<void> {
  if (req.auth) {
    await logoutSession(req.auth.sessionId, req.auth.user, req.ip ?? null);
  }
  clearSessionCookie(res, req);
  res.json({ success: true });
}

export async function meHandler(req: Request, res: Response): Promise<void> {
  const userId = req.auth!.user.id;
  const profiles = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      lastLoginAt: true,
      createdAt: true,
      studentProfile: { select: { phone: true } },
      teacherProfile: { select: { phone: true } },
    },
  });

  res.json({
    user: req.auth!.user,
    phone: profiles?.studentProfile?.phone ?? profiles?.teacherProfile?.phone ?? null,
    lastLoginAt: profiles?.lastLoginAt?.toISOString() ?? null,
    createdAt: profiles?.createdAt?.toISOString() ?? null,
  });
}

export async function changePasswordHandler(req: Request, res: Response): Promise<void> {
  const { currentPassword, newPassword } = req.body as {
    currentPassword: string;
    newPassword: string;
  };

  await changeUserPassword({
    userId: req.auth!.user.id,
    currentSessionId: req.auth!.sessionId,
    currentPassword,
    newPassword,
    ipAddress: req.ip ?? null,
  });

  res.json({ success: true, message: 'Password updated successfully.' });
}

export async function updateProfileHandler(req: Request, res: Response): Promise<void> {
  const { fullName, phone } = req.body as { fullName?: string; phone?: string | null };
  const user = await updateOwnProfile({
    userId: req.auth!.user.id,
    fullName,
    phone,
  });
  res.json({ user });
}

export async function uploadAvatarHandler(req: Request, res: Response): Promise<void> {
  const { dataUrl } = req.body as { dataUrl: string };
  const avatarUrl = await saveUserAvatar(req.auth!.user.id, dataUrl);
  res.json({ avatarUrl });
}
