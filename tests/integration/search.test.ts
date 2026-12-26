import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';

// The real app, with no port. Supertest sends requests to it in memory.
// This is why we split app.ts and server.ts on Day 1.
const app = createApp();

describe('GET /providers/search', () => {
  it('returns exact matches for a city with providers', async () => {
    const res = await request(app).get('/providers/search?city=pune');

    expect(res.status).toBe(200);
    expect(res.body.meta.matchType).toBe('exact');
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every((p: { city: string }) => p.city === 'Pune')).toBe(true);
  });

    it('returns nearby providers, nearest first, when the city has none', async () => {
    const res = await request(app).get('/providers/search?city=noida');

    expect(res.status).toBe(200);
    expect(res.body.meta.matchType).toBe('nearby');
    expect(res.body.data.length).toBeGreaterThan(0);

    const distances = res.body.data.map((p: { distanceKm: number }) => p.distanceKm);
    // Copy before sorting: .sort() changes the array it's called on
    const sorted = [...distances].sort((a, b) => a - b);
    expect(distances).toEqual(sorted);
  });

  it('returns 400 when no city or state is given', async () => {
    const res = await request(app).get('/providers/search');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('falls back to nearby when no city provider has all requested services', async () => {
    // Delhi has providers, but (with our seed) none offering all four of these
    const res = await request(app).get(
      '/providers/search?city=delhi&services=pet-shifting,odc,air-freight,car-shifting',
    );
    expect(res.status).toBe(200);
    expect(res.body.meta.matchType).toBe('nearby');
  });
});

describe('routing and auth', () => {
  it('returns 404 for an unknown route', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
  });

  it('returns 401 when deleting without an API key', async () => {
    const res = await request(app).delete('/providers/1');
    expect(res.status).toBe(401);
  });

  it('returns 400 for an unknown service slug', async () => {
    const res = await request(app)
      .patch('/providers/1')
      .set('x-api-key', 'test-key')
      .send({ services: ['flying-cars'] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNKNOWN_SERVICE');
  });
});