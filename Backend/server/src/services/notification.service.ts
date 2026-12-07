import type { Prisma } from '../generated/prisma/client.js';
import { SOCKET_EVENTS, type NotificationDTO } from '@flashcheck/shared';
import { prisma } from '../config/prisma.js';
import { getSocketServer } from '../sockets/io.js';

export interface CreateNotificationInput {
  userId: string;
  title: string;
  message: string;
  type?: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  metadata?: Record<string, unknown>;
}

type DbExecutor = Prisma.TransactionClient | typeof prisma;

export async function createNotification(
  input: CreateNotificationInput,
  db: DbExecutor = prisma,
): Promise<NotificationDTO> {
  const created = await db.notification.create({
    data: {
      userId: input.userId,
      title: input.title,
      message: input.message,
      type: input.type ?? 'INFO',
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    },
  });

  const dto: NotificationDTO = {
    id: created.id,
    title: created.title,
    message: created.message,
    type: created.type as NotificationDTO['type'],
    isRead: created.isRead,
    createdAt: created.createdAt.toISOString(),
  };

  const io = getSocketServer();
  if (io) {
    io.to(`user:${input.userId}`).emit(SOCKET_EVENTS.NOTIFICATION_NEW, dto);
  }

  return dto;
}
