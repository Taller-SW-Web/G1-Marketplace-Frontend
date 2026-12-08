import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// El flag de QA se resuelve al cargar el módulo: debe fijarse antes de importar el checkout.
vi.hoisted(() => { process.env.NEXT_PUBLIC_CHECKOUT_QA = "true"; });

import { CheckoutFlow } from "../../src/features/checkout/CheckoutFlow";
import { OrderConfirmationSummary } from "../../src/features/checkout/CheckoutComponents";
import { CheckoutOrderSummary, CheckoutQuoteContainer, CheckoutTotalsSummary } from "../../src/features/checkout/CheckoutSteps";
import { createFixtureQuote, type CheckoutQuote } from "../../src/features/checkout/fixtures";

describe("Checkout with NEXT_PUBLIC_CHECKOUT_QA=true keeps the technical QA labels", () => {
  it("shows the fixture eyebrow, scenario picker and selectable sample codes", async () => {
    render(<CheckoutFlow />);
    expect(screen.getByText("Fixtures locales")).toBeDefined();
    expect(screen.getByText("Escenario local aislado")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    const promoCode = screen.getByLabelText("Código promocional") as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar código SAVE20" }));
    expect(promoCode.value).toBe("SAVE20");
    expect(screen.getByText("Cómo se calculan los importes").closest("details")?.open).toBe(false);
  });

  it("labels backend-mock and BFF homologation quotes accurately", () => {
    const quote = createFixtureQuote("ADR-MOCK-0001");
    const props = { quote, backendMockEnabled: true, expired: false, invalid: false, stockUnavailable: false };
    const { rerender } = render(<CheckoutQuoteContainer {...props} bff={false}><span /></CheckoutQuoteContainer>);

    expect(screen.getByText(/^Cotización Backend MOCK · vence/)).toBeDefined();

    rerender(<CheckoutQuoteContainer {...props} bff><span /></CheckoutQuoteContainer>);
    expect(screen.getByText(/^Cotización de homologación · vence/)).toBeDefined();
    expect(screen.queryByText(/Cotización Backend MOCK/)).toBeNull();
  });

  it("labels the fixture confirmation and shows the internal operation reference", () => {
    const quote = createFixtureQuote("ADR-MOCK-0001");
    render(<OrderConfirmationSummary orderId="PED-1" operationId="op-12345678" operation={null} quote={quote}
      backendMockEnabled={false} copyMessage="" onCopy={vi.fn()} />);

    expect(screen.getByText("Resultado local · SUCCEEDED/PAGADO")).toBeDefined();
    expect(screen.getByText("PAGADO (fixture)")).toBeDefined();
    expect(screen.getByText("Pago simulado confirmado por fixture")).toBeDefined();
    expect(screen.getByText(/Operación de prueba op-12345/)).toBeDefined();
  });

  it("labels the G6 read-only address and the source of each amount", () => {
    const base = createFixtureQuote("ADR-MOCK-0001");
    const quote: CheckoutQuote = {
      ...base,
      lines: [{ sku: "ADI-ENT22-AZU-M", quantity: 1, name: "Adidas Entrenamiento", unitPrice: 79.9, availability: "AVAILABLE" }],
      sources: { pricing: "G6_REAL", shipping: "NOT_QUOTED", benefits: "NOT_QUOTED", inventoryRevalidation: "G6_REAL" },
    };
    render(<>
      <CheckoutOrderSummary quote={quote} address={{ addressId: "ADR-MOCK-0001", label: "Casa", street: "Av. Lima 123", district: "Miraflores", province: "Lima", department: "Lima" }} cartItems={quote.lines} />
      <CheckoutTotalsSummary quote={quote} />
    </>);

    expect(screen.getByText("Dirección de prueba (MOCK)")).toBeDefined();
    expect(screen.getByText("(G6 (REAL))")).toBeDefined();
  });
});
