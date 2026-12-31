import type { z } from 'zod';
import { AppError } from '../errors/app-error.js';

// Validate or throw a 400. Returns typed, converted data.
export function validate<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request', result.error.issues);
  }
  return result.data;
}
