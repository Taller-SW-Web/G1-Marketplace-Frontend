import type { NextRequest } from "next/server";
import { proxyOrderCsat } from "@/features/csat/order-proxy";

type Context = { params: Promise<{ orderId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  return proxyOrderCsat(request, (await params).orderId, "eligibility");
}

export async function POST(request: NextRequest, { params }: Context) {
  return proxyOrderCsat(request, (await params).orderId, "submit");
}
