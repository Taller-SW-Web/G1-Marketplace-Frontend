import { expect, test } from "./e2e/csp-guard";

for (const width of [320, 1280]) {
  test(`checkout local fixtures cover coupon, consent, and the paid email notice at ${width}px`, async ({ page }) => {
    test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE === "backend-mock", "runs only with local checkout fixtures");
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/checkout");
    await expect(page.getByText("Fixtures locales")).toBeVisible();
    await page.getByRole("button", { name: "Continuar al resumen" }).click();
    await expect(page.getByRole("heading", { name: "Resumen de envío" })).toBeVisible();
    await page.getByLabel("Código promocional").fill("SAVE20");
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(page.getByText("Cupón aplicado.")).toBeVisible();
    await page.getByRole("button", { name: "Continuar al pago simulado" }).click();
    await expect(page.getByRole("heading", { name: "Pago simulado" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Registrar consentimiento" })).toBeDisabled();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Registrar consentimiento" }).click();
    await expect(page.getByRole("heading", { name: "Confirma y crea tu pedido" })).toBeVisible();
    await page.getByLabel("Nombre completo").fill("Ana Prueba");
    await page.getByLabel("Número de documento").fill("12345678");
    await page.getByLabel("Teléfono").fill("999999999");
    await page.getByLabel("Correo electrónico").fill("ana@example.test");
    await expect(page.getByRole("note")).toHaveCount(0);
    await page.getByRole("button", { name: "Crear pedido" }).press("Enter");
    await expect(page.getByRole("heading", { name: "¡Pedido confirmado!" })).toBeFocused();
    await expect(page.getByText("Resultado local · SUCCEEDED/PAGADO")).toBeVisible();
    await expect(page.getByText("PAGADO (fixture)")).toBeVisible();
    const notice = page.getByRole("note");
    await expect(notice).toBeVisible();
    const copy = "Vista previa: en una compra real, te enviaremos una confirmación al correo registrado.";
    await expect(notice).toContainText(copy);
    await expect(page.getByText("ana@example.test")).toHaveCount(0);
    const ariaSnapshot = await notice.ariaSnapshot();
    expect(ariaSnapshot).toContain("Confirmación por correo");
    expect(ariaSnapshot).toContain(copy);
    expect(await notice.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return left >= 0 && right <= innerWidth && element.scrollWidth <= element.clientWidth;
    })).toBe(true);
    const icon = `/checkout-order-email-${width < 700 ? "mobile" : "desktop"}.svg`;
    expect(await notice.evaluate((element) => getComputedStyle(element, "::before").backgroundImage)).toContain(icon);
    await expect(await page.request.get(icon)).toBeOK();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /Copiar código de pedido/ })).toBeFocused();
  });
}

test("F-015/F-024 local integration fixtures stay isolated per SKU and cannot create orders", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE === "backend-mock", "runs only with local checkout fixtures");
  for (const scenario of [
    { name: /Nike Pitch/, sku: "NIK-PITCH-05", total: /102\.40/ },
    { name: /adidas Shorts/, sku: "ADI-ENT22-AZU-M", total: /92\.40/ },
  ]) {
    await page.goto("/checkout");
    await page.getByRole("radio", { name: scenario.name }).check();
    await expect(page.getByText("Se encontraron 1 productos para esta compra.")).toBeVisible();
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

test("F-015/F-024 local integration fixtures stay isolated per SKU and cannot create orders", async ({ page }) => {
  test.skip(process.env.NEXT_PUBLIC_CHECKOUT_MODE === "backend-mock", "runs only with local checkout fixtures");
  for (const scenario of [
    { name: /Nike Pitch/, sku: "NIK-PITCH-05", total: /102\.40/ },
    { name: /adidas Shorts/, sku: "ADI-ENT22-AZU-M", total: /92\.40/ },
  ]) {
    await page.goto("/checkout");
    await page.getByRole("radio", { name: scenario.name }).check();
    await expect(page.getByText("Se encontraron 1 productos para esta compra.")).toBeVisible();
    await page.getByRole("button", { name: "Continuar al resumen" }).click();
    await expect(page.getByRole("heading", { name: "Resumen de envío" })).toBeVisible();
    await expect(page.getByText(scenario.sku)).toBeVisible();
    await expect(page.getByText(scenario.total)).toBeVisible();
    await expect(page.getByText("Escenario de integración local: no se preparará ni creará ningún pedido.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continuar al pago simulado" })).toBeDisabled();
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
  await expect(page.getByText(/Se encontraron 1 productos para esta compra/)).toBeVisible();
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
  await expect(page.getByText(`${sku} × 1`)).toBeVisible();
});
