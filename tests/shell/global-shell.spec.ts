import { expect, test } from "@playwright/test";

const home = {
  categories: [
    { categoryId: "calzado", name: "Calzado" },
    { categoryId: "ropa", name: "Ropa" },
  ],
  featuredProducts: [],
};

const searchResults = {
  data: [
    {
      productId: "shoe-1",
      slug: "zapatilla-carrera",
      name: "Zapatilla de carrera",
      categoryId: "calzado",
      brandId: "marca-1",
      image: null,
    },
  ],
  page: { number: 0, size: 6, totalElements: 1, totalPages: 1 },
};

async function stubCatalog(page: import("@playwright/test").Page) {
  await page.route("**/api/catalog/home", (route) => route.fulfill({
    status: 200,
    headers: { "x-catalog-source": "REAL" },
    json: home,
  }));
  await page.route("**/api/catalog/products**", (route) => route.fulfill({
    status: 200,
    headers: { "x-catalog-source": "REAL" },
    json: searchResults,
  }));
}

test("global shell desktop and mobile states match their approved content", async ({ page }, testInfo) => {
  await stubCatalog(page);

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Inka Athletics, inicio" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Categorías" })).toBeVisible();
  await expect(page.getByText("Ayuda con mi pedido", { exact: true })).toBeVisible();
  await expect(page.getByText("Ayuda", { exact: true })).toBeHidden();

  await page.getByRole("button", { name: /Explorar categorías/ }).click();
  await expect(page.getByRole("region", { name: "Explorar categorías" })).toBeVisible();
  const desktopSearch = page.getByRole("combobox", { name: "Buscar productos" });
  await desktopSearch.fill("carrera");
  await expect(page.getByRole("option", { name: "Zapatilla de carrera" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("shell-desktop-after.png"), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const mobileMenuButton = page.getByRole("button", { name: "Abrir menú de categorías" });
  await expect(mobileMenuButton).toBeVisible();
  await mobileMenuButton.click();
  const drawer = page.getByRole("dialog", { name: "Explorar categorías" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("link", { name: "Calzado" })).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await drawer.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("shell-mobile-menu-after.png"), fullPage: true });
  await drawer.getByRole("button", { name: "Cerrar menú" }).click();
  await expect(mobileMenuButton).toBeFocused();

  await expect(page.getByText("Ayuda", { exact: true })).toBeVisible();
  await expect(page.getByText("Envíos", { exact: true })).toBeVisible();
  await expect(page.getByText("Privacidad", { exact: true })).toBeVisible();
  await expect(page.getByText("Ayuda con mi pedido", { exact: true })).toBeHidden();
  const mobileSearch = page.getByRole("combobox", { name: "Buscar productos" });
  await mobileSearch.fill("carrera");
  await expect(page.getByRole("option", { name: "Zapatilla de carrera" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("shell-mobile-search-footer-after.png"), fullPage: true });
});
