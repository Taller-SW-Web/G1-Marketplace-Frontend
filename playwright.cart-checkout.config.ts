import { defineConfig } from "@playwright/test";

const webOrigin = "http://127.0.0.1:3101";

process.env.CHECKOUT_MODE = process.env.CHECKOUT_MODE || "backend-mock";
process.env.NEXT_PUBLIC_CHECKOUT_MODE = process.env.NEXT_PUBLIC_CHECKOUT_MODE || "backend-mock";
process.env.MOCK_SALES_OUTCOME = process.env.MOCK_SALES_OUTCOME || "PAID";

export default defineConfig({
  testDir: "./tests",
  testMatch: ["catalog-cart-integration.e2e.spec.ts", "checkout.spec.ts"],
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: "list",
  use: {
    baseURL: webOrigin,
    browserName: "chromium",
    channel: "msedge",
  },
  webServer: {
    command: "npm run dev -- --port 3101 --hostname 127.0.0.1",
    url: "http://127.0.0.1:3101/checkout",
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      CHECKOUT_MODE: "backend-mock",
      NEXT_PUBLIC_CHECKOUT_MODE: "backend-mock",
      G1_WEB_ORIGIN: webOrigin,
      MOCK_SALES_OUTCOME: "PAID",
      MARKETPLACE_API_URL: "http://127.0.0.1:10000",
      MOCK_AUTH_URL: "http://127.0.0.1:4010",
      // El catálogo MOCK del Backend (BFF_MODE=mock) usa imágenes de placehold.co; la CSP por
      // defecto solo admite el host real de G6, así que este entorno de prueba lo declara.
      CSP_IMG_HOSTS: "slzglmtiyrzygpkiuthf.supabase.co,placehold.co",
    },
    reuseExistingServer: false,
    timeout: 120000,
  },
});
