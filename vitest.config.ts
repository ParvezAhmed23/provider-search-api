import { defineConfig } from 'vitest/config';

// Point every test at the TEST database before anything else loads
process.loadEnvFile('.env.test');

export default defineConfig({
  test: {
    globalSetup: ['./tests/global-setup.ts'], // runs once before all tests
    fileParallelism: false, // test files share one database, so run them one at a time
  },
});
