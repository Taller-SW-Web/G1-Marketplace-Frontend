/** Contrato F-015 — Productos relacionados (BFF Marketplace). */

export type RecommendationType = "CROSS_SELL" | "UPSELL";

export interface RecommendationPriceDTO {
  amount: number;
  currency: string;
}

export interface RecommendationImageDTO {
  url: string;
  alt: string;
}

export interface RecommendationCardDTO {
  productId: string;
  slug: string;
  name: string;
  image: RecommendationImageDTO;
  type: RecommendationType;
  /** El precio es informativo y opcional; `null` nunca equivale a cero. */
  price: RecommendationPriceDTO | null;
  presentationOrder: number;
}

export interface RecommendationsResponseDTO {
  data: RecommendationCardDTO[];
  meta: { sourceProductId: string };
}

export type RecommendationsErrorCode =
  | "INVALID_PRODUCT_SLUG"
  | "RECOMMENDATIONS_INVALID_RESPONSE"
  | "RECOMMENDATIONS_UNAVAILABLE";

export type RecommendationsResult =
  | { kind: "ready"; data: RecommendationCardDTO[] }
  | { kind: "empty" }
  | { kind: "error"; code: RecommendationsErrorCode };

/**
 * El resultado comercial vacío y el fallo técnico se conservan como estados
 * distintos aunque la región no crítica no bloquee ni interrumpa la ficha.
 */
export type RelatedProductsState = { kind: "loading" } | RecommendationsResult;
