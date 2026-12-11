import type { NextRequest } from "next/server";
import { marketplaceApiEndpoint, marketplaceApiFetch } from "@/shared/server/marketplace-url";

const noStore = { "Cache-Control": "no-store" };
const ORDER_ID = /^PED-\d{4}-\d{5,}$/;
/** Vercel limits a function request body to ~4.5 MB, so the proxy stops a little earlier than the BFF (5 MB). */
export const MAX_PROXY_EVIDENCE_BYTES = 4 * 1024 * 1024;

export function returnsError(status: number, code: string): Response {
  return Response.json({ error: { code } }, { status, headers: noStore });
}

/** Common checks. Returns a response when the request must stop, or the validated order id. */
export function guardReturns(request: NextRequest, orderId: string, mutation: boolean): Response | null {
  if (process.env.RETURNS_UI_ENABLED !== "true") return returnsError(503, "RETURNS_UNAVAILABLE");
  if (!ORDER_ID.test(orderId)) return returnsError(400, "INVALID_ORDER_ID");
  if (request.headers.get("authorization") || request.nextUrl.search) return returnsError(403, "FORBIDDEN");
  if (mutation && (request.headers.get("sec-fetch-site") === "cross-site" || request.headers.get("origin") !== request.nextUrl.origin)) {
    return returnsError(403, "FORBIDDEN");
  }
  return null;
}

/** Forwards only the buyer session cookie; the browser never holds or sends the access token. */
export function sessionCookieHeader(request: NextRequest): Record<string, string> {
  const secure = request.cookies.get("__Host-g1_session")?.value;
  const plain = request.cookies.get("g1_session")?.value;
  const value = secure ?? plain;
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return {};
  return { Cookie: `${secure ? "__Host-" : ""}g1_session=${value}` };
}

/** Relays a BFF response as JSON. Anything unreadable becomes a safe 503 so details never reach the browser. */
export async function relayReturns(request: NextRequest, path: string, init: { method: "GET" | "POST"; body?: BodyInit; headers?: Record<string, string>; origin?: string },
  timeoutMs = 25_000): Promise<Response> {
  try {
    const response = await marketplaceApiFetch(marketplaceApiEndpoint(path), {
      method: init.method, cache: "no-store", redirect: "error",
      ...(init.body ? { body: init.body } : {}),
      headers: { Accept: "application/json", ...(init.origin ? { Origin: init.origin } : {}), ...sessionCookieHeader(request), ...init.headers },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]),
    });
    const text = await response.text();
    JSON.parse(text);
    return new Response(text, { status: response.status,
      headers: { "Content-Type": response.ok ? "application/json" : "application/problem+json", ...noStore } });
  } catch {
    return returnsError(503, "RETURNS_UNAVAILABLE");
  }
}
