import type { Metadata } from "next";
import { Suspense } from "react";
import { Catalog } from "@/features/catalog/Catalog";
import { ProductSkeletons } from "@/shared/ui/Feedback";
import { loadInitialCatalog } from "@/shared/server/initial-catalog";
import { isCatalogFilters, isCatalogPage } from "@/features/catalog/api";
import type { CatalogFiltersDTO, CatalogPageDTO } from "@/features/catalog/types";
export const metadata: Metadata = { title: "Catálogo" };
interface Props {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}
export default async function Page({ searchParams }: Props) {
  const params = await searchParams;
  const isDefaultCatalog = Object.keys(params).length === 0;
  const [initialProducts, initialFilters] = isDefaultCatalog
    ? await Promise.all([
        loadInitialCatalog<CatalogPageDTO>("products?page=0&pageSize=48", isCatalogPage),
        loadInitialCatalog<CatalogFiltersDTO>("filters", isCatalogFilters),
      ])
    : [undefined, undefined];
  return (
    <Suspense
      fallback={
        <div className="container catalog-page catalog-listing">
          <ProductSkeletons />
        </div>
      }
    >
      <Catalog initialProducts={initialProducts} initialFilters={initialFilters} />
    </Suspense>
  );
}
