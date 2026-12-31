import { fakerEN_IN as faker } from '@faker-js/faker';
import { sql } from 'drizzle-orm';
import { db, pool } from './client.js';
import { providers, services, providerServices, cities } from './schema.js';

faker.seed(42); // same seed = same fake data every run

const SERVICES = [
  { slug: 'domestic-shifting', name: 'Domestic Shifting' },
  { slug: 'household-shifting', name: 'Household Shifting' },
  { slug: 'pet-shifting', name: 'Pet Shifting' },
  { slug: 'office-shifting', name: 'Office Shifting' },
  { slug: 'storage-facility', name: 'Storage Facility' },
  { slug: 'air-freight', name: 'Air Freight' },
  { slug: 'ocean-freight', name: 'Ocean Freight' },
  { slug: 'relocation-services', name: 'Relocation Services' },
  { slug: 'car-shifting', name: 'Car Shifting' },
  { slug: 'corporate-shifting', name: 'Corporate Shifting' },
  { slug: 'international-shifting', name: 'International Shifting' },
  { slug: 'local-shifting', name: 'Local Shifting' },
  { slug: 'bulk-commercial', name: 'Bulk or Commercial Movements' },
  { slug: 'odc', name: 'Over Dimensional Cargo (ODC)' },
];

const CITIES = [
  { city: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { city: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { city: 'Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209 },
  { city: 'Gurugram', state: 'Haryana', lat: 28.4595, lng: 77.0266 },
  { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { city: 'Mysuru', state: 'Karnataka', lat: 12.2958, lng: 76.6394 },
  { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { city: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { city: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  { city: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  { city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
];

// Real cities near our provider cities, but with zero providers on purpose.
// Searching these should trigger the radius fallback.
const EXTRA_CITIES = [
  { city: 'Noida', state: 'Uttar Pradesh', lat: 28.5355, lng: 77.391 },
  { city: 'Ghaziabad', state: 'Uttar Pradesh', lat: 28.6692, lng: 77.4538 },
  { city: 'Faridabad', state: 'Haryana', lat: 28.4089, lng: 77.3178 },
  { city: 'Thane', state: 'Maharashtra', lat: 19.2183, lng: 72.9781 },
  { city: 'Navi Mumbai', state: 'Maharashtra', lat: 19.033, lng: 73.0297 },
  { city: 'Lonavala', state: 'Maharashtra', lat: 18.7546, lng: 73.4062 },
  { city: 'Mandya', state: 'Karnataka', lat: 12.5218, lng: 76.8951 },
];

async function main() {
  await db.transaction(async (tx) => {
    // Wipe everything and reset ids to 1, so every run starts the same
    await tx.execute(
      sql`TRUNCATE provider_services, providers, services, cities RESTART IDENTITY CASCADE`,
    );

    // cities = provider cities + the extra ones with no providers
    await tx.insert(cities).values(
      [...CITIES, ...EXTRA_CITIES].map((c) => ({
        name: c.city,
        state: c.state,
        latitude: c.lat,
        longitude: c.lng,
      })),
    );

    const serviceRows = await tx.insert(services).values(SERVICES).returning({ id: services.id });

    for (let i = 1; i <= 150; i++) {
      const c = faker.helpers.arrayElement(CITIES);

      const [provider] = await tx
        .insert(providers)
        .values({
          companyName: `${faker.person.lastName()} Packers & Movers`,
          proprietorName: faker.helpers.maybe(() => faker.person.fullName(), { probability: 0.8 }),
          address: faker.location.streetAddress(),
          city: c.city,
          state: c.state,
          gstNumber: faker.helpers.maybe(() => `27AAAAA${String(i).padStart(4, '0')}A1Z5`, {
            probability: 0.7,
          }),
          logoUrl: faker.helpers.maybe(() => faker.image.url(), { probability: 0.5 }),
          websiteUrl: faker.helpers.maybe(() => faker.internet.url(), { probability: 0.4 }),
          email: faker.internet.email().toLowerCase(),
          contactNumber: faker.phone.number(),
          whatsappNumber: faker.helpers.maybe(() => faker.phone.number(), { probability: 0.6 }),
          // spread providers up to ~5 km around the city centre
          latitude: c.lat + faker.number.float({ min: -0.05, max: 0.05 }),
          longitude: c.lng + faker.number.float({ min: -0.05, max: 0.05 }),
        })
        .returning({ id: providers.id });

      if (!provider) throw new Error('Insert failed');

      const picked = faker.helpers.arrayElements(serviceRows, { min: 2, max: 6 });
      await tx
        .insert(providerServices)
        .values(picked.map((s) => ({ providerId: provider.id, serviceId: s.id })));
    }
  });
}

main()
  .then(() => console.log('Seeded 150 providers'))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
