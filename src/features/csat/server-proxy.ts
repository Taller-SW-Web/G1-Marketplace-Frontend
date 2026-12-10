import "server-only";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { authRequestGuard, authWebEnabled, bffFetch } from "@/features/auth/server";
import { errorResponse, privateHeaders } from "@/features/wishlist/server";

const ORDER_ID_PATTERN = /^[A-Za-z0-9-]{1,100}$/;
// Backend CsatService.submit chains assertDelivered (HTTP_TIMEOUT_MS <= 5s) + Postventa submit (CSAT_SUBMIT_TIMEOUT_MS, 15s default <= 30s).
// Keep FE POST /csat >= HTTP_TIMEOUT_MS + CSAT_SUBMIT_TIMEOUT_MS + 5s network/persistence margin; override via CSAT_PROXY_TIMEOUT_MS if Backend changes.
const DEFAULT_CSAT_SUBMIT_PROXY_TIMEOUT_MS = 25000;

function resolveCsatSubmitTimeoutMs(): number {
  const raw = Number(process.env.CSAT_PROXY_TIMEOUT_MS);
  return Number.isInteger(raw) && raw >= 1000 && raw <= 60000 ? raw : DEFAULT_CSAT_SUBMIT_PROXY_TIMEOUT_MS;
}

const ALLOWED_UPSTREAM_CODES: Record<number, readonly string[]> = {
  400: ["INVALID_REQUEST"],
  401: ["UNAUTHORIZED"],
  403: ["ORDER_FORBIDDEN"],
  404: ["ORDER_NOT_AVAILABLE"],
  409: ["CSAT_ALREADY_SUBMITTED", "PROMPT_NOT_ELIGIBLE"],
  422: ["ORDER_NOT_DELIVERED"],
  503: ["CSAT_UNAVAILABLE", "SALES_UNAVAILABLE", "AUTH_UNAVAILABLE"],
};

function readCode(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null) return undefined;
  const record = payload as Record<string, unknown>;
  if (typeof record.code === "string") return record.code;
  if (typeof record.error === "object" && record.error !== null) {
    const nested = (record.error as Record<string, unknown>).code;
    if (typeof nested === "string") return nested;
  }
  return undefined;
}

export async function proxyOrderCsatRequest(
  request: NextRequest,
  orderId: string,
  subPath: "" | "/shown",
  method: "GET" | "POST",
  body?: unknown,
): Promise<Response> {
  if (!ORDER_ID_PATTERN.test(orderId)) return errorResponse("INVALID_REQUEST", 400);
  const isMutation = method === "POST";
  if (authWebEnabled()) {
    const rejected = authRequestGuard(request, isMutation);
    if (rejected) return rejected;
  } else if (
    isMutation &&
    (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("origin") !== request.nextUrl.origin ||
      request.nextUrl.search)
  ) {
    return errorResponse("FORBIDDEN", 403);
  }

  try {
    const upstream = await bffFetch(
      request,
      `/api/v1/orders/${encodeURIComponent(orderId)}/csat${subPath}`,
      method,
      body,
      { timeoutMs: method === "POST" && subPath === "" ? resolveCsatSubmitTimeoutMs() : 8000 },
    );

    if (method === "GET" && upstream.status === 200) {
      const payload: unknown = await upstream.json();
      const eligible = typeof payload === "object" && payload !== null && (payload as Record<string, unknown>).eligible === true;
      return NextResponse.json({ eligible }, { status: 200, headers: privateHeaders });
    }
    if (method === "POST" && (upstream.status === 200 || upstream.status === 201 || upstream.status === 204)) {
      return new NextResponse(null, { status: upstream.status, headers: privateHeaders });
    }

    const payload: unknown = await upstream.json().catch(() => null);
    const code = readCode(payload);
    if (code && ALLOWED_UPSTREAM_CODES[upstream.status]?.includes(code)) {
      return errorResponse(code, upstream.status);
    }
  } catch {
    /* An uncertain result must not become UI confirmation. */
  }
  return errorResponse("RESULT_UNCERTAIN", 502);
}
