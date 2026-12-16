import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { loginHandler, logoutHandler, meHandler, registerHandler } from './auth.controller.js';

export const authRouter = Router();

const authRateLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
});

authRouter.post('/register', authRateLimiter, registerHandler);
authRouter.post('/login', authRateLimiter, loginHandler);
authRouter.post('/logout', requireAuth, logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
