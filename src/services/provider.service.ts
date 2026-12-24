// The service holds business logic: turning "page 2" into an offset,
// and shaping the response. It doesn't know about HTTP or SQL.
import { createProvider, deactivateProvider, findCity, findProviderById, findServiceIdsBySlugs, searchNearby, searchProviders, updateProvider } from '../repositories/provider.repository.js';
import type { SearchQuery } from '../schemas/search.schema.js';
import { AppError } from '../errors/app-error.js';
import type { CreateProviderInput, UpdateProviderInput } from '../schemas/provider.schema.js';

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


// Slugs -> ids. Any unknown slug is the client's mistake, so 400 with the bad slugs listed.
async function getServiceIds(slugs: string[]) {
  const unique = [...new Set(slugs)];
  const rows = await findServiceIdsBySlugs(unique);
  if (rows.length !== unique.length) {
    const found = new Set(rows.map((r) => r.slug));
    throw new AppError(400, 'UNKNOWN_SERVICE', 'Unknown service slug(s)', unique.filter((s) => !found.has(s)));
  }
  return rows.map((r) => r.id);
}


export async function getById(id: number) {
  const row = await findProviderById(id);
  if (!row) throw new AppError(404, 'PROVIDER_NOT_FOUND', `Provider ${id} not found`);
  return row;
}

export async function create(input: CreateProviderInput) {
  const { services: slugs, ...data } = input; // services go to the join table, not providers
  const serviceIds = await getServiceIds(slugs);
  return createProvider(data, serviceIds);
}

export async function update(id: number, input: UpdateProviderInput) {
  const { services: slugs, ...data } = input;
  const serviceIds = slugs ? await getServiceIds(slugs) : undefined; // only touch services if sent
  const row = await updateProvider(id, data, serviceIds);
  if (!row) throw new AppError(404, 'PROVIDER_NOT_FOUND', `Provider ${id} not found`);
  return row;
}

export async function remove(id: number) {
  const row = await deactivateProvider(id);
  if (!row) throw new AppError(404, 'PROVIDER_NOT_FOUND', `Provider ${id} not found`);
}