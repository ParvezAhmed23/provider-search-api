// The controller is the HTTP layer: read the request, validate it,
// call the service, send the response. No SQL and no business rules here.
import type { Request, Response } from 'express';
import { searchQuerySchema } from '../schemas/search.schema.js';
import * as providerRepository from '../repositories/provider.repository.js';
import { createProviderService } from '../services/provider.service.js';
import { AppError } from '../errors/app-error.js';
import {
  createProviderSchema,
  idParamSchema,
  updateProviderSchema,
} from '../schemas/provider.schema.js';
import { validate } from '../utils/validate.js';

const providerService = createProviderService(providerRepository);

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

export async function getByIdHandler(req: Request, res: Response) {
  const { id } = validate(idParamSchema, req.params);
  res.json({ data: await providerService.getById(id) });
}

export async function createHandler(req: Request, res: Response) {
  const input = validate(createProviderSchema, req.body);
  const provider = await providerService.create(input);
  // 201 Created + Location header pointing at the new resource
  res.status(201).location(`/providers/${provider.id}`).json({ data: provider });
}

export async function updateHandler(req: Request, res: Response) {
  const { id } = validate(idParamSchema, req.params);
  const input = validate(updateProviderSchema, req.body);
  res.json({ data: await providerService.update(id, input) });
}

export async function deleteHandler(req: Request, res: Response) {
  const { id } = validate(idParamSchema, req.params);
  await providerService.remove(id);
  res.status(204).end(); // 204 = success, nothing to send back
}
