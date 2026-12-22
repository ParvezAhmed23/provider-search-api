// provider.repository.ts
// The repository is the ONLY layer that talks to the database.
// It runs SQL and returns raw data. No business rules, no HTTP stuff.
import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/client.js';
import { providers } from '../db/schema.js';

// The repository works with limit/offset, not "page numbers".
// Converting page -> offset is the service's job.
type SearchParams = { city?: string; state?: string; limit: number; offset: number };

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
    .select()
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