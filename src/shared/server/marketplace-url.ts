import "server-only";

// Server configuration only. Container hostnames are never supplied by a browser request.

/** Prefijo publicado por defecto del BFF de G1 (`/api/v1/catalog/...`). */
export const DEFAULT_MARKETPLACE_API_BASE_PATH = "/api/v1";
const APIM_MARKETPLACE_API_BASE_PATH = "/v1";
const INTERNAL_MARKETPLACE_API_BASE_PATH = "/api/v1";

/** Segmentos tolerados en el prefijo: sin `..`, sin barras duplicadas ni query. */
const BASE_PATH_PATTERN = /^(?:\/[A-Za-z0-9._~-]+)+$/u;

/**
 * Origen del BFF validado.
 *
 * Sólo se acepta un origen sin credenciales, query, hash ni ruta. El prefijo
 * publicado se configura aparte con `MARKETPLACE_API_BASE_PATH` para que APIM
 * pueda publicar `/v1` o `/api/v1` sin relajar esta comprobación.
 */
export function marketplaceApiUrl(): URL {
  const url = new URL(process.env.MARKETPLACE_API_URL || "http://127.0.0.1:10000");
  const internalHost = process.env.MARKETPLACE_INTERNAL_HTTP_HOST;
  const loopback = ["127.0.0.1", "localhost"].includes(url.hostname);
  const approvedInternal = Boolean(internalHost && url.hostname === internalHost);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && (loopback || approvedInternal)))) {
    throw new Error("Invalid Marketplace BFF origin");
  }
  return url;
}

/**
 * Prefijo publicado (`/api/v1` por defecto, `/v1` cuando APIM lo publique así).
 *
 * Se valida como ruta absoluta de segmentos seguros: sin `//`, sin `..`, sin
 * query ni fragmento y sin barra final. Un valor inválido no se corrige en
 * silencio: falla la petición y queda visible en el run de evidencia.
 */
export function marketplaceApiBasePath(): string {
  const configured = process.env.MARKETPLACE_API_BASE_PATH;
  const candidate = configured === undefined || configured.trim() === ""
    ? process.env.APIM_SUBSCRIPTION_KEY?.trim()
      ? APIM_MARKETPLACE_API_BASE_PATH
      : DEFAULT_MARKETPLACE_API_BASE_PATH
    : configured.trim();
  const segments = candidate.split("/");
  if (
    !BASE_PATH_PATTERN.test(candidate) ||
    segments.includes(".") ||
    segments.includes("..")
  ) {
    throw new Error("Invalid Marketplace API base path");
  }
  return candidate;
}

/** Construye una URL pública sustituyendo el prefijo interno `/api/v1` si existe. */
export function marketplaceApiEndpoint(path: string): URL {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const suffix = normalized === INTERNAL_MARKETPLACE_API_BASE_PATH
    ? ""
    : normalized.startsWith(`${INTERNAL_MARKETPLACE_API_BASE_PATH}/`)
      ? normalized.slice(INTERNAL_MARKETPLACE_API_BASE_PATH.length)
      : normalized;
  return new URL(`${marketplaceApiBasePath()}${suffix}`, marketplaceApiUrl());
}

type MarketplaceRequestInit = Omit<RequestInit, "headers"> & {
  headers?: Record<string, string> | Headers;
};

/** Envía la clave de suscripción únicamente desde el servidor al origen Marketplace configurado. */
export function marketplaceApiFetch(url: URL, init: MarketplaceRequestInit = {}): Promise<Response> {
  if (url.origin !== marketplaceApiUrl().origin) {
    throw new Error("Invalid Marketplace API destination");
  }

  const headers = init.headers instanceof Headers ? new Headers(init.headers) : { ...init.headers };
  if (headers instanceof Headers) headers.delete("api-key");
  else for (const name of Object.keys(headers)) if (name.toLowerCase() === "api-key") delete headers[name];
  const subscriptionKey = process.env.APIM_SUBSCRIPTION_KEY?.trim();
  if (subscriptionKey) {
    if (headers instanceof Headers) headers.set("api-key", subscriptionKey);
    else headers["api-key"] = subscriptionKey;
  }

  return fetch(url, { ...init, headers });
}
