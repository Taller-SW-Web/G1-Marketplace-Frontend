import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { WishlistProvider } from "../../src/features/wishlist/WishlistProvider";
import { ProductCard } from "../../src/features/catalog/ProductCard";
import { isCatalogPage, isHome } from "../../src/features/catalog/api";
import { fetchProductAvailability } from "../../src/features/catalog/services/product-availability.service";
import { fetchProductPrice } from "../../src/features/catalog/services/product-price.service";
import { fetchProductVariants } from "../../src/features/catalog/services/product-variants.service";
import type { ProductAvailabilityResponseDTO } from "../../src/features/catalog/types/product-availability.types";
import type { ProductCardDTO } from "../../src/features/catalog/types";

vi.mock("../../src/features/catalog/services/product-availability.service");
vi.mock("../../src/features/catalog/services/product-price.service");
vi.mock("../../src/features/catalog/services/product-variants.service");

const product: ProductCardDTO = {
  productId: "without-image", slug: "producto-sin-imagen", name: "Producto sin imagen",
  categoryId: "running", brandId: "brand", image: null,
};

describe("ProductCard optional image", () => {
  it("shows an accessible local placeholder and preserves the product link", () => {
    render(<WishlistProvider enabled={false}><ProductCard product={product} returnPath="/catalogo?q=running&page=1" /></WishlistProvider>);
    expect(screen.getByRole("img", { name: "Imagen no disponible para Producto sin imagen" }).getAttribute("src"))
      .toBe("/images/product-placeholder.svg");
    expect(screen.getByRole("heading", { name: product.name })).toBeTruthy();
    expect(screen.getByRole("link").getAttribute("href"))
      .toBe("/productos/producto-sin-imagen?returnTo=%2Fcatalogo%3Fq%3Drunning%26page%3D1");
  });

  it("keeps a provided image and its alternative text", () => {
    render(<WishlistProvider enabled={false}><ProductCard product={{ ...product, image: { url: "/fixtures/product-0.svg", alt: "Imagen del producto" } }} returnPath="/catalogo" /></WishlistProvider>);
    expect(screen.getByRole("img", { name: "Imagen del producto" }).getAttribute("src"))
      .toBe("/fixtures/product-0.svg");
  });

  it("accepts explicit image absence in home and catalog but rejects malformed image objects", () => {
    const home = (card: unknown) => ({ categories: [], featuredProducts: [card] });
    const page = (card: unknown) => ({ data: [card], page: { number: 0, size: 24, totalElements: 1, totalPages: 1 } });
    expect(isHome(home(product))).toBe(true);
    expect(isCatalogPage(page(product))).toBe(true);
    for (const image of [{}, { url: "javascript:alert(1)", alt: "unsafe" }, "", undefined]) {
      expect(isHome(home({ ...product, image }))).toBe(false);
      expect(isCatalogPage(page({ ...product, image }))).toBe(false);
    }
  });
});

const sku = "QA-SKU";
const checkedAt = "2026-12-04T18:00:00.000Z";

function renderSingleSkuListing(productId: string) {
  vi.stubGlobal("IntersectionObserver", class {
    constructor(private readonly callback: IntersectionObserverCallback) {}

    observe(target: Element) {
      queueMicrotask(() => this.callback(
        [{ isIntersecting: true, target } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      ));
    }

    unobserve() {}
    disconnect() {}
  });
  const item = { ...product, productId, slug: productId };
  vi.mocked(fetchProductVariants).mockResolvedValueOnce({ data: {
    productId, hasVariants: true, attributes: [],
    variants: [{ variantId: "qa-variant", sku, status: "ACTIVE", attributes: {}, image: null }],
  } });
  vi.mocked(fetchProductPrice).mockResolvedValueOnce({
    data: { productId, sku, price: {
      regularAmount: 79.9, saleAmount: null, currency: "PEN", discountPercent: null,
      validFrom: checkedAt, validUntil: null, priceVersion: 1,
    } },
    meta: { channel: "MARKETPLACE", retrievedAt: checkedAt },
  });
  render(<WishlistProvider enabled={false}><ProductCard product={item} returnPath="/catalogo" listing={{}} /></WishlistProvider>);
}

describe("compra rápida del SKU único", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["AVAILABLE", "STOCK_LOW"] as const)("espera la confirmación %s antes de habilitar la compra", async (availability) => {
    const productId = `sku-${availability.toLowerCase().replaceAll("_", "-")}`;
    let confirm!: (response: ProductAvailabilityResponseDTO) => void;
    vi.mocked(fetchProductAvailability).mockImplementationOnce(() => new Promise(resolve => { confirm = resolve; }));
    renderSingleSkuListing(productId);

    await waitFor(() => expect(fetchProductAvailability).toHaveBeenCalledWith(productId, sku, expect.any(AbortSignal)));
    expect(screen.getByRole("link", { name: "Elegir opciones" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Agregar al carrito" })).toBeNull();

    confirm({ data: { productId, sku, availability, checkedAt } });
    expect((await screen.findByRole<HTMLButtonElement>("button", { name: "Agregar al carrito" })).disabled).toBe(false);
  });

  it.each([
    { productId: "agotado", availability: "OUT_OF_STOCK", inventoryProductId: "agotado" },
    { productId: "indeterminado", availability: "UNDETERMINED", inventoryProductId: "indeterminado" },
    { productId: "identidad-incorrecta", availability: "AVAILABLE", inventoryProductId: "otro-producto" },
    { productId: "inventario-indisponible", availability: null, inventoryProductId: "inventario-indisponible" },
  ] as const)("conserva el acceso a la ficha si no se confirma stock para $productId", async ({ productId, availability, inventoryProductId }) => {
    const inventory = vi.mocked(fetchProductAvailability);
    if (availability === null) inventory.mockRejectedValueOnce(new Error("Inventario no disponible"));
    else inventory.mockResolvedValueOnce({ data: { productId: inventoryProductId, sku, availability, checkedAt } });

    renderSingleSkuListing(productId);
    await screen.findByText(/79[.,]90/);
    await waitFor(() => expect(inventory).toHaveBeenCalledWith(productId, sku, expect.any(AbortSignal)));
    expect(screen.getByRole("link", { name: "Elegir opciones" }).getAttribute("href")).toBe(`/productos/${productId}?returnTo=%2Fcatalogo`);
    expect(screen.queryByRole("button", { name: "Agregar al carrito" })).toBeNull();
  });
});
