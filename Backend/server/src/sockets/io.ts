import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { SESSION_COOKIE_NAME, SOCKET_EVENTS, USER_ROLES } from '@flashcheck/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { hashSessionToken } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

let ioInstance: SocketIOServer | null = null;

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) result[key] = val;
  }
  return result;
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOriginSet = new Set(env.allowedOrigins);

  ioInstance = new SocketIOServer(httpServer, {
    pingInterval: 25_000,
    pingTimeout: 20_000,
    cors: {
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/$/, '');
        if (allowedOriginSet.has(normalized) || env.allowLan) {
          return callback(null, true);
        }
        return callback(new Error('CORS_FORBIDDEN'));
      },
      credentials: true,
    },
  });

  // Authenticate every Socket.IO handshake using the server-managed HTTP-only session cookie
  ioInstance.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (!rawToken) {
        return next(new Error('UNAUTHORIZED'));
      }

      const tokenHash = hashSessionToken(rawToken);
      const authSession = await prisma.authSession.findUnique({
        where: { tokenHash },
        include: {
          user: {
            include: {
              teacherProfile: true,
              studentProfile: true,
            },
          },
        },
      });

      if (
        !authSession ||
        authSession.revokedAt !== null ||
        authSession.expiresAt <= new Date() ||
        !authSession.user.isActive
      ) {
        return next(new Error('UNAUTHORIZED'));
      }

      socket.data.user = {
        id: authSession.user.id,
        role: authSession.user.role,
        erpId: authSession.user.erpId,
        teacherId: authSession.user.teacherProfile?.id ?? null,
        studentId: authSession.user.studentProfile?.id ?? null,
      };
      next();
    } catch (error) {
      logger.error('Socket auth error', {
        message: error instanceof Error ? error.message : String(error),
      });
      next(new Error('UNAUTHORIZED'));
    }
  });

  ioInstance.on('connection', (socket: Socket) => {
    const user = socket.data.user as {
      id: string;
      role: string;
      erpId: string;
      teacherId: string | null;
      studentId: string | null;
    };

    void socket.join(`user:${user.id}`);
    logger.info('Authenticated socket connected', { socketId: socket.id, userId: user.id, role: user.role });

    socket.on(SOCKET_EVENTS.JOIN_SESSION, async (sessionId: unknown) => {
      if (typeof sessionId !== 'string' || !sessionId) return;

      const session = await prisma.attendanceSession.findUnique({
        where: { id: sessionId },
        select: { id: true, teacherId: true, classId: true, divisionId: true },
      });
      if (!session) return;

      let authorized = false;
      if (user.role === USER_ROLES.MANAGEMENT) {
        authorized = true;
      } else if (user.role === USER_ROLES.TEACHER && user.teacherId === session.teacherId) {
        authorized = true;
      } else if (user.role === USER_ROLES.STUDENT && user.studentId) {
        const roster = await prisma.sessionRoster.findUnique({
          where: { sessionId_studentId: { sessionId: session.id, studentId: user.studentId } },
          select: { id: true },
        });
        authorized = Boolean(roster);
      }

      if (authorized) {
        void socket.join(`session:${sessionId}`);
      }
    });

    socket.on(SOCKET_EVENTS.LEAVE_SESSION, (sessionId: unknown) => {
      if (typeof sessionId !== 'string' || !sessionId) return;
      void socket.leave(`session:${sessionId}`);
    });

    socket.on('disconnect', () => {
      logger.info('Socket disconnected', { socketId: socket.id, userId: user.id });
    });
  });

  return ioInstance;
}

export function getSocketServer(): SocketIOServer | null {
  return ioInstance;
}
