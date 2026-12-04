#!/usr/bin/env node
import { spawn, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const FRONTEND_PORT = 3106;
const BACKEND_PORT = 10100;
const NEXT_DIST_DIR = process.env.NEXT_DIST_DIR || ".next-visual-regression";
const running = [];
const BACKEND_ENTRY = [
  resolve("../G1-Marketplace-Backend/dist/main.js"),
  resolve("G1-Marketplace-Backend/dist/main.js"),
].find(existsSync);

const backendEnv = {
  ...process.env,
  CATALOG_SOURCE: "mock",
  BFF_MODE: "mock",
  USE_MOCKS: "true",
  H3_SANDBOX_ENABLED: "false",
  H3_AUTH_MOCK: "false",
  ORDERS_SOURCE: "unconfigured",
  PORT: String(BACKEND_PORT),
  DATABASE_URL: "postgresql://test:test@127.0.0.1:1/catalog_ui_tests?schema=public",
  CORS_ORIGINS: `http://127.0.0.1:${FRONTEND_PORT}`,
  NODE_ENV: "test",
};

const frontendEnv = {
  ...process.env,
  NEXT_DIST_DIR,
  MARKETPLACE_API_URL: `http://127.0.0.1:${BACKEND_PORT}`,
  MARKETPLACE_API_BASE_PATH: "/api/v1",
  CSP_IMG_HOSTS: "slzglmtiyrzygpkiuthf.supabase.co,placehold.co",
  NEXT_TELEMETRY_DISABLED: "1",
};

async function isHealthy(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1_000) });
    return response.status < 500;
  } catch {
    return false;
  }
}

function start(name, args, env) {
  const child = spawn(process.execPath, args, {
    cwd: process.cwd(),
    env,
    stdio: "inherit",
    windowsHide: true,
    detached: process.platform !== "win32",
  });
  child.once("error", (error) => console.error(`${name}: ${error.message}`));
  running.push({ name, child });
  return child;
}

async function waitHealthy(name, child, url, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`${name} terminó antes de responder en ${url}`);
    }
    if (await isHealthy(url)) return;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
  }
  throw new Error(`${name} no respondió en ${url} dentro de ${timeoutMs} ms`);
}

function stopTree(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      child.kill();
    }
  } else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  }
}

async function main() {
  const backendReady = await isHealthy(`http://127.0.0.1:${BACKEND_PORT}/live`);
  if (!backendReady) {
    if (!BACKEND_ENTRY) throw new Error("No se encontró G1-Marketplace-Backend/dist/main.js");
    const backend = start("Backend MOCK", [BACKEND_ENTRY], backendEnv);
    await waitHealthy("Backend MOCK", backend, `http://127.0.0.1:${BACKEND_PORT}/live`);
  }

  const frontendReady = await isHealthy(`http://127.0.0.1:${FRONTEND_PORT}/`);
  if (!frontendReady) {
    const frontend = start(
      "Next.js visual-regression",
      [resolve("node_modules/next/dist/bin/next"), "dev", "--port", String(FRONTEND_PORT), "--hostname", "127.0.0.1", "--webpack"],
      frontendEnv,
    );
    await waitHealthy("Next.js visual-regression", frontend, `http://127.0.0.1:${FRONTEND_PORT}/`);
  }

  const playwright = spawn(
    process.execPath,
    [resolve("node_modules/@playwright/test/cli.js"), "test", "--config", "playwright.visual-regression.config.ts", ...process.argv.slice(2)],
    { cwd: process.cwd(), env: frontendEnv, stdio: "inherit", windowsHide: true },
  );
  const exitCode = await new Promise((resolvePromise, reject) => {
    playwright.once("error", reject);
    playwright.once("close", (code) => resolvePromise(code ?? 1));
  });
  process.exitCode = exitCode;
}

main()
  .catch((error) => {
    console.error("Regresión visual:", error);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const { child } of running.reverse()) stopTree(child);
  });
