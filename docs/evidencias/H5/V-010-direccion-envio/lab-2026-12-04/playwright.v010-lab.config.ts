import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "cierre-domingo-v010.local.spec.ts",
  workers: 1,
  reporter: "list",
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  use: {
    baseURL: "http://127.0.0.1:3322",
    launchOptions: { executablePath: "/usr/bin/google-chrome" },
  },
  webServer: {
    command: "npm run start -- --port 3322 --hostname 127.0.0.1",
    url: "http://127.0.0.1:3322/checkout/direccion",
    env: {
      CHECKOUT_MODE: "bff",
      NEXT_PUBLIC_CHECKOUT_MODE: "bff",
      G1_AUTH_ENABLED: "true",
      G1_WEB_ORIGIN: "https://marketplace-qa.example.test",
      MARKETPLACE_API_URL: "https://127.0.0.1:3323",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    timeout: 45_000,
  },
});
