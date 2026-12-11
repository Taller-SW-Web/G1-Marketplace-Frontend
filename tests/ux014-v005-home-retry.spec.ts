import { expect, test, type Page, type TestInfo } from "@playwright/test";

const product = {
  productId: "qa-v005-running-1",
  name: "Zapatillas de prueba",
  slug: "zapatillas-de-prueba",
  categoryId: "running",
  brandId: "qa",
  image: { url: "/fixtures/product-0.svg", alt: "Producto de prueba" },
};
const homePayload = {
  categories: [{ categoryId: "running", name: "Running" }],
  featuredProducts: [],
};
const productsPayload = {
  data: [product],
  page: { number: 0, size: 48, totalElements: 1, totalPages: 1 },
  sort: null,
};

type RetestOptions = {
  name: string;
  viewport: { width: number; height: number };
  reducedMotion?: "reduce";
  withoutIntersectionObserver?: boolean;
};

const cases: RetestOptions[] = [
  { name: "escritorio con IntersectionObserver", viewport: { width: 1440, height: 900 } },
  {
    name: "móvil con movimiento reducido",
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  },
  {
    name: "escritorio sin IntersectionObserver",
    viewport: { width: 1440, height: 900 },
    withoutIntersectionObserver: true,
  },
];

async function stubCatalog(page: Page) {
  let homeRequests = 0;
  const homeStatuses: number[] = [];

  await page.route("**/api/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/catalog/home") {
      homeRequests += 1;
      const status = homeRequests === 1 ? 503 : 200;
      homeStatuses.push(status);
      await route.fulfill({
        status,
        contentType: "application/json",
        headers: status === 200 ? { "x-catalog-source": "MOCK" } : undefined,
        body: JSON.stringify(status === 200 ? homePayload : { code: "CATALOG_UNAVAILABLE" }),
      });
      return;
    }

    if (pathname === "/api/catalog/products") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "x-catalog-source": "MOCK" },
        body: JSON.stringify(productsPayload),
      });
      return;
    }

    // ProductCard can request optional price/availability data. Keep those local
    // requests deterministic and ensure this test never reaches an external API.
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ code: "QA_MOCK_UNAVAILABLE" }),
    });
  });

  return {
    homeRequests: () => homeRequests,
    homeStatuses: () => [...homeStatuses],
  };
}

async function attachScreenshot(page: Page, testInfo: TestInfo, name: string) {
  await page.evaluate(() => {
    document.querySelectorAll("nextjs-portal").forEach((element) => element.remove());
  });
  await page.addStyleTag({ content: ".marketplace-header, .skip-link { display: none !important; }" });
  await testInfo.attach(name, {
    body: await page.locator(".home-landing").screenshot({ animations: "disabled" }),
    contentType: "image/png",
  });
}

for (const scenario of cases) {
  test(`V-005 · las secciones siguen visibles tras reintentar (${scenario.name})`, async ({ page }, testInfo) => {
    await page.setViewportSize(scenario.viewport);
    if (scenario.reducedMotion) await page.emulateMedia({ reducedMotion: scenario.reducedMotion });
    if (scenario.withoutIntersectionObserver) {
      await page.addInitScript(() => {
        Object.defineProperty(window, "IntersectionObserver", { configurable: true, value: undefined });
      });
    }

    const calls = await stubCatalog(page);
    await page.goto("/", { waitUntil: "domcontentloaded" });

    await expect(page.locator(".home-landing [role=alert]")).toContainText("Inicio:");
    await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Destacados de Inka Athletics" })).toBeVisible();
    expect(calls.homeStatuses()).toEqual([503]);
    if (scenario.name === "escritorio con IntersectionObserver") {
      await attachScreenshot(page, testInfo, "v005-error-desktop-lab-mock.png");
    }
    if (scenario.name === "móvil con movimiento reducido") {
      await attachScreenshot(page, testInfo, "v005-error-mobile-reduced-motion-lab-mock.png");
    }

    await page.getByRole("button", { name: "Reintentar" }).click();

    await expect(page.getByRole("region", { name: "Compra por categoría" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Colecciones" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Destacados para ti" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Por qué comprar en Inka Athletics" })).toBeVisible();
    await expect.poll(calls.homeRequests).toBe(2);
    expect(calls.homeStatuses()).toEqual([503, 200]);

    const sections = page.locator(".home-reveal");
    await expect(sections).toHaveCount(4);
    for (const section of await sections.all()) {
      await section.scrollIntoViewIfNeeded();
      await expect.poll(() => section.evaluate((node) => Number(getComputedStyle(node).opacity)))
        .toBeGreaterThan(0);
      if (scenario.withoutIntersectionObserver || scenario.reducedMotion) {
        await expect(section).not.toHaveClass(/is-revealed/);
      } else {
        await expect(section).toHaveClass(/is-revealed/);
      }
    }

    const itemOpacities = await page.locator(".home-reveal li").evaluateAll((items) =>
      items.map((item) => Number(getComputedStyle(item).opacity)),
    );
    expect(itemOpacities.length).toBeGreaterThan(0);
    expect(itemOpacities.every((opacity) => opacity > 0)).toBe(true);

    if (scenario.name === "escritorio con IntersectionObserver") {
      await attachScreenshot(page, testInfo, "v005-retry-desktop-lab-mock.png");
    }
    if (scenario.name === "móvil con movimiento reducido") {
      await attachScreenshot(page, testInfo, "v005-retry-mobile-reduced-motion-lab-mock.png");
    }
  });
}
