import { z } from 'zod';

export const searchQuerySchema = z
  .object({
    city: z.string().trim().min(1).optional(),
    state: z.string().trim().min(1).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine((q) => q.city || q.state, {
    message: 'Provide at least city or state',
  });

export type SearchQuery = z.infer<typeof searchQuerySchema>;