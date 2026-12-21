// Routes only map URLs to controller functions. Nothing else.
import { Router } from 'express';
import { searchHandler } from '../controllers/provider.controller.js';

export const providerRouter = Router();

// Mounted at /providers in app.ts, so the full URL is /providers/search
providerRouter.get('/search', searchHandler);