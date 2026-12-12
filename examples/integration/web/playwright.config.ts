import { defineConfig } from '@playwright/test';

// `orch test-run <card> e2e` reads test-results/junit.xml. Test titles start with the case id (TEST-n).
export default defineConfig({
  testDir: './e2e',
  retries: 0, // a retry would hide flaky tests; the engine reports them instead
  reporter: [['list'], ['junit', { outputFile: 'test-results/junit.xml' }]],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3001', trace: 'retain-on-failure' },
});
