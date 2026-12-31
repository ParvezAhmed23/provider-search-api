// Routes only map URLs to controller functions. Nothing else.
import { Router } from 'express';
import { requireAdmin } from '../middleware/require-admin.js';
import {
  createHandler,
  deleteHandler,
  getByIdHandler,
  searchHandler,
  updateHandler,
} from '../controllers/provider.controller.js';

export const providerRouter = Router();

// Mounted at /providers in app.ts, so the full URL is /providers/search
providerRouter.get('/search', searchHandler);
// '/search' MUST come before '/:id', or Express treats "search" as an id.
providerRouter.get('/:id', getByIdHandler);

// requireAdmin runs first; the handler only runs if the key is valid.
providerRouter.post('/', requireAdmin, createHandler);
providerRouter.patch('/:id', requireAdmin, updateHandler);
providerRouter.delete('/:id', requireAdmin, deleteHandler);
