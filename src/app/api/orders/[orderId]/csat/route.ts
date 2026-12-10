import type { NextRequest } from "next/server";
import { proxyOrderCsatRequest } from "@/features/csat/server-proxy";
import { errorResponse } from "@/features/wishlist/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  return proxyOrderCsatRequest(request, orderId, "", "GET");
}

export async function POST(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_REQUEST", 400);
  }
  return proxyOrderCsatRequest(request, orderId, "", "POST", body);
}
