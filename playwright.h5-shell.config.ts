import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/shell",
  testMatch: "global-shell.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3216",
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "NEXT_TELEMETRY_DISABLED=1 npm run dev -- --port 3216 --hostname 127.0.0.1 --webpack",
    url: "http://127.0.0.1:3216",
    reuseExistingServer: false,
    timeout: 45000,
  },
});
