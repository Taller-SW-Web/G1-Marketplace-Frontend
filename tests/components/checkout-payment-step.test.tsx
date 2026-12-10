import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CheckoutFlow } from "../../src/features/checkout/CheckoutFlow";

async function reachPaymentStep() {
  render(<CheckoutFlow />);
  fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
  await screen.findByRole("heading", { name: "Resumen de envío" });
  fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
  await screen.findByRole("heading", { name: "Sin cobro real" });
}

describe("Payment step (V-012)", () => {
  it("states that no real charge or card data is involved before the checkbox and the button", async () => {
    await reachPaymentStep();

    const notice = screen.getByText(/No se realizará ningún cobro real ni se solicitarán datos de tarjeta/);
    const checkbox = screen.getByRole("checkbox");
    expect(notice.compareDocumentPosition(checkbox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect((checkbox as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByText(/Fixtures locales|Registrar consentimiento|registraremos tu consentimiento/)).toBeNull();
  });

  it("explains why the button is disabled and clears the hint once the checkbox is marked", async () => {
    await reachPaymentStep();
    const button = screen.getByRole("button", { name: "Preparar compra simulada" }) as HTMLButtonElement;

    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-describedby")).toBe("prepare-help");
    expect(screen.getByText("Marca la casilla para continuar.")).toBeDefined();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(button.disabled).toBe(false);
    expect(screen.queryByText("Marca la casilla para continuar.")).toBeNull();
  });

  it("shows the full amounts breakdown and the quote validity in the side summary", async () => {
    await reachPaymentStep();
    const summary = screen.getByRole("complementary", { name: "Resumen de tu compra" });

    expect(within(summary).getByText("Subtotal")).toBeDefined();
    expect(within(summary).getByText("Envío")).toBeDefined();
    expect(within(summary).getByText(/^Total estimado/)).toBeDefined();
    expect(within(summary).getByText(/^Cotización vigente hasta/)).toBeDefined();
  });
});
