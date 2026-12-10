import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutApiError } from "../../src/features/checkout/api";
import type { CheckoutQuote } from "../../src/features/checkout/fixtures";

const api = vi.hoisted(() => ({
  listAddresses: vi.fn(), getCurrentCart: vi.fn(), createQuote: vi.fn(),
  applyBenefit: vi.fn(), removeBenefit: vi.fn(), createAddress: vi.fn(),
}));

vi.mock("../../src/features/checkout/api", () => ({
  backendMockEnabled: true,
  checkoutApi: api,
  checkoutErrorMessage: (error: unknown, fallback: string) =>
    error instanceof Error && "code" in error && error.code === "CART_CHANGED"
      ? "Tu carrito cambió. Vuelve al carrito y actualiza el resumen."
      : error instanceof Error && "code" in error && error.code === "COUPON_NOT_APPLICABLE"
        ? "Ese cupón no se puede aplicar a esta compra."
        : fallback,
  CheckoutApiError: class CheckoutApiError extends Error {
    constructor(readonly status: number, readonly code: string, readonly fields?: string[]) { super(code); }
  },
  isVerifiedPaidOperation: () => false,
}));

import { CheckoutFlow } from "../../src/features/checkout/CheckoutFlow";

const address = {
  addressId: "ADR-1", label: "Casa", street: "Av. Lima 123", district: "Miraflores",
  province: "Lima", department: "Lima", phone: "999999999",
};
const quote = {
  quoteId: "Q-1", expiresAt: Date.now() + 300_000, subtotal: 340, discount: 0,
  shipping: 15, estimatedDays: 2, total: 355, addressId: "ADR-1", cartVersion: 7,
  lines: [{ sku: "SKU-1", quantity: 2 }],
};

beforeEach(() => {
  vi.clearAllMocks();
  api.listAddresses.mockResolvedValue([address]);
  api.getCurrentCart.mockResolvedValue({ cartId: "cart-1", version: 7, items: [{ sku: "SKU-1", quantity: 2 }] });
  api.createQuote.mockResolvedValue(quote);
});

describe("Checkout address and benefit acceptance", () => {
  it("clears the address selection when quote access returns 401", async () => {
    api.createQuote.mockRejectedValueOnce(new CheckoutApiError(401, "UNAUTHORIZED"));
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));

    await screen.findByRole("link", { name: "Iniciar sesión" });
    expect(screen.queryByText("Casa")).toBeNull();
    expect(screen.queryByText("Aún no tienes direcciones guardadas.")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Nueva dirección" })).toBeNull();
  });

  it("opens and focuses the first-address form only after a successful empty response", async () => {
    api.listAddresses.mockResolvedValueOnce([]);
    render(<CheckoutFlow />);

    const heading = await screen.findByRole("heading", { name: "Nueva dirección" });
    expect(heading.textContent).toBe("Nueva dirección");
    expect(document.activeElement).toBe(heading);
    expect(screen.getByText("Aún no tienes direcciones guardadas. Registra una para continuar con tu compra.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Agregar nueva dirección" })).toBeNull();
  });

  it("does not treat an unauthenticated address load as an empty address list", async () => {
    api.listAddresses.mockRejectedValueOnce(new CheckoutApiError(401, "UNAUTHENTICATED"));
    render(<CheckoutFlow />);

    await screen.findByRole("link", { name: "Iniciar sesión" });
    expect(screen.queryByRole("heading", { name: "Nueva dirección" })).toBeNull();
    expect(screen.queryByText("Aún no tienes direcciones guardadas.")).toBeNull();
  });

  it("keeps a failed address load distinct from empty and allows a manual retry", async () => {
    api.listAddresses.mockRejectedValueOnce(new CheckoutApiError(503, "ADDRESS_SERVICE_UNAVAILABLE"))
      .mockResolvedValueOnce([]);
    render(<CheckoutFlow />);

    const retry = await screen.findByRole("button", { name: "Reintentar carga de direcciones" });
    expect(screen.queryByText("Aún no tienes direcciones guardadas.")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Nueva dirección" })).toBeNull();
    fireEvent.click(retry);

    expect(await screen.findByRole("heading", { name: "Nueva dirección" })).toBeDefined();
    expect(api.listAddresses).toHaveBeenCalledTimes(2);
  });

  it("preserves the valid quote when benefit application returns 422", async () => {
    api.applyBenefit.mockRejectedValueOnce(new CheckoutApiError(422, "COUPON_NOT_APPLICABLE"));
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    const totalBefore = screen.getByText(/Total estimado/).parentElement?.textContent;

    fireEvent.change(screen.getByLabelText("Código promocional"), { target: { value: "NOPE" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar código" }));

    await screen.findByText("Ese cupón no se puede aplicar a esta compra.");
    expect(screen.getByText(/Total estimado/).parentElement?.textContent).toBe(totalBefore);
    expect(screen.getByRole("button", { name: "Continuar al pago simulado" })).toBeDefined();
  });

  it("retains address fields after a rejected create request", async () => {
    api.createAddress.mockRejectedValueOnce(new CheckoutApiError(400, "ADDRESS_VALIDATION_ERROR", ["street", "customerId", "unknown"]));
    render(<CheckoutFlow />);
    fireEvent.click(await screen.findByRole("button", { name: "Agregar nueva dirección" }));
    fireEvent.change(screen.getByLabelText("Etiqueta (opcional)"), { target: { value: "Casa nueva" } });
    fireEvent.change(screen.getByLabelText("Dirección"), { target: { value: "Calle 1" } });
    fireEvent.change(screen.getByLabelText("Departamento"), { target: { value: "Lima" } });
    fireEvent.change(screen.getByLabelText("Provincia"), { target: { value: "Lima" } });
    fireEvent.change(screen.getByLabelText("Distrito"), { target: { value: "Surco" } });
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "999999999" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y usar esta dirección" }));

    const fieldError = await screen.findByText("Revisa este campo.");
    expect((screen.getByLabelText("Etiqueta (opcional)") as HTMLInputElement).value).toBe("Casa nueva");
    expect((screen.getByLabelText("Dirección") as HTMLInputElement).value).toBe("Calle 1");
    const street = screen.getByLabelText("Dirección") as HTMLInputElement;
    expect(street.getAttribute("aria-invalid")).toBe("true");
    expect(street.getAttribute("aria-describedby")?.split(" ")).toContain(fieldError.id);
    expect((screen.getByLabelText("Etiqueta (opcional)") as HTMLInputElement).getAttribute("aria-invalid")).not.toBe("true");
    expect(api.createAddress).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar y usar esta dirección" })).toBeDefined());

    fireEvent.change(street, { target: { value: "Calle corregida" } });
    expect(street.getAttribute("aria-invalid")).not.toBe("true");
    expect(screen.queryByText("Revisa este campo.")).toBeNull();
    expect((screen.getByLabelText("Etiqueta (opcional)") as HTMLInputElement).value).toBe("Casa nueva");
  });

  it("returns focus to the add-address action after cancelling the form", async () => {
    render(<CheckoutFlow />);
    const addButton = await screen.findByRole("button", { name: "Agregar nueva dirección" });
    fireEvent.click(addButton);
    await screen.findByRole("heading", { name: "Nueva dirección" });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Agregar nueva dirección" }));
  });

  it("announces a created address and selects the confirmed response", async () => {
    const createdAddress = { ...address, addressId: "ADR-2", label: "Casa nueva", street: "Calle 1" };
    api.createAddress.mockResolvedValueOnce(createdAddress);
    render(<CheckoutFlow />);
    fireEvent.click(await screen.findByRole("button", { name: "Agregar nueva dirección" }));
    fireEvent.change(screen.getByLabelText("Etiqueta (opcional)"), { target: { value: "Casa nueva" } });
    fireEvent.change(screen.getByLabelText("Dirección"), { target: { value: "Calle 1" } });
    fireEvent.change(screen.getByLabelText("Departamento"), { target: { value: "Lima" } });
    fireEvent.change(screen.getByLabelText("Provincia"), { target: { value: "Lima" } });
    fireEvent.change(screen.getByLabelText("Distrito"), { target: { value: "Miraflores" } });
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "999999999" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y usar esta dirección" }));

    expect(await screen.findByText(/se guardó y quedó seleccionada/)).toBeDefined();
    expect((screen.getByRole("radio", { name: /Casa nueva/ }) as HTMLInputElement).checked).toBe(true);
  });

  it("invalidates the quote when the buyer selects a different address", async () => {
    api.listAddresses.mockResolvedValueOnce([address, {
      ...address, addressId: "ADR-2", label: "Trabajo", street: "Jr. Comercio 450",
    }]);
    api.createQuote.mockResolvedValueOnce(quote).mockResolvedValueOnce({ ...quote, quoteId: "Q-2", addressId: "ADR-2" });
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    fireEvent.click(screen.getByRole("button", { name: "Volver a dirección" }));
    fireEvent.click(screen.getByRole("radio", { name: /Trabajo/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));

    await screen.findByRole("heading", { name: "Resumen de envío" });
    expect(api.createQuote).toHaveBeenLastCalledWith("ADR-2", 7);
    expect(screen.getByText("Trabajo: Jr. Comercio 450, Miraflores")).toBeDefined();
  });

  it("does not represent an unavailable quote service as free shipping", async () => {
    api.createQuote.mockRejectedValueOnce(new CheckoutApiError(503, "QUOTE_UNAVAILABLE"));
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));

    await screen.findByText("No se pudo calcular el envío.");
    expect(screen.queryByRole("heading", { name: "Resumen de envío" })).toBeNull();
    expect(screen.queryByText(/Envío/)).toBeNull();
  });

  it("explains a changed cart and does not continue with an obsolete quote", async () => {
    api.createQuote.mockRejectedValueOnce(new CheckoutApiError(409, "CART_CHANGED"));
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));

    await screen.findByText("Tu carrito cambió. Vuelve al carrito y actualiza el resumen.");
    expect(screen.queryByRole("heading", { name: "Resumen de envío" })).toBeNull();
  });

  it("blocks continuation when the quote has expired", async () => {
    api.createQuote.mockResolvedValueOnce({ ...quote, expiresAt: Date.now() - 10_000 });
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    await waitFor(() => expect(screen.getByRole("button", { name: "Continuar al pago simulado" }).hasAttribute("disabled")).toBe(true), { timeout: 2500 });
    expect(screen.getByRole("alert").textContent).toContain("La cotización venció");
  });

  it("removes a coupon by reevaluating benefits without its code", async () => {
    const discountedQuote = {
      ...quote,
      quoteId: "Q-DISCOUNTED",
      discount: 20,
      total: 335,
      selectedBenefit: { type: "COUPON", id: "SAVE20", discount: 20 },
    };
    api.applyBenefit.mockResolvedValueOnce(discountedQuote);
    api.removeBenefit.mockResolvedValueOnce({
      ...quote,
      selectedBenefit: { type: "PROMOTION", id: "AUTO-1", discount: 5 },
      discount: 5,
      total: 350,
    });
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    fireEvent.change(screen.getByLabelText("Código promocional"), { target: { value: "SAVE20" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar código" }));
    await screen.findByText("Cupón aplicado: SAVE20");
    fireEvent.click(screen.getByRole("button", { name: "Quitar cupón" }));

    await screen.findByText("Cupón quitado; se conservó la promoción automática disponible.");
    expect(api.removeBenefit).toHaveBeenCalledWith(discountedQuote);
    expect(screen.getByText("Promoción aplicada: AUTO-1")).toBeDefined();
    expect(screen.getByText(/Total estimado/).parentElement?.textContent).toContain("350");
    expect(screen.getByLabelText("Código promocional")).toBeDefined();
  });

  it("applies the confirmed ENTRENA5 coupon over the adidas SKU and shows the G6 result_amount", async () => {
    const adidasBase = {
      ...quote, quoteId: "Q-ADIDAS-BASE", subtotal: 59, discount: 0, shipping: 0,
      total: 59, lines: [{ sku: "ADI-ENT22-AZU-M", quantity: 1 }],
    };
    const adidasWithCoupon = {
      ...adidasBase, quoteId: "Q-ADIDAS-ENTRENA5", discount: 2.95, total: 56.05,
      selectedBenefit: { type: "COUPON", id: "ENTRENA5", discount: 2.95 },
    };
    api.createQuote.mockResolvedValueOnce(adidasBase);
    api.applyBenefit.mockResolvedValueOnce(adidasWithCoupon);
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    fireEvent.change(screen.getByLabelText("Código promocional"), { target: { value: "entrena5" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar código" }));

    await screen.findByText("Cupón aplicado: ENTRENA5");
    expect(screen.getByText(/Total estimado/).parentElement?.textContent).toContain("56.05");
    expect(api.applyBenefit).toHaveBeenCalledWith(
      expect.objectContaining({ quoteId: "Q-ADIDAS-BASE" }),
      "ENTRENA5",
    );
  });

  it("re-evaluates the base quote without a coupon after a business rejection", async () => {
    const adidasBase = {
      ...quote, quoteId: "Q-ADIDAS-BASE", subtotal: 59, discount: 0, shipping: 0,
      total: 59, lines: [{ sku: "ADI-ENT22-AZU-M", quantity: 1 }],
    };
    api.createQuote.mockResolvedValueOnce(adidasBase);
    api.applyBenefit
      // G6 responde 200 valid=false / MONTO_MINIMO_NO_ALCANZADO; el BFF lo
      // normaliza como rechazo comercial sin invalidar la cotización.
      .mockRejectedValueOnce(new CheckoutApiError(422, "COUPON_NOT_APPLICABLE"))
      // Evaluación sin cupón: la misma cesta vuelve con el importe base.
      .mockResolvedValueOnce({ ...adidasBase, quoteId: "Q-ADIDAS-BASE-2" });
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    fireEvent.change(screen.getByLabelText("Código promocional"), { target: { value: "EQUIPATE5" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar código" }));
    await screen.findByText("Ese cupón no se puede aplicar a esta compra.");
    expect(screen.getByText(/Total estimado/).parentElement?.textContent).toContain("59");

    fireEvent.change(screen.getByLabelText("Código promocional"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar código" }));

    await screen.findByText("Se evaluó la compra sin cupón.");
    expect(screen.queryByText(/Cupón aplicado/)).toBeNull();
    expect(screen.getByText(/Total estimado/).parentElement?.textContent).toContain("59");
    expect(api.applyBenefit).toHaveBeenLastCalledWith(
      expect.objectContaining({ quoteId: "Q-ADIDAS-BASE" }),
      "",
    );
  });

  it("keeps an automatically applied promotion distinct from a rejected coupon", async () => {
    const promoted = {
      ...quote, quoteId: "Q-ADIDAS-PROMO", subtotal: 59, discount: 2.95, shipping: 0,
      total: 56.05, lines: [{ sku: "ADI-ENT22-AZU-M", quantity: 1 }],
      selectedBenefit: { type: "PROMOTION", id: "CROSS_SELL-ENTRENA", discount: 2.95 },
    };
    api.createQuote.mockResolvedValueOnce(promoted);
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    // La promoción automática se presenta como beneficio, nunca como un cupón
    // rechazado ni como un error técnico.
    expect(await screen.findByText("Promoción aplicada: CROSS_SELL-ENTRENA")).toBeDefined();
    expect(screen.queryByText(/Cupón aplicado/)).toBeNull();
    expect(screen.queryByText("Ese cupón no se puede aplicar a esta compra.")).toBeNull();
    expect(screen.getByText(/Total estimado/).parentElement?.textContent).toContain("56.05");
  });

  it("ignores a delayed benefit response after the quote context changes", async () => {
    let resolveBenefit!: (value: CheckoutQuote) => void;
    api.listAddresses.mockResolvedValueOnce([address, {
      ...address, addressId: "ADR-2", label: "Trabajo", street: "Jr. Comercio 450",
    }]);
    api.createQuote.mockResolvedValueOnce(quote).mockResolvedValueOnce({ ...quote, addressId: "ADR-2" });
    api.applyBenefit.mockImplementationOnce(() => new Promise((resolve) => { resolveBenefit = resolve; }));
    render(<CheckoutFlow />);
    await screen.findByText(/Se encontraron 2 productos/);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    fireEvent.change(screen.getByLabelText("Código promocional"), { target: { value: "SAVE20" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar código" }));
    fireEvent.click(screen.getByRole("button", { name: "Volver a dirección" }));
    fireEvent.click(screen.getByRole("radio", { name: /Trabajo/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByText(/Jr\. Comercio 450/);
    resolveBenefit({ ...quote, quoteId: "Q-LATE", total: 1, selectedBenefit: { type: "COUPON", id: "OLD", discount: 354 } });

    await waitFor(() => expect(screen.queryByText("Cupón aplicado: OLD")).toBeNull());
    expect(screen.getByText(/Total estimado/).parentElement?.textContent).toContain("355");
  });
});
