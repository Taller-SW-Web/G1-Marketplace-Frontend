import { expect, test } from '@playwright/test';

test('F010 OPEN-03 returns an out-of-range page to page 0 and preserves query context', async ({ page }) => {
  const product = {
    productId: 'ord-001',
    slug: 'g6-qa-marketplace-ord-001',
    name: 'G6 QA Marketplace ord-001',
    categoryId: 'running',
    brandId: 'brand',
    image: null,
  };

  await page.route('**/api/catalog/home', route => route.fulfill({
    status: 200,
    headers: { 'X-Catalog-Source': 'MOCK' },
    json: { categories: [], featuredProducts: [] },
  }));
  await page.route('**/api/catalog/filters', route => route.fulfill({
    status: 200,
    headers: { 'X-Catalog-Source': 'MOCK' },
    json: { categories: [], brands: [] },
  }));
  await page.route('**/api/catalog/products?**', route => {
    const url = new URL(route.request().url());
    const number = Number(url.searchParams.get('page') ?? '0');
    return route.fulfill({
      status: 200,
      headers: { 'X-Catalog-Source': 'MOCK' },
      json: {
        data: number === 2 ? [] : [product],
        page: { number, size: 1, totalElements: 2, totalPages: 2 },
        sort: url.searchParams.get('sort'),
      },
    });
  });

  await page.goto('/catalogo?q=G6+QA+Marketplace+Desempate&page=2&pageSize=1&sort=NAME_ASC');
  await expect(page.getByRole('heading', { name: 'Esta página ya no tiene productos' })).toBeVisible();
  const recover = page.getByRole('button', { name: 'Volver a la primera página' });
  await expect(recover).toBeVisible();

  const firstPage = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/catalog/products' && url.searchParams.get('page') === '0';
  });
  await recover.click();
  const response = await firstPage;
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ page: { number: 0, size: 1, totalElements: 2, totalPages: 2 } });
  await expect(page).toHaveURL(url =>
    url.searchParams.get('q') === 'G6 QA Marketplace Desempate' &&
    url.searchParams.get('page') === '0' &&
    url.searchParams.get('pageSize') === '1' &&
    url.searchParams.get('sort') === 'NAME_ASC',
  );
  await expect(page.locator('.product-card')).toHaveCount(1);
});
