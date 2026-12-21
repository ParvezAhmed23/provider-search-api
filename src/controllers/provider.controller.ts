// The controller is the HTTP layer: read the request, validate it,
// call the service, send the response. No SQL and no business rules here.
import type { Request, Response } from 'express';
import { searchQuerySchema } from '../schemas/search.schema.js';
import * as providerService from '../services/provider.service.js';

export async function searchHandler(req: Request, res: Response) {
  // safeParse returns success/failure instead of throwing,
  // so we can send a clean 400 instead of crashing.
  const parsed = searchQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    // 400 = the client sent bad input. Same error shape for every error in the API.
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        details: parsed.error.issues, // tells the client exactly which field is wrong
      },
    });
    return; // stop here, otherwise we'd try to send a second response
  }

  // From here on, parsed.data is fully typed and already converted
  // (page and limit are real numbers, with defaults filled in).
  const result = await providerService.search(parsed.data);
  res.status(200).json(result);
}