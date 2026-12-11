import { NextRequest } from "next/server";
import { guardReturns, relayReturns, returnsError } from "../../../returns-proxy";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ orderId: string; returnId: string }> }) {
  const { orderId, returnId } = await context.params;
  const stop = guardReturns(request, orderId, false);
  if (stop) return stop;
  if (!/^DEV-\d{4}-\d{4,}$/.test(returnId)) return returnsError(400, "INVALID_RETURN_ID");
  return relayReturns(request, `/api/v1/orders/${encodeURIComponent(orderId)}/returns/${encodeURIComponent(returnId)}`, { method: "GET" });
}
