import type { NextRequest } from "next/server";
import { proxyOrderCsatRequest } from "@/features/csat/server-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await context.params;
  return proxyOrderCsatRequest(request, orderId, "/shown", "POST");
}
