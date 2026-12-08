import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OrderReorderControl } from "../../src/features/orders/ReorderAction";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

beforeEach(() => {
  sessionStorage.clear();
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
    this.open = true;
  });
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
    this.open = false;
  });
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); sessionStorage.clear(); });

it("opens a read-only preview and submits only the chosen variant and quantity", async () => {
  const unitPrice = { amount: 89.9, currency: "PEN" };
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/reorder-preview")) return Response.json({ data: [
      { sku: "POLO-AZUL-M", status: "AVAILABLE", maxQuantity: 6, unitPrice,
        product: { name: "Polo", variantLabel: "Color: Azul · Talla: M" } },
      { sku: "BALON", description: "Balón", status: "AVAILABLE", maxQuantity: 2, unitPrice },
      { sku: "POLO-ROJO-M", description: "Polo rojo", status: "OUT_OF_STOCK" },
    ] });
    if (init?.method === "POST") return Response.json({ data: {
      cartId: "11111111-1111-4111-8111-111111111111", version: 2,
      added: [{ sku: "POLO-AZUL-M", quantity: 2 }], adjustments: [],
    } });
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<OrderReorderControl orderId="PED-2026-00126" compact selective />);
  fireEvent.click(screen.getByRole("button", { name: "Comprar de nuevo" }));
  expect(await screen.findByText("Color: Azul · Talla: M")).toBeDefined();
  expect((screen.getByRole("checkbox", { name: /Polo rojo/ }) as HTMLInputElement).disabled).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Aumentar cantidad de Polo" }));
  fireEvent.click(screen.getByRole("button", { name: "Agregar al carrito" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
    items: [{ sku: "POLO-AZUL-M", quantity: 2, unitPrice }],
  });
  expect(await screen.findByText("Productos agregados al carrito")).toBeDefined();
});
