import express from 'express';

import { healthRouter } from './routes/health.routes.js';
import { providerRouter } from './routes/provider.routes.js';

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/health', healthRouter);      // all health endpoints live under /health
  app.use('/providers', providerRouter); // all provider endpoints live under /providers

  return app;
}








