// The service holds business logic: turning "page 2" into an offset,
// and shaping the response. It doesn't know about HTTP or SQL.
import { findCity, searchNearby, searchProviders } from '../repositories/provider.repository.js';
import type { SearchQuery } from '../schemas/search.schema.js';

// Tells the frontend which kind of result this is.
// A "union" type: matchType decides which other fields exist.
type SearchMeta =
  | { matchType: 'exact' }
  | { matchType: 'nearby'; radiusKm: number }
  | { matchType: 'none'; reason: 'UNKNOWN_CITY' };

// Same response shape for every case.
function buildResponse(rows: unknown[], total: number, query: SearchQuery, meta: SearchMeta) {
  return {
    data: rows,
    pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
    meta,
  };
}  

export async function search(query: SearchQuery) {
  const offset = (query.page - 1) * query.limit;

    const exact = await searchProviders({
    city: query.city,
    state: query.state,
    services: query.services, // new: pass the service filter through
    limit: query.limit,
    offset,
  });

  // Found matches, or state-only search (no centre point to fall back from)
  if (exact.total > 0 || !query.city) {
    return buildResponse(exact.rows, exact.total, query, { matchType: 'exact' });
  }

  // look up the city's coordinates with findCity
  const place = await findCity(query.city, query.state);

  // if the city is unknown, return empty data with matchType 'none'
  if (!place) {
    return buildResponse([], 0, query, { matchType: 'none', reason: 'UNKNOWN_CITY' });
  }

  // search nearby using the city's coordinates and query.radiusKm, return with matchType 'nearby'
    const nearby = await searchNearby({
    latitude: place.latitude,
    longitude: place.longitude,
    radiusKm: query.radiusKm,
    services: query.services, // new: same filter for nearby results
    limit: query.limit,
    offset,
  });

  return buildResponse(nearby.rows, nearby.total, query, { matchType: 'nearby', radiusKm: query.radiusKm });
}





