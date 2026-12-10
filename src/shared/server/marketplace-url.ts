import "server-only";

// Server configuration only. Container hostnames are never supplied by a browser request.

/** Prefijo publicado por defecto del BFF de G1 (`/api/v1/catalog/...`). */
export const DEFAULT_MARKETPLACE_API_BASE_PATH = "/api/v1";
const APIM_MARKETPLACE_API_BASE_PATH = "/v1";
const MARKETPLACE_APIM_ORIGIN = "https://apim-g1-marketplace-20.azure-api.net";

/** Segmentos tolerados en el prefijo: sin `..`, sin barras duplicadas ni query. */
const BASE_PATH_PATTERN = /^(?:\/[A-Za-z0-9._~-]+)+$/u;

function marketplaceConfigError(
  variable: "MARKETPLACE_API_URL" | "MARKETPLACE_API_BASE_PATH" | "APIM_SUBSCRIPTION_KEY",
  message: string,
): Error {
  console.error(`[marketplace-config] Missing or invalid ${variable}`);
  return new Error(message);
}

/**
 * Origen del BFF validado.
 *
 * Sólo se acepta un origen sin credenciales, query, hash ni ruta. El prefijo
 * publicado se configura aparte con `MARKETPLACE_API_BASE_PATH` para que APIM
 * pueda publicar `/v1` o `/api/v1` sin relajar esta comprobación.
 */
export function marketplaceApiUrl(): URL {
  const url = URL.parse(process.env.MARKETPLACE_API_URL || "http://127.0.0.1:10000");
  const internalHost = process.env.MARKETPLACE_INTERNAL_HTTP_HOST;
  const loopback = url && ["127.0.0.1", "localhost"].includes(url.hostname);
  const approvedInternal = Boolean(internalHost && url?.hostname === internalHost);
  if (!url || url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && (loopback || approvedInternal)))) {
    throw marketplaceConfigError("MARKETPLACE_API_URL", "Invalid Marketplace BFF origin");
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
  const candidate = configured?.trim() || (marketplaceApiUrl().origin === MARKETPLACE_APIM_ORIGIN
    ? APIM_MARKETPLACE_API_BASE_PATH
    : DEFAULT_MARKETPLACE_API_BASE_PATH);
  const segments = candidate.split("/");
  if (
    !BASE_PATH_PATTERN.test(candidate) ||
    segments.includes(".") ||
    segments.includes("..")
  ) {
    throw marketplaceConfigError("MARKETPLACE_API_BASE_PATH", "Invalid Marketplace API base path");
  }
  return candidate;
}

/** Construye una URL pública sustituyendo el prefijo interno `/api/v1` si existe. */
export function marketplaceApiEndpoint(path: string): URL {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const suffix = normalized === DEFAULT_MARKETPLACE_API_BASE_PATH
    ? ""
    : normalized.startsWith(`${DEFAULT_MARKETPLACE_API_BASE_PATH}/`)
      ? normalized.slice(DEFAULT_MARKETPLACE_API_BASE_PATH.length)
      : normalized;
  return new URL(`${marketplaceApiBasePath()}${suffix}`, marketplaceApiUrl());
}

type MarketplaceRequestInit = Omit<RequestInit, "headers"> & {
  headers?: Record<string, string> | Headers;
};

/** Envía la clave de suscripción únicamente desde el servidor al origen Marketplace configurado. */
export function marketplaceApiFetch(url: URL, init: MarketplaceRequestInit = {}): Promise<Response> {
  if (url.origin !== marketplaceApiUrl().origin || url.username || url.password) {
    throw new Error("Invalid Marketplace API destination");
  }

  const headers = init.headers instanceof Headers ? new Headers(init.headers) : { ...init.headers };
  if (headers instanceof Headers) headers.delete("api-key");
  else for (const name of Object.keys(headers)) if (name.toLowerCase() === "api-key") delete headers[name];
  if (url.origin === MARKETPLACE_APIM_ORIGIN) {
    const subscriptionKey = process.env.APIM_SUBSCRIPTION_KEY?.trim();
    if (!subscriptionKey || !/^[\x21-\x7E]+$/u.test(subscriptionKey)) {
      throw marketplaceConfigError("APIM_SUBSCRIPTION_KEY", "Missing or invalid Marketplace APIM subscription key");
    }
    if (headers instanceof Headers) headers.set("api-key", subscriptionKey);
    else headers["api-key"] = subscriptionKey;
  }

  return fetch(url, { ...init, headers, redirect: "error" });
}
