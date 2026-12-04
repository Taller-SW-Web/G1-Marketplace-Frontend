import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Checkout G2 shipping price confirmation", () => {
  it("shows the new total and requires an explicit confirmation before resubmitting", async () => {
    vi.stubEnv("NEXT_PUBLIC_CHECKOUT_MODE", "backend-mock");
    vi.resetModules();
    const { CheckoutFlow } = await import("../../src/features/checkout/CheckoutFlow");
    let orderAttempts = 0;
    const orderFetches: string[] = [];
    const orderBodies: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/cart/current") return Response.json({ data: {
        cartId: "cart-1", version: 7, items: [{ sku: "SKU-REAL", quantity: 1 }],
      } });
      if (url === "/api/checkout/delivery-addresses") return Response.json({ data: [{
        addressId: "address-1", street: "Av. Lima 123", district: "Miraflores", province: "Lima", department: "Lima",
      }] });
      if (url === "/api/checkout/quotes") return Response.json({ data: {
        quoteId: "quote-1", expiresAt: new Date(Date.now() + 300_000).toISOString(),
        subtotal: { amount: 79.9, currency: "PEN" }, discount: { amount: 0, currency: "PEN" },
        shipping: { amount: 10, currency: "PEN", estimatedDays: 2 }, total: { amount: 89.9, currency: "PEN" },
        addressId: "address-1", cartVersion: 7, lines: [{ sku: "SKU-REAL", quantity: 1, unitPrice: { amount: 79.9, currency: "PEN" } }],
        sources: { pricing: "G6_REAL", shipping: "G2_REAL", benefits: "G6_REAL", inventoryRevalidation: "G6_REAL" },
      } });
      if (url === "/api/checkout/preparations") return Response.json({ data: {
        checkoutOperationId: "operation-1", state: "PREPARED", revalidatedAt: new Date().toISOString(), revalidationSource: "G6_REAL",
      } });
      if (url === "/api/checkout/orders") {
        orderFetches.push(url);
        orderBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
        orderAttempts += 1;
        if (orderAttempts === 1) return Response.json({ error: {
          code: "SHIPPING_PRICE_CHANGED", previousShippingAmount: 10,
          shippingQuote: { amount: 12.5, currency: "PEN", estimatedDays: 3, quotedAt: "2026-12-01T15:05:00.000Z" },
          total: { amount: 92.4, currency: "PEN" },
        } }, { status: 409 });
        return Response.json({ data: {
          checkoutOperationId: "operation-1", state: "SUCCEEDED", orderId: "PED-2026-00001", orderState: "PAGADO",
          total: { amount: 92.4, currency: "PEN" }, createdAt: "2026-12-01T15:06:00.000Z",
        } });
      }
      return Response.json({ error: { code: "UNEXPECTED_TEST_REQUEST" } }, { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CheckoutFlow />);
    fireEvent.click(await screen.findByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    expect(screen.getByText(/Cotización de envío G2 \(REAL\)/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
    await screen.findByRole("heading", { name: "Confirma la simulación" });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Registrar consentimiento" }));
    await screen.findByRole("heading", { name: "Datos de contacto" });
    fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Ana Prueba" } });
    fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "12345678" } });
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "999999999" } });
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));

    const priceAlert = await screen.findByRole("alert");
    const alertText = priceAlert.textContent?.replace(/\u00a0/gu, " ");
    expect(alertText).toContain("S/ 10.00");
    expect(alertText).toContain("S/ 12.50");
    expect(alertText).toContain("S/ 92.40");
    expect(priceAlert.textContent).toContain("No se envió el pedido a Ventas");
    expect(screen.getByRole("button", { name: "Confirmar nuevo total y crear pedido" })).toBeDefined();
    expect(orderAttempts).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "Confirmar nuevo total y crear pedido" }));
    await waitFor(() => expect(orderAttempts).toBe(2));
    await screen.findByRole("heading", { name: "¡Pedido confirmado!" });
    expect(orderFetches).toHaveLength(2);
    expect(orderBodies[0]).not.toHaveProperty("shippingQuoteConfirmedAt");
    expect(orderBodies[1]).toHaveProperty("shippingQuoteConfirmedAt", "2026-12-01T15:05:00.000Z");
    expect(screen.getByText("S/ 92.40")).toBeDefined();
  });
});
