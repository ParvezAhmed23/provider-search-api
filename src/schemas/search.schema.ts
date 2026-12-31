import { z } from 'zod';

export const searchQuerySchema = z
  .object({
    city: z.string().trim().min(1).optional(),
    state: z.string().trim().min(1).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    radiusKm: z.coerce.number().int().min(1).max(300).default(50), // fallback radius
    services: z
      .string()
      .optional()
      // "pet-shifting, storage-facility" -> ['pet-shifting', 'storage-facility']
      .transform((s) =>
        s
          ? s
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean)
          : [],
      )
      .pipe(z.array(z.string()).max(14)), // can't ask for more services than exist
  })
  .refine((q) => q.city || q.state, {
    message: 'Provide at least city or state',
  });

export type SearchQuery = z.infer<typeof searchQuerySchema>;
