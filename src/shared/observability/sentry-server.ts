import "server-only";
import { randomUUID } from "node:crypto";

export interface ParsedSentryDsn {
  dsn: string;
  endpoint: string;
  publicKey: string;
  projectId: string;
}

export interface FrontendSentryContext {
  surface: "browser" | "server";
  source: string;
  pathname?: string;
  method?: string;
  digest?: string;
  routeType?: string;
}

export interface SentryCaptureResult {
  sent: boolean;
  eventId?: string;
  httpStatus?: number;
}

interface SentryStackFrame {
  filename: string;
  function: string;
  lineno?: number;
  colno?: number;
  in_app: boolean;
}

const PUBLIC_KEY_PATTERN = /^[A-Za-z0-9]{8,64}$/u;
const PROJECT_ID_PATTERN = /^\d{1,20}$/u;
const MAX_TEXT_LENGTH = 512;
const SENTRY_TIMEOUT_MS = 3000;
const SENTRY_CLIENT = "g1-marketplace-frontend/1.0";

export function parseSentryDsn(rawDsn?: string): ParsedSentryDsn | null {
  const trimmed = rawDsn?.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !PUBLIC_KEY_PATTERN.test(parsed.username)
  ) {
    return null;
  }
  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;
  const projectId = segments[segments.length - 1];
  if (!PROJECT_ID_PATTERN.test(projectId)) return null;
  const prefix = segments.length > 1 ? `/${segments.slice(0, -1).join("/")}` : "";
  return {
    dsn: trimmed,
    endpoint: `${parsed.origin}${prefix}/api/${projectId}/envelope/`,
    publicKey: parsed.username,
    projectId,
  };
}

export function scrubSensitiveText(input: string): string {
  const redacted = input
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/giu, "Bearer [REDACTED]")
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/gu, "[REDACTED_JWT]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu, "[REDACTED_EMAIL]")
    .replace(
      /\b(password|passwd|contrasena|secret|token|authorization|cookie|api[_-]?key)\s*[:=]\s*[^\s,;&"']+/giu,
      "$1=[REDACTED]",
    )
    .trim();
  return redacted.length > MAX_TEXT_LENGTH ? `${redacted.slice(0, MAX_TEXT_LENGTH - 1)}…` : redacted;
}

function sanitizePathname(raw?: string): string | undefined {
  if (!raw) return undefined;
  const pathOnly = raw.split("?")[0].split("#")[0].trim();
  if (!pathOnly.startsWith("/")) return undefined;
  return scrubSensitiveText(pathOnly).slice(0, 160);
}

function normalizeFramePath(rawPath: string): string {
  const cleaned = rawPath.replace(/\\/gu, "/").split("?")[0];
  const srcIdx = cleaned.lastIndexOf("/src/");
  if (srcIdx >= 0) return cleaned.slice(srcIdx + 1);
  const nextIdx = cleaned.lastIndexOf("/_next/");
  if (nextIdx >= 0) return cleaned.slice(nextIdx + 1);
  return cleaned.split("/").slice(-3).join("/");
}

function parseFrameLocation(raw: string): { file: string; lineno: number; colno: number } | null {
  const lastColon = raw.lastIndexOf(":");
  if (lastColon <= 0) return null;
  const secondLastColon = raw.lastIndexOf(":", lastColon - 1);
  if (secondLastColon <= 0) return null;
  const lineno = Number(raw.slice(secondLastColon + 1, lastColon));
  const colno = Number(raw.slice(lastColon + 1));
  if (!Number.isInteger(lineno) || !Number.isInteger(colno) || lineno < 0 || colno < 0) return null;
  return { file: raw.slice(0, secondLastColon), lineno, colno };
}

function parseStackFrames(stack?: string): SentryStackFrame[] {
  if (!stack) return [];
  const frames: SentryStackFrame[] = [];
  for (const line of stack.split("\n").slice(0, 25)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("at ")) continue;
    const body = trimmed.slice(3).trim();
    let fnName = "<anonymous>";
    let rawLoc = body;
    const openParen = body.lastIndexOf(" (");
    if (openParen > 0 && body.endsWith(")")) {
      fnName = body.slice(0, openParen).trim().slice(0, 120) || "<anonymous>";
      rawLoc = body.slice(openParen + 2, -1);
    }
    const loc = parseFrameLocation(rawLoc);
    if (!loc) continue;
    const filename = normalizeFramePath(loc.file);
    frames.push({
      function: fnName,
      filename,
      lineno: loc.lineno,
      colno: loc.colno,
      in_app: !filename.includes("node_modules/"),
    });
  }
  return frames.reverse();
}

export function buildFrontendSentryEnvelope(
  error: { name: string; message: string; stack?: string },
  context: FrontendSentryContext,
  parsedDsn: ParsedSentryDsn,
  env: NodeJS.ProcessEnv = process.env,
): { eventId: string; body: string } {
  const eventId = randomUUID().replace(/-/gu, "");
  const sentAt = new Date().toISOString();
  const type = scrubSensitiveText(error.name || "Error").slice(0, 80) || "Error";
  const value = scrubSensitiveText(error.message || type) || "Unhandled frontend error";
  const frames = parseStackFrames(error.stack);
  const pathname = sanitizePathname(context.pathname);

  const tags: Record<string, string> = {
    service: "g1-marketplace-frontend",
    surface: context.surface,
    source: context.source.slice(0, 48),
  };
  if (pathname) tags.pathname = pathname;
  if (context.method) tags.method = context.method.toUpperCase().slice(0, 16);
  if (context.digest) tags.next_digest = scrubSensitiveText(context.digest).slice(0, 64);
  if (context.routeType) tags.route_type = context.routeType.slice(0, 32);

  const environment =
    env.SENTRY_ENVIRONMENT?.trim() ||
    env.VERCEL_ENV?.trim() ||
    env.NODE_ENV?.trim() ||
    "production";
  const release =
    env.SENTRY_RELEASE?.trim() ||
    env.VERCEL_GIT_COMMIT_SHA?.trim()?.slice(0, 12) ||
    env.GITHUB_SHA?.trim()?.slice(0, 12);

  const envelopeHeader = {
    event_id: eventId,
    sent_at: sentAt,
    dsn: parsedDsn.dsn,
    sdk: { name: "g1.marketplace.frontend", version: "1.0.0" },
  };
  const itemHeader = { type: "event", content_type: "application/json" };
  const payload = {
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    level: "error",
    platform: context.surface === "server" ? "node" : "javascript",
    environment,
    ...(release ? { release } : {}),
    server_name: "g1-marketplace-frontend",
    tags,
    exception: {
      values: [
        {
          type,
          value,
          ...(frames.length > 0 ? { stacktrace: { frames } } : {}),
        },
      ],
    },
  };

  return {
    eventId,
    body: `${JSON.stringify(envelopeHeader)}\n${JSON.stringify(itemHeader)}\n${JSON.stringify(payload)}\n`,
  };
}

export async function captureFrontendErrorToSentry(
  error: { name: string; message: string; stack?: string },
  context: FrontendSentryContext,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<SentryCaptureResult> {
  if (env.SENTRY_ENABLED === "false") return { sent: false };
  if (env.NODE_ENV === "test" && env.SENTRY_ENABLED !== "true") return { sent: false };

  const parsedDsn = parseSentryDsn(env.SENTRY_DSN);
  if (!parsedDsn) return { sent: false };

  const { eventId, body } = buildFrontendSentryEnvelope(error, context, parsedDsn, env);
  try {
    const response = await fetchImpl(parsedDsn.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsedDsn.publicKey}, sentry_client=${SENTRY_CLIENT}`,
      },
      body,
      signal: AbortSignal.timeout(SENTRY_TIMEOUT_MS),
    });
    return { sent: response.ok, eventId, httpStatus: response.status };
  } catch {
    return { sent: false, eventId };
  }
}
