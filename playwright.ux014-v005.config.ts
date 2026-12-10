import { defineConfig } from "@playwright/test";

const PORT = 3107;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/ux014-v005-home-retry.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report/ux014-v005" }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: "chromium",
    ...(process.env.CHROME_EXECUTABLE_PATH
      ? { launchOptions: { executablePath: process.env.CHROME_EXECUTABLE_PATH } }
      : {}),
    trace: "retain-on-failure",
  },
  webServer: {
    command: `"${process.execPath}" node_modules/next/dist/bin/next dev --port ${PORT} --hostname 127.0.0.1 --webpack`,
    url: `http://127.0.0.1:${PORT}`,
    env: {
      MARKETPLACE_API_URL: "http://127.0.0.1:1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === "1",
    timeout: 180_000,
  },
});
