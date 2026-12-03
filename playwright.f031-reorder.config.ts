import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "f031-reorder.e2e.spec.ts",
  outputDir: "./test-results/f031-reorder",
  workers: 1,
  timeout: 45_000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3110",
    browserName: "chromium",
    channel: "msedge",
    headless: true,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command: "npm run dev -- --port 3110 --webpack",
    url: "http://127.0.0.1:3110/mis-pedidos/PED-MOCK-CREADO-001",
    env: {
      REORDER_UI_ENABLED: "true",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
