import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CheckoutFlow } from "../../src/features/checkout/CheckoutFlow";
import { CheckoutOrderSummary, CheckoutQuoteContainer, CheckoutTotalsSummary } from "../../src/features/checkout/CheckoutSteps";
import { createFixtureQuote, type CheckoutQuote } from "../../src/features/checkout/fixtures";

afterEach(() => vi.unstubAllGlobals());

describe("CheckoutFlow local fixtures", () => {
  it("runs address, quote, preparation and order to a clearly labeled fixture result", async () => {
    render(<CheckoutFlow />);

    expect(screen.getByRole("heading", { name: "¿Dónde entregamos tu pedido?" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    fireEvent.change(screen.getByLabelText("Código promocional"), {
      target: { value: "SAVE20" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar código" }));
    expect((await screen.findByRole("status")).textContent).toContain("Cupón aplicado");

    fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
    await screen.findByRole("heading", { name: "Pago simulado" });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Registrar consentimiento" }));
    await screen.findByRole("heading", { name: "Datos de contacto" });
    expect((await screen.findByRole("status")).textContent).toMatch(/Disponibilidad revalidada \(MOCK\)/);
    expect(screen.getByRole("option", { name: "DNI" })).toBeDefined();
    expect(screen.getByRole("option", { name: "RUC" })).toBeDefined();
    expect(screen.getByRole("option", { name: "CE" })).toBeDefined();
    expect(screen.getByRole("option", { name: "Pasaporte" })).toBeDefined();

    const documentInput = screen.getByLabelText("Número de documento") as HTMLInputElement;
    expect(screen.getByText("Ingresa entre 5 y 24 caracteres. La misma longitud aplica a todos los tipos de documento.")).toBeDefined();
    expect(documentInput.required).toBe(true);
    expect(documentInput.minLength).toBe(5);
    expect(documentInput.maxLength).toBe(24);
    fireEvent.change(documentInput, { target: { value: "1234" } });
    expect(documentInput.checkValidity()).toBe(false);
    fireEvent.change(documentInput, { target: { value: "12345" } });
    expect(documentInput.checkValidity()).toBe(true);

    fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Ana Prueba" } });
    fireEvent.change(documentInput, { target: { value: "12345678" } });
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "999999999" } });
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "ana@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));

    await waitFor(() => expect(screen.getByRole("heading", { name: "¡Pedido confirmado!" })).toBeDefined());
    expect(screen.getByRole("navigation", { name: "Progreso de compra" }).querySelector('[aria-current="step"]')?.textContent).toContain("Confirmación");
    expect(screen.getByRole("heading", { name: "Resumen de productos" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Ver mi pedido" })).toBe(null);
    const clipboardWrite = vi.fn().mockResolvedValue(undefined);
    const testNavigator = Object.create(navigator) as Navigator;
    Object.defineProperty(testNavigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
    vi.stubGlobal("navigator", testNavigator);
    fireEvent.click(screen.getByRole("button", { name: /^Copiar código de pedido PED-MOCK-/ }));
    expect((await screen.findByRole("status")).textContent).toContain("Código de pedido copiado.");
    expect(clipboardWrite).toHaveBeenCalledWith(expect.stringMatching(/^PED-MOCK-/));
    expect(screen.getByText(/Resultado local/)).toBeDefined();
    expect(screen.getByText("PAGADO (fixture)")).toBeDefined();
    expect(screen.getByRole("region", { name: "¡Pedido confirmado!" }).textContent).toMatch(/no hubo cobro real\./i);
    expect(screen.queryByText(/Estamos registrando tu pedido/)).toBeNull();
  });

  it("offers selectable promo codes in the local checkout summary", async () => {
    render(<CheckoutFlow />);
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

  it("shows and quotes the current cart when checkout starts from the cart", async () => {
    const currentCart = { data: { cartId: "cart-1", version: 7, items: [{
      sku: "SKU-REAL", product: { name: "Botines de prueba", imageUrl: "/fixtures/product-1.svg" },
      quantity: 2, unitPrice: { amount: 89.90, currency: "PEN", version: 1 },
    }] } };
    const fetchCart = vi.fn(async () => Response.json(currentCart));
    vi.stubGlobal("fetch", fetchCart);
    render(<CheckoutFlow fromCart />);

    await screen.findByText("Botines de prueba");
    expect(screen.getByRole("list", { name: "Productos del pedido" }).textContent).toContain("Botines de prueba");
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });

    const products = screen.getByRole("list", { name: "Productos del pedido" });
    expect(products.textContent).toContain("Botines de prueba");
    expect(products.querySelector('[aria-label="Cantidad: 2"]')).not.toBeNull();
    expect(products.textContent).toMatch(/89\.90 c\/u/);
    expect(products.textContent).not.toContain("NaN");
    expect(screen.getByText(/^Total estimado/).parentElement?.textContent).toMatch(/194\.80/);
    expect(screen.queryByText("Escenario local aislado")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
    await screen.findByRole("heading", { name: "Pago simulado" });
    expect(fetchCart.mock.calls).toHaveLength(2);
  });

  it("does not create a preparation until the no-charge consent is checked", async () => {
    render(<CheckoutFlow />);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
    await screen.findByRole("heading", { name: "Pago simulado" });
    expect((screen.getByRole("button", { name: "Registrar consentimiento" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("heading", { name: "Datos de contacto" })).toBe(null);
  });

  it("shows a linked and focusable contact error summary after an invalid order submit", async () => {
    render(<CheckoutFlow />);

    const progress = screen.getByRole("navigation", { name: "Progreso de compra" });
    expect(progress.querySelector('[aria-current="step"]')?.textContent).toContain("Dirección");

    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    fireEvent.click(screen.getByRole("button", { name: "Continuar al pago simulado" }));
    await screen.findByRole("heading", { name: "Confirma la simulación" });
    expect(progress.querySelector('[aria-current="step"]')?.textContent).toContain("Pago");

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Registrar consentimiento" }));
    await screen.findByRole("heading", { name: "Datos de contacto" });
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));

    const summary = await screen.findByRole("alert", { name: "Revisa los datos de contacto" });
    await waitFor(() => expect(document.activeElement).toBe(summary));
    expect(summary.querySelectorAll("a[href^='#checkout-contact-']")).toHaveLength(4);
    expect(screen.getByLabelText("Nombre completo").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Nombre completo").getAttribute("aria-describedby")).toContain("error");
  });

  it("keeps the current quote when a local coupon is not applicable", async () => {
    render(<CheckoutFlow />);
    fireEvent.click(screen.getByRole("button", { name: "Continuar al resumen" }));
    await screen.findByRole("heading", { name: "Resumen de envío" });
    const totalBefore = screen.getByText(/Total estimado/).parentElement?.textContent;

    fireEvent.change(screen.getByLabelText("Código promocional"), { target: { value: "NOTVALID" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar código" }));

    expect((await screen.findByRole("status")).textContent).toContain("no se puede aplicar");
    expect(screen.getByText(/Total estimado/).parentElement?.textContent).toBe(totalBefore);
  });

  it("labels a G6 read-only quote without implying shipping or benefits were quoted", () => {
    const base = createFixtureQuote("ADR-MOCK-0001");
    const quote: CheckoutQuote = {
      ...base,
      subtotal: 79.9,
      discount: 0,
      shipping: 0,
      estimatedDays: 0,
      total: 79.9,
      lines: [{ sku: "ADI-ENT22-AZU-M", quantity: 1, name: "Adidas Entrenamiento", unitPrice: 79.9, availability: "AVAILABLE" }],
      sources: { pricing: "G6_REAL", shipping: "NOT_QUOTED", benefits: "NOT_QUOTED", inventoryRevalidation: "G6_REAL" },
    };
    render(<>
      <CheckoutOrderSummary quote={quote} address={{ addressId: "ADR-MOCK-0001", label: "Casa", street: "Av. Lima 123", district: "Miraflores", province: "Lima", department: "Lima" }} cartItems={quote.lines} />
      <CheckoutTotalsSummary quote={quote} />
    </>);

    expect(screen.getByText("Dirección de prueba (MOCK)")).toBeDefined();
    expect(screen.getByText(/Casa: Av\. Lima 123, Miraflores/)).toBeDefined();
    expect(screen.getByText(/Disponibilidad G6 \(REAL\): ADI-ENT22-AZU-M: Disponible/)).toBeDefined();
    expect(screen.getAllByText("No cotizado")).toHaveLength(2);
    expect(screen.getAllByText(/Subtotal de productos/).length).toBeGreaterThan(0);
    expect(screen.queryByText("Total estimado")).toBeNull();
  });

  it("does not present a mixed-source G6 price check as a purchase total", () => {
    const base = createFixtureQuote("ADR-MOCK-0001");
    const quote: CheckoutQuote = {
      ...base,
      sources: { pricing: "G6_REAL", shipping: "NOT_QUOTED", benefits: "G5_FIXTURE", inventoryRevalidation: "G6_REAL" },
    };
    render(<CheckoutTotalsSummary quote={quote} />);

    expect(screen.getByText("Importe parcial")).toBeDefined();
    expect(screen.getByText(/Envío no cotizado; no es un total de compra/)).toBeDefined();
    expect(screen.queryByText("Total estimado")).toBeNull();
  });
});
