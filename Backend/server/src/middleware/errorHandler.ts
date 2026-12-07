import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, code = 'APP_ERROR', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: err.flatten(),
    });
    return;
  }

  // Handle Prisma unique / foreign key constraint errors cleanly without leaking internal SQL
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const prismaCode = (err as { code?: string }).code;
    if (prismaCode === 'P2002') {
      res.status(409).json({
        error: 'A record with the same unique identifier already exists.',
        code: 'UNIQUE_CONSTRAINT',
      });
      return;
    }
    if (prismaCode === 'P2003') {
      res.status(400).json({
        error: 'Referenced academic or user record does not exist or cannot be removed while referenced.',
        code: 'FOREIGN_KEY_CONSTRAINT',
      });
      return;
    }
    if (prismaCode === 'P2025') {
      res.status(404).json({
        error: 'Requested record was not found.',
        code: 'NOT_FOUND',
      });
      return;
    }
  }

  const message = err instanceof Error ? err.message : 'Unexpected server error';
  const stack = err instanceof Error ? err.stack : undefined;
  logger.error('Unhandled error in request pipeline', { message, stack });
  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}
