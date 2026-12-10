import { test, expect, type Page } from '@playwright/test';

// SIMULADA; NO-G6 — browser-intercepted fixtures exercise FE behavior only.
const sourceProducts = [
  { productId: 'ord-004', name: 'Zeta', slug: 'zeta' },
  { productId: 'ord-002', name: 'Bota', slug: 'bota-segunda' },
  { productId: 'ord-001', name: 'Bota', slug: 'bota-primera' },
  { productId: 'ord-003', name: 'Alfa', slug: 'alfa' },
].map(product => ({
  ...product,
  categoryId: 'running',
  brandId: 'mock-brand',
  image: null,
}));

type Read = { sort: string | null; page: number; ids: string[] };

function providerOrder(sort: string | null) {
  return [...sourceProducts].sort((a, b) => {
    const byName = a.name.localeCompare(b.name, 'es');
    if (byName) return sort === 'NAME_DESC' ? -byName : byName;
    return a.productId.localeCompare(b.productId);
  });
}

async function mockCatalogApi(page: Page, reads: Read[]) {
  await page.route('**/api/catalog/filters', route => route.fulfill({
    status: 200,
    headers: { 'X-Catalog-Source': 'MOCK' },
    json: { categories: [], brands: [] },
  }));
  await page.route('**/api/catalog/home', route => route.fulfill({
    status: 200,
    headers: { 'X-Catalog-Source': 'MOCK' },
    json: { categories: [], featuredProducts: [] },
  }));
  await page.route('**/api/catalog/products**', async route => {
    const url = new URL(route.request().url());
    const sort = url.searchParams.get('sort');
    const pageNumber = Number(url.searchParams.get('page') ?? '0');
    const size = Number(url.searchParams.get('pageSize') ?? '2');
    const ordered = providerOrder(sort);
    const data = ordered.slice(pageNumber * size, pageNumber * size + size);
    reads.push({ sort, page: pageNumber, ids: data.map(product => product.productId) });
    await route.fulfill({
      status: 200,
      headers: { 'X-Catalog-Source': 'MOCK' },
      json: {
        data,
        page: { number: pageNumber, size, totalElements: ordered.length, totalPages: Math.ceil(ordered.length / size) },
        sort,
      },
    });
  });
}

test('F009 sends both allowed sorts, resets page, and keeps provider order across pages', async ({ page }) => {
  const reads: Read[] = [];
  await mockCatalogApi(page, reads);
  await page.goto('/catalogo?q=G6%20QA%20Marketplace%20Desempate&pageSize=2&page=1');

  const sortSelect = page.getByLabel('Ordenar por');
  await expect(sortSelect).toHaveValue('');
  await expect(sortSelect.locator('option:checked')).toHaveText('Orden del catálogo');
  await expect(page.locator('.pagination [aria-current="page"]')).toContainText('Página 2 de 2');

  for (const [sort, expected] of [
    ['NAME_ASC', ['ord-003', 'ord-001', 'ord-002', 'ord-004']],
    ['NAME_DESC', ['ord-004', 'ord-001', 'ord-002', 'ord-003']],
  ] as const) {
    await sortSelect.selectOption(sort);
    await expect(page).toHaveURL(url => url.searchParams.get('sort') === sort && !url.searchParams.has('page'));
    await expect(sortSelect).toHaveValue(sort);
    await expect(page.locator('.pagination [aria-current="page"]')).toContainText('Página 1 de 2');
    await expect(page.locator('.product-card h2')).toHaveText(expected.slice(0, 2).map(id => sourceProducts.find(product => product.productId === id)!.name));

    await page.getByRole('button', { name: 'Siguiente →' }).click();
    await expect(page).toHaveURL(url => url.searchParams.get('sort') === sort && url.searchParams.get('page') === '1');
    await expect(page.locator('.pagination [aria-current="page"]')).toContainText('Página 2 de 2');
    await expect(page.locator('.product-card h2')).toHaveText(expected.slice(2).map(id => sourceProducts.find(product => product.productId === id)!.name));
    expect(reads.filter(read => read.sort === sort).map(read => read.page)).toEqual([0, 1]);
    expect(reads.filter(read => read.sort === sort).flatMap(read => read.ids)).toEqual(expected);
  }
});

test('F009 leaves each returned page in provider order instead of sorting only its cards', async ({ page }) => {
  await page.route('**/api/catalog/filters', route => route.fulfill({ status: 200, headers: { 'X-Catalog-Source': 'MOCK' }, json: { categories: [], brands: [] } }));
  await page.route('**/api/catalog/products**', async route => {
    const url = new URL(route.request().url());
    const pageNumber = Number(url.searchParams.get('page') ?? '0');
    const data = pageNumber === 0
      ? [sourceProducts[0], sourceProducts[3]]
      : [sourceProducts[1], sourceProducts[2]];
    await route.fulfill({
      status: 200,
      headers: { 'X-Catalog-Source': 'MOCK' },
      json: { data, page: { number: pageNumber, size: 2, totalElements: 4, totalPages: 2 }, sort: 'NAME_ASC' },
    });
  });

  await page.goto('/catalogo?q=F009&pageSize=2&sort=NAME_ASC');
  await expect(page.locator('.product-card h2')).toHaveText(['Zeta', 'Alfa']);
  await page.getByRole('button', { name: 'Siguiente →' }).click();
  await expect(page).toHaveURL(/page=1/);
  await expect(page.locator('.product-card h2')).toHaveText(['Bota', 'Bota']);
});

test('F009 invalid sort shows criteria feedback and does not request product data', async ({ page }) => {
  const productRequests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/api/catalog/products')) productRequests.push(request.url());
  });

  await page.goto('/catalogo?q=F009&sort=PRICE_ASC');
  await expect(page.getByRole('heading', { name: 'Revisa los criterios del catálogo' })).toBeVisible();
  await expect(page.locator('.catalog-page p[role="alert"]')).toContainText('Revisa los criterios');
  await expect(page.getByRole('link', { name: 'Volver al catálogo' })).toBeVisible();
  expect(productRequests).toEqual([]);
});

test('F009 documents loading, recoverable error, retry, and empty result states', async ({ page }) => {
  await page.route('**/api/catalog/filters', route => route.fulfill({ status: 200, headers: { 'X-Catalog-Source': 'MOCK' }, json: { categories: [], brands: [] } }));
  let failed = true;
  await page.route('**/api/catalog/products**', async route => {
    if (failed) {
      await new Promise(resolve => setTimeout(resolve, 350));
      await route.fulfill({ status: 503, json: { code: 'CATALOG_TIMEOUT' } });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: { 'X-Catalog-Source': 'MOCK' },
      json: { data: [], page: { number: 0, size: 2, totalElements: 0, totalPages: 0 }, sort: 'NAME_DESC' },
    });
  });

  await page.goto('/catalogo?q=F009&pageSize=2&sort=NAME_DESC');
  await expect(page.locator('.result-count')).toContainText('Buscando productos');
  await expect(page.getByRole('status', { name: 'Cargando productos' })).toBeVisible();
  await expect(page.locator('.catalog-results p[role="alert"]')).toContainText('tardó demasiado');
  await expect(page.getByLabel('Ordenar por')).toHaveValue('NAME_DESC');
  failed = false;
  await page.locator('.catalog-results').getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No encontramos productos con estos criterios' })).toBeVisible();
  await expect(page.getByLabel('Ordenar por')).toHaveValue('NAME_DESC');
  await expect(page.locator('.pagination')).toHaveCount(0);
});

test('F009 browser history restores selected sort, filter, and page', async ({ page }) => {
  const reads: Read[] = [];
  await mockCatalogApi(page, reads);
  await page.goto('/catalogo?q=G6%20QA%20Marketplace%20Desempate&categoryIds=running&pageSize=2&page=1&sort=NAME_ASC');

  const sortSelect = page.getByLabel('Ordenar por');
  await expect(sortSelect).toHaveValue('NAME_ASC');
  await expect(sortSelect.locator('option:checked')).toHaveText('Nombre: A a Z');
  await sortSelect.selectOption('NAME_DESC');
  await expect(page).toHaveURL(url => url.searchParams.get('sort') === 'NAME_DESC' && !url.searchParams.has('page'));
  await page.goBack();
  await expect(sortSelect).toHaveValue('NAME_ASC');
  await expect(sortSelect.locator('option:checked')).toHaveText('Nombre: A a Z');
  expect(new URL(page.url()).searchParams.get('categoryIds')).toBe('running');
  expect(new URL(page.url()).searchParams.get('page')).toBe('1');
  await expect(page.locator('.pagination [aria-current="page"]')).toContainText('Página 2 de 2');
});
