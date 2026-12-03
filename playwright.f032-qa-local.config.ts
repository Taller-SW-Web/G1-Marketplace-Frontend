import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/orders.e2e.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: [["list"]],
  outputDir: "test-results/f032-local",
  use: {
    baseURL: "http://127.0.0.1:3218",
    browserName: "chromium",
    channel: process.env.CI ? undefined : "msedge",
    headless: true,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    trace: "off",
    screenshot: "off",
  },
  webServer: {
    command: "npm run dev -- --port 3218 --hostname 127.0.0.1",
    url: "http://127.0.0.1:3218",
    env: {
      MARKETPLACE_API_URL: "http://127.0.0.1:1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
