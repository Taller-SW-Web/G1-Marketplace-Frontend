import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function createCheckoutFetch(onOrderRequest: (attempt: number) => Response, onOperationRequest = () =>
  Response.json({ error: { code: "UNEXPECTED_TEST_REQUEST" } }, { status: 500 })) {
  const orderRequests: Array<{ body: Record<string, unknown>; idempotencyKey: string | null }> = [];
  let orderAttempts = 0;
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
      orderRequests.push({
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        idempotencyKey: new Headers(init?.headers).get("Idempotency-Key"),
      });
      return onOrderRequest(++orderAttempts);
    }
    if (url === "/api/checkout/operations/operation-1") return onOperationRequest();
    return Response.json({ error: { code: "UNEXPECTED_TEST_REQUEST" } }, { status: 500 });
  });
  return { fetchMock, orderRequests };
}

async function startCheckout(fetchMock: ReturnType<typeof createCheckoutFetch>["fetchMock"]) {
  vi.stubEnv("NEXT_PUBLIC_CHECKOUT_MODE", "backend-mock");
  vi.resetModules();
  const { CheckoutFlow } = await import("../../src/features/checkout/CheckoutFlow");
  vi.stubGlobal("fetch", fetchMock);
  render(<CheckoutFlow />);
  fireEvent.click(await screen.findByRole("button", { name: "Continuar al resumen" }));
  await screen.findByRole("heading", { name: "Resumen de envío" });
  fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
  await screen.findByRole("heading", { name: "Confirma la simulación" });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Registrar consentimiento" }));
  await screen.findByRole("heading", { name: "Datos de contacto" });
  fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Ana Prueba" } });
  fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "12345678" } });
  fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "999999999" } });
  fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@example.test" } });
}

describe("Checkout G2 shipping price confirmation", () => {
  it("keeps the same operation and confirmation timestamp when the confirmed submission is uncertain", async () => {
    const { fetchMock, orderRequests } = createCheckoutFetch((attempt) => {
      if (attempt === 1) return Response.json({ error: {
          code: "SHIPPING_PRICE_CHANGED", previousShippingAmount: 10,
          shippingQuote: { amount: 12.5, currency: "PEN", estimatedDays: 3, quotedAt: "2026-12-01T15:05:00.000Z" },
          total: { amount: 92.4, currency: "PEN" },
      } }, { status: 409 });
      if (attempt === 2) return Response.json({ error: { code: "SALES_UNAVAILABLE" } }, { status: 503 });
      return Response.json({ data: {
          checkoutOperationId: "operation-1", state: "SUCCEEDED", orderId: "PED-2026-00001", orderState: "PAGADO",
          total: { amount: 92.4, currency: "PEN" }, createdAt: "2026-12-01T15:06:00.000Z",
      } });
    }, () => Response.json({ data: {
      checkoutOperationId: "operation-1", state: "SUBMITTED", recoveryRequired: true,
    } }));

    await startCheckout(fetchMock);
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));

    const priceAlert = await screen.findByRole("alert");
    const alertText = priceAlert.textContent?.replace(/\u00a0/gu, " ");
    expect(alertText).toContain("S/ 10.00");
    expect(alertText).toContain("S/ 12.50");
    expect(alertText).toContain("S/ 92.40");
    expect(priceAlert.textContent).toContain("No se envió el pedido a Ventas");
    expect(screen.getByRole("button", { name: "Confirmar nuevo total y crear pedido" })).toBeDefined();
    expect(orderRequests).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Confirmar nuevo total y crear pedido" }));
    await screen.findByRole("button", { name: "Verificar operación original" });
    expect(orderRequests).toHaveLength(2);
    expect(screen.queryByText(/No se envió el pedido a Ventas/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Verificar operación original" }));
    await screen.findByRole("heading", { name: "¡Pedido confirmado!" });
    expect(orderRequests).toHaveLength(3);
    expect(orderRequests[0].body).not.toHaveProperty("shippingQuoteConfirmedAt");
    expect(orderRequests.slice(1).map(({ body }) => body.shippingQuoteConfirmedAt)).toEqual([
      "2026-12-01T15:05:00.000Z", "2026-12-01T15:05:00.000Z",
    ]);
    expect(orderRequests.map(({ body }) => body.checkoutOperationId)).toEqual(["operation-1", "operation-1", "operation-1"]);
    expect(orderRequests[0].idempotencyKey).toBeTruthy();
    expect(orderRequests.map(({ idempotencyKey }) => idempotencyKey)).toEqual([
      orderRequests[0].idempotencyKey, orderRequests[0].idempotencyKey, orderRequests[0].idempotencyKey,
    ]);
    expect(screen.getByText("S/ 92.40")).toBeDefined();
  });

  it.each([
    ["SHIPPING_ADDRESS_CHANGED", "La dirección de entrega cambió. Actualiza el resumen antes de crear el pedido."],
    ["SHIPPING_QUOTE_CONTEXT_UNAVAILABLE", "No pudimos verificar la tarifa de envío. Actualiza el resumen e inténtalo de nuevo."],
  ])("returns to the summary and invalidates the quote after %s", async (code, message) => {
    const { fetchMock } = createCheckoutFetch(() => Response.json({ error: { code } }, { status: 409 }));
    await startCheckout(fetchMock);

    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    await screen.findByRole("heading", { name: "Revisa tu pedido" });
    expect(screen.getByText(message)).toBeDefined();
    expect(screen.getByRole("button", { name: "Actualizar resumen" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Crear pedido" })).toBeNull();

    const quoteRequestCount = fetchMock.mock.calls.filter(([input]) => String(input) === "/api/checkout/quotes").length;
    fireEvent.click(screen.getByRole("button", { name: "Actualizar resumen" }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([input]) => String(input) === "/api/checkout/quotes")).toHaveLength(quoteRequestCount + 1));
    expect(screen.queryByRole("button", { name: "Actualizar resumen" })).toBeNull();
  });
});
