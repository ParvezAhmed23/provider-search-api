import {
  pgTable,
  integer,
  text,
  index,
  doublePrecision,
  boolean,
  timestamp,
  primaryKey,
  customType,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// Drizzle has no built-in "geography" type, so we define it.
// geography(Point, 4326) = a point on the Earth's surface, using normal GPS
// coordinates. Distances on geography come out in METRES, which keeps our maths simple.
const geography = customType<{ data: string }>({
  dataType() {
    return 'geography(Point, 4326)';
  },
});

export const providers = pgTable(
  'providers',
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
    location: geography('location').generatedAlwaysAs(
      sql`ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography`,
    ),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('providers_city_lower_idx').on(sql`lower(${t.city})`),
    index('providers_state_lower_idx').on(sql`lower(${t.state})`),
    index('providers_location_gist_idx').using('gist', t.location),
  ],
);

// Reference list of known cities, used to find the centre point
// for the radius fallback when a city has no providers.
export const cities = pgTable(
  'cities',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    name: text('name').notNull(),
    state: text('state').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
  },
  (t) => [
    // Same city name can exist in two states, so the pair must be unique.
    // Lowercase so "noida" and "Noida" count as the same city.
    uniqueIndex('cities_name_state_lower_idx').on(sql`lower(${t.name})`, sql`lower(${t.state})`),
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
    providerId: integer('provider_id')
      .notNull()
      .references(() => providers.id, { onDelete: 'cascade' }),
    serviceId: integer('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'restrict' }),
  },
  (t) => [
    primaryKey({ columns: [t.providerId, t.serviceId] }),
    index('provider_services_service_id_idx').on(t.serviceId),
  ],
);
