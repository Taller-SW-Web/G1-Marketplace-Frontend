import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrderList } from "../../src/features/orders/OrderList";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("F-031 reorder action in order list", () => {
  it("resolves name, image and current price for a simple product only when its base SKU matches", async () => {
    const sku = "ADI-ENT22-AZU-M";
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      const body = url.includes("/lines")
        ? { data: [{ sku, quantity: 1 }] }
        : url.includes("/variants")
          ? { data: { productId: "product-1", hasVariants: false, baseSku: sku, attributes: [], variants: [] } }
          : url.includes("/price")
            ? { data: { productId: "product-1", sku, price: { regularAmount: 79.9, saleAmount: null, currency: "PEN", discountPercent: null, validFrom: "2026-01-01T00:00:00Z", validUntil: null, priceVersion: 1 } }, meta: { channel: "MARKETPLACE", retrievedAt: "2026-12-07T00:00:00Z" } }
            : url.includes("q=ENT22")
              ? { data: [{ productId: "product-1", slug: "adidas-entrada-22", name: "adidas Entrada 22", categoryId: "cat", brandId: "brand", image: { url: "https://images.example/entrada.jpg", alt: "Camiseta azul" } }], page: { number: 0, size: 3, totalElements: 1, totalPages: 1 } }
              : { data: [], page: { number: 0, size: 6, totalElements: 0, totalPages: 0 } };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    }));
    const { container } = render(<OrderList orders={[{ orderId: "PED-2026-00001", state: "PAGADO", total: { amount: 94.9, currency: "PEN" }, createdAt: "2026-12-03T18:30:00Z" }]} />);
    expect(await screen.findByText("adidas Entrada 22")).toBeDefined();
    expect(container.querySelector(".orders-redesign__line img")?.getAttribute("src")).toBe("https://images.example/entrada.jpg");
    expect(screen.getByText(/Precio actual:.*79[.,]90/)).toBeDefined();
  });
  it("shows historical quantity and total while catalog data is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(new Response(
      url.includes("/lines") ? JSON.stringify({ data: [{ sku: "SKU-A", description: "Zapatilla azul", quantity: 2 }] })
        : JSON.stringify({ error: { code: "CATALOG_UNAVAILABLE" } }),
      { status: url.includes("/lines") ? 200 : 503 },
    ))));
    render(<OrderList orders={[{
      orderId: "PED-2026-00001", state: "PAGADO", total: { amount: 175, currency: "PEN" },
      createdAt: "2026-09-27T18:30:00.000Z",
    }]} />);
    expect(await screen.findByText("Zapatilla azul")).toBeDefined();
    expect(screen.getByText("Cantidad: 2")).toBeDefined();
    expect(screen.getByText(/Total pagado:/)).toBeDefined();
  });
  it("shows one responsive reorder action for an eligible order", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [] }), { status: 200 })));
    render(<OrderList reorderEnabled orders={[{
      orderId: "PED-MOCK-001", state: "PAGADO", total: { amount: 20, currency: "PEN" },
      createdAt: "2026-09-27T18:30:00.000Z",
    }]} />);
    expect(screen.getAllByRole("button", { name: "Agregar productos del pedido PED-MOCK-001 al carrito" })).toHaveLength(1);
  });

  it("shows the action for a created order", () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [] }), { status: 200 })));
    render(<OrderList reorderEnabled orders={[{
      orderId: "PED-MOCK-002", state: "CREADO", total: { amount: 20, currency: "PEN" },
      createdAt: "2026-09-27T18:30:00.000Z",
    }]} />);
    expect(screen.getAllByRole("button", { name: "Agregar productos del pedido PED-MOCK-002 al carrito" })).toHaveLength(1);
  });
});
