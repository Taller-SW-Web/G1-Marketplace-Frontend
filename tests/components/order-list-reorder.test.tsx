import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrderList } from "../../src/features/orders/OrderList";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("F-031 reorder action in order list", () => {
  it("displays the verified product and its historical unit price", async () => {
    const sku = "ADI-ENT22-AZU-M";
    const fetchMock = vi.fn((url: string) => {
      const body = url.includes("/lines")
        ? { data: [{ sku, quantity: 1, purchaseUnitPrice: { amount: 0, currency: "PEN" }, product: {
          productId: "product-1", slug: "ent22-inka-athletics", name: "adidas Entrada 22",
          image: { url: "https://images.example/entrada.jpg", alt: "Camiseta azul" },
        } }] }
        : url.includes("/price")
          ? { data: { productId: "product-1", sku, price: { regularAmount: 79.9, saleAmount: null, currency: "PEN", discountPercent: null, validFrom: "2026-01-01T00:00:00Z", validUntil: null, priceVersion: 1 } }, meta: { channel: "MARKETPLACE", retrievedAt: "2026-12-07T00:00:00Z" } }
          : { data: [], page: { number: 0, size: 6, totalElements: 0, totalPages: 0 } };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<OrderList orders={[{ orderId: "PED-2026-00001", state: "PAGADO", total: { amount: 94.9, currency: "PEN" }, createdAt: "2026-12-03T18:30:00Z" }]} />);
    expect(await screen.findByText("adidas Entrada 22")).toBeDefined();
    expect(container.querySelector(".orders-redesign__line img")?.getAttribute("src")).toBe("https://images.example/entrada.jpg");
    expect(await screen.findByText(/Precio al que se compró:.*0[.,]00/)).toBeDefined();
    expect(fetchMock.mock.calls.some(([url]) => url.includes("/price"))).toBe(false);
    expect(fetchMock.mock.calls.some(([url]) => url.includes("q=ENT22"))).toBe(false);
  });
  it("keeps both products visible when one thumbnail is not HTTPS", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(Response.json({
      data: url.endsWith("/lines") ? [
        { sku: "POLO", quantity: 2, purchaseUnitPrice: { amount: 20, currency: "PEN" }, product: {
          productId: "polo", slug: "polo", name: "Polo azul", image: { url: "http://images.example/polo.jpg", alt: "" },
        } },
        { sku: "MEDIAS", quantity: 1, product: {
          productId: "medias", slug: "medias", name: "Medias negras", image: { url: "https://images.example/medias.jpg", alt: "" },
        } },
      ] : [],
    }))));
    const { container } = render(<OrderList orders={[{
      orderId: "PED-2026-00001", state: "PAGADO", total: { amount: 50, currency: "PEN" },
      createdAt: "2026-09-27T18:30:00.000Z",
    }]} />);
    expect(await screen.findByText("Polo azul")).toBeDefined();
    expect(screen.getByText("Medias negras")).toBeDefined();
    expect(screen.getByText(/Precio al que se compró:.*20[.,]00/)).toBeDefined();
    expect(Array.from(container.querySelectorAll(".orders-redesign__line img"), image => image.getAttribute("src")))
      .toEqual(["/images/product-placeholder.svg", "https://images.example/medias.jpg"]);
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
