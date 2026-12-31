import { defineConfig } from 'drizzle-kit';
import process from 'process';

// Only read .env if DATABASE_URL isn't already set (tests set it to the test DB)
if (!process.env.DATABASE_URL) process.loadEnvFile();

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
