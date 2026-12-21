// The service holds business logic: turning "page 2" into an offset,
// and shaping the response. It doesn't know about HTTP or SQL.
import { searchProviders } from '../repositories/provider.repository.js';
import type { SearchQuery } from '../schemas/search.schema.js';

export async function search(query: SearchQuery) {
  // page 1 -> skip 0 rows, page 2 -> skip `limit` rows, and so on.
  const offset = (query.page - 1) * query.limit;

  const { rows, total } = await searchProviders({
    city: query.city,
    state: query.state,
    limit: query.limit,
    offset,
  });

  // One consistent response shape: results in `data`, page info in `pagination`.
  return {
    data: rows,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      // Round up: 21 results with limit 20 means 2 pages, not 1.05.
      totalPages: Math.ceil(total / query.limit),
    },
  };
}