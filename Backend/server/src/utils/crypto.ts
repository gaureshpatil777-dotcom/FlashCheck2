import crypto from 'node:crypto';
import argon2 from 'argon2';
import { env } from '../config/env.js';

export interface SignedQrPayload {
  v: 2;
  sid: string;
  sc: string;
  jti: string;
  nonce: string;
  iat: number;
  exp: number;
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainPassword);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex');
}

export function generateQrNonce(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function signQrToken(payload: SignedQrPayload, secret: string = env.qrHmacSecret): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export type QrVerifyResult =
  | { valid: true; payload: SignedQrPayload }
  | { valid: false; reason: 'MALFORMED' | 'INVALID_SIGNATURE' };

export function verifyQrTokenSignature(
  token: string,
  secret: string = env.qrHmacSecret,
): QrVerifyResult {
  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'MALFORMED' };
  }

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) {
    return { valid: false, reason: 'MALFORMED' };
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as Partial<SignedQrPayload>;
    if (
      parsed.v !== 2 ||
      typeof parsed.sid !== 'string' ||
      typeof parsed.sc !== 'string' ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return { valid: false, reason: 'MALFORMED' };
    }
    return { valid: true, payload: parsed as SignedQrPayload };
  } catch {
    return { valid: false, reason: 'MALFORMED' };
  }
}
