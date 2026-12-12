import { afterEach, describe, expect, it, vi } from "vitest";
import { checkoutApi, CheckoutApiError, checkoutErrorMessage, isVerifiedPaidOperation } from "../../src/features/checkout/api";

afterEach(() => vi.unstubAllGlobals());

describe("checkout Backend MOCK adapter", () => {
  it("loads the active cart snapshot from the Cart BFF without relying on a configured version", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      cartId: "cart-1", version: 7, items: [{ sku: "SKU-1", quantity: 2 }],
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.getCurrentCart()).resolves.toEqual({
      cartId: "cart-1", version: 7, items: [{ sku: "SKU-1", quantity: 2 }],
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/cart/current");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ cache: "no-store" });
  });

  it("accepts the backend's empty-cart snapshot and rejects malformed versions", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { cartId: null, version: 0, items: [] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { cartId: "cart-1", version: "7", items: [] } }), { status: 200 })));

    await expect(checkoutApi.getCurrentCart()).resolves.toEqual({ cartId: null, version: 0, items: [] });
    await expect(checkoutApi.getCurrentCart()).rejects.toMatchObject({ status: 502, code: "INVALID_BACKEND_RESPONSE" });
  });

  it("does not treat a Cart BFF error as an empty cart or a fixture snapshot", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "CART_AUTH_UNAVAILABLE" } }), { status: 503 })));

    await expect(checkoutApi.getCurrentCart()).rejects.toMatchObject({ status: 503, code: "CART_AUTH_UNAVAILABLE" });
  });

  // Forma exacta del BFF de BE #331 / SPECS #19: G7 no tiene teléfono y label/reference son opcionales.
  it("lists BFF addresses without phone and with optional label (GET shape of BE #331)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [
      { addressId: "a1b2c3d4-0000-4000-8000-000000000001", street: "Av. Larco 1234, dpto. 502", district: "Miraflores", province: "Lima", department: "Lima", label: "Casa", reference: "Frente al parque Kennedy" },
      { addressId: "a1b2c3d4-0000-4000-8000-000000000002", street: "Av. Javier Prado Este 560", district: "San Isidro", province: "Lima", department: "Lima" },
    ] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.listAddresses()).resolves.toEqual([
      { addressId: "a1b2c3d4-0000-4000-8000-000000000001", street: "Av. Larco 1234, dpto. 502", district: "Miraflores", province: "Lima", department: "Lima", label: "Casa", reference: "Frente al parque Kennedy" },
      { addressId: "a1b2c3d4-0000-4000-8000-000000000002", street: "Av. Javier Prado Este 560", district: "San Isidro", province: "Lima", department: "Lima" },
    ]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/checkout/delivery-addresses");
  });

  it("creates with phone in the payload and accepts the BFF 201 that omits it (POST shape of BE #331)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      addressId: "a1b2c3d4-0000-4000-8000-000000000003", street: "Calle 1", district: "Surco", province: "Lima", department: "Lima",
    } }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.createAddress({ street: "Calle 1", district: "Surco", province: "Lima", department: "Lima", phone: "987654321" }))
      .resolves.toEqual({ addressId: "a1b2c3d4-0000-4000-8000-000000000003", street: "Calle 1", district: "Surco", province: "Lima", department: "Lima" });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ street: "Calle 1", district: "Surco", province: "Lima", department: "Lima", phone: "987654321" });
  });

  it("still rejects an address without its required location fields or with a non-string phone", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ addressId: "x", district: "Surco", province: "Lima", department: "Lima" }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ addressId: "x", street: "Calle 1", district: "Surco", province: "Lima", department: "Lima", phone: 999 }] }), { status: 200 })));

    await expect(checkoutApi.listAddresses()).rejects.toMatchObject({ status: 502, code: "INVALID_BACKEND_RESPONSE" });
    await expect(checkoutApi.listAddresses()).rejects.toMatchObject({ status: 502, code: "INVALID_BACKEND_RESPONSE" });
  });

  it("normalizes server-owned quote amounts and expiry without recalculating", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "quote-1", expiresAt: "2026-10-15T10:05:00.000Z",
      subtotal: { amount: 340, currency: "PEN" }, discount: { amount: 20, currency: "PEN" },
       shipping: { amount: 15, currency: "PEN", estimatedDays: 2 }, total: { amount: 335, currency: "PEN" },
       addressId: "address-1", cartVersion: 3,
       sources: { pricing: "G6_REAL", shipping: "G5_FIXTURE", benefits: "MOCK", inventoryRevalidation: "G6_REAL" },
       lines: [{ sku: "SKU-1", quantity: 2, productId: "PROD-1", unitPrice: { amount: 170, currency: "PEN" } }],
       selectedBenefit: { type: "COUPON", id: "SAVE20", discount: { amount: 20, currency: "PEN" } },
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const quote = await checkoutApi.createQuote("address-1", 3);

    expect(quote).toMatchObject({ quoteId: "quote-1", subtotal: 340, discount: 20, shipping: 15, estimatedDays: 2, total: 335, addressId: "address-1", cartVersion: 3,
      lines: [{ sku: "SKU-1", quantity: 2, productId: "PROD-1", unitPrice: 170 }],
      sources: { pricing: "G6_REAL", shipping: "G5_FIXTURE", benefits: "MOCK", inventoryRevalidation: "G6_REAL" },
      selectedBenefit: { type: "COUPON", id: "SAVE20", discount: 20 } });
    expect(quote.expiresAt).toBe(Date.parse("2026-10-15T10:05:00.000Z"));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/checkout/quotes");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ addressId: "address-1", cartVersion: 3 });
  });

  it("accepts G6_REAL as the benefits source in an integrated checkout quote", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "quote-g6", expiresAt: "2026-10-15T10:05:00.000Z",
      subtotal: { amount: 79.9, currency: "PEN" }, discount: { amount: 5, currency: "PEN" },
      shipping: { amount: 15, currency: "PEN", estimatedDays: 2 }, total: { amount: 89.9, currency: "PEN" },
      addressId: "address-1", cartVersion: 3,
      sources: { pricing: "G6_REAL", shipping: "MOCK", benefits: "G6_REAL", inventoryRevalidation: "G6_REAL" },
      lines: [{ sku: "SKU-1", quantity: 1, productId: "PROD-1", unitPrice: { amount: 79.9, currency: "PEN" }, availability: "AVAILABLE" }],
    } }), { status: 200 })));

    await expect(checkoutApi.createQuote("address-1", 3)).resolves.toMatchObject({
      subtotal: 79.9, discount: 5, shipping: 15, total: 89.9,
      sources: { pricing: "G6_REAL", shipping: "MOCK", benefits: "G6_REAL", inventoryRevalidation: "G6_REAL" },
    });
  });

  it("rejects a null quote line as an invalid backend response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "quote-null-line", expiresAt: "2026-10-15T10:05:00.000Z",
      subtotal: { amount: 170, currency: "PEN" }, discount: { amount: 0, currency: "PEN" },
      shipping: { amount: 15, currency: "PEN", estimatedDays: 2 }, total: { amount: 185, currency: "PEN" },
      addressId: "address-1", cartVersion: 3, lines: [null],
    } }), { status: 200 })));

    await expect(checkoutApi.createQuote("address-1", 3)).rejects.toMatchObject({
      status: 502, code: "INVALID_BACKEND_RESPONSE",
    });
  });

  it("preserves public API errors instead of converting them to a successful fixture", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "CART_NOT_FOUND" } }), { status: 409 })));

    await expect(checkoutApi.createQuote("address-1", 1)).rejects.toEqual(expect.objectContaining<Partial<CheckoutApiError>>({ status: 409, code: "CART_NOT_FOUND" }));
  });

  it("keeps only safe validation field identifiers from an API error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: {
      code: "ADDRESS_VALIDATION_ERROR",
      fields: ["street", "customerId", "bad field", 4, { message: "private detail" }, "x".repeat(65)],
    } }), { status: 400 })));

    await expect(checkoutApi.listAddresses()).rejects.toMatchObject({
      status: 400,
      code: "ADDRESS_VALIDATION_ERROR",
      fields: ["street", "customerId"],
    });
  });

  it("posts only delivery-address fields and excludes buyer identity", async () => {
    const address = {
      label: "Casa nueva",
      street: "Calle 1",
      district: "Surco",
      province: "Lima",
      department: "Lima",
      reference: "Dpto. 402",
      phone: "999999999",
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      addressId: "ADR-2", ...address,
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.createAddress(address)).resolves.toMatchObject({
      addressId: "ADR-2", ...address,
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/checkout/delivery-addresses");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "POST", cache: "no-store" });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual(address);
  });

  it("merges a partial benefit response into the current quote without recalculating base amounts", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "quote-with-coupon", selectedBenefit: { type: "COUPON", id: "COUPON-1", discount: { amount: 20, currency: "PEN" } },
      discount: { amount: 20, currency: "PEN" }, total: { amount: 335, currency: "PEN" }, expiresAt: "2026-10-15T10:05:00.000Z",
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const baseQuote = {
      quoteId: "quote-base", expiresAt: Date.parse("2026-10-15T10:00:00.000Z"), subtotal: 340,
      discount: 0, shipping: 15, estimatedDays: 2, total: 355, addressId: "address-1", cartVersion: 3,
      lines: [{ sku: "SKU-1", quantity: 2 }],
    };

    const quote = await checkoutApi.applyBenefit(baseQuote, "SAVE20");

    expect(quote).toMatchObject({ ...baseQuote, expiresAt: Date.parse("2026-10-15T10:05:00.000Z"), quoteId: "quote-with-coupon", discount: 20, total: 335, selectedBenefit: { type: "COUPON", id: "COUPON-1", discount: 20 } });
    expect(quote.expiresAt).toBe(Date.parse("2026-10-15T10:05:00.000Z"));
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ quoteId: "quote-base", couponCode: "SAVE20" });
  });

  it("accepts a rejected coupon response without a selected benefit and preserves its status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "quote-auto-promotion", discount: { amount: 5, currency: "PEN" },
      total: { amount: 350, currency: "PEN" }, expiresAt: "2026-10-15T10:05:00.000Z",
      couponValidation: { valid: false, reason: "MONTO_MINIMO_NO_ALCANZADO" },
    } }), { status: 200 })));

    await expect(checkoutApi.applyBenefit({
      quoteId: "quote-base", expiresAt: Date.now() + 60_000, subtotal: 340, discount: 0,
      shipping: 15, estimatedDays: 2, total: 355, addressId: "address-1", cartVersion: 3,
      lines: [{ sku: "SKU-1", quantity: 2 }],
    }, "SAVE20")).resolves.toMatchObject({
      quoteId: "quote-auto-promotion", discount: 5, total: 350,
      couponValidation: { valid: false, reason: "MONTO_MINIMO_NO_ALCANZADO" },
    });
  });

  it("removes a coupon by reevaluating benefits without a coupon code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "quote-re-evaluated", expiresAt: "2026-10-15T10:05:00.000Z",
      discount: { amount: 5, currency: "PEN" }, total: { amount: 350, currency: "PEN" },
      selectedBenefit: { type: "PROMOTION", id: "AUTO-1", discount: { amount: 5, currency: "PEN" } },
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const currentQuote = {
      quoteId: "quote-with-coupon", expiresAt: Date.now() + 60_000, subtotal: 340, discount: 20,
      shipping: 15, estimatedDays: 2, total: 335, addressId: "address-1", cartVersion: 3,
      lines: [{ sku: "SKU-1", quantity: 2 }], selectedBenefit: { type: "COUPON", id: "COUPON-1", discount: 20 },
    };

    const quote = await checkoutApi.removeBenefit(currentQuote);

    expect(quote).toMatchObject({ quoteId: "quote-re-evaluated", discount: 5, total: 350,
      selectedBenefit: { type: "PROMOTION", id: "AUTO-1", discount: 5 } });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/checkout/benefits");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ quoteId: "quote-with-coupon" });
  });

  it("clears stale benefit and coupon validation when reevaluation omits them", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "quote-without-benefit", expiresAt: "2026-10-15T10:05:00.000Z",
      discount: { amount: 0, currency: "PEN" }, total: { amount: 355, currency: "PEN" },
    } }), { status: 200 })));
    const currentQuote = {
      quoteId: "quote-with-coupon", expiresAt: Date.now() + 60_000, subtotal: 340, discount: 20,
      shipping: 15, estimatedDays: 2, total: 335, addressId: "address-1", cartVersion: 3,
      lines: [{ sku: "SKU-1", quantity: 2 }],
      selectedBenefit: { type: "COUPON", id: "SAVE20", discount: 20 },
      couponValidation: { valid: true },
    };

    const quote = await checkoutApi.removeBenefit(currentQuote);

    expect(quote.selectedBenefit).toBeUndefined();
    expect(quote.couponValidation).toBeUndefined();
  });

  it("maps public failures to user-safe messages without exposing internal codes", () => {
    expect(checkoutErrorMessage(new CheckoutApiError(409, "CART_NOT_FOUND"), "fallback")).toContain("carrito activo");
    expect(checkoutErrorMessage(new CheckoutApiError(503, "INTERNAL_STACK_TRACE"), "No se pudo continuar.")).toBe("No se pudo continuar.");
  });

  it("sends the agreed payment method and forwards the stable idempotency key for order submission", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { checkoutOperationId: "op-1", state: "SUBMITTED" } }), { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const contact = { fullName: "Test Person", documentType: "DNI" as const, documentNumber: "12345678", phone: "999999999", email: "test@example.test" };
    await checkoutApi.createOrder("op-1", contact, "stable-key");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ "Idempotency-Key": "stable-key" });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      checkoutOperationId: "op-1",
      contact,
      paymentMethod: "TARJETA_CREDITO",
    });
  });

  it("retains only bounded, syntactically safe validation field names from a 400", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: {
      code: "CONTACT_VALIDATION_ERROR",
      fields: ["email", "contact", "email", "not a field", 7, "privateNote"],
    } }), { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.createOrder(
      "op-1",
      { fullName: "Test Person", documentType: "DNI", documentNumber: "12345678", phone: "999999999", email: "test@example.test" },
      "stable-key",
    )).rejects.toMatchObject({
      status: 400,
      code: "CONTACT_VALIDATION_ERROR",
      fields: ["email", "contact", "privateNote"],
    });
  });

  it("parses the updated G2 shipping quote and total from a price-change response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: {
      code: "SHIPPING_PRICE_CHANGED",
      previousShippingAmount: 10,
      shippingQuote: { amount: 12.5, currency: "PEN", estimatedDays: 3, quotedAt: "2026-12-01T15:05:00.000Z" },
      total: { amount: 92.4, currency: "PEN" },
    } }), { status: 409 })));

    await expect(checkoutApi.createOrder("op-1", {
      fullName: "Test Person", documentType: "DNI", documentNumber: "12345678", phone: "999999999", email: "test@example.test",
    }, "stable-key")).rejects.toMatchObject({
      status: 409,
      code: "SHIPPING_PRICE_CHANGED",
      shippingPriceChange: {
        previousShippingAmount: 10,
        shippingQuote: { amount: 12.5, currency: "PEN", estimatedDays: 3, quotedAt: "2026-12-01T15:05:00.000Z" },
        total: { amount: 92.4, currency: "PEN" },
      },
    });
    expect(checkoutErrorMessage(new CheckoutApiError(409, "SHIPPING_PRICE_CHANGED"), "fallback"))
      .toContain("Revisa el nuevo total");
  });

  it("normalizes the flat F-026 result and retains Ventas-authoritative fields", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      checkoutOperationId: "op-1", state: "SUCCEEDED", orderId: "PED-2026-00012", orderState: "PAGADO",
      total: { amount: 355, currency: "PEN" }, createdAt: "2026-10-16T10:00:00.000Z",
    } }), { status: 200 })));

    const operation = await checkoutApi.createOrder(
      "op-1",
      { fullName: "Test Person", documentType: "DNI", documentNumber: "12345678", phone: "999999999", email: "test@example.test" },
      "stable-key",
    );

    expect(operation).toMatchObject({
      state: "SUCCEEDED", orderId: "PED-2026-00012", orderState: "PAGADO",
      orderTotal: 355, orderCreatedAt: "2026-10-16T10:00:00.000Z",
    });
    expect(isVerifiedPaidOperation(operation)).toBe(true);
  });

  it("normalizes the published nested F-027 order and keeps Ventas total and creation date", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      state: "SUCCEEDED",
      order: {
        orderId: "PED-2026-00981", state: "PAGADO", total: { amount: 355, currency: "PEN" },
        createdAt: "2026-09-27T18:30:00Z",
      },
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const operation = await checkoutApi.getOperation("op-1");

    expect(operation).toMatchObject({
      checkoutOperationId: "op-1", state: "SUCCEEDED", orderId: "PED-2026-00981", orderState: "PAGADO",
      orderTotal: 355, orderCreatedAt: "2026-09-27T18:30:00Z",
    });
    expect(isVerifiedPaidOperation(operation)).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/checkout/operations/op-1");
  });

  it("keeps a pending F-027 operation neutral when Sales has not supplied a paid order", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { state: "SUBMITTED" } }), { status: 202 })));

    const operation = await checkoutApi.getOperation("op-pending");

    expect(operation).toMatchObject({ checkoutOperationId: "op-pending", state: "SUBMITTED" });
    expect(isVerifiedPaidOperation(operation)).toBe(false);
  });

  it("treats only an authoritative SUCCEEDED + PAGADO operation with an order id as paid", () => {
    expect(isVerifiedPaidOperation({ checkoutOperationId: "op", state: "PREPARED" })).toBe(false);
    expect(isVerifiedPaidOperation({ checkoutOperationId: "op", state: "SUBMITTED", orderState: "CREADO", orderId: "order" })).toBe(false);
    expect(isVerifiedPaidOperation({ checkoutOperationId: "op", state: "FAILED", orderState: "PAGADO", orderId: "order" })).toBe(false);
    expect(isVerifiedPaidOperation({ checkoutOperationId: "op", state: "SUCCEEDED", orderState: "CREADO", orderId: "order" })).toBe(false);
    expect(isVerifiedPaidOperation({ checkoutOperationId: "op", state: "SUCCEEDED", orderState: "PAGADO", orderId: "order", orderTotal: 355, orderCreatedAt: "2026-09-27T18:30:00Z" })).toBe(true);
  });
});

// Escenario aislado G6 adidas: SKU ADI-ENT22-AZU-M, original 59.00 PEN.
const adidasQuote = {
  quoteId: "Q-ADIDAS-BASE",
  expiresAt: Date.parse("2026-12-01T14:05:00.000Z"),
  subtotal: 59,
  discount: 0,
  shipping: 0,
  estimatedDays: 2,
  total: 59,
  addressId: "ADR-G6",
  cartVersion: 1,
  lines: [{ sku: "ADI-ENT22-AZU-M", quantity: 1 }],
};

describe("F-024 benefits (MOCK · G6 adidas)", () => {
  it("applies ENTRENA5 and uses the BFF total mapped from G6 result_amount", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "Q-ADIDAS-ENTRENA5",
      selectedBenefit: { type: "COUPON", id: "ENTRENA5", discount: { amount: 2.95, currency: "PEN" } },
      discount: { amount: 2.95, currency: "PEN" },
      total: { amount: 56.05, currency: "PEN" },
      expiresAt: "2026-12-01T14:05:00.000Z",
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const quote = await checkoutApi.applyBenefit(adidasQuote, "ENTRENA5");

    expect(quote).toMatchObject({
      quoteId: "Q-ADIDAS-ENTRENA5",
      subtotal: 59,
      discount: 2.95,
      shipping: 0,
      total: 56.05,
      selectedBenefit: { type: "COUPON", id: "ENTRENA5", discount: 2.95 },
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      quoteId: "Q-ADIDAS-BASE",
      couponCode: "ENTRENA5",
    });
  });

  it("takes the server total (G6 result_amount) verbatim instead of recalculating it", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      quoteId: "Q-ADIDAS-COMBINED",
      selectedBenefit: { type: "COUPON", id: "ENTRENA5", discount: { amount: 2.95, currency: "PEN" } },
      discount: { amount: 2.95, currency: "PEN" },
      // result_amount autoritativo: no se deriva de subtotal - descuento + envío.
      total: { amount: 56.04, currency: "PEN" },
      expiresAt: "2026-12-01T14:05:00.000Z",
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const quote = await checkoutApi.applyBenefit(adidasQuote, "ENTRENA5");

    expect(quote.total).toBe(56.04);
    expect(quote.discount).toBe(2.95);
  });

  it("treats the G6 business rejection as a coupon error and re-evaluates the base quote without a coupon", async () => {
    const fetchMock = vi.fn()
      // El BFF traduce el HTTP 200 valid=false / MONTO_MINIMO_NO_ALCANZADO de G6
      // al rechazo comercial COUPON_NOT_APPLICABLE, sin tocar la cotización.
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "COUPON_NOT_APPLICABLE" } }), { status: 422 }))
      // Evaluación sin cupón: misma cesta, sin selectedBenefit, result_amount 59.00.
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        quoteId: "Q-ADIDAS-BASE-2",
        discount: { amount: 0, currency: "PEN" },
        total: { amount: 59, currency: "PEN" },
        expiresAt: "2026-12-01T14:05:00.000Z",
      } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.applyBenefit(adidasQuote, "EQUIPATE5"))
      .rejects.toMatchObject({ status: 422, code: "COUPON_NOT_APPLICABLE" });

    const base = await checkoutApi.applyBenefit(adidasQuote, "");

    expect(base).toMatchObject({
      quoteId: "Q-ADIDAS-BASE-2",
      subtotal: 59,
      discount: 0,
      total: 59,
    });
    expect(base.selectedBenefit).toBeUndefined();
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      quoteId: "Q-ADIDAS-BASE",
    });
  });

  it("keeps an automatic promotion separate from a rejected coupon", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "COUPON_NOT_APPLICABLE" } }), { status: 422 }))
      // La evaluación sin cupón puede devolver una promoción automática de G6.
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        quoteId: "Q-ADIDAS-PROMO",
        selectedBenefit: { type: "PROMOTION", id: "CROSS_SELL-ENTRENA", discount: { amount: 2.95, currency: "PEN" } },
        discount: { amount: 2.95, currency: "PEN" },
        total: { amount: 56.05, currency: "PEN" },
        expiresAt: "2026-12-01T14:05:00.000Z",
      } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.applyBenefit(adidasQuote, "EQUIPATE5"))
      .rejects.toMatchObject({ status: 422, code: "COUPON_NOT_APPLICABLE" });

    const evaluated = await checkoutApi.applyBenefit(adidasQuote, "");

    // El rechazo del cupón no se convierte en una promoción ni viceversa.
    expect(evaluated.selectedBenefit).toEqual({
      type: "PROMOTION",
      id: "CROSS_SELL-ENTRENA",
      discount: 2.95,
    });
    expect(evaluated.selectedBenefit?.type).not.toBe("COUPON");
    expect(evaluated.total).toBe(56.05);
  });
});
