// provider.repository.ts
// The repository is the ONLY layer that talks to the database.
// It runs SQL and returns raw data. No business rules, no HTTP stuff.
import { and, asc, eq, getTableColumns, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/client.js';
import { cities, providers } from '../db/schema.js';

// The repository works with limit/offset, not "page numbers".
// Converting page -> offset is the service's job.
type SearchParams = { city?: string; state?: string; limit: number; offset: number };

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

type NearbyParams = { latitude: number; longitude: number; radiusKm: number; limit: number; offset: number };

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
    // ST_DWithin, not ST_Distance < x, so the GiST index can be used.
    sql`ST_DWithin(${providers.location}, ${centre}, ${params.radiusKm * 1000})`,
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