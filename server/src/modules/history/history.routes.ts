import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { getHistoryEntryHandler, listHistoryHandler } from './history.controller.js';

export const historyRouter = Router();

historyRouter.use(requireAuth);

historyRouter.get('/', listHistoryHandler);
historyRouter.get('/:id', getHistoryEntryHandler);
