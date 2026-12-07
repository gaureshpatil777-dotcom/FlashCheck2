import { Router } from 'express';
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  updateProfileHandler,
  uploadAvatarHandler,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  changePasswordSchema,
  loginSchema,
  updateProfileSchema,
  uploadAvatarSchema,
} from '../validators/auth.validators.js';

export const authRouter = Router();

authRouter.post('/login', validateBody(loginSchema), loginHandler);
authRouter.post('/logout', requireAuth, logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
authRouter.post('/change-password', requireAuth, validateBody(changePasswordSchema), changePasswordHandler);
authRouter.patch('/profile', requireAuth, validateBody(updateProfileSchema), updateProfileHandler);
authRouter.post('/avatar', requireAuth, validateBody(uploadAvatarSchema), uploadAvatarHandler);
