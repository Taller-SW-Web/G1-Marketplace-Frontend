"use client";

export type ClientErrorSource =
  | "error-boundary"
  | "global-error"
  | "window-error"
  | "unhandled-rejection";

const DEDUP_WINDOW_MS = 5000;
const recentFingerprints = new Map<string, number>();

export function reportClientError(
  error: unknown,
  source: ClientErrorSource,
  extra?: { digest?: string },
): void {
  if (typeof window === "undefined") return;
  const isError = error instanceof Error;
  const name = (isError && error.name ? error.name : "Error").slice(0, 80);
  const message = (
    isError
      ? error.message || name
      : typeof error === "string"
        ? error
        : "Unexpected client error"
  ).slice(0, 500);
  const stack = isError && typeof error.stack === "string" ? error.stack.slice(0, 4000) : undefined;
  const pathname = window.location.pathname.slice(0, 200);

  const fingerprint = `${source}:${name}:${message}:${pathname}`;
  const now = Date.now();
  const lastSeen = recentFingerprints.get(fingerprint);
  if (lastSeen !== undefined && now - lastSeen < DEDUP_WINDOW_MS) return;
  recentFingerprints.set(fingerprint, now);

  try {
    void fetch("/api/observability/client-errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        message,
        ...(stack ? { stack } : {}),
        pathname,
        source,
        ...(extra?.digest ? { digest: extra.digest.slice(0, 80) } : {}),
      }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Nunca interrumpir la recuperación de UI por un fallo de telemetría.
  }
}
