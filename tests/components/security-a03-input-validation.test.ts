import { afterEach, describe, expect, it, vi } from "vitest";
import {
  catalogHref,
  criteriaError,
  recoverCatalogHref,
} from "../../src/features/catalog/criteria";
import {
  checkoutApi,
  isValidCouponCode,
} from "../../src/features/checkout/api";
import type { CheckoutQuote } from "../../src/features/checkout/fixtures";

afterEach(() => vi.unstubAllGlobals());

const quote: CheckoutQuote = {
  quoteId: "Q-A03",
  expiresAt: Date.now() + 300_000,
  subtotal: 59,
  discount: 0,
  shipping: 0,
  estimatedDays: 0,
  total: 59,
  addressId: "ADR-A03",
  cartVersion: 3,
  lines: [{ sku: "ADI-ENT22-AZU-M", quantity: 1 }],
};

describe("A03 · entradas de búsqueda y filtros", () => {
  it.each([
    ["categoría con SQL", "categoryIds=' OR 1=1--"],
    ["marca con XSS", "brandIds=<img src=x onerror=alert(1)>"],
    ["sort fuera del enum", "sort=PRICE_ASC' OR '1'='1"],
    ["página inyectada", "page=1 OR 1=1"],
    ["parámetro no permitido", "admin=true"],
    ["parámetro duplicado", "q=polo&q=running"],
  ])("rechaza %s antes de pedir productos", (_name, query) => {
    expect(criteriaError(query)).not.toBe("");
  });

  it("conserva el texto SQL/XSS como un único parámetro codificado", () => {
    const payload = "<img src=x onerror=alert(1)>";
    const href = catalogHref("", { q: payload });

    expect(criteriaError(`q=${encodeURIComponent(payload)}`)).toBe("");
    expect(href).toContain("q=%3Cimg");
    expect(href).not.toContain("<img");
    expect(new URL(`http://local${href}`).searchParams.getAll("q")).toEqual([payload]);
  });

  it("descarta los criterios inválidos al recuperar la URL", () => {
    const href = recoverCatalogHref(
      `q=${encodeURIComponent("polo")}&categoryIds=${encodeURIComponent("' OR 1=1--")}`,
    );

    expect(href).toBe("/catalogo?q=polo");
  });
});

describe("A03 · formato del cupón", () => {
  it.each(["ENTRENA5", "save20", "ADI-ENT22_AZU", "ABC", "A".repeat(30)])(
    "acepta el código válido %s",
    (code) => expect(isValidCouponCode(code)).toBe(true),
  );

  it.each([
    "ab",
    "' OR 1=1--",
    "DROP TABLE users",
    "ENTRENA 5",
    "ENTRENA5;DROP",
    "<script>alert(1)</script>",
    "A".repeat(31),
    "🔥🔥🔥",
  ])("rechaza %s sin llamar al BFF", async (code) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.applyBenefit(quote, code)).rejects.toMatchObject({
      status: 400,
      code: "INVALID_COUPON_FORMAT",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("envía al BFF un código válido", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: {
        quoteId: "Q-A03-COUPON",
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        discount: { amount: 2.95, currency: "PEN" },
        total: { amount: 56.05, currency: "PEN" },
        selectedBenefit: { type: "COUPON", id: "ENTRENA5", discount: { amount: 2.95 } },
      },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkoutApi.applyBenefit(quote, "ENTRENA5"))
      .resolves.toMatchObject({ quoteId: "Q-A03-COUPON", total: 56.05, discount: 2.95 });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      quoteId: "Q-A03",
      couponCode: "ENTRENA5",
    });
  });
});
