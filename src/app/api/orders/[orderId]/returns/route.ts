import { NextRequest } from "next/server";
import { guardReturns, relayReturns, returnsError } from "../../returns-proxy";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ orderId: string }> };

export async function GET(request: NextRequest, context: Context) {
  const { orderId } = await context.params;
  const stop = guardReturns(request, orderId, false);
  if (stop) return stop;
  return relayReturns(request, `/api/v1/orders/${encodeURIComponent(orderId)}/returns`, { method: "GET" });
}

export async function POST(request: NextRequest, context: Context) {
  const { orderId } = await context.params;
  const stop = guardReturns(request, orderId, true);
  if (stop) return stop;
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return returnsError(400, "INVALID_RETURN_REQUEST");
  const input = await request.text();
  if (!input || input.length > 16_384) return returnsError(400, "INVALID_RETURN_REQUEST");
  return relayReturns(request, `/api/v1/orders/${encodeURIComponent(orderId)}/returns`, {
    method: "POST", body: input, headers: { "Content-Type": "application/json" }, origin: request.nextUrl.origin,
  });
}
