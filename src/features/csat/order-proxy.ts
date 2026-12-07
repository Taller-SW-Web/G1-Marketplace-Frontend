import type { NextRequest } from "next/server";
import { marketplaceApiEndpoint, marketplaceApiFetch } from "@/shared/server/marketplace-url";
import { deliveryReasons } from "./reasons";

type Operation = "eligibility" | "shown" | "submit";
const headers = { "Cache-Control": "private, no-store" };
const error = (code: string, status: number) => Response.json({ code }, { status, headers });
const knownErrors = new Map([
  [400, ["INVALID_REQUEST"]],
  [401, ["UNAUTHORIZED"]],
  [403, ["ORDER_FORBIDDEN", "FORBIDDEN"]],
  [404, ["ORDER_NOT_AVAILABLE"]],
  [409, ["CSAT_ALREADY_SUBMITTED", "PROMPT_NOT_ELIGIBLE"]],
  [422, ["ORDER_NOT_DELIVERED"]],
  [503, ["AUTH_UNAVAILABLE", "CSAT_UNAVAILABLE", "SALES_UNAVAILABLE"]],
]);

function validDraft(value: unknown) {
  if (!value || typeof value !== "object") return false;
  const { sentiment, reasons, comment } = value as Record<string, unknown>;
  if (sentiment !== "GOOD" && sentiment !== "REGULAR" && sentiment !== "BAD") return false;
  const allowed = deliveryReasons[sentiment];
  if (!Array.isArray(reasons) || new Set(reasons).size !== reasons.length || typeof comment !== "string") return false;
  if ((sentiment === "BAD" && reasons.length === 0) || reasons.some(code => !allowed.some(reason => reason.code === code))) {
    return false;
  }
  const prefix = reasons.length ? `Motivos: [${reasons.join(", ")}] - ` : "";
  return prefix.length + comment.length <= 1000;
}

export async function proxyOrderCsat(request: NextRequest, orderId: string, operation: Operation) {
  if (process.env.CSAT_UI_ENABLED !== "true") return error("CSAT_UNAVAILABLE", 503);
  if (!/^PED-[0-9]{4}-[0-9]{5,}$/.test(orderId) || orderId.length > 100 || request.nextUrl.search) {
    return error("INVALID_REQUEST", 400);
  }
  const mutation = operation !== "eligibility";
  if (request.headers.has("authorization") || (mutation && (
    request.headers.get("sec-fetch-site") === "cross-site" || request.headers.get("origin") !== request.nextUrl.origin
  ))) return error("FORBIDDEN", 403);

  const session = request.cookies.get("__Host-g1_session") ?? request.cookies.get("g1_session");
  if (!session || !/^[A-Za-z0-9_-]{43}$/.test(session.value)) return error("UNAUTHORIZED", 401);

  let body: string | undefined;
  if (mutation) {
    try {
      const text = await request.text();
      if (operation === "shown") {
        if (text.length !== 0) return error("INVALID_REQUEST", 400);
      } else {
        if (text.length > 8000) return error("INVALID_REQUEST", 400);
        const draft = JSON.parse(text);
        if (!validDraft(draft)) return error("INVALID_REQUEST", 400);
        body = JSON.stringify({ sentiment: draft.sentiment, reasons: draft.reasons, comment: draft.comment });
      }
    } catch {
      return error("INVALID_REQUEST", 400);
    }
  }

  try {
    const suffix = operation === "shown" ? "/shown" : "";
    const url = marketplaceApiEndpoint(`/api/v1/orders/${orderId}/csat${suffix}`);
    const upstream = await marketplaceApiFetch(url, {
      method: mutation ? "POST" : "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Cookie: `${session.name}=${session.value}`,
        ...(mutation ? { Origin: request.nextUrl.origin } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(25000)]),
    });
    if (operation === "shown" && upstream.status === 204) return new Response(null, { status: 204, headers });
    if (operation === "submit" && upstream.status === 201) return new Response(null, { status: 201, headers });
    if (operation === "submit" && upstream.status === 502) return error("RESULT_UNCERTAIN", 502);

    const payload = await upstream.json();
    if (operation === "eligibility" && upstream.ok && typeof payload?.eligible === "boolean") {
      return Response.json({ eligible: payload.eligible }, { headers });
    }
    const code = payload?.code ?? payload?.error?.code;
    if (knownErrors.get(upstream.status)?.includes(code)) return error(code, upstream.status);
    if (upstream.status === 401) return error("UNAUTHORIZED", 401);
    if (upstream.status === 403) return error("FORBIDDEN", 403);
  } catch {
    // The caller can retry eligibility or shown. An interrupted submission may have been stored by G5.
  }
  return operation === "submit" ? error("RESULT_UNCERTAIN", 502) : error("CSAT_UNAVAILABLE", 503);
}
