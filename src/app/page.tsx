import { isCatalogPage, isHome } from "@/features/catalog/api";
import type { CatalogPageDTO, HomeDTO } from "@/features/catalog/types";
import { HomeLanding } from "@/features/home/HomeLanding";
import { loadInitialCatalog } from "@/shared/server/initial-catalog";

export default async function Page() {
  const [initialHome, initialProducts] = await Promise.all([
    loadInitialCatalog<HomeDTO>("home", isHome),
    loadInitialCatalog<CatalogPageDTO>("products?page=0&pageSize=48", isCatalogPage),
  ]);
  return <HomeLanding initialHome={initialHome} initialProducts={initialProducts} />;
}
