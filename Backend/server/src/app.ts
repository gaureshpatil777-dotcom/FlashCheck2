import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Request, type Response } from 'express';
import helmet from 'helmet';
import type { HealthResponseDTO } from '@flashcheck/shared';
import { MONOREPO_ROOT, STORAGE_PATHS, env } from './config/env.js';
import { checkDatabaseHealth } from './config/prisma.js';
import { AppError, errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.routes.js';
import { managementRouter } from './routes/management.routes.js';
import { notificationsRouter } from './routes/notifications.routes.js';
import { studentRouter } from './routes/student.routes.js';
import { teacherRouter } from './routes/teacher.routes.js';

export function createApp() {
  const app = express();

  if (env.isProduction || env.isRender) {
    // Render terminates TLS at its reverse proxy and sets X-Forwarded-Proto
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: env.isProduction
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:', 'blob:'],
              connectSrc: ["'self'", 'ws:', 'wss:'],
              mediaSrc: ["'self'", 'blob:'],
            },
          }
        : false,
    }),
  );

  const allowedOriginSet = new Set(env.allowedOrigins);

  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      if (!origin) {
        return callback(null, { origin: true, credentials: true });
      }
      const normalized = origin.replace(/\/$/, '');
      const sameOrigin = `${req.protocol}://${req.get('host')}`;
      if (allowedOriginSet.has(normalized) || normalized === sameOrigin || env.allowLan) {
        return callback(null, { origin: true, credentials: true });
      }
      return callback(
        new AppError(403, `Origin ${origin} is not allowed by CORS policy`, 'CORS_FORBIDDEN'),
      );
    }),
  );

  app.use(express.json({ limit: '4mb' }));
  app.use(cookieParser());

  // Ephemeral local uploads path for dev compatibility
  if (fs.existsSync(STORAGE_PATHS.uploads)) {
    app.use('/uploads', express.static(STORAGE_PATHS.uploads));
  }

  const healthHandler = async (_req: Request, res: Response) => {
    const dbOk = await checkDatabaseHealth();
    const payload: HealthResponseDTO = {
      status: 'ok',
      service: 'FlashCheck V2',
      version: '2.0.0',
      database: dbOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
    res.status(dbOk ? 200 : 503).json(payload);
  };

  // Render health check + API health endpoint
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  app.use('/api/auth', authRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/teacher', teacherRouter);
  app.use('/api/management', managementRouter);
  app.use('/api/notifications', notificationsRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found', code: 'NOT_FOUND' });
  });

  // Serve compiled frontend build from the same Render Web Service
  const clientDistDir = path.join(MONOREPO_ROOT, 'client', 'dist');
  if (env.isProduction && fs.existsSync(clientDistDir)) {
    app.use(
      express.static(clientDistDir, {
        index: false,
        maxAge: '1d',
      }),
    );
    app.get(/^\/(?!api|socket\.io|uploads|health).*/, (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
