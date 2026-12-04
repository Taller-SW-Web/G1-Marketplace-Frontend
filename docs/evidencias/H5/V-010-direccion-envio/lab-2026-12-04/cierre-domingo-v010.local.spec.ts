import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";

const addressPath = "/api/v1/checkout/delivery-addresses";
const cart = { cartId: "cart-qa", version: 1, items: [{ sku: "QA-SKU", quantity: 1 }] };
const syntheticSession = "a".repeat(43);
let responses: Array<{ status: number; body: unknown }>;
let reads: Array<{ status: number; method?: string; sessionForwarded: boolean }>;
const upstream = createServer({
  key: readFileSync(process.env.CIERRE_FIXTURE_TLS_KEY!),
  cert: readFileSync(process.env.NODE_EXTRA_CA_CERTS!),
}, (request, response) => {
  let result = { status: 404, body: { error: { code: "NOT_FOUND" } } } as { status: number; body: unknown };
  if (request.method === "GET" && request.url === addressPath) {
    result = responses.shift() ?? result;
    reads.push({ status: result.status, method: request.method, sessionForwarded: request.headers.cookie === `g1_session=${syntheticSession}` });
  } else if (request.url === "/api/v1/cart/current") {
    result = { status: 200, body: { data: cart } };
  } else if (request.url === "/api/v1/auth/session") {
    result = { status: 200, body: { authenticated: false, scope: "anonymous" } };
  }
  response.writeHead(result.status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(result.body));
});

test.beforeAll(async () => { await new Promise<void>(resolve => upstream.listen(3323, "127.0.0.1", resolve)); });
test.afterAll(async () => { await new Promise<void>((resolve, reject) => upstream.close(error => error ? reject(error) : resolve())); });
test.beforeEach(async ({ context }) => {
  reads = [];
  await context.addCookies([{ name: "g1_session", value: syntheticSession, url: "http://127.0.0.1:3322", httpOnly: true }]);
});

test("V-010 muestra la acción de alta cuando el BFF devuelve 200 y cero direcciones", async ({ page }, info) => {
  responses = [{ status: 200, body: { data: [] } }];
  await page.goto("/checkout/direccion");
  await expect(page.getByText("Aún no tienes direcciones guardadas. Registra una para continuar con tu compra.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar y usar esta dirección" })).toBeVisible();
  expect(reads).toEqual([{ status: 200, method: "GET", sessionForwarded: true }]);
  await page.screenshot({ path: `${process.env.CIERRE_EVIDENCE_DIR}/v010-${info.project.name}-vacio.png`, fullPage: true });
});

test("V-010 reintenta únicamente la lectura de direcciones y muestra recuperación", async ({ page }, info) => {
  responses = [
    { status: 503, body: { error: { code: "ADDRESS_SERVICE_UNAVAILABLE" } } },
    { status: 200, body: { data: [] } },
  ];
  await page.goto("/checkout/direccion");
  await expect(page.getByText("El servicio de direcciones no está disponible. Inténtalo de nuevo.")).toBeVisible();
  await page.screenshot({ path: `${process.env.CIERRE_EVIDENCE_DIR}/v010-${info.project.name}-error.png`, fullPage: true });
  await page.getByRole("button", { name: "Reintentar carga de direcciones" }).click();
  await expect(page.getByRole("button", { name: "Guardar y usar esta dirección" })).toBeVisible();
  expect(reads).toEqual([
    { status: 503, method: "GET", sessionForwarded: true },
    { status: 200, method: "GET", sessionForwarded: true },
  ]);
  await page.screenshot({ path: `${process.env.CIERRE_EVIDENCE_DIR}/v010-${info.project.name}-recuperado.png`, fullPage: true });
});
