import { pgTable, integer, text, index, doublePrecision, boolean, timestamp, primaryKey } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const providers = pgTable('providers', 
  {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  companyName: text('company_name').notNull(),
  proprietorName: text('proprietor_name'),
  address: text('address').notNull(),
  city: text('city').notNull(),
  state: text('state').notNull(),
  gstNumber: text('gst_number').unique(),
  logoUrl: text('logo_url'),
  websiteUrl: text('website_url'),
  email: text('email').notNull(),
  contactNumber: text('contact_number').notNull(),
  whatsappNumber: text('whatsapp_number'),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
},
(t) => [ index('providers_city_lower_idx').on(sql`lower(${t.city})`),
       index('providers_state_lower_idx').on(sql`lower(${t.state})`),
  ],
);

export const services = pgTable('services', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const providerServices = pgTable(
  'provider_services',
  {
    providerId: integer('provider_id').notNull().references(() => providers.id, { onDelete: 'cascade' }),
    serviceId: integer('service_id').notNull().references(() => services.id, { onDelete: 'restrict' }),
  },
  (t) => [
  primaryKey({ columns: [t.providerId, t.serviceId] }),
  index('provider_services_service_id_idx').on(t.serviceId),
],
);


