import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/errors.js';
import { parsePositiveIntId, validatePagination } from '../../utils/validation.js';
import {
  createProgram,
  deleteProgramForOwner,
  getProgramByIdForOwner,
  listProgramsForUser,
  updateProgramForOwner,
} from './programs.service.js';

function getAuthenticatedUserId(req: Request): number {
  if (!req.user) {
    throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
  }
  return req.user.id;
}

export async function listProgramsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const { limit, offset } = validatePagination(req.query as Record<string, unknown>);
    const language = typeof req.query.language === 'string' && req.query.language.trim()
      ? req.query.language.trim()
      : undefined;

    const { programs, total } = await listProgramsForUser({ userId, language, limit, offset });
    res.status(200).json({
      programs,
      pagination: { limit, offset, total },
    });
  } catch (error) {
    next(error);
  }
}

export async function createProgramHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const program = await createProgram({
      userId,
      title: body.title,
      language: body.language,
      sourceCode: body.sourceCode,
      stdin: body.stdin,
      isPublic: body.isPublic,
    });
    res.status(201).json({ program });
  } catch (error) {
    next(error);
  }
}

export async function getProgramHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const programId = parsePositiveIntId(req.params.id, 'program id');
    const program = await getProgramByIdForOwner(programId, userId);
    res.status(200).json({ program });
  } catch (error) {
    next(error);
  }
}

export async function updateProgramHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const programId = parsePositiveIntId(req.params.id, 'program id');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const program = await updateProgramForOwner({
      programId,
      userId,
      title: body.title,
      language: body.language,
      sourceCode: body.sourceCode,
      stdin: body.stdin,
      isPublic: body.isPublic,
    });
    res.status(200).json({ program });
  } catch (error) {
    next(error);
  }
}

export async function deleteProgramHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getAuthenticatedUserId(req);
    const programId = parsePositiveIntId(req.params.id, 'program id');
    await deleteProgramForOwner(programId, userId);
    res.status(200).json({ message: 'Program deleted successfully.' });
  } catch (error) {
    next(error);
  }
}
