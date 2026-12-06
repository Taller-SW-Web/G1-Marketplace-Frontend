import { marketplaceApiEndpoint, marketplaceApiFetch } from "./marketplace-url";
import type { CatalogSource } from "@/features/catalog/types";

export interface InitialCatalogData<T> {
  path: string;
  data: T;
  source: CatalogSource;
}

/** Load the public first-page payload on the server so content is in the first HTML. */
export async function loadInitialCatalog<T>(
  path: string,
  validate: (value: unknown) => value is T,
): Promise<InitialCatalogData<T> | undefined> {
  try {
    const response = await marketplaceApiFetch(marketplaceApiEndpoint(`/catalog/${path}`), {
      cache: "no-store",
      redirect: "error",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) return undefined;

    const payload: unknown = await response.json();
    if (!validate(payload)) return undefined;

    const source = response.headers.get("x-catalog-source");
    return {
      path,
      data: payload,
      source: source === "MOCK" || source === "REAL" ? source : "UNCONFIGURED",
    };
  } catch {
    // The client hook remains the fallback when the server cannot reach the BFF.
    return undefined;
  }
}
