import type { AuthUserDTO, UserRole } from '@flashcheck/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { mapUserToDTO } from '../middleware/auth.js';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../utils/crypto.js';
import { recordAuditLog } from './audit.service.js';

export interface LoginInput {
  identifier: string;
  password: string;
  role?: UserRole;
  rememberMe?: boolean;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function loginUser(input: LoginInput): Promise<{
  user: AuthUserDTO;
  rawToken: string;
  expiresAt: Date;
}> {
  const trimmed = input.identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: trimmed.toLowerCase() },
        { erpId: trimmed.toUpperCase() },
        { erpId: trimmed },
      ],
    },
    include: {
      studentProfile: {
        include: { class: true, division: true },
      },
      teacherProfile: true,
    },
  });

  if (!user) {
    await recordAuditLog({
      action: 'AUTH_LOGIN_FAILED',
      targetType: 'User',
      reason: 'Unknown identifier',
      newState: { identifier: trimmed },
      ipAddress: input.ipAddress,
    });
    throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      actorErpId: user.erpId,
      action: 'AUTH_LOGIN_BLOCKED',
      targetType: 'User',
      targetId: user.id,
      reason: 'Deactivated account attempted sign-in',
      ipAddress: input.ipAddress,
    });
    throw new AppError(403, 'Account is deactivated. Contact administration.', 'ACCOUNT_INACTIVE');
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid) {
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      actorErpId: user.erpId,
      action: 'AUTH_LOGIN_FAILED',
      targetType: 'User',
      targetId: user.id,
      reason: 'Invalid password',
      ipAddress: input.ipAddress,
    });
    throw new AppError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
  }

  if (input.role && user.role !== input.role) {
    throw new AppError(
      403,
      `This account is registered under the ${user.role} role. Select the matching role tab to sign in.`,
      'ROLE_MISMATCH',
    );
  }

  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const ttlHours = input.rememberMe ? Math.max(env.sessionTtlHours, 24 * 7) : env.sessionTtlHours;
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    await tx.authSession.create({
      data: {
        tokenHash,
        userId: user.id,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        expiresAt,
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        actorErpId: user.erpId,
        action: 'AUTH_LOGIN',
        targetType: 'User',
        targetId: user.id,
        newState: { rememberMe: Boolean(input.rememberMe) },
        ipAddress: input.ipAddress,
      },
      tx,
    );
  });

  return {
    user: mapUserToDTO(user),
    rawToken,
    expiresAt,
  };
}

export async function logoutSession(
  sessionId: string,
  user: AuthUserDTO,
  ipAddress?: string | null,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.authSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        actorErpId: user.erpId,
        action: 'AUTH_LOGOUT',
        targetType: 'AuthSession',
        targetId: sessionId,
        ipAddress,
      },
      tx,
    );
  });
}

export async function changeUserPassword(params: {
  userId: string;
  currentSessionId: string;
  currentPassword: string;
  newPassword: string;
  ipAddress?: string | null;
}): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!user) {
    throw new AppError(404, 'User not found', 'NOT_FOUND');
  }

  const valid = await verifyPassword(user.passwordHash, params.currentPassword);
  if (!valid) {
    throw new AppError(400, 'Current password is incorrect', 'INVALID_CURRENT_PASSWORD');
  }

  if (params.currentPassword === params.newPassword) {
    throw new AppError(400, 'New password must be different from current password', 'PASSWORD_UNCHANGED');
  }

  const newHash = await hashPassword(params.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    // Revoke all other sessions on password change for security
    await tx.authSession.updateMany({
      where: {
        userId: user.id,
        id: { not: params.currentSessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        actorErpId: user.erpId,
        action: 'AUTH_PASSWORD_CHANGE',
        targetType: 'User',
        targetId: user.id,
        ipAddress: params.ipAddress,
      },
      tx,
    );
  });
}

export async function updateOwnProfile(params: {
  userId: string;
  fullName?: string;
  phone?: string | null;
}): Promise<AuthUserDTO> {
  const updated = await prisma.$transaction(async (tx) => {
    if (params.fullName) {
      await tx.user.update({
        where: { id: params.userId },
        data: { fullName: params.fullName },
      });
    }

    if (params.phone !== undefined) {
      await tx.student.updateMany({
        where: { userId: params.userId },
        data: { phone: params.phone },
      });
      await tx.teacher.updateMany({
        where: { userId: params.userId },
        data: { phone: params.phone },
      });
    }

    return tx.user.findUniqueOrThrow({
      where: { id: params.userId },
      include: {
        studentProfile: { include: { class: true, division: true } },
        teacherProfile: true,
      },
    });
  });

  return mapUserToDTO(updated);
}

export async function saveUserAvatar(userId: string, dataUrl: string): Promise<string> {
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new AppError(400, 'Unsupported image format', 'INVALID_AVATAR');
  }

  const buffer = Buffer.from(match[2]!, 'base64');
  if (buffer.length > 512 * 1024) {
    throw new AppError(400, 'Avatar exceeds 512 KB limit', 'AVATAR_TOO_LARGE');
  }

  // Persist validated Data URL directly in PostgreSQL so avatars survive ephemeral disk restarts on Render
  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: dataUrl },
  });

  return dataUrl;
}
