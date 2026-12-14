import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { RelatedProducts } from "../../src/features/catalog/components/RelatedProducts";
import {
  CONFIRMED_RECOMMENDATION_IMAGE_HOST,
  CONFIRMED_RECOMMENDATION_IMAGE_PATH,
  fetchRelatedProducts,
} from "../../src/features/catalog/services/product-recommendations.service";
import type { RecommendationCardDTO } from "../../src/features/catalog/types/product-recommendations.types";
import { DEFAULT_CATALOG_IMAGE_HOSTS } from "../../src/shared/security/csp";

afterEach(() => vi.unstubAllGlobals());

const confirmedImage = (file = "related.webp") =>
  `https://${CONFIRMED_RECOMMENDATION_IMAGE_HOST}${CONFIRMED_RECOMMENDATION_IMAGE_PATH}${file}`;

function makeCard(
  overrides: Partial<RecommendationCardDTO> = {},
): RecommendationCardDTO {
  return {
    productId: "related-1",
    slug: "zapatilla-relacionada",
    name: "Zapatilla relacionada",
    image: { url: confirmedImage(), alt: "Zapatilla negra" },
    type: "CROSS_SELL",
    price: { amount: 79.9, currency: "PEN" },
    presentationOrder: 1,
    ...overrides,
  };
}

const card = makeCard();

function ok(cards: RecommendationCardDTO[], sourceProductId = "source-1") {
  return new Response(
    JSON.stringify({ data: cards, meta: { sourceProductId } }),
    { status: 200 },
  );
}

describe("F-015 related products (MOCK)", () => {
  it("renders loading skeletons and keeps empty results visually separate from errors", () => {
    const { rerender, container } = render(<RelatedProducts state={{ kind: "loading" }} />);
    expect(container.querySelectorAll(".related-card--skeleton")).toHaveLength(3);
    expect(screen.getByRole("heading", { name: "Productos relacionados" })).toBeTruthy();

    rerender(<RelatedProducts state={{ kind: "empty" }} />);
    expect(screen.queryByRole("heading", { name: "Productos relacionados" })).toBeNull();
    expect(container.querySelector(".related-products")).toBeNull();

    rerender(<RelatedProducts state={{ kind: "error", code: "RECOMMENDATIONS_UNAVAILABLE" }} />);
    expect(screen.queryByRole("heading", { name: "Productos relacionados" })).toBeNull();
    expect(container.querySelector(".related-products")).toBeNull();
  });

  it("renders an enriched card: link, name, safe image text and the confirmed image host", () => {
    const { rerender } = render(<RelatedProducts state={{ kind: "ready", data: [card] }} />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/productos/zapatilla-relacionada");
    expect(screen.getByText("Zapatilla relacionada")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Zapatilla negra" }).getAttribute("src")).toBe(card.image.url);
    expect(screen.getByText("S/ 79.90")).toBeTruthy();

    rerender(<RelatedProducts state={{ kind: "ready", data: [{ ...card, price: null }] }} />);
    expect(screen.queryByText("S/ 0.00")).toBeNull();
  });

  it("preserves the G6 order and presentationOrder values without reordering cards locally", async () => {
    // G6 ordena por prioridad de regla antes que por presentación: el orden
    // entregado es autoritativo y el frontend no debe resortar por presentationOrder.
    const g6Cards = [
      makeCard({ productId: "g6-1", slug: "nike-park-vii", name: "Nike Park VII", presentationOrder: 2 }),
      makeCard({ productId: "g6-2", slug: "adidas-entrada-22", name: "adidas Entrada 22", presentationOrder: 1, type: "UPSELL" }),
      makeCard({ productId: "g6-3", slug: "nike-academy", name: "Nike Academy", presentationOrder: 3 }),
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(g6Cards)));

    const result = await fetchRelatedProducts("producto-origen");
    expect(result.kind).toBe("ready");
    if (result.kind !== "ready") throw new Error("El resultado debía estar listo.");

    expect(result.data.map((item) => item.slug)).toEqual([
      "nike-park-vii",
      "adidas-entrada-22",
      "nike-academy",
    ]);
    expect(result.data.map((item) => item.presentationOrder)).toEqual([2, 1, 3]);

    const { container } = render(<RelatedProducts state={result} />);
    const links = Array.from(container.querySelectorAll("a.related-card"));
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/productos/nike-park-vii",
      "/productos/adidas-entrada-22",
      "/productos/nike-academy",
    ]);
  });

  it("accepts only HTTPS images from the confirmed host and catalog path", async () => {
    expect(DEFAULT_CATALOG_IMAGE_HOSTS).toContain(CONFIRMED_RECOMMENDATION_IMAGE_HOST);
    const confirmed = makeCard({
      productId: "confirmed",
      slug: "confirmado",
      image: {
        url: confirmedImage("nike-academy-hv4386-100.jpg"),
        alt: "Nike Academy",
      },
    });
    const invalidUrls = [
      "https://evil.example/storage/v1/object/public/catalog-products/x.jpg",
      `https://${CONFIRMED_RECOMMENDATION_IMAGE_HOST}.evil.example/storage/v1/object/public/catalog-products/x.jpg`,
      `https://${CONFIRMED_RECOMMENDATION_IMAGE_HOST}/another-bucket/x.jpg`,
      `http://${CONFIRMED_RECOMMENDATION_IMAGE_HOST}${CONFIRMED_RECOMMENDATION_IMAGE_PATH}x.jpg`,
      `https://${CONFIRMED_RECOMMENDATION_IMAGE_HOST}${CONFIRMED_RECOMMENDATION_IMAGE_PATH}`,
      `https://${CONFIRMED_RECOMMENDATION_IMAGE_HOST}:444${CONFIRMED_RECOMMENDATION_IMAGE_PATH}x.jpg`,
      `https://user:secret@${CONFIRMED_RECOMMENDATION_IMAGE_HOST}${CONFIRMED_RECOMMENDATION_IMAGE_PATH}x.jpg`,
      `https://${CONFIRMED_RECOMMENDATION_IMAGE_HOST}${CONFIRMED_RECOMMENDATION_IMAGE_PATH}x.jpg#fragment`,
      "javascript:alert(1)",
    ];

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(ok([confirmed]));
    invalidUrls.forEach((url, index) => {
      fetchMock.mockResolvedValueOnce(
        ok([
          makeCard({
            productId: `invalid-${index}`,
            slug: `invalid-${index}`,
            image: { url, alt: `invalid ${index}` },
          }),
        ]),
      );
    });

    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({
      kind: "ready",
      data: [confirmed],
    });
    for (let index = 0; index < invalidUrls.length; index += 1) {
      await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({
        kind: "error",
        code: "RECOMMENDATIONS_INVALID_RESPONSE",
      });
    }
  });

  it("requests the BFF route and accepts one valid recommendation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok([card]));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({
      kind: "ready",
      data: [card],
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/catalog/products/producto-origen/recommendations");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ headers: { Accept: "application/json" } });
  });

  it("returns an empty business result separately from invalid and unavailable responses", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [], meta: { sourceProductId: "source-1" } }), { status: 200 }))
      .mockResolvedValueOnce(ok([{ ...card, image: { url: "javascript:alert(1)", alt: "bad" } }]))
      .mockResolvedValueOnce(ok([card, card]))
      .mockResolvedValueOnce(ok([{ ...card, productId: "source-1" }]))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "UNCONFIGURED" } }), { status: 503 }))
      .mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({ kind: "empty" });
    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({ kind: "error", code: "RECOMMENDATIONS_INVALID_RESPONSE" });
    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({ kind: "error", code: "RECOMMENDATIONS_INVALID_RESPONSE" });
    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({ kind: "error", code: "RECOMMENDATIONS_INVALID_RESPONSE" });
    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({ kind: "error", code: "RECOMMENDATIONS_UNAVAILABLE" });
    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({ kind: "error", code: "RECOMMENDATIONS_UNAVAILABLE" });
  });

  it("keeps a technical failure as an error instead of an empty list", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "INTERNAL" } }), { status: 500 }))
      .mockRejectedValueOnce(new Error("ECONNREFUSED"))
      .mockResolvedValueOnce(new Response("not-json", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({
      kind: "error",
      code: "RECOMMENDATIONS_UNAVAILABLE",
    });
    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({
      kind: "error",
      code: "RECOMMENDATIONS_UNAVAILABLE",
    });
    await expect(fetchRelatedProducts("producto-origen")).resolves.toEqual({
      kind: "error",
      code: "RECOMMENDATIONS_INVALID_RESPONSE",
    });
  });

  it("returns an input error and does not call the BFF for an invalid product slug", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchRelatedProducts("../private")).resolves.toEqual({
      kind: "error",
      code: "INVALID_PRODUCT_SLUG",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
