import { expect, test } from "@playwright/test";

const orderId = "PED-MOCK-CREADO-001";

test("F-031: detail requests reorder through a mocked BFF and renders the partial result", async ({ page }) => {
  let reorderRequests = 0;
  await page.route(`**/api/orders/${orderId}**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname === `/api/orders/${orderId}`) {
      await route.fulfill({ status: 200, json: {
        orderId, state: "CREADO", total: { amount: 40, currency: "PEN" }, createdAt: "2026-11-20T18:30:00.000Z",
      } });
      return;
    }
    if (request.method() === "POST" && url.pathname === `/api/orders/${orderId}/reorder`) {
      reorderRequests += 1;
      expect(request.headers()["idempotency-key"]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      await route.fulfill({ status: 200, json: { data: {
        cartId: "cart-fixture", version: 4,
        added: [{ sku: "SKU-AVAILABLE", quantity: 2 }],
        adjustments: [
          { sku: "SKU-EMPTY", reason: "OUT_OF_STOCK" },
          { sku: "SKU-LIMITED", reason: "STOCK_LIMIT" },
        ],
      } } });
      return;
    }
    await route.fulfill({ status: 404, json: { error: { code: "FIXTURE_ROUTE_NOT_FOUND" } } });
  });

  await page.goto(`/mis-pedidos/${orderId}`);
  await expect(page.getByRole("heading", { name: "Detalle del pedido" })).toBeVisible();
  await expect(page.getByText("CREADO", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Agregar productos al carrito" }).click();

  const dialog = page.getByRole("dialog", { name: "Resultado parcial del reordenado" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("region", { name: "Agregados al carrito" })).toContainText("SKU-AVAILABLE");
  await expect(dialog.getByRole("region", { name: "Ajustados" })).toContainText("SKU-LIMITED");
  await expect(dialog.getByRole("region", { name: "No disponibles" })).toContainText("SKU-EMPTY");
  await expect(dialog.getByRole("status")).toContainText("No se creó una compra");
  expect(reorderRequests).toBe(1);
});
