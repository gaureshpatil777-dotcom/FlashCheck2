import crypto from 'node:crypto';
import QRCode from 'qrcode';
import {
  SESSION_STATUSES,
  SOCKET_EVENTS,
  type QrTokenPayloadDTO,
} from '@flashcheck/shared';
import { prisma } from '../config/prisma.js';
import { getSocketServer } from '../sockets/io.js';
import { signQrToken } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

interface ActiveRotationState {
  timer: NodeJS.Timeout;
  currentQr: QrTokenPayloadDTO;
}

const activeRotations = new Map<string, ActiveRotationState>();

export async function generateSignedQrForSession(session: {
  id: string;
  sessionCode: string;
  qrNonce: string;
  qrRotationIntervalSec: number;
}): Promise<QrTokenPayloadDTO> {
  const nowMs = Date.now();
  const iatSec = Math.floor(nowMs / 1000);
  const expSec = iatSec + session.qrRotationIntervalSec;
  const tokenId = crypto.randomUUID();

  const token = signQrToken({
    v: 2,
    sid: session.id,
    sc: session.sessionCode,
    jti: tokenId,
    nonce: session.qrNonce,
    iat: iatSec,
    exp: expSec,
  });

  const qrDataUrl = await QRCode.toDataURL(token, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 320,
    color: {
      dark: '#090e1a',
      light: '#dee2f4',
    },
  });

  return {
    sessionId: session.id,
    sessionCode: session.sessionCode,
    token,
    tokenId,
    issuedAt: new Date(iatSec * 1000).toISOString(),
    expiresAt: new Date(expSec * 1000).toISOString(),
    rotationSeconds: session.qrRotationIntervalSec,
    qrDataUrl,
  };
}

export async function startQrRotation(sessionId: string): Promise<QrTokenPayloadDTO | null> {
  stopQrRotation(sessionId);

  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      sessionCode: true,
      status: true,
      qrNonce: true,
      qrRotationIntervalSec: true,
    },
  });

  if (!session || session.status !== SESSION_STATUSES.ACTIVE) {
    return null;
  }

  const initialQr = await generateSignedQrForSession(session);

  const timer = setInterval(async () => {
    try {
      const latest = await prisma.attendanceSession.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          sessionCode: true,
          status: true,
          qrNonce: true,
          qrRotationIntervalSec: true,
        },
      });

      if (!latest || latest.status !== SESSION_STATUSES.ACTIVE) {
        stopQrRotation(sessionId);
        return;
      }

      const rotated = await generateSignedQrForSession(latest);
      const state = activeRotations.get(sessionId);
      if (state) {
        state.currentQr = rotated;
      }

      const io = getSocketServer();
      if (io) {
        io.to(`session:${sessionId}`).emit(SOCKET_EVENTS.QR_ROTATED, rotated);
      }
    } catch (error) {
      logger.error('Failed to rotate QR token', {
        sessionId,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }, session.qrRotationIntervalSec * 1000);

  // Do not keep Node process alive solely for background rotation intervals during tests/shutdown
  timer.unref();
  activeRotations.set(sessionId, { timer, currentQr: initialQr });

  const io = getSocketServer();
  if (io) {
    io.to(`session:${sessionId}`).emit(SOCKET_EVENTS.QR_ROTATED, initialQr);
  }

  return initialQr;
}

export function stopQrRotation(sessionId: string): void {
  const existing = activeRotations.get(sessionId);
  if (existing) {
    clearInterval(existing.timer);
    activeRotations.delete(sessionId);
  }
}

export function stopAllQrRotations(): void {
  for (const sessionId of activeRotations.keys()) {
    stopQrRotation(sessionId);
  }
}

export async function getCurrentSessionQr(sessionId: string): Promise<QrTokenPayloadDTO | null> {
  const cached = activeRotations.get(sessionId);
  if (cached) {
    const expiresAtMs = new Date(cached.currentQr.expiresAt).getTime();
    if (expiresAtMs - Date.now() > 1500) {
      return cached.currentQr;
    }
  }

  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      sessionCode: true,
      status: true,
      qrNonce: true,
      qrRotationIntervalSec: true,
    },
  });

  if (!session || session.status !== SESSION_STATUSES.ACTIVE) {
    return null;
  }

  if (!activeRotations.has(sessionId)) {
    return startQrRotation(sessionId);
  }

  const fresh = await generateSignedQrForSession(session);
  const existing = activeRotations.get(sessionId);
  if (existing) {
    existing.currentQr = fresh;
  }
  return fresh;
}
