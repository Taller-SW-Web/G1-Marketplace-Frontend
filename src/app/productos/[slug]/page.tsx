import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { marketplaceApiEndpoint, marketplaceApiFetch } from "@/shared/server/marketplace-url";
import { ProductDetailContainer } from "@/features/catalog/components/ProductDetailContainer";
import { isValidMedia } from "@/features/catalog/services/product-detail.service";
import type { ProductDetailResponseDTO, ProductDetailStatus } from "@/features/catalog/types/product-detail.types";

/** Patrón canónico del contrato F-011 (espejo del BFF y del proxy). */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 120;

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/**
 * Lectura server-only del detalle desde el BFF, reutilizada por la vista.
 * - slug fuera de contrato o producto inexistente → HTTP 404 (not-found).
 * - 503/504/502 o BFF inaccesible → renderiza el contenedor, que muestra el
 *   estado de error acordado con reintento.
 */
async function loadInitialStatus(slug: string): Promise<{ status: number | null; initial?: ProductDetailStatus }> {
  try {
    const response = await marketplaceApiFetch(
      marketplaceApiEndpoint(`/catalog/products/${encodeURIComponent(slug)}`),
      {
        cache: "no-store",
        redirect: "error",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (response.status === 404) return { status: 404 };
    if (!response.ok) {
      const code = response.status === 504 ? "PRODUCT_CATALOG_TIMEOUT"
        : response.status === 502 ? "PRODUCT_CATALOG_INVALID_RESPONSE"
          : "PRODUCT_CATALOG_UNAVAILABLE";
      return { status: response.status, initial: { kind: "error", code } };
    }
    const json = await response.json() as ProductDetailResponseDTO;
    const media = json.data?.media?.filter(isValidMedia) ?? [];
    if (!json.data?.productId || !json.data?.name || !media.length) {
      return { status: response.status, initial: { kind: "error", code: "PRODUCT_CATALOG_INVALID_RESPONSE" } };
    }
    return {
      status: response.status,
      initial: { kind: "ready", data: { ...json.data, media }, source: json.meta?.source },
    };
  } catch {
    // BFF inaccesible: el contenedor conserva la consulta cliente como fallback.
    return { status: null };
  }
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { returnTo } = await searchParams;

  // Fuera del patrón canónico no es un producto → 404 (nunca consulta).
  if (slug.length < 1 || slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
    notFound();
  }

  const { status, initial } = await loadInitialStatus(slug);
  if (status === 404) notFound();

  return (
    <ProductDetailContainer
      slug={slug}
      returnTo={typeof returnTo === "string" ? returnTo : undefined}
      showAddToCart={true}
      initialStatus={initial}
    />
  );
}

export function generateMetadata(): Metadata {
  return {
    title: "Producto — Marketplace",
    description: "Detalle del producto.",
  };
}
