// The controller is the HTTP layer: read the request, validate it,
// call the service, send the response. No SQL and no business rules here.
import type { Request, Response } from 'express';
import { searchQuerySchema } from '../schemas/search.schema.js';
import * as providerService from '../services/provider.service.js';
import { AppError } from '../errors/app-error.js';

export async function searchHandler(req: Request, res: Response) {
  // safeParse returns success/failure instead of throwing,
  // so we can send a clean 400 instead of crashing.
  const parsed = searchQuerySchema.safeParse(req.query);

    if (!parsed.success) {
    // The error handler turns this into our standard 400 response
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', parsed.error.issues);
  }

  // From here on, parsed.data is fully typed and already converted
  // (page and limit are real numbers, with defaults filled in).
  const result = await providerService.search(parsed.data);
  res.status(200).json(result);
}