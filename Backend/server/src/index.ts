import http from 'node:http';
import { SESSION_STATUSES } from '@flashcheck/shared';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDatabase, initializeDatabase, prisma } from './config/prisma.js';
import { seedDemoData } from './scripts/seed.js';
import { startQrRotation, stopAllQrRotations } from './services/qrRotation.service.js';
import { initSocketServer } from './sockets/io.js';
import { logger } from './utils/logger.js';

async function resumeActiveSessionRotations(): Promise<void> {
  const activeSessions = await prisma.attendanceSession.findMany({
    where: { status: SESSION_STATUSES.ACTIVE },
    select: { id: true },
  });
  for (const session of activeSessions) {
    await startQrRotation(session.id);
  }
}

async function bootstrap(): Promise<void> {
  await initializeDatabase();

  if (env.seedDemoOnStartup) {
    logger.info('SEED_DEMO_ON_STARTUP=true: running idempotent demo seed...');
    await seedDemoData({ closeOnFinish: false });
  }

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);

  await resumeActiveSessionRotations();

  httpServer.listen(env.port, env.host, () => {
    logger.info(`FlashCheck V2 server listening on http://${env.host}:${env.port}`, {
      mode: env.nodeEnv,
      isRender: env.isRender,
      databaseSsl: env.databaseSsl,
    });
  });

  const shutdown = async () => {
    logger.info('Shutting down FlashCheck V2 server...');
    stopAllQrRotations();
    io.close();
    httpServer.close();
    await closeDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch(async (error) => {
  logger.error('Fatal server startup error', {
    message: error instanceof Error ? error.message : String(error),
  });
  await closeDatabase().catch(() => undefined);
  process.exit(1);
});
