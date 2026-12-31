import { describe, expect, it } from 'vitest';
import { searchQuerySchema } from '../../src/schemas/search.schema.js';

// describe = group of related tests; it = one test case
describe('searchQuerySchema', () => {
  it('fills in defaults for page, limit, radius and services', () => {
    const result = searchQuerySchema.parse({ city: 'Pune' });

    expect(result).toMatchObject({ city: 'Noida', page: 1, limit: 20, radiusKm: 50, services: [] });
  });

  it('rejects a limit above 50', () => {
    // Query strings always arrive as text, so we pass '500', not 500
    const result = searchQuerySchema.safeParse({ city: 'Pune', limit: '500' });

    expect(result.success).toBe(false);
  });

  it('rejects a city of only spaces', () => {
    expect(() => searchQuerySchema.parse({ city: '   ' })).toThrow();
  });

  it('rejects a search with no city and no state', () => {
    expect(() => searchQuerySchema.parse({})).toThrow();
  });

  it('turns "pet-shifting, storage-facility" into an array with spaces trimmed', () => {
    // city is needed: the schema rejects searches without a city or state
    const result = searchQuerySchema.parse({
      city: 'Pune',
      services: 'pet-shifting, storage-facility',
    });

    expect(result.services).toEqual(['pet-shifting', 'storage-facility']);
  });
});
