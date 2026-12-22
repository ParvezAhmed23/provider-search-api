import { defineConfig } from 'drizzle-kit';
import process from 'process';

process.loadEnvFile(); // Node's built-in .env reader

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url },
  // PostGIS creates its own system tables. Without this, drizzle-kit
  // would think they're ours and try to drop them in a future migration.
  extensionsFilters: ['postgis'],
});