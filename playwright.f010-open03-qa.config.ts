import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/qa',
  testMatch: '**/f010-open03-recovery.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: [['list']],
  outputDir: '/tmp/qa-f010-open03-fe36-results',
  use: {
    baseURL: 'http://127.0.0.1:3212',
    browserName: 'chromium',
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 3212 --hostname 127.0.0.1 --webpack',
    url: 'http://127.0.0.1:3212',
    env: {
      H3_FRONTEND_SANDBOX_ENABLED: 'true',
      NEXT_TELEMETRY_DISABLED: '1',
    },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
