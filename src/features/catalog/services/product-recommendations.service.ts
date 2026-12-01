import { isValidProductSlug } from "./product-detail.service";
import type {
  RecommendationCardDTO,
  RecommendationsResponseDTO,
  RecommendationsResult,
} from "../types/product-recommendations.types";

/**
 * Adaptador tipado F-015.
 *
 * Un arreglo vacío válido, una respuesta inválida y un fallo de transporte
 * producen resultados distintos. Nunca se muestra un precio inventado.
 */
export const PRODUCT_RECOMMENDATIONS_PATH = "recommendations";

export const MAX_RECOMMENDATIONS = 8;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const ISO_4217 = /^[A-Z]{3}$/u;

/**
 * Host y prefijo confirmados para las imágenes enriquecidas por el BFF/G6.
 * Se exige el host exacto (nunca `*.supabase.co`) y la ruta pública del bucket
 * `catalog-products`; cualquier otra URL se trata como respuesta inválida.
 */
export const CONFIRMED_RECOMMENDATION_IMAGE_HOST =
  "slzglmtiyrzygpkiuthf.supabase.co";
export const CONFIRMED_RECOMMENDATION_IMAGE_PATH =
  "/storage/v1/object/public/catalog-products/";

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isPositiveAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

function isConfirmedImageUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.hash &&
    url.port === "" &&
    url.hostname === CONFIRMED_RECOMMENDATION_IMAGE_HOST &&
    url.pathname.startsWith(CONFIRMED_RECOMMENDATION_IMAGE_PATH) &&
    url.pathname.length > CONFIRMED_RECOMMENDATION_IMAGE_PATH.length
  );
}

function isCard(value: unknown): value is RecommendationCardDTO {
  if (!value || typeof value !== "object") return false;
  const card = value as RecommendationCardDTO;
  if (!isNonEmptyString(card.productId) || !isNonEmptyString(card.name)) {
    return false;
  }
  if (
    !isNonEmptyString(card.slug) ||
    card.slug.length > 120 ||
    !SLUG_PATTERN.test(card.slug)
  ) {
    return false;
  }
  if (
    !card.image ||
    !isConfirmedImageUrl(card.image.url) ||
    !isNonEmptyString(card.image.alt)
  ) {
    return false;
  }
  if (card.type !== "CROSS_SELL" && card.type !== "UPSELL") return false;
  if (!Number.isInteger(card.presentationOrder) || card.presentationOrder < 0) {
    return false;
  }
  if (card.price !== null) {
    if (!card.price || typeof card.price !== "object") return false;
    if (!isPositiveAmount(card.price.amount)) return false;
    if (
      typeof card.price.currency !== "string" ||
      !ISO_4217.test(card.price.currency)
    ) {
      return false;
    }
  }
  if ("stock" in card || "availability" in card) return false;
  return true;
}

function validate(
  value: unknown,
): RecommendationCardDTO[] | null {
  if (!value || typeof value !== "object") return null;
  const body = value as RecommendationsResponseDTO;
  if (
    !Array.isArray(body.data) ||
    !body.meta ||
    typeof body.meta !== "object" ||
    !isNonEmptyString(body.meta.sourceProductId)
  ) {
    return null;
  }
  if (body.data.length > MAX_RECOMMENDATIONS) return null;

  const seen = new Set<string>();
  const cards: RecommendationCardDTO[] = [];
  for (const card of body.data) {
    if (!isCard(card)) return null;
    if (card.productId === body.meta.sourceProductId) return null;
    if (seen.has(card.productId)) return null;
    seen.add(card.productId);
    cards.push(card);
  }
  return cards;
}

export async function fetchRelatedProducts(
  slug: string,
  signal?: AbortSignal,
): Promise<RecommendationsResult> {
  if (!isValidProductSlug(slug)) {
    return { kind: "error", code: "INVALID_PRODUCT_SLUG" };
  }

  let res: Response;
  try {
    res = await fetch(
      `/api/catalog/products/${encodeURIComponent(slug)}/${PRODUCT_RECOMMENDATIONS_PATH}`,
      { signal, headers: { Accept: "application/json" } },
    );
  } catch {
    return { kind: "error", code: "RECOMMENDATIONS_UNAVAILABLE" };
  }

  if (!res.ok) return { kind: "error", code: "RECOMMENDATIONS_UNAVAILABLE" };

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return { kind: "error", code: "RECOMMENDATIONS_INVALID_RESPONSE" };
  }

  const cards = validate(json);
  if (cards === null) {
    return { kind: "error", code: "RECOMMENDATIONS_INVALID_RESPONSE" };
  }
  return cards.length === 0 ? { kind: "empty" } : { kind: "ready", data: cards };
}
