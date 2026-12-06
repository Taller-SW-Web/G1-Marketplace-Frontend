import { expect, test } from "@playwright/test";

const featuredProduct = {
  productId: "qa-f006-product",
  slug: "qa-f006-product",
  name: "Producto QA F006",
  categoryId: "running",
  brandId: "qa-brand",
  image: null,
};

test("F006 empty Home CTA opens the catalog", async ({ page }) => {
  await page.route("**/api/catalog/home", (route) =>
    route.fulfill({
      json: { categories: [], featuredProducts: [] },
      headers: { "X-Catalog-Source": "MOCK" },
    }),
  );
  await page.route("**/api/catalog/products*", (route) =>
    route.fulfill({
      json: {
        data: [],
        page: { number: 0, size: 24, totalElements: 0, totalPages: 0 },
      },
      headers: { "X-Catalog-Source": "MOCK" },
    }),
  );

  await page.goto("/");
  const exploreCatalog = page.getByRole("link", {
    name: "Explorar catálogo",
    exact: true,
  });
  await expect(exploreCatalog).toHaveAttribute("href", "/catalogo");
  await exploreCatalog.click();
  await expect(page).toHaveURL(/\/catalogo(?:\?.*)?$/);
  await expect(page.getByRole("searchbox")).toBeVisible();
});

test("F006 anonymous favorite from a Home card opens O-003 without a write", async ({
  page,
}) => {
  let wishlistWrites = 0;
  await page.route("**/api/catalog/home", (route) =>
    route.fulfill({
      json: { categories: [], featuredProducts: [featuredProduct] },
      headers: { "X-Catalog-Source": "MOCK" },
    }),
  );
  await page.route("**/api/h3/session", (route) =>
    route.fulfill({ json: { enabled: true, identity: null, scope: "anonymous" } }),
  );
  await page.route("**/api/wishlist/**", (route) => {
    wishlistWrites += 1;
    return route.fulfill({ status: 500, json: { code: "UNEXPECTED_WRITE" } });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: featuredProduct.name })).toBeVisible();
  const favorite = page.getByRole("button", { name: "Guardar en favoritos" });
  await expect(favorite).toBeEnabled();
  await favorite.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Se requiere una sesión" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Ahora no" })).toBeFocused();
  expect(wishlistWrites).toBe(0);
  await page.keyboard.press("Escape");
  await expect(favorite).toBeFocused();
});
