import express from 'express';

import { healthRouter } from './routes/health.routes.js';
import { providerRouter } from './routes/provider.routes.js';
import { errorHandler, notFound } from './middleware/error-handler.js';

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/health', healthRouter);
  app.use('/providers', providerRouter);
  app.use(notFound);     // after all routes: nothing matched
  app.use(errorHandler); // always last

  return app;
}








