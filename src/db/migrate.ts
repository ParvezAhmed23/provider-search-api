import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db, pool } from './client.js';

// Applies pending SQL files from drizzle/ (the same files drizzle-kit uses).
// Needs only drizzle-orm, a runtime dependency, so it works in the production image.
await migrate(db, { migrationsFolder: 'drizzle' });
await pool.end();
console.log('Migrations applied');
