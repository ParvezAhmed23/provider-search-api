import { z } from 'zod';

// Matches the DB rules: required columns are required here, optional ones can be omitted or null.
export const createProviderSchema = z.object({
  companyName: z.string().trim().min(1),
  proprietorName: z.string().trim().min(1).nullish(),
  address: z.string().trim().min(1),
  city: z.string().trim().min(1),
  state: z.string().trim().min(1),
  gstNumber: z.string().trim().min(1).nullish(),
  logoUrl: z.url().nullish(),
  websiteUrl: z.url().nullish(),
  email: z.email(),
  contactNumber: z.string().trim().min(5),
  whatsappNumber: z.string().trim().min(5).nullish(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  services: z.array(z.string()).min(1), // service slugs
});

// PATCH: every field optional, plus isActive, but at least one field required.
export const updateProviderSchema = createProviderSchema
  .partial()
  .extend({ isActive: z.boolean().optional() })
  .refine((obj) => Object.keys(obj).length > 0, { message: 'Send at least one field to update' });

// "/providers/abc" or "/providers/-1" should be a 400, not a database error.
export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export type CreateProviderInput = z.infer<typeof createProviderSchema>;
export type UpdateProviderInput = z.infer<typeof updateProviderSchema>;
