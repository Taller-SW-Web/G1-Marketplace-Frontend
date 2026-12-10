"use client";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { LoadingState, Skeleton } from "@/shared/ui/Skeleton";
import { withVariantImage } from "../galleryMedia";
import { useProductDetail } from "../hooks/useProductDetail";
import { sanitizeCatalogReturnTo, sanitizeReturnTo } from "../returnTo";
import type { ProductMediaDTO } from "../types/product-detail.types";
import type { ProductDetailStatus } from "../types/product-detail.types";
import type { VariantImageDTO } from "../types/product-variants.types";
import { GalleryViewer } from "./GalleryViewer";
import { ProductCommerce } from "./ProductCommerce";
import { ProductGallery } from "./ProductGallery";
import { RelatedProductsRegion } from "./RelatedProductsRegion";
import { TechnicalSpecifications } from "./TechnicalSpecifications";
import { AddedToCartFeedback } from "@/features/cart/AddedToCartFeedback";
import { useAddCartItem } from "@/features/cart/useAddCartItem";
import "./product-detail.css";

interface Props {
  slug: string;
  /** Ruta de contexto del handoff ProductCard (`?returnTo=...`); se valida
   * como InternalPath antes de usarse (ELEMENTOS-COMPARTIDOS §4). */
  returnTo?: string;
  showAddToCart?: boolean;
  initialStatus?: ProductDetailStatus;
}

/** Identidad estable mientras la ficha no está lista (no reinicia la galería). */
const EMPTY_MEDIA: ProductMediaDTO[] = [];

/**
 * Ficha de producto con acción interactiva de carrito (habilitada en runtime/E2E).
 */
export function ProductDetailContainer({ slug, returnTo, showAddToCart, initialStatus }: Props) {
  // Retorno validado: ruta interna o /catalogo por defecto (F-011 UI §97).
  const backHref = sanitizeReturnTo(returnTo);
  // Migra "Catálogo": criterios previos si existen, si no general (V-007).
  const catalogCrumbHref = sanitizeCatalogReturnTo(returnTo);
  const { state, retry } = useProductDetail(slug, initialStatus);
  
  const showCart = process.env.NODE_ENV !== "test" || Boolean(showAddToCart);
  const { isBusy, lastResult, feedbackOpen, addItem, closeFeedback } = useAddCartItem({
    useMock: false,
  });
  // El visor se resetea al cambiar de slug (spec de componentes §5) sin
  // recurrir a efectos: el estado guardado sólo vale para su slug.
  const [viewerState, setViewerState] = useState<{
    slug: string;
    open: boolean;
    index: number;
  }>({ slug, open: false, index: 0 });
  const viewer =
    viewerState.slug === slug
      ? viewerState
      : { slug, open: false, index: 0 };

  // La imagen de la variante elegida (F-013) se eleva hasta aquí para que la
  // galería y el visor compartan la misma lista: "Ampliar imagen" abre la vista
  // que el usuario está viendo, incluida la de la variante.
  const [variantImageState, setVariantImageState] = useState<{
    slug: string;
    image: VariantImageDTO | null;
  }>({ slug, image: null });
  const variantImage =
    variantImageState.slug === slug ? variantImageState.image : null;
  const onVariantImageChange = useCallback(
    (image: VariantImageDTO | null) => setVariantImageState({ slug, image }),
    [slug],
  );
  const productMedia = state.kind === "ready" ? state.data.media : EMPTY_MEDIA;
  const galleryMedia = useMemo(
    () => withVariantImage(productMedia, variantImage),
    [productMedia, variantImage],
  );

  if (state.kind === "loading") {
    return (
      <div className="container product-page product-showcase detail-skeleton" aria-busy="true">
        <LoadingState label="Cargando la ficha del producto" className="detail-skeleton-grid">
          <Skeleton className="skeleton-image" />
          <div className="detail-skeleton-copy">
            <Skeleton variant="line" className="skeleton-line short" />
            <Skeleton variant="line" className="skeleton-line" />
            <Skeleton variant="line" className="skeleton-line" />
            <Skeleton variant="line" className="skeleton-line short" />
          </div>
        </LoadingState>
      </div>
    );
  }

  if (state.kind === "not_available") {
    return (
      <div className="container product-page product-showcase">
        <div className="detail-message">
          <h1>Producto no disponible</h1>
          <p>Vuelve al catálogo para seguir explorando.</p>
          <Link className="button" href={backHref}>
            Volver al catálogo
          </Link>
        </div>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="container product-page product-showcase">
        <div className="detail-message" data-error-code={state.code}>
          <h1>No pudimos cargar este producto</h1>
          <p role="alert">
            Ocurrió un problema al consultar la ficha. Inténtalo nuevamente.
          </p>
          <div className="actions">
            <Button onClick={retry}>Reintentar</Button>
            <Link className="text-link" href={backHref}>
              Volver al catálogo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const product = state.data;
  // F-016 se habilita también con fuente REAL: el BFF ya sirve precio y
  // disponibilidad autoritativos de G6 (BE #438). El botón solo se activa con el
  // precio listo y el producto disponible (ver AddToCartAction); si el BFF no
  // devuelve precio (503) la compra permanece desactivada con su motivo.
  const canAddToCart = showCart;

  return (
    <div className="container product-page product-showcase">
      <nav aria-label="Migas de navegación" className="breadcrumbs">
        <Link href="/">Inicio</Link>
        <span aria-hidden="true">/</span>
        <Link href={catalogCrumbHref}>Catálogo</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{product.name}</span>
      </nav>

      {/* Aviso data-driven: el BFF declara meta.source (MOCK en H3, REAL
          post I-01); no depende de variables de entorno de build. */}
      {state.source === "MOCK" && (
        <p className="demo-notice" role="note">
          Ficha de demostración · Datos de prueba [MOCK]
        </p>
      )}

      <header className="detail-identity">
        <p className="detail-brand">Marca: {product.brand.name}</p>
        <h1>{product.name}</h1>
      </header>

      <div className="detail-layout">
        <ProductGallery
          media={galleryMedia}
          onOpenViewer={(index) => setViewerState({ slug, open: true, index })}
        />
        <div className="detail-summary">
          <ProductCommerce
            slug={slug}
            productId={product.productId}
            showCart={canAddToCart}
            showUnavailableCart={showCart && !canAddToCart}
            busy={isBusy}
            onAdd={(payload) => void addItem(payload, { name: product.name, imageUrl: galleryMedia[0]?.url })}
            onVariantImageChange={onVariantImageChange}
          />
        </div>
      </div>

      <TechnicalSpecifications
        specs={product.technicalSpecifications}
        description={product.description}
      />

      <RelatedProductsRegion slug={slug} />

      <GalleryViewer
        opened={viewer.open}
        media={galleryMedia}
        index={viewer.index}
        label={product.name}
        onClose={() => setViewerState({ slug, open: false, index: 0 })}
        onIndexChange={(index) => setViewerState({ slug, open: true, index })}
      />

      {canAddToCart && (
        <AddedToCartFeedback
          result={lastResult}
          opened={feedbackOpen}
          onViewCart={() => {
            if (typeof window !== "undefined") window.location.href = "/carrito";
          }}
          onContinue={closeFeedback}
          onClose={closeFeedback}
        />
      )}
    </div>
  );
}
