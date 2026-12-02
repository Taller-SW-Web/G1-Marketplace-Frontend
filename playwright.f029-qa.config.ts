import { defineConfig } from "@playwright/test";

/** F-029 QA E2E with browser fixtures; starts only the isolated Next app. */
export default defineConfig({
  testDir: "./tests",
  testMatch: "orders.e2e.spec.ts",
  outputDir: "test-results/f029-qa",
  workers: 1,
  timeout: 30000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3101",
    browserName: "chromium",
    channel: "chrome",
    headless: true,
    trace: "off",
    video: "off",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev -- --port 3101 --hostname 127.0.0.1",
    url: "http://127.0.0.1:3101",
    env: { NEXT_TELEMETRY_DISABLED: "1" },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
