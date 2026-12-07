import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrderList } from "../../src/features/orders/OrderList";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("F-031 reorder action in order list", () => {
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
