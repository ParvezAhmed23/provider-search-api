import { describe, expect, it, vi } from 'vitest';
import { searchQuerySchema } from '../../src/schemas/search.schema.js';
import {
  createProviderService,
  type ProviderRepository,
} from '../../src/services/provider.service.js';

// Fake repository: by default every search finds nothing.
// Each test overrides only what it cares about.
// vi.fn() = a fake function that also records how it was called.
function fakeRepo(overrides: Partial<ProviderRepository> = {}): ProviderRepository {
  return {
    searchProviders: vi.fn().mockResolvedValue({ rows: [], total: 0 }),
    searchNearby: vi.fn().mockResolvedValue({ rows: [], total: 0 }),
    findCity: vi.fn().mockResolvedValue(null),
    findProviderById: vi.fn(),
    findServiceIdsBySlugs: vi.fn(),
    createProvider: vi.fn(),
    updateProvider: vi.fn(),
    deactivateProvider: vi.fn(),
    ...overrides,
  };
}

describe('search fallback', () => {
  it('returns exact results and skips the fallback when the city has providers', async () => {
    const repo = fakeRepo({
      searchProviders: vi.fn().mockResolvedValue({ rows: [{ id: 1 }], total: 1 }),
    });
    const service = createProviderService(repo);

    // Use the real schema to build the query, so defaults (page, limit, radius) are filled in
    const result = await service.search(searchQuerySchema.parse({ city: 'Pune' }));

    expect(result.meta).toEqual({ matchType: 'exact' });
    expect(repo.searchNearby).not.toHaveBeenCalled();
  });

  it('expands the search to nearby providers when the city has none', async () => {
    // Only override what makes this case different: the city IS known
    const repo = fakeRepo({
      findCity: vi.fn().mockResolvedValue({ latitude: 28.5, longitude: 77.3 }),
    });
    const service = createProviderService(repo);

    const result = await service.search(searchQuerySchema.parse({ city: 'Noida' }));

    expect(result.meta).toEqual({ matchType: 'nearby', radiusKm: 50 });
    // Proves the city's coordinates and the default radius reach the nearby search
    expect(repo.searchNearby).toHaveBeenCalledWith(
      expect.objectContaining({ latitude: 28.5, longitude: 77.3, radiusKm: 50 }),
    );
  });

  it('returns none with UNKNOWN_CITY when the city is not in our list', async () => {
    // Defaults: exact finds nothing, findCity returns null
    const repo = fakeRepo();
    const service = createProviderService(repo);

    const result = await service.search(searchQuerySchema.parse({ city: 'Nowhereville' }));

    expect(result.meta).toEqual({ matchType: 'none', reason: 'UNKNOWN_CITY' });
    expect(repo.searchNearby).not.toHaveBeenCalled();
  });

  it('returns exact and skips the city lookup when only a state is given', async () => {
    const repo = fakeRepo();
    const service = createProviderService(repo);

    const result = await service.search(searchQuerySchema.parse({ state: 'Kerala' }));

    expect(result.meta.matchType).toBe('exact');
    // No city means no centre point, so no fallback attempt at all
    expect(repo.findCity).not.toHaveBeenCalled();
  });
});
