import { expect, test } from "@playwright/test";

const orders = {
  data: [{
    orderId: "PED-QA-HISTORY-001",
    state: "PAGADO",
    total: { amount: 99.9, currency: "PEN" },
    createdAt: "2026-11-29T12:00:00.000Z",
  }],
  page: { number: 0, size: 10, totalElements: 1, totalPages: 1 },
};

test.describe("QA funcional local de F-028/F-029", () => {
  test("F-028 muestra el historial sintético sin enviar identidad del cliente", async ({ page }) => {
    const requests: URL[] = [];
    await page.route("**/api/orders/me**", async route => {
      const url = new URL(route.request().url());
      requests.push(url);
      await route.fulfill({
        status: 200,
        headers: { "X-Orders-Source": "MOCK", "Cache-Control": "no-store" },
        json: orders,
      });
    });

    await page.goto("/mis-pedidos");
    await expect(page.getByRole("heading", { name: "Mis pedidos" })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "PED-QA-HISTORY-001" })).toBeVisible();
    await expect.poll(() => requests.length).toBeGreaterThan(0);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every(url =>
      !url.searchParams.has("clienteId") && !url.searchParams.has("customerId"),
    )).toBe(true);
  });

  test("F-029 rechaza rangos inválidos sin volver a consultar el historial", async ({ page }) => {
    const requests: URL[] = [];
    await page.route("**/api/orders/me**", async route => {
      const url = new URL(route.request().url());
      requests.push(url);
      await route.fulfill({
        status: 200,
        headers: { "X-Orders-Source": "MOCK", "Cache-Control": "no-store" },
        json: orders,
      });
    });

    await page.goto("/mis-pedidos");
    await expect(page.getByRole("rowheader", { name: "PED-QA-HISTORY-001" })).toBeVisible();
    await expect.poll(() => requests.length).toBeGreaterThan(0);
    const initialRequests = requests.length;
    expect(initialRequests).toBeGreaterThan(0);

    await page.getByLabel(/^Desde/).fill("2026-10-11");
    await page.getByLabel(/^Hasta/).fill("2026-10-10");
    await page.getByRole("button", { name: "Aplicar", exact: true }).click();
    await expect(page.getByText("La fecha inicial no puede ser posterior a la fecha final.")).toBeVisible();

    await page.getByLabel(/^Desde/).fill("2025-10-01");
    await page.getByLabel(/^Hasta/).fill("2026-10-02");
    await page.getByRole("button", { name: "Aplicar", exact: true }).click();
    await expect(page.getByText("El rango no puede superar un año.").first()).toBeVisible();
    expect(requests).toHaveLength(initialRequests);
  });
});