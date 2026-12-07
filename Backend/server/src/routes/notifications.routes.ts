import { Router, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { requireAuth } from '../middleware/auth.js';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req: Request, res: Response) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.auth!.user.id },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  res.json({
    unreadCount,
    notifications: notifications.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    })),
  });
});

notificationsRouter.patch('/:id/read', async (req: Request, res: Response) => {
  await prisma.notification.updateMany({
    where: { id: String(req.params.id), userId: req.auth!.user.id },
    data: { isRead: true },
  });
  res.json({ success: true });
});

notificationsRouter.post('/read-all', async (req: Request, res: Response) => {
  await prisma.notification.updateMany({
    where: { userId: req.auth!.user.id, isRead: false },
    data: { isRead: true },
  });
  res.json({ success: true });
});
