import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CheckoutProgress, OrderConfirmationSummary } from "../../src/features/checkout/CheckoutComponents";
import { createFixtureQuote } from "../../src/features/checkout/fixtures";

const paidOperation = { checkoutOperationId: "op-1", state: "SUCCEEDED", orderId: "PED-1", orderState: "PAGADO", orderTotal: 355, orderCreatedAt: "2026-10-27T10:00:00Z" } as const;

function renderSummary(props: { bff?: boolean; backendMockEnabled?: boolean; discount?: number }) {
  const base = createFixtureQuote("ADR-MOCK-0001");
  const quote = { ...base, discount: props.discount ?? 0 };
  return render(<OrderConfirmationSummary orderId="PED-1" operationId="op-1" operation={paidOperation} quote={quote}
    backendMockEnabled={props.backendMockEnabled ?? false} bff={props.bff ?? false} copyMessage="" onCopy={vi.fn()} />);
}

describe("Order confirmation (V-014)", () => {
  it("labels the email notice as a preview in local-fixtures and backend-mock, where no email is sent", () => {
    for (const backendMockEnabled of [false, true]) {
      const { unmount } = renderSummary({ bff: false, backendMockEnabled });
      expect(screen.getByRole("note").textContent).toContain("Vista previa: en una compra real, te enviaremos una confirmación al correo registrado.");
      unmount();
    }
  });

  it("links the BFF confirmation to the order detail as the primary action, next to Seguir comprando", () => {
    renderSummary({ bff: true, backendMockEnabled: true });

    const link = screen.getByRole("link", { name: "Ver mi pedido" });
    expect(link.getAttribute("href")).toBe("/mis-pedidos/PED-1");
    expect(link.className).toContain("button--primary");
    expect(screen.getByRole("button", { name: "Seguir comprando" }).className).toContain("button--secondary");
  });

  it("does not offer an order link for a local fixture result and makes Seguir comprando the primary action", () => {
    renderSummary({});

    expect(screen.queryByRole("link", { name: "Ver mi pedido" })).toBeNull();
    expect(screen.getByRole("button", { name: "Seguir comprando" }).className).toContain("button--primary");
  });

  it("hides internal ids and test labels from the buyer", () => {
    renderSummary({ bff: true, backendMockEnabled: true });

    expect(screen.queryByText(/Operación de prueba|op-1/)).toBeNull();
    expect(screen.queryByText(/Vista previa|BFF|SUCCEEDED|fixture/i)).toBeNull();
    expect(screen.getByText("Te enviaremos una confirmación al correo registrado.")).toBeDefined();
  });

  it("lists amounts in the same order as the summary and omits a zero discount", () => {
    const { container, rerender } = renderSummary({ bff: true });
    const labels = () => Array.from(container.querySelectorAll(".checkout-confirmation-items dt")).map((node) => node.textContent);

    expect(labels()).toEqual(["Subtotal", "Envío", "Total confirmado"]);

    const quote = { ...createFixtureQuote("ADR-MOCK-0001"), discount: 20 };
    rerender(<OrderConfirmationSummary orderId="PED-1" operationId="op-1" operation={paidOperation} quote={quote}
      backendMockEnabled={false} bff copyMessage="" onCopy={vi.fn()} />);
    expect(labels()).toEqual(["Subtotal", "Descuento", "Envío", "Total confirmado"]);
  });
});

describe("Checkout progress on a confirmed order", () => {
  it("marks every step as complete while keeping the last one as the current step", () => {
    const { container } = render(<CheckoutProgress currentStep={3} completed />);
    const steps = Array.from(container.querySelectorAll("li"));

    expect(steps).toHaveLength(4);
    expect(steps.every((step) => step.classList.contains("is-complete"))).toBe(true);
    expect(steps.some((step) => step.classList.contains("is-current"))).toBe(false);
    expect(steps[3].getAttribute("aria-current")).toBe("step");
  });
});
