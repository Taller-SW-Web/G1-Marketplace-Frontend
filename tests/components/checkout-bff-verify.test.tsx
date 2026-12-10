import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// El modo se resuelve al cargar el módulo: debe fijarse antes de importar CheckoutFlow.
vi.hoisted(() => { process.env.NEXT_PUBLIC_CHECKOUT_MODE = "bff"; });

const api = vi.hoisted(() => ({
  listAddresses: vi.fn(),
  getCurrentCart: vi.fn(),
  createQuote: vi.fn(),
  applyBenefit: vi.fn(),
  removeBenefit: vi.fn(),
  prepare: vi.fn(),
  createOrder: vi.fn(),
  getOperation: vi.fn(),
}));

vi.mock("../../src/features/checkout/api", () => {
  class MockCheckoutApiError extends Error {
    constructor(readonly status: number, readonly code: string, readonly fields?: string[], readonly retryAfterSeconds?: number) { super(code); }
  }
  return {
    backendMockEnabled: true,
    checkoutApi: api,
    checkoutErrorMessage: (_error: unknown, fallback: string) => fallback,
    CheckoutApiError: MockCheckoutApiError,
    isVerifiedPaidOperation: (operation: { state: string }) => operation.state === "SUCCEEDED",
  };
});

import { CheckoutApiError } from "../../src/features/checkout/api";
import { CheckoutFlow } from "../../src/features/checkout/CheckoutFlow";
import { checkoutOperationReducer, initialCheckoutOperationState } from "../../src/features/checkout/checkout-operation-state";

const quote = {
  quoteId: "Q-1", expiresAt: Date.now() + 5 * 60_000, subtotal: 340, discount: 0, shipping: 15, estimatedDays: 2,
  total: 355, addressId: "ADR-1", cartVersion: 7, lines: [{ sku: "SKU-1", quantity: 2 }],
};

async function reachOrderForm() {
  render(<CheckoutFlow />);
  await screen.findByText(/Se encontraron 2 productos/);
  fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
  await screen.findByRole("heading", { name: "Resumen de envío" });
  fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
  await screen.findByRole("heading", { name: "Pago simulado" });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Preparar compra simulada" }));
  await screen.findByRole("heading", { name: "Datos de contacto" });
}

function fillContact() {
  fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Ana Prueba" } });
  fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "12345678" } });
  fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "999999999" } });
  fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@example.test" } });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.createOrder.mockReset();
  api.getOperation.mockReset();
  api.listAddresses.mockResolvedValue([{
    addressId: "ADR-1", label: "Casa", street: "Av. Lima 123", district: "Miraflores",
    province: "Lima", department: "Lima", phone: "999999999",
  }]);
  api.getCurrentCart.mockResolvedValue({ cartId: "cart-1", version: 7, items: [{ sku: "SKU-1", quantity: 2 }] });
  api.createQuote.mockImplementation(async () => quote);
  api.prepare.mockResolvedValue({ checkoutOperationId: "operation-1", state: "PREPARED" });
  api.createOrder.mockRejectedValueOnce(new CheckoutApiError(504, "CHECKOUT_BACKEND_TIMEOUT", undefined, 5));
});

describe("checkout recovery belongs to the current operation", () => {
  it("clears operation A's recovery offer when preparing B and ignores a late recovery read for A", () => {
    const operationA = checkoutOperationReducer(initialCheckoutOperationState, {
      type: "operation-changed",
      operationId: "operation-A",
    });
    const recoveryRequiredA = checkoutOperationReducer(operationA, {
      type: "recovery-offered",
      operationId: "operation-A",
    });
    expect(recoveryRequiredA.recoveryOffered).toBe(true);

    const operationB = checkoutOperationReducer(recoveryRequiredA, {
      type: "operation-changed",
      operationId: "operation-B",
    });
    expect(operationB.recoveryOffered).toBe(false);
    expect(checkoutOperationReducer(operationB, {
      type: "recovery-offered",
      operationId: "operation-A",
    })).toEqual(operationB);

    expect(checkoutOperationReducer(operationB, {
      type: "recovery-offered",
      operationId: "operation-B",
    })).toEqual({ operationId: "operation-B", recoveryOffered: true });
  });
});

describe("CheckoutFlow in bff mode: verification is read-only", () => {
  it("shows the quote validity without exposing homologation or Backend MOCK labels", async () => {
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    expect(screen.getByText(/^Cotización vigente hasta/)).toBeDefined();
    expect(screen.queryByText(/homologación|Backend MOCK|BFF/)).toBeNull();
  });

  it("disables continuing and hides coupons when benefits were not quoted", async () => {
    api.createQuote.mockResolvedValueOnce({
      ...quote,
      sources: { pricing: "G6_REAL", shipping: "NOT_QUOTED", benefits: "NOT_QUOTED", inventoryRevalidation: "G6_REAL" },
    });

    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    expect((screen.getByRole("button", { name: "Consulta solo lectura; compra deshabilitada" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByLabelText("Código promocional")).toBeNull();
  });

  it("keeps a G6 quote with unquoted shipping read-only when benefits have another source", async () => {
    api.createQuote.mockResolvedValueOnce({
      ...quote,
      sources: { pricing: "G6_REAL", shipping: "NOT_QUOTED", benefits: "G5_FIXTURE", inventoryRevalidation: "G6_REAL" },
    });

    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    expect(screen.getByRole("heading", { name: "Precio y disponibilidad" })).toBeDefined();
    expect(screen.getByLabelText("Código promocional")).toBeDefined();
    expect((screen.getByRole("button", { name: "Consulta solo lectura; compra deshabilitada" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/no es un total de compra/)).toBeDefined();
    expect(api.prepare).not.toHaveBeenCalled();
  });

  it("shows the bff labels and never resends the order while verifying a SUBMITTED operation that needs recovery", async () => {
    api.getOperation.mockResolvedValueOnce({ checkoutOperationId: "operation-1", state: "SUBMITTED", recoveryRequired: true });
    await reachOrderForm();
    expect(screen.queryByText(/Conectado al BFF/)).toBeNull();
    fillContact();
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    const verify = await screen.findByRole("button", { name: "Verificar operación original" });
    expect(api.createOrder).toHaveBeenCalledTimes(1);

    fireEvent.click(verify);
    await waitFor(() => expect(api.getOperation).toHaveBeenCalledTimes(1));
    await screen.findByText(/necesita recuperación/);
    expect(api.createOrder).toHaveBeenCalledTimes(1);
  });

  it("offers an explicit recovery after verification and resends only on that click, with the same operation and key", async () => {
    api.getOperation.mockResolvedValueOnce({ checkoutOperationId: "operation-1", state: "SUBMITTED", recoveryRequired: true });
    api.createOrder.mockResolvedValueOnce({ checkoutOperationId: "operation-1", state: "SUBMITTED" });
    await reachOrderForm();
    fillContact();
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    const verify = await screen.findByRole("button", { name: "Verificar operación original" });
    expect(screen.queryByRole("button", { name: "Reintentar con la misma operación" })).toBe(null);
    const originalKey = api.createOrder.mock.calls[0]?.[2];

    fireEvent.click(verify);
    const recover = await screen.findByRole("button", { name: "Reintentar con la misma operación" });
    expect(api.createOrder).toHaveBeenCalledTimes(1);

    fireEvent.click(recover);
    await waitFor(() => expect(api.createOrder).toHaveBeenCalledTimes(2));
    expect(api.createOrder.mock.calls[1]?.[0]).toBe(api.createOrder.mock.calls[0]?.[0]);
    expect(api.createOrder.mock.calls[1]?.[2]).toBe(originalKey);
  });

  it.each([
    ["a later read that no longer asks for recovery", () => api.getOperation.mockResolvedValueOnce({ checkoutOperationId: "operation-1", state: "SUBMITTED", retryAfterSeconds: 5 }), /Vuelve a verificar en 5 s/],
    ["a later read that fails with 429", () => api.getOperation.mockRejectedValueOnce(new CheckoutApiError(429, "SALES_RATE_LIMITED", undefined, 9)), /Vuelve a intentarlo en 9 s/],
  ])("withdraws the recovery button after %s", async (_label, secondRead, message) => {
    api.getOperation.mockResolvedValueOnce({ checkoutOperationId: "operation-1", state: "SUBMITTED", recoveryRequired: true });
    secondRead();
    await reachOrderForm();
    fillContact();
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    fireEvent.click(await screen.findByRole("button", { name: "Verificar operación original" }));
    await screen.findByRole("button", { name: "Reintentar con la misma operación" });

    fireEvent.click(screen.getByRole("button", { name: "Verificar operación original" }));
    await screen.findByText(message);
    expect(screen.queryByRole("button", { name: "Reintentar con la misma operación" })).toBe(null);
    expect(api.createOrder).toHaveBeenCalledTimes(1);
  });

  it("does not claim that no order was created when the result is uncertain", async () => {
    api.getOperation.mockResolvedValueOnce({ checkoutOperationId: "operation-1", state: "SUBMITTED", recoveryRequired: true });
    await reachOrderForm();
    fillContact();
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    fireEvent.click(await screen.findByRole("button", { name: "Verificar operación original" }));
    const notice = await screen.findByText(/no está confirmado/);
    expect(notice.textContent).not.toMatch(/no se creó/i);
  });

  it("returns control to the person on ORDER_NOT_SUBMITTED and resends only on an explicit click, with the same operation and key", async () => {
    api.getOperation.mockRejectedValueOnce(new CheckoutApiError(409, "ORDER_NOT_SUBMITTED"));
    api.createOrder.mockResolvedValueOnce({ checkoutOperationId: "operation-1", state: "SUBMITTED" });
    await reachOrderForm();
    fillContact();
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    const verify = await screen.findByRole("button", { name: "Verificar operación original" });
    const originalKey = api.createOrder.mock.calls[0]?.[2];

    fireEvent.click(verify);
    await screen.findByText(/no llegó a registrarse/);
    expect(api.createOrder).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    await waitFor(() => expect(api.createOrder).toHaveBeenCalledTimes(2));
    expect(api.createOrder.mock.calls[1]?.[0]).toBe(api.createOrder.mock.calls[0]?.[0]);
    expect(api.createOrder.mock.calls[1]?.[2]).toBe(originalKey);
  });

  it("returns to the summary after 409 OPERATION_NOT_PREPARED without checking or resending the order", async () => {
    api.createOrder.mockReset().mockRejectedValueOnce(new CheckoutApiError(409, "OPERATION_NOT_PREPARED"));
    await reachOrderForm();
    fillContact();
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));

    const review = await screen.findByRole("button", { name: "Revisar resumen" });
    expect(screen.getByRole("alert").textContent).toContain("Esta operación ya no está preparada");
    expect(screen.queryByRole("button", { name: "Verificar operación original" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reintentar con la misma operación" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Crear pedido" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "¡Pedido confirmado!" })).toBeNull();

    fireEvent.click(review);
    const summary = await screen.findByRole("heading", { name: "Revisa tu pedido" });
    await waitFor(() => expect(document.activeElement).toBe(summary));
    expect((screen.getByRole("button", { name: "Continuar al pago simulado" }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.createQuote).toHaveBeenCalledTimes(1);
    expect(api.prepare).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Actualizar resumen" }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Continuar al pago simulado" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    expect(api.prepare).toHaveBeenCalledTimes(1);

    api.prepare.mockResolvedValueOnce({ checkoutOperationId: "operation-2", state: "PREPARED" });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Preparar compra simulada" }));
    await screen.findByRole("heading", { name: "Datos de contacto" });
    expect(api.prepare).toHaveBeenCalledTimes(2);
    expect(api.prepare.mock.calls[1]?.[2]).not.toBe(api.prepare.mock.calls[0]?.[2]);
    expect(api.createOrder).toHaveBeenCalledTimes(1);
    expect(api.getOperation).not.toHaveBeenCalled();
  });

  it("tells the person how long to wait when the initial POST fails with Retry-After", async () => {
    await reachOrderForm();
    fillContact();
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    await screen.findByText(/Espera 5 s antes de verificar/);
    expect(api.createOrder).toHaveBeenCalledTimes(1);
  });

  it("passes the Retry-After of a pending operation to the person", async () => {
    api.getOperation.mockResolvedValueOnce({ checkoutOperationId: "operation-1", state: "SUBMITTED", retryAfterSeconds: 7 });
    await reachOrderForm();
    fillContact();
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));
    fireEvent.click(await screen.findByRole("button", { name: "Verificar operación original" }));
    await screen.findByText(/Vuelve a verificar en 7 s/);
    expect(api.createOrder).toHaveBeenCalledTimes(1);
  });
});
