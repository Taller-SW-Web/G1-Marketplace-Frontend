"use client";
import Link from "next/link";
import { isHome } from "./api";
import { useCatalog } from "./useCatalog";
import { ProductCard } from "./ProductCard";
import { CategoryArtwork } from "./CategoryArtwork";
import { ErrorState, MockNotice, ProductSkeletons } from "@/shared/ui/Feedback";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingState, Skeleton } from "@/shared/ui/Skeleton";

function HomeIntro() {
  return (
    <section className="home-intro" aria-labelledby="inicio-title">
      <div className="intro-copy">
        <p className="eyebrow">ENCUENTRA TU PRÓXIMA META</p>
        <h1 id="inicio-title">EL MOVIMIENTO<br />EMPIEZA CONTIGO.</h1>
        <p className="intro-description">Ropa, calzado y accesorios para acompañarte en cada entrenamiento.</p>
        <Link className="button" href="/catalogo">Explorar catálogo</Link>
      </div>
      <div className="intro-art">
        <img
          src="/figma/hero-shoe-1160.webp"
          srcSet="/figma/hero-shoe-768.webp 768w, /figma/hero-shoe-1160.webp 1160w"
          sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1200px) 45vw, 580px"
          alt="Zapatilla deportiva negra y blanca"
          width="580"
          height="387"
          fetchPriority="high"
        />
      </div>
    </section>
  );
}

export function Home() {
  const { state, retry } = useCatalog("home", isHome);
  const loading = state.status === "loading";
  const empty = state.status === "ready" &&
    state.data.categories.length === 0 && state.data.featuredProducts.length === 0;
  const showIntro = loading || (state.status === "ready" && !empty);
  const failed = state.status === "error";
  return (
    <div className={`container home-content${loading || empty ? " home-state" : ""}${failed ? " home-error" : ""}`}>
      {empty ? (
        <>
          <h1 className="sr-only">Inicio</h1>
          <EmptyState className="home-empty" title="Encuentra tu próximo favorito"
            description="Por ahora no hay categorías ni productos destacados para mostrar. Puedes seguir explorando el catálogo."
            actions={<Link className="button" href="/catalogo">Explorar catálogo</Link>} />
        </>
      ) : showIntro ? <HomeIntro /> : <h1 className="sr-only">Inicio</h1>}
      {loading && (
        <>
          <h2>Preparando tu inicio</h2>
          <p>Estamos cargando categorías y productos. Puedes seguir usando la búsqueda.</p>
          <LoadingState label="Cargando categorías" className="category-grid">
            {[0, 1, 2, 3].map((i) => <Skeleton className="category-skeleton" key={i} />)}
          </LoadingState>
          <ProductSkeletons />
        </>
      )}
      {state.status === "error" && <ErrorState message={state.message} onRetry={retry} home />}
      {state.status === "ready" && state.data.categories.length > 0 && (
        <section className="categories-section" aria-labelledby="categorias-title">
          <h2 id="categorias-title">Encuentra lo tuyo</h2>
          <div className="category-grid">
            {state.data.categories.map((category) => (
              <Link className="category-card" key={category.categoryId}
                href={`/catalogo?categoryIds=${encodeURIComponent(category.categoryId)}`}>
                <CategoryArtwork category={category} />
                <h3>{category.name}</h3>
              </Link>
            ))}
          </div>
        </section>
      )}
      {state.status === "ready" && state.data.featuredProducts.length > 0 && (
        <section className="featured-section" aria-labelledby="destacados-title">
          <div className="section-heading">
            <h2 id="destacados-title">Destacados para ti</h2>
            <Link className="text-link" href="/catalogo">Ver todo el catálogo</Link>
          </div>
          <div className="product-grid">
            {state.data.featuredProducts.map((product) => (
              <ProductCard key={product.productId} product={product} returnPath="/" />
            ))}
          </div>
        </section>
      )}
      {state.status === "ready" && state.source === "MOCK" && <MockNotice />}
    </div>
  );
}
