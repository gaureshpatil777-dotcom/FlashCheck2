import type { NextFunction, Request, Response } from 'express';
import { SESSION_COOKIE_NAME, type AuthUserDTO, type UserRole } from '@flashcheck/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { hashSessionToken } from '../utils/crypto.js';
import { AppError } from './errorHandler.js';

export interface AuthContext {
  sessionId: string;
  user: AuthUserDTO;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function mapUserToDTO(user: {
  id: string;
  erpId: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  avatarUrl: string | null;
  studentProfile?: {
    id: string;
    classId: string;
    divisionId: string;
    rollNumber: string | null;
    class: { name: string; code: string; semester: string };
    division: { name: string };
  } | null;
  teacherProfile?: {
    id: string;
    department: string;
    designation: string;
  } | null;
}): AuthUserDTO {
  return {
    id: user.id,
    erpId: user.erpId,
    email: user.email,
    fullName: user.fullName,
    role: user.role as UserRole,
    isActive: user.isActive,
    avatarUrl: user.avatarUrl,
    studentProfile: user.studentProfile
      ? {
          id: user.studentProfile.id,
          classId: user.studentProfile.classId,
          className: user.studentProfile.class.name,
          classCode: user.studentProfile.class.code,
          divisionId: user.studentProfile.divisionId,
          divisionName: user.studentProfile.division.name,
          rollNumber: user.studentProfile.rollNumber,
          semester: user.studentProfile.class.semester,
        }
      : null,
    teacherProfile: user.teacherProfile
      ? {
          id: user.teacherProfile.id,
          department: user.teacherProfile.department,
          designation: user.teacherProfile.designation,
        }
      : null,
  };
}

function isSecureCookieContext(req?: Request): boolean {
  if (!env.isProduction || env.allowLan) return false;
  if (req?.secure || req?.headers['x-forwarded-proto'] === 'https') return true;
  return env.isRender || env.clientUrl.startsWith('https://');
}

export function setSessionCookie(
  res: Response,
  rawToken: string,
  expiresAt: Date,
  req?: Request,
): void {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureCookieContext(req),
    expires: expiresAt,
    path: '/',
  });
}

export function clearSessionCookie(res: Response, req?: Request): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureCookieContext(req),
    path: '/',
  });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!rawToken) {
    throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
  }

  const tokenHash = hashSessionToken(rawToken);
  const authSession = await prisma.authSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          studentProfile: {
            include: {
              class: true,
              division: true,
            },
          },
          teacherProfile: true,
        },
      },
    },
  });

  if (!authSession) {
    clearSessionCookie(res, req);
    throw new AppError(401, 'Invalid or expired session', 'SESSION_INVALID');
  }

  if (authSession.revokedAt !== null) {
    clearSessionCookie(res, req);
    throw new AppError(401, 'Session has been revoked', 'SESSION_REVOKED');
  }

  if (authSession.expiresAt <= new Date()) {
    clearSessionCookie(res, req);
    throw new AppError(401, 'Session has expired. Please sign in again.', 'SESSION_EXPIRED');
  }

  if (!authSession.user.isActive) {
    clearSessionCookie(res, req);
    throw new AppError(403, 'Account is deactivated. Contact administration.', 'ACCOUNT_INACTIVE');
  }

  req.auth = {
    sessionId: authSession.id,
    user: mapUserToDTO(authSession.user),
  };

  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
    }
    if (!allowedRoles.includes(req.auth.user.role)) {
      throw new AppError(
        403,
        'You do not have permission to access this resource.',
        'FORBIDDEN',
      );
    }
    next();
  };
}
