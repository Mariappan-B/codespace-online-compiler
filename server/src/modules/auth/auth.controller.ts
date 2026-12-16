import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/errors.js';
import { getUserProfile, loginUser, logoutToken, registerUser } from './auth.service.js';

export async function registerHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await registerUser({
      name: body.name,
      username: body.username,
      email: body.email,
      password: body.password,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function loginHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await loginUser({
      email: body.email,
      password: body.password,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function logoutHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
    }
    await logoutToken({
      jti: req.user.jti,
      userId: req.user.id,
      tokenExp: req.user.tokenExp,
    });
    res.status(200).json({ message: 'Logged out successfully.' });
  } catch (error) {
    next(error);
  }
}

export async function meHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
    }
    const user = await getUserProfile(req.user.id);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}
