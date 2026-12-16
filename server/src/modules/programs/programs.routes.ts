import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware.js';
import {
  createProgramHandler,
  deleteProgramHandler,
  getProgramHandler,
  listProgramsHandler,
  updateProgramHandler,
} from './programs.controller.js';

export const programsRouter = Router();

programsRouter.use(requireAuth);

programsRouter.get('/', listProgramsHandler);
programsRouter.post('/', createProgramHandler);
programsRouter.get('/:id', getProgramHandler);
programsRouter.put('/:id', updateProgramHandler);
programsRouter.delete('/:id', deleteProgramHandler);
