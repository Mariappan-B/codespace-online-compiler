import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { getSharedProgramHandler, revokeShareHandler, shareProgramHandler } from './sharing.controller.js';

export const sharingRouter = Router();

sharingRouter.post('/programs/:id/share', requireAuth, shareProgramHandler);
sharingRouter.delete('/programs/:id/share', requireAuth, revokeShareHandler);
sharingRouter.get('/shared/:shareId', getSharedProgramHandler);
