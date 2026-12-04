import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrderList } from "../../src/features/orders/OrderList";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("F-031 reorder action in order list", () => {
  it("shows the action in desktop and mobile presentations for eligible orders", () => {
    render(<OrderList reorderEnabled orders={[{
      orderId: "PED-MOCK-001", state: "PAGADO", total: { amount: 20, currency: "PEN" },
      createdAt: "2026-09-27T18:30:00.000Z",
    }]} />);
    expect(screen.getAllByRole("button", { name: "Agregar productos del pedido PED-MOCK-001 al carrito" })).toHaveLength(2);
  });

  it("lets the buyer attempt reorder for a created order in desktop and mobile", () => {
    render(<OrderList reorderEnabled orders={[{
      orderId: "PED-MOCK-002", state: "CREADO", total: { amount: 20, currency: "PEN" },
      createdAt: "2026-09-27T18:30:00.000Z",
    }]} />);
    expect(screen.getAllByRole("button", { name: "Agregar productos del pedido PED-MOCK-002 al carrito" })).toHaveLength(2);
  });
});
