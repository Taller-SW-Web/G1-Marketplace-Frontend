import type { NextRequest } from "next/server";
import { proxyOrderCsat } from "@/features/csat/order-proxy";

export async function POST(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  return proxyOrderCsat(request, (await params).orderId, "shown");
}
