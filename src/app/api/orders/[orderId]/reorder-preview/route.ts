import { NextRequest } from "next/server";
import { ordersBackendTimeout } from "../../request-timeout";
import { marketplaceApiEndpoint, marketplaceApiFetch } from "@/shared/server/marketplace-url";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  if (process.env.REORDER_UI_ENABLED !== "true" || process.env.REORDER_SELECTION_UI_ENABLED !== "true") {
    return Response.json({ error: { code: "REORDER_UNAVAILABLE" } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const { orderId } = await context.params;
  if (!/^[A-Za-z0-9-]{1,100}$/.test(orderId)) {
    return Response.json({ error: { code: "INVALID_ORDER_ID" } }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const url = marketplaceApiEndpoint(`/api/v1/orders/${encodeURIComponent(orderId)}/reorder-preview`);
    const sessionCookie = request.cookies.get("__Host-g1_session")?.value ?? request.cookies.get("g1_session")?.value;
    const response = await marketplaceApiFetch(url, {
      cache: "no-store", redirect: "error", headers: {
        Accept: "application/json",
        ...(sessionCookie && /^[A-Za-z0-9_-]{43}$/.test(sessionCookie)
          ? { Cookie: `${request.cookies.has("__Host-g1_session") ? "__Host-" : ""}g1_session=${sessionCookie}` }
          : {}),
      },
      signal: AbortSignal.any([request.signal, ordersBackendTimeout()]),
    });
    const body = await response.text();
    JSON.parse(body);
    return new Response(body, { status: response.status,
      headers: { "Content-Type": response.ok ? "application/json" : "application/problem+json", "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: { code: "REORDER_UNAVAILABLE" } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
