// provider.repository.ts
// The repository is the ONLY layer that talks to the database.
// It runs SQL and returns raw data. No business rules, no HTTP stuff.
import { inArray, and, asc, eq, getTableColumns, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/client.js';
import { cities, providers, providerServices, services } from '../db/schema.js';

// The repository works with limit/offset, not "page numbers".
// Converting page -> offset is the service's job.
type SearchParams = {
  city?: string;
  state?: string;
  services?: string[]; // service slugs the provider must ALL offer
  limit: number;
  offset: number;
};

// Your SQL as a reusable condition: "provider offers ALL of these services".
// Used as providers.id IN (subquery), so exact and nearby search share it.
function hasAllServices(slugs: string[]): SQL {
  return inArray(
    providers.id,
    db
      .select({ id: providerServices.providerId })
      .from(providerServices)
      .innerJoin(services, eq(services.id, providerServices.serviceId))
      .where(inArray(services.slug, slugs))
      .groupBy(providerServices.providerId)
      .having(sql`count(*) = ${slugs.length}`),
  );
}

// The columns we send to clients. We leave out `location`: it's an internal
// PostGIS value that comes back as an unreadable hex string, and
// latitude/longitude already carry the same information.
// (ignoreRestSiblings lets us "pull out" location without lint complaining it's unused.)
const { location, ...publicColumns } = getTableColumns(providers);

export async function searchProviders(params: SearchParams) {
  // Start with the rule that always applies: hidden providers never show up.
  const conditions: SQL[] = [eq(providers.isActive, true)];

  // Only add a filter when the user actually sent it.
  // We build the WHERE clause in code instead of "(@city IS NULL OR ...)" in SQL,
  // so Postgres gets a simple query and can use the lower(city) index.
  if (params.city) {
    // sql`...` is a tagged template: ${params.city} is sent as a parameter,
    // NOT pasted into the string. This is what prevents SQL injection.
    // lower() on both sides makes "PUNE", "pune" and "Pune" all match.
    conditions.push(sql`lower(${providers.city}) = lower(${params.city})`);
  } // here params.city is the city name entered by the user

  if (params.state) {
    conditions.push(sql`lower(${providers.state}) = lower(${params.state})`);
  }

  if (params.services?.length) conditions.push(hasAllServices(params.services));

  // Combine all conditions with AND. Reused by both queries below,
  // so the page and the total always count the same rows.
  const where = and(...conditions);

  // Query 1: one page of results.
  const rows = await db
    .select(publicColumns)
    .from(providers)
    .where(where)
    // id is the tiebreaker: two providers can share a name, and without a
    // unique sort, a row could appear on two pages or on none.
    .orderBy(asc(providers.companyName), asc(providers.id))
    .limit(params.limit)
    .offset(params.offset);

  // Query 2: total matching rows, so the API can say "page 2 of 5".
  // ::int because Postgres returns count(*) as bigint, which the pg driver
  // turns into a string (JS numbers can't hold every bigint safely).
  const [result] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(providers)
    .where(where);

  // result can be undefined as far as TypeScript knows (noUncheckedIndexedAccess),
  // so fall back to 0 instead of crashing.
  return { rows, total: result?.count ?? 0 };
}

// Find a city's coordinates in our reference table (the centre for the fallback).
// Returns null if we don't know the city.
export async function findCity(name: string, state?: string) {
  const conditions: SQL[] = [sql`lower(${cities.name}) = lower(${name})`];
  // Some city names exist in two states (e.g. Aurangabad), so use state when we have it.
  if (state) conditions.push(sql`lower(${cities.state}) = lower(${state})`);

  const [city] = await db
    .select({ latitude: cities.latitude, longitude: cities.longitude })
    .from(cities)
    .where(and(...conditions))
    .limit(1);

  return city ?? null;
}

type NearbyParams = {
  latitude: number;
  longitude: number;
  radiusKm: number;
  services?: string[]; // same filter, applied to nearby results
  limit: number;
  offset: number;
};

// Your Noida query, in Drizzle: active providers within radiusKm, nearest first.
export async function searchNearby(params: NearbyParams) {
  // The centre point. ::double precision tells Postgres the parameters are numbers
  // (parameters arrive with no type, and PostGIS functions need to know).
  // Longitude first, just like in your SQL.
  const centre = sql`ST_SetSRID(ST_MakePoint(${params.longitude}::double precision, ${params.latitude}::double precision), 4326)::geography`;

  // Reused for both the output column and the sort order.
  const distanceMetres = sql`ST_Distance(${providers.location}, ${centre})`;

  const where = and(
    eq(providers.isActive, true),
    sql`ST_DWithin(${providers.location}, ${centre}, ${params.radiusKm * 1000})`,
    // and() skips undefined, so no filter is added when no services were asked for
    params.services?.length ? hasAllServices(params.services) : undefined,
  );

  const rows = await db
    .select({
      ...publicColumns,
      // ::float at the end so the driver gives us a JS number, not a string.
      distanceKm: sql<number>`round((${distanceMetres} / 1000)::numeric, 1)::float`,
    })
    .from(providers)
    .where(where)
    // Sort by the exact distance (not the rounded one), id as tiebreaker.
    .orderBy(distanceMetres, asc(providers.id))
    .limit(params.limit)
    .offset(params.offset);

  // Same WHERE, so the total matches the rows we page through.
  const [result] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(providers)
    .where(where);

  return { rows, total: result?.count ?? 0 };
}

type NewProvider = typeof providers.$inferInsert; // the insert shape, generated from the schema

export async function findProviderById(id: number) {
  const [row] = await db
    .select(publicColumns)
    .from(providers)
    // Soft-deleted providers must look deleted to the public
    .where(and(eq(providers.id, id), eq(providers.isActive, true)));
  return row ?? null;
}

export async function findServiceIdsBySlugs(slugs: string[]) {
  return db
    .select({ id: services.id, slug: services.slug })
    .from(services)
    .where(inArray(services.slug, slugs));
}

// Transaction: the provider and its service links are saved together or not at all.
export async function createProvider(data: Omit<NewProvider, 'id'>, serviceIds: number[]) {
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(providers).values(data).returning(publicColumns);
    if (!row) throw new Error('Insert failed');
    await tx
      .insert(providerServices)
      .values(serviceIds.map((serviceId) => ({ providerId: row.id, serviceId })));
    return row;
  });
}

export async function updateProvider(
  id: number,
  data: Partial<NewProvider>,
  serviceIds?: number[],
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(providers)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(providers.id, id))
      .returning(publicColumns);
    if (!row) return null; // no provider with this id

    // Replace the whole list: simpler and safer than working out adds/removes.
    if (serviceIds) {
      await tx.delete(providerServices).where(eq(providerServices.providerId, id));
      await tx
        .insert(providerServices)
        .values(serviceIds.map((serviceId) => ({ providerId: id, serviceId })));
    }
    return row;
  });
}

// Soft delete: hide, don't remove.
export async function deactivateProvider(id: number) {
  const [row] = await db
    .update(providers)
    .set({ isActive: false, updatedAt: new Date() })
    .where(eq(providers.id, id))
    .returning({ id: providers.id });
  return row ?? null;
}
