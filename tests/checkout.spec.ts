import { expect, test } from "./e2e/csp-guard";
import type { Page, TestInfo } from "@playwright/test";

const checkoutViewports = [
  { name: "small-mobile", width: 320, height: 900 },
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
];

async function captureCheckoutState(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage: true, animations: "disabled" });
  await testInfo.attach(name, { path, contentType: "image/png" });
}

for (const { name, width, height } of checkoutViewports) {
  test(`checkout local fixtures cover coupon, consent, and the paid email notice on ${name}`, async ({ page }, testInfo) => {
    test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE === "backend-mock", "runs only with local checkout fixtures");
    await page.setViewportSize({ width, height });
    await page.goto("/checkout");
    await expect(page.getByText("Fixtures locales")).toBeVisible();
    await page.getByRole("button", { name: "Continuar al resumen" }).click();
    await expect(page.getByRole("heading", { name: "Resumen de envío" })).toBeVisible();
    await captureCheckoutState(page, testInfo, "v011-resumen");
    await page.getByLabel("Código promocional").fill("SAVE20");
    await page.getByRole("button", { name: "Aplicar código" }).click();
    await expect(page.getByText("Cupón aplicado.")).toBeVisible();
    await captureCheckoutState(page, testInfo, "v011-cupon-aplicado");
    await page.getByRole("button", { name: "Continuar al pago simulado" }).click();
    await expect(page.getByRole("heading", { name: "Pago simulado" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Registrar consentimiento" })).toBeDisabled();
    await captureCheckoutState(page, testInfo, "v012-pago-simulado");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Registrar consentimiento" }).click();
    await expect(page.getByRole("heading", { name: "Datos de contacto" })).toBeVisible();
    await captureCheckoutState(page, testInfo, "v013-creacion-orden");
    await page.getByLabel("Nombre completo").fill("Ana Prueba");
    await page.getByLabel("Número de documento").fill("12345678");
    await page.getByLabel("Teléfono").fill("999999999");
    await page.getByLabel("Correo electrónico").fill("ana@example.test");
    const emailNoticeCopy = "Vista previa: en una compra real, te enviaremos una confirmación al correo registrado.";
    const notice = page.getByRole("note").filter({ hasText: "Confirmación por correo" });
    await expect(notice).toHaveCount(0);
    await page.getByRole("button", { name: "Crear pedido" }).press("Enter");
    await expect(page.getByRole("heading", { name: "¡Pedido confirmado!" })).toBeFocused();
    await expect(page.getByText("Resultado local · SUCCEEDED/PAGADO")).toBeVisible();
    await expect(page.getByText("PAGADO (fixture)")).toBeVisible();
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(emailNoticeCopy);
    await expect(page.getByText("ana@example.test")).toHaveCount(0);
    const ariaSnapshot = await notice.ariaSnapshot();
    expect(ariaSnapshot).toContain("Confirmación por correo");
    expect(ariaSnapshot).toContain(emailNoticeCopy);
    expect(await notice.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return left >= 0 && right <= innerWidth && element.scrollWidth <= element.clientWidth;
    })).toBe(true);
    const icon = `/checkout-order-email-${width < 700 ? "mobile" : "desktop"}.svg`;
    expect(await notice.evaluate((element) => getComputedStyle(element, "::before").backgroundImage)).toContain(icon);
    await expect(await page.request.get(icon)).toBeOK();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /Copiar código de pedido/ })).toBeFocused();
    await captureCheckoutState(page, testInfo, "v014-confirmado-fixture");
  });

  test(`checkout verification recovers from a provider error on ${name}`, async ({ page }, testInfo) => {
    test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE !== "backend-mock", "requires the backend mock client mode");
    await page.setViewportSize({ width, height });
    const operationId = "00000000-0000-4000-8000-000000000154";
    const orderId = "PED-2026-00154";
    const order = {
      orderId,
      total: { amount: 139.90, currency: "PEN" },
      createdAt: "2026-11-26T15:00:00.000Z",
    };
    const requests: Array<{ stage: number; method: string }> = [];
    let stage = 0;
    const replies = [
      { status: 202, json: { data: { state: "SUBMITTED", order: { ...order, state: "CREADO" } } } },
      { status: 503, json: { error: { code: "SALES_UNAVAILABLE" } } },
      { status: 200, json: { data: { state: "SUCCEEDED", order: { ...order, state: "PAGADO" } } } },
    ];
    await page.route("**/api/checkout/**", async (route) => {
      requests.push({ stage, method: route.request().method() });
      if (route.request().url().endsWith(`/operations/${operationId}`)) {
        await route.fulfill(replies[stage]);
        return;
      }
      await route.abort();
    });

    await page.goto(`/checkout/confirmado/${orderId}?operationId=${operationId}`);
    const paid = page.getByRole("heading", { name: "¡Pedido confirmado!" });
    await expect(page.getByRole("heading", { name: "Estamos verificando tu pedido" })).toBeVisible();
    await expect(paid).toHaveCount(0);
    await captureCheckoutState(page, testInfo, "v014-verificacion-pendiente");

    stage = 1;
    await page.getByRole("button", { name: "Verificar pedido" }).click();
    await expect(page.getByRole("heading", { name: "No pudimos verificar el pedido" })).toBeVisible();
    await expect(paid).toHaveCount(0);
    await captureCheckoutState(page, testInfo, "v014-error-recuperable");

    stage = 2;
    await page.getByRole("button", { name: "Reintentar verificación" }).click();
    await expect(paid).toBeVisible();
    await expect(page.getByText("Estado verificado · SUCCEEDED/PAGADO")).toBeVisible();
    await expect(page.getByText("No pudimos registrar el pedido. Conservamos la operación para verificarla.", { exact: true })).toHaveCount(0);
    expect(requests).toEqual(expect.arrayContaining([
      { stage: 0, method: "GET" }, { stage: 1, method: "GET" }, { stage: 2, method: "GET" },
    ]));
    expect(new Set(requests.map((request) => request.method))).toEqual(new Set(["GET"]));
    await captureCheckoutState(page, testInfo, "v014-confirmado-tras-reintento");
  });
}

test("FE #102 controlled timeout recovers the same operation without another order POST", async ({ page, context }, testInfo) => {
  test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE !== "bff", "requires BFF UI with isolated browser fixtures");
  test.setTimeout(90_000);

  const operationId = "11111111-2222-4333-8444-555555555102";
  const orderId = "PED-2026-00902";
  const addressId = "QA-ADDRESS";
  const sku = "SKU-QA-102";
  const order = {
    orderId,
    total: { amount: 83.91, currency: "PEN" },
    createdAt: new Date().toISOString(),
  };
  const orderPosts: string[] = [];
  const operationReads: string[] = [];
  let transportElapsedMs = 0;
  let paidBySales = false;

  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== testInfo.project.use.baseURL) return route.abort("blockedbyclient");
    const reply = (data: unknown, status = 200) => route.fulfill({ status, json: { data } });
    switch (url.pathname) {
      case "/api/cart/current":
        return reply({ cartId: "QA-CART", version: 7, items: [{ sku, quantity: 1 }] });
      case "/api/checkout/delivery-addresses":
        return reply([{ addressId, label: "Casa QA", street: "Calle de prueba", district: "Lince", province: "Lima", department: "Lima" }]);
      case "/api/checkout/quotes":
        return reply({
          quoteId: "QA-QUOTE", expiresAt: new Date(Date.now() + 300_000).toISOString(),
          addressId, cartVersion: 7, lines: [{ sku, quantity: 1 }],
          subtotal: { amount: 75.91 },
          shipping: { amount: 8, estimatedDays: 2 },
          discount: { amount: 0 }, total: order.total,
        });
      case "/api/checkout/preparations":
        return reply({ checkoutOperationId: operationId, state: "PREPARED" }, 201);
      case "/api/checkout/orders": {
        expect(request.method()).toBe("POST");
        orderPosts.push(request.postDataJSON().checkoutOperationId);
        const startedAt = performance.now();
        await new Promise((resolve) => setTimeout(resolve, 21_000));
        transportElapsedMs = Math.round(performance.now() - startedAt);
        return route.abort("timedout");
      }
      case `/api/checkout/operations/${operationId}`:
        expect(request.method()).toBe("GET");
        operationReads.push(url.pathname);
        return paidBySales
          ? reply({ checkoutOperationId: operationId, state: "SUCCEEDED", order: { ...order, state: "PAGADO" } })
          : reply({ checkoutOperationId: operationId, state: "SUBMITTED", recoveryRequired: true, order: { ...order, state: "CREADO" } }, 202);
      default:
        return route.continue();
    }
  });

  await page.goto("/checkout");
  await page.getByRole("button", { name: "Continuar al resumen" }).click();
  await page.getByRole("button", { name: "Continuar al pago simulado" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrar consentimiento" }).click();
  await page.getByLabel("Nombre completo").fill("Checkout QA");
  await page.getByLabel("Número de documento").fill("12345678");
  await page.getByLabel("Teléfono").fill("999999999");
  await page.getByLabel("Correo electrónico").fill("checkout@example.test");
  const paid = page.getByRole("heading", { name: "¡Pedido confirmado!" });
  await expect(paid).toHaveCount(0);
  const requestFailed = page.waitForEvent("requestfailed", (request) =>
    new URL(request.url()).pathname === "/api/checkout/orders");
  await page.getByRole("button", { name: "Crear pedido" }).click();
  const browserError = (await requestFailed).failure()?.errorText;
  expect(browserError).toBe("net::ERR_TIMED_OUT");
  expect(transportElapsedMs).toBeGreaterThan(20_000);

  const verify = page.getByRole("button", { name: "Verificar operación original" });
  await expect(verify).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /resultado|verificar/i })).toBeVisible();
  await expect(paid).toHaveCount(0);
  await captureCheckoutState(page, testInfo, "fe102-resultado-incierto");

  const pending = page.waitForResponse((response) => response.url().endsWith(`/operations/${operationId}`));
  await verify.click();
  expect((await pending).status()).toBe(202);
  await expect(page.getByRole("button", { name: "Reintentar con la misma operación" })).toBeVisible();
  await expect(paid).toHaveCount(0);

  paidBySales = true;
  const recovered = page.waitForResponse((response) => response.url().endsWith(`/operations/${operationId}`));
  await verify.click();
  expect((await recovered).status()).toBe(200);
  await expect(paid).toBeVisible();
  await expect(page.getByText(orderId).first()).toBeVisible();
  expect(orderPosts).toEqual([operationId]);
  expect(operationReads.length).toBeGreaterThanOrEqual(2);
  expect(new Set(operationReads)).toEqual(new Set([`/api/checkout/operations/${operationId}`]));
  await captureCheckoutState(page, testInfo, "fe102-operacion-recuperada");
  console.log(JSON.stringify({ browserError, transportElapsedMs, operationId, orderId, orderPostCount: orderPosts.length, operationReads: operationReads.length }));
});

test("F-015/F-024 local integration fixtures stay isolated per SKU and cannot create orders", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE === "backend-mock", "runs only with local checkout fixtures");
  for (const scenario of [
    { name: /Nike Pitch/, sku: "NIK-PITCH-05", total: /102\.40/ },
    { name: /adidas Shorts/, sku: "ADI-ENT22-AZU-M", total: /92\.40/ },
  ]) {
    await page.goto("/checkout");
    await page.getByRole("radio", { name: scenario.name }).check();
    await expect(page.getByText("Se encontró 1 producto para esta compra.")).toBeVisible();
    await page.getByRole("button", { name: "Continuar al resumen" }).click();
    await expect(page.getByRole("heading", { name: "Resumen de envío" })).toBeVisible();
    await expect(page.getByText(scenario.sku)).toBeVisible();
    await expect(page.getByText(scenario.total)).toBeVisible();
    await expect(page.getByText("Escenario de integración local: no se preparará ni creará ningún pedido.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continuar al pago simulado" })).toBeDisabled();
  }
});

test("address form validates required fields and saves a local fixture address", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE === "backend-mock", "runs only with local checkout fixtures");
  await page.goto("/checkout");
  await page.getByRole("button", { name: "Agregar nueva dirección" }).click();
  await page.getByLabel("Etiqueta").fill("Nueva casa");
  await page.getByRole("textbox", { name: "Dirección" }).fill("Av. Prueba 10");
  await page.getByRole("textbox", { name: "Departamento" }).fill("Lima");
  await page.getByRole("textbox", { name: "Provincia" }).fill("Lima");
  await page.getByRole("textbox", { name: "Distrito" }).fill("Surco");
  await page.getByRole("textbox", { name: "Teléfono" }).fill("977777777");
  await page.getByRole("button", { name: "Guardar y usar esta dirección" }).click();
  await expect(page.getByRole("radio", { name: /Nueva casa/ })).toBeChecked();
  await expect(page.getByText("Av. Prueba 10, Surco, Lima")).toBeVisible();
});

test("address and quote summary remain usable at mobile and desktop widths", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE === "backend-mock", "runs only with local checkout fixtures");
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/checkout");
    await expect(page.getByRole("heading", { name: "¿Dónde entregamos tu pedido?" })).toBeVisible();
    await page.getByRole("button", { name: "Continuar al resumen" }).click();
    await expect(page.getByRole("heading", { name: "Resumen de envío" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continuar al pago simulado" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("backend-mock quotes the persisted Cart snapshot and version", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE !== "backend-mock", "requires local Backend and mock auth");
  // Opt-in integration smoke; run only against the disposable local PostgreSQL database.
  const sku = "SKU-MOCK-001";
  const addResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith("/api/cart/current/items") && response.request().method() === "POST",
  );
  await page.goto("/productos/zapatillas-running-aero-x");
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  const addResponse = await addResponsePromise;
  expect(addResponse.status()).toBe(201);

  const cart = await page.evaluate(async () => {
    const response = await fetch("/api/cart/current", { cache: "no-store" });
    if (!response.ok) throw new Error(`Cart request failed: ${response.status}`);
    return (await response.json()).data as {
      cartId: string;
      version: number;
      items: Array<{ sku: string; quantity: number }>;
    };
  });
  expect(cart.items).toEqual(expect.arrayContaining([expect.objectContaining({ sku, quantity: 1 })]));

  const quoteResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith("/api/checkout/quotes") && response.request().method() === "POST",
  );
  await page.goto("/checkout");
  await expect(page.getByText("Se encontró 1 producto para esta compra.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Productos del pedido" }).getByLabel("Cantidad: 1")).toBeVisible();
  await page.getByRole("button", { name: "Continuar al resumen" }).click();
  const quoteResponse = await quoteResponsePromise;
  expect(quoteResponse.ok()).toBeTruthy();
  const quote = (await quoteResponse.json()).data as {
    cartVersion: number;
    lines: Array<{ sku: string; quantity: number }>;
  };
  expect(quote.cartVersion).toBe(cart.version);
  expect(quote.lines).toEqual([{ sku, quantity: 1 }]);
  await expect(page.getByRole("heading", { name: "Resumen de envío" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Productos del pedido" }).getByLabel("Cantidad: 1")).toBeVisible();
});
