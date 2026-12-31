import { execSync } from 'node:child_process';

// Once per test run: bring the test DB schema up to date, then load the seed data.
export default function setup() {
  execSync('npx drizzle-kit migrate', { stdio: 'inherit' });
  execSync('npx tsx src/db/seed.ts', { stdio: 'inherit' });
}
