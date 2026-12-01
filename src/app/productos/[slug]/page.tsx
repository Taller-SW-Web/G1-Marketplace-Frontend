import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { marketplaceApiUrl } from "@/shared/server/marketplace-url";
import { ProductDetailContainer } from "@/features/catalog/components/ProductDetailContainer";

/** Patrón canónico del contrato F-011 (espejo del BFF y del proxy). */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 120;

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/**
 * Verificación server-only del estado real contra el BFF (modo MOCK o real).
 * - slug fuera de contrato o producto inexistente → HTTP 404 (not-found).
 * - 503/504/502 o BFF inaccesible → renderiza el contenedor, que muestra el
 *   estado de error acordado con reintento.
 *
 * El nombre del producto también se publica en el HTML inicial (#155): el
 * `<h1>` de la ficha y la portada del inicio son los elementos de texto que
 * compiten por el LCP móvil, y sin este dato el `<h1>` sólo aparecía cuando el
 * cliente terminaba de hidratar y consultaba el BFF.
 */
interface ProductName {
  name: string | null;
}

interface InitialMedia {
  /** URL de la primera imagen válida del producto, para preload y LCP. */
  url: string | null;
  alt: string | null;
}

function productName(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const data = (payload as { data?: unknown }).data;
  if (typeof data !== "object" || data === null) return null;
  const name = (data as { name?: unknown }).name;
  return typeof name === "string" && name.trim().length > 0 ? name.trim() : null;
}

function firstMedia(payload: unknown): InitialMedia {
  if (typeof payload !== "object" || payload === null) return { url: null, alt: null };
  const data = (payload as { data?: unknown }).data;
  if (typeof data !== "object" || data === null) return { url: null, alt: null };
  const media = (data as { media?: unknown }).media;
  if (!Array.isArray(media) || media.length === 0) return { url: null, alt: null };
  const first = media[0];
  if (typeof first !== "object" || first === null) return { url: null, alt: null };
  const url = (first as { url?: unknown }).url;
  const alt = (first as { alt?: unknown }).alt;
  return {
    url: typeof url === "string" && /^https:\/\/\S+$/u.test(url) ? url : null,
    alt: typeof alt === "string" && alt.trim().length > 0 ? alt.trim() : null,
  };
}

async function resolveProduct(slug: string): Promise<{ status: number | null } & ProductName & InitialMedia> {
  let base: URL;
  try {
    base = marketplaceApiUrl();
  } catch {
    return { status: null, name: null, url: null, alt: null };
  }

  try {
    const response = await fetch(
      new URL(`/api/v1/catalog/products/${encodeURIComponent(slug)}`, base),
      {
        cache: "no-store",
        redirect: "error",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      },
    );
    const status = response.status;
    if (status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      return { status, name: null, url: null, alt: null };
    }
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      return { status, name: null, url: null, alt: null };
    }
    return { status, name: productName(json), ...firstMedia(json) };
  } catch {
    // BFF inaccesible: el contenedor gestiona el estado de error.
    return { status: null, name: null, url: null, alt: null };
  }
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { returnTo } = await searchParams;

  // Fuera del patrón canónico no es un producto → 404 (nunca consulta).
  if (slug.length < 1 || slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
    notFound();
  }

  const product = await resolveProduct(slug);
  if (product.status === 404) notFound();

  return (
    <>
      {product.url && (
        <link
          rel="preload"
          href={product.url}
          as="image"
          fetchPriority="high"
          imageSizes="600"
        />
      )}
      <ProductDetailContainer
        slug={slug}
        returnTo={typeof returnTo === "string" ? returnTo : undefined}
        showAddToCart={true}
        initialName={product.name}
        initialImage={product.url}
        initialImageAlt={product.alt}
      />
    </>
  );
}

export function generateMetadata(): Metadata {
  return {
    title: "Producto — Marketplace",
    description: "Detalle del producto.",
  };
}
