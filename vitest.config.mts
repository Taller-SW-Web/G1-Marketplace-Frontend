import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)),
    "server-only": fileURLToPath(new URL("./tests/server/server-only.ts", import.meta.url)) } },
  test: {
    environment: "happy-dom",
    include: [
      "tests/components/**/*.test.{ts,tsx}",
      "tests/catalog/**/*.test.{ts,tsx}",
      "tests/routes/**/*.test.ts",
    ],
    setupFiles: ["./tests/components/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      reportsDirectory: "./coverage/components",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.d.ts", "src/app/**/layout.tsx"],
      thresholds: {
        statements: 62,
        branches: 61,
        functions: 64,
        lines: 66,
      },
    },
  },
});
