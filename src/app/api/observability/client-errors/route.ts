import { NextRequest } from "next/server";
import { captureFrontendErrorToSentry } from "@/shared/observability/sentry-server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, private" };
const MAX_BODY_BYTES = 4096;
const ALLOWED_SOURCES = new Set([
  "error-boundary",
  "global-error",
  "window-error",
  "unhandled-rejection",
]);

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_EVENTS = 30;
let windowStart = 0;
let windowCount = 0;

function withinRateLimit(now = Date.now()): boolean {
  if (now - windowStart >= RATE_WINDOW_MS) {
    windowStart = now;
    windowCount = 0;
  }
  if (windowCount >= RATE_MAX_EVENTS) return false;
  windowCount += 1;
  return true;
}

function allowedOrigin(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }
  if (parsedOrigin.origin === new URL(request.url).origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (host && parsedOrigin.host === host) return true;
  const configured = process.env.G1_WEB_ORIGIN?.trim();
  return Boolean(configured && parsedOrigin.origin === configured);
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request)) {
    return Response.json({ error: { code: "FORBIDDEN" } }, { status: 403, headers: NO_STORE });
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return Response.json({ error: { code: "UNSUPPORTED_CONTENT_TYPE" } }, { status: 415, headers: NO_STORE });
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_BODY_BYTES) {
      return Response.json({ error: { code: "PAYLOAD_TOO_LARGE" } }, { status: 413, headers: NO_STORE });
    }
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return Response.json({ error: { code: "INVALID_REQUEST" } }, { status: 400, headers: NO_STORE });
  }
  const bodyBytes = Buffer.byteLength(raw, "utf8");
  if (bodyBytes === 0 || bodyBytes > MAX_BODY_BYTES) {
    return Response.json(
      { error: { code: bodyBytes > MAX_BODY_BYTES ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST" } },
      { status: bodyBytes > MAX_BODY_BYTES ? 413 : 400, headers: NO_STORE },
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return Response.json({ error: { code: "INVALID_REQUEST" } }, { status: 400, headers: NO_STORE });
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return Response.json({ error: { code: "INVALID_REQUEST" } }, { status: 400, headers: NO_STORE });
  }
  const payload = parsed as Record<string, unknown>;
  const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 80) : "Error";
  const message = typeof payload.message === "string" ? payload.message.trim().slice(0, 500) : "";
  const source = typeof payload.source === "string" ? payload.source.trim() : "";
  const stack = typeof payload.stack === "string" ? payload.stack.slice(0, 4000) : undefined;
  const pathname = typeof payload.pathname === "string" ? payload.pathname.slice(0, 200) : undefined;
  const digest = typeof payload.digest === "string" ? payload.digest.slice(0, 80) : undefined;

  if (!message || !ALLOWED_SOURCES.has(source)) {
    return Response.json({ error: { code: "INVALID_REQUEST" } }, { status: 400, headers: NO_STORE });
  }

  if (!withinRateLimit()) {
    return Response.json({ accepted: false, throttled: true }, { status: 202, headers: NO_STORE });
  }

  await captureFrontendErrorToSentry(
    { name, message, stack },
    { surface: "browser", source, pathname, digest },
  );

  return Response.json({ accepted: true }, { status: 202, headers: NO_STORE });
}
