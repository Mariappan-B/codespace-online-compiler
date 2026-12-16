import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/errors.js';
import { parsePositiveIntId, validatePagination } from '../../utils/validation.js';
import { getExecutionHistoryById, listExecutionHistory } from './history.service.js';

function getAuthenticatedUserId(req: Request): number {
  if (!req.user) {
    throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  return req.user.id;
}

export async function listHistoryHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const { limit, offset } = validatePagination(req.query as Record<string, unknown>);
    const language = typeof req.query.language === 'string' && req.query.language.trim()
      ? req.query.language.trim()
      : undefined;
    const programId = typeof req.query.programId === 'string' && req.query.programId.trim()
      ? req.query.programId.trim()
      : undefined;

    const { history, total } = await listExecutionHistory({
      userId,
      language,
      programId,
      limit,
      offset,
    });

    res.status(200).json({
      history,
      pagination: { limit, offset, total },
    });
  } catch (error) {
    next(error);
  }
}

export async function getHistoryEntryHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const historyId = parsePositiveIntId(req.params.id, 'history id');
    const entry = await getExecutionHistoryById(historyId, userId);
    res.status(200).json({ entry });
  } catch (error) {
    next(error);
  }
}
