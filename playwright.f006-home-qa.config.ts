import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/qa",
  testMatch: "**/f006-home-qa.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: [["list"]],
  outputDir: "/tmp/qa-f006-fe28-results",
  use: {
    baseURL: "http://127.0.0.1:3210",
    browserName: "chromium",
    trace: "off",
    video: "off",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev -- --port 3210 --hostname 127.0.0.1 --webpack",
    url: "http://127.0.0.1:3210",
    env: {
      H3_FRONTEND_SANDBOX_ENABLED: "true",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
