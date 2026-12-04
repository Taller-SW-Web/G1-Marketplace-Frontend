"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { isCatalogPage, isCatalogFilters, isHome } from "./api";
import { CatalogFilters, ActiveFilterChips } from "./CatalogFilters";
import { CatalogSortSelect } from "./CatalogSortSelect";
import { CategoryStrip } from "./CategoryStrip";
import { CatalogPagination } from "./CatalogPagination";
import { catalogHref, criteriaError, recoverCatalogHref } from "./criteria";
import { useCatalog } from "./useCatalog";
import { ProductCard } from "./ProductCard";
import { ErrorState, MockNotice, ProductSkeletons } from "@/shared/ui/Feedback";
import { Button } from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import "./catalog-listing.css";
import type { InitialCatalogData } from "@/shared/server/initial-catalog";
import type { CatalogFiltersDTO, CatalogPageDTO } from "./types";

export function Catalog({ initialProducts, initialFilters }: {
  initialProducts?: InitialCatalogData<CatalogPageDTO>;
  initialFilters?: InitialCatalogData<CatalogFiltersDTO>;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const query = params.toString();
  const q = (params.get("q") || "").trim().replace(/\s+/gu, " ");
  const invalidQuery = Boolean(
    q && (Array.from(q).length < 2 || Array.from(q).length > 120),
  );
  const invalidCriteria = criteriaError(query);
  // Invalid URL input never requests products.
  return invalidQuery || invalidCriteria ? (
    <div className="container catalog-page catalog-listing empty-state">
      <Link className="breadcrumb" href="/">
        Inicio /
      </Link>
      <h1>{invalidQuery ? "Revisa tu búsqueda" : "Revisa los criterios del catálogo"}</h1>
      <p role="alert">{invalidQuery ? "Escribe entre 2 y 120 caracteres para buscar." : invalidCriteria}</p>
      <Link className="button" href={recoverCatalogHref(query)}>
        {invalidQuery ? "Limpiar búsqueda" : "Volver al catálogo"}
      </Link>
    </div>
  ) : (
    <CatalogResults
      query={query}
      q={q}
      navigate={(path) => router.push(path, { scroll: false })}
      initialProducts={initialProducts}
      initialFilters={initialFilters}
    />
  );
}

function CatalogResults({
  query,
  q,
  navigate,
  initialProducts,
  initialFilters,
}: {
  query: string;
  q: string;
  navigate: (path: string) => void;
  initialProducts?: InitialCatalogData<CatalogPageDTO>;
  initialFilters?: InitialCatalogData<CatalogFiltersDTO>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const focusAfterPage = useRef(false);
  const { state, retry } = useCatalog(
    `products${query ? `?${query}` : ""}`,
    isCatalogPage,
    initialProducts,
  );
  const params = new URLSearchParams(query);
  const filters = useCatalog("filters", isCatalogFilters, initialFilters);
  const categories = useCatalog(filters.state.status === "error" ? "home" : null, isHome);
  const categoryLinks = filters.state.status === "ready" ? filters.state.data.categories :
    categories.state.status === "ready" ? categories.state.data.categories : [];
  const brands = filters.state.status === "ready" ? filters.state.data.brands : [];
  const returnPath = `/catalogo${query ? `?${query}` : ""}`;
  useEffect(() => {
    if(state.status !== "loading" && focusAfterPage.current) {
      heading.current?.focus();
      focusAfterPage.current = false;
    }
  }, [state, heading, focusAfterPage]);
  function changePage(page: number) {
    params.set("page", String(page));
    focusAfterPage.current = true;
    navigate(`/catalogo?${params}`);
  }
  function clearSearch() {
    applyCriteria(catalogHref(query, { q: undefined }));
  }
  function applyCriteria(url: string) {
    if (url === returnPath && state.status !== "loading") {
      focusAfterPage.current = false;
      heading.current?.focus();
      return;
    }
    focusAfterPage.current = true;
    navigate(url);
  }
  return (
    <div className="container catalog-page catalog-listing">
      {categoryLinks.length > 0 && (
        <div className="catalog-hero">
          <div className="catalog-hero-top">
            <h1 className="catalog-hero-title" ref={heading} tabIndex={-1}>Todo el catálogo</h1>
            {state.status === "ready" && (
              <p className="catalog-hero-count">
                <strong>{state.data.page.totalElements}</strong>
                {state.data.page.totalElements === 1 ? "producto" : "productos"}
              </p>
            )}
          </div>
          <CategoryStrip
            onSelect={applyCriteria}
            items={categoryLinks.map((category) => ({
              id: category.categoryId,
              name: category.name,
              href: catalogHref(query, { categoryIds: category.categoryId }),
              current: params.get("categoryIds") === category.categoryId,
            }))}
          />
        </div>
      )}
      <div className="catalog-body">
      <CatalogFilters variant="panel" query={query} options={filters.state} fallbackCategories={categories.state} retryCategories={categories.retry} retry={filters.retry} onApply={applyCriteria} />
      <section className="catalog-results" aria-label="Productos del catálogo">
        <div className="catalog-result-toolbar">
          {categoryLinks.length === 0 && <h1 className="sr-only" ref={heading} tabIndex={-1}>Catálogo</h1>}
          <p className="result-count" role="status" aria-live="polite">
            {q && <span className="catalog-search-summary">Mostrando resultados para “{q}”</span>}
            {state.status === "ready"
              ? `${state.data.page.totalElements} ${state.data.page.totalElements === 1 ? "producto" : "productos"}`
              : state.status === "loading" ? "Buscando productos…" : null}
          </p>
          <div className="catalog-toolbar-controls">
            <CatalogFilters variant="trigger" query={query} options={filters.state} fallbackCategories={categories.state} retryCategories={categories.retry} retry={filters.retry} onApply={applyCriteria} />
            <CatalogSortSelect value={params.get("sort") ?? ""} onChange={sort => applyCriteria(catalogHref(query, { sort }))} />
          </div>
        </div>
        {q && (
          <div className="active-criteria" aria-label="Criterios aplicados">
            <button onClick={clearSearch} aria-label={`Quitar búsqueda ${q}`}>
              Búsqueda: {q} <span aria-hidden="true">×</span>
            </button>
          </div>
        )}
        <ActiveFilterChips query={query} options={filters.state} fallbackCategories={categories.state} onChange={applyCriteria} />
        {state.status === "loading" && <ProductSkeletons />}
        {state.status === "error" && (
          <ErrorState message={state.message} onRetry={retry} />
        )}
        {state.status === "ready" && (
          <>
            {state.source === "MOCK" && <MockNotice />}
            {state.data.data.length ? (
              <div className="product-grid">
                {state.data.data.map((product, index) => (
                  <ProductCard
                    key={product.productId}
                    product={product}
                    returnPath={returnPath}
                    listing={{ brand: brands.find((brand) => brand.brandId === product.brandId)?.name, priority: index === 0 }}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<img src="/figma/search-32.svg" alt="" width="32" height="32" />}
                title={
                  state.data.page.number >= state.data.page.totalPages &&
                    state.data.page.number > 0
                    ? "Esta página ya no tiene productos"
                    : "No encontramos productos con estos criterios"
                }
                description={
                  q
                    ? "Prueba con otras palabras o elimina un criterio para seguir explorando."
                    : "Vuelve al catálogo para explorar otras opciones."
                }
                actions={
                  <>
                    {state.data.page.number > 0 && <Button onClick={() => changePage(0)}>Volver a la primera página</Button>}
                    {q && <Button onClick={clearSearch}>Limpiar búsqueda</Button>}
                    <Link className="text-link" href="/catalogo">
                      Ver catálogo completo
                    </Link>
                  </>
                }
              />
            )}
            {state.data.data.length > 0 && (
              <p className="result-range">
                Mostrando {state.data.page.number * state.data.page.size + 1}–{state.data.page.number * state.data.page.size + state.data.data.length} de {state.data.page.totalElements} productos
              </p>
            )}
            <CatalogPagination page={state.data.page} onChange={changePage} />
          </>
        )}
      </section>
      </div>
    </div>
  );
}
