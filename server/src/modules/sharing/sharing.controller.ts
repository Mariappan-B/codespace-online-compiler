import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/errors.js';
import { parsePositiveIntId } from '../../utils/validation.js';
import { createShareLink, getSharedProgramByShareId, revokeShareLinks } from './sharing.service.js';

function getAuthenticatedUserId(req: Request): number {
  if (!req.user) {
    throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  return req.user.id;
}

export async function shareProgramHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const programId = parsePositiveIntId(req.params.id, 'program id');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const share = await createShareLink({
      programId,
      userId,
      expiresInHours: body.expiresInHours,
    });
    res.status(201).json({
      share,
      shareUrl: `/api/shared/${share.shareId}`,
    });
  } catch (error) {
    next(error);
  }
}

export async function revokeShareHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const programId = parsePositiveIntId(req.params.id, 'program id');
    await revokeShareLinks({ programId, userId });
    res.status(200).json({ message: 'Program sharing revoked successfully.' });
  } catch (error) {
    next(error);
  }
}

export async function getSharedProgramHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const program = await getSharedProgramByShareId(req.params.shareId);
    res.status(200).json({ program });
  } catch (error) {
    next(error);
  }
}
