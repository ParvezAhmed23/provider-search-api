import { AppError } from '../errors/app-error.js';
import type * as repository from '../repositories/provider.repository.js';
import type { CreateProviderInput, UpdateProviderInput } from '../schemas/provider.schema.js';
import type { SearchQuery } from '../schemas/search.schema.js';

// `import type` = only the types, no runtime import, so no database is loaded.
// The service needs exactly these functions. Tests pass in fakes.
export type ProviderRepository = Pick<
  typeof repository,
  | 'searchProviders'
  | 'searchNearby'
  | 'findCity'
  | 'findProviderById'
  | 'findServiceIdsBySlugs'
  | 'createProvider'
  | 'updateProvider'
  | 'deactivateProvider'
>;

type SearchMeta =
  | { matchType: 'exact' }
  | { matchType: 'nearby'; radiusKm: number }
  | { matchType: 'none'; reason: 'UNKNOWN_CITY' };

function buildResponse(rows: unknown[], total: number, query: SearchQuery, meta: SearchMeta) {
  return {
    data: rows,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
    meta,
  };
}

// Factory: give it a repository, get a service back.
// Real app: the database repository. Tests: a fake.
export function createProviderService(repo: ProviderRepository) {
  async function getServiceIds(slugs: string[]) {
    const unique = [...new Set(slugs)];
    const rows = await repo.findServiceIdsBySlugs(unique);
    if (rows.length !== unique.length) {
      const found = new Set(rows.map((r) => r.slug));
      throw new AppError(
        400,
        'UNKNOWN_SERVICE',
        'Unknown service slug(s)',
        unique.filter((s) => !found.has(s)),
      );
    }
    return rows.map((r) => r.id);
  }

  return {
    async search(query: SearchQuery) {
      const offset = (query.page - 1) * query.limit;
      const exact = await repo.searchProviders({
        city: query.city,
        state: query.state,
        services: query.services,
        limit: query.limit,
        offset,
      });

      if (exact.total > 0 || !query.city) {
        return buildResponse(exact.rows, exact.total, query, { matchType: 'exact' });
      }

      const place = await repo.findCity(query.city, query.state);
      if (!place) {
        return buildResponse([], 0, query, { matchType: 'none', reason: 'UNKNOWN_CITY' });
      }

      const nearby = await repo.searchNearby({
        latitude: place.latitude,
        longitude: place.longitude,
        radiusKm: query.radiusKm,
        services: query.services,
        limit: query.limit,
        offset,
      });
      return buildResponse(nearby.rows, nearby.total, query, {
        matchType: 'nearby',
        radiusKm: query.radiusKm,
      });
    },

    async getById(id: number) {
      const row = await repo.findProviderById(id);
      if (!row) throw new AppError(404, 'PROVIDER_NOT_FOUND', `Provider ${id} not found`);
      return row;
    },

    async create(input: CreateProviderInput) {
      const { services: slugs, ...data } = input;
      return repo.createProvider(data, await getServiceIds(slugs));
    },

    async update(id: number, input: UpdateProviderInput) {
      const { services: slugs, ...data } = input;
      const serviceIds = slugs ? await getServiceIds(slugs) : undefined;
      const row = await repo.updateProvider(id, data, serviceIds);
      if (!row) throw new AppError(404, 'PROVIDER_NOT_FOUND', `Provider ${id} not found`);
      return row;
    },

    async remove(id: number) {
      const row = await repo.deactivateProvider(id);
      if (!row) throw new AppError(404, 'PROVIDER_NOT_FOUND', `Provider ${id} not found`);
    },
  };
}
