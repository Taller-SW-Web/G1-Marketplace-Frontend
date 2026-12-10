import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ReorderAction, ReorderResultDialog } from "../../src/features/orders/ReorderAction";

describe("F-031 reorder presentation", () => {
  it("uses the requested action label and disables duplicate input while busy", () => {
    const onReorder = vi.fn();
    render(<ReorderAction busy onReorder={onReorder} />);
    const button = screen.getByRole("button", { name: "Agregando productos al carrito" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("shows confirmed additions and adjustments and opens the cart only for added lines", () => {
    const onViewCart = vi.fn();
    const onClose = vi.fn();
    render(<ReorderResultDialog result={{
      cartId: "cart-fixture",
      version: 3,
      added: [{ sku: "SKU-AVAILABLE", quantity: 2 }],
      adjustments: [
        { sku: "SKU-RETIRED", reason: "NOT_AVAILABLE" },
        { sku: "SKU-EMPTY-STOCK", reason: "OUT_OF_STOCK" },
        { sku: "SKU-LIMITED", reason: "STOCK_LIMIT" },
        { sku: "SKU-UNCONFIRMED", reason: "COMMERCE_DATA_UNAVAILABLE" },
      ],
    }} onViewCart={onViewCart} onClose={onClose} />);

    expect(screen.getByRole("dialog", { name: "Resultado parcial del reordenado" })).toBeDefined();
    expect(screen.getByText("Producto SKU-AVAILABLE · Cantidad agregada: 2")).toBeDefined();
    expect(screen.getByText("Producto SKU-RETIRED · Ya no está disponible")).toBeDefined();
    expect(screen.getByText("Producto SKU-EMPTY-STOCK · No hay unidades disponibles")).toBeDefined();
    expect(screen.getByText("Producto SKU-LIMITED · Se agregó la cantidad disponible")).toBeDefined();
    expect(screen.getByRole("region", { name: "Ajustados" }).textContent).toContain("SKU-LIMITED");
    expect(screen.getByRole("region", { name: "No disponibles" }).textContent).toContain("SKU-EMPTY-STOCK");
    expect(screen.getByRole("region", { name: "Disponibilidad por confirmar" }).textContent)
      .toBe("Disponibilidad por confirmarProducto SKU-UNCONFIRMED · No se pudo confirmar su disponibilidad. No se agregó.");
    expect(screen.getByRole("status").textContent).toMatch(/No se creó una compra/);
    const addedRegion = screen.getByRole("region", { name: "Agregados al carrito" });
    expect(addedRegion.textContent).toContain("Producto SKU-AVAILABLE · Cantidad agregada: 2");
    expect(addedRegion.textContent).not.toContain("SKU-EMPTY-STOCK");
    fireEvent.click(screen.getByRole("button", { name: "Ver carrito" }));
    expect(onViewCart).toHaveBeenCalledOnce();
  });

  it("shows the complete state only after the response confirms additions", () => {
    render(<ReorderResultDialog result={{
      cartId: "cart-fixture", version: 4,
      added: [{ sku: "SKU-CURRENT", quantity: 1 }], adjustments: [],
    }} onViewCart={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Productos agregados al carrito" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Ver carrito" })).toBeDefined();
  });

  it("shows an empty confirmed result without offering the cart", () => {
    render(<ReorderResultDialog result={{
      cartId: "cart-fixture", version: 3, added: [],
      adjustments: [{ sku: "SKU-EMPTY", reason: "OUT_OF_STOCK" }],
    }} onViewCart={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole("dialog", { name: "No se agregaron productos" })).toBeDefined();
    expect(screen.getByRole("status").textContent).toMatch(/No se agregaron productos al carrito/);
    expect(screen.getByText("Producto SKU-EMPTY · No hay unidades disponibles")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Ver carrito" })).toBeNull();
  });

  it("traps Tab and Shift+Tab, closes on Escape, and restores focus", () => {
    function Harness() {
      const [opened, setOpened] = useState(false);
      return <>
        <button onClick={() => setOpened(true)}>Abrir resultado</button>
        {opened && <ReorderResultDialog
          result={{ cartId: "cart-fixture", version: 3, added: [{ sku: "SKU-A", quantity: 1 }], adjustments: [] }}
          onViewCart={vi.fn()}
          onClose={() => setOpened(false)}
        />}
      </>;
    }
    render(<Harness />);
    const launcher = screen.getByRole("button", { name: "Abrir resultado" });
    launcher.focus();
    fireEvent.click(launcher);
    screen.getByRole("dialog", { name: "Productos agregados al carrito" });
    const title = screen.getByRole("heading", { name: "Productos agregados al carrito" });
    const viewCart = screen.getByRole("button", { name: "Ver carrito" });
    const close = screen.getByRole("button", { name: "Cerrar" });
    expect(document.activeElement).toBe(title);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }));
    expect(document.activeElement).toBe(close);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    expect(document.activeElement).toBe(viewCart);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }));
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(launcher);
  });
});
