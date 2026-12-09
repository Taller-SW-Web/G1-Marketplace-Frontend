import { defineConfig } from '@playwright/test';

/** Isolated FE #34 UI run. API responses are SIMULADA; NO-G6 and marked MOCK. */
export default defineConfig({
  testDir: './tests/issues',
  testMatch: 'issue-34.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3101',
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3101',
    url: 'http://127.0.0.1:3101',
    env: {
      MARKETPLACE_API_URL: 'http://127.0.0.1:10000',
      NEXT_TELEMETRY_DISABLED: '1',
    },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
