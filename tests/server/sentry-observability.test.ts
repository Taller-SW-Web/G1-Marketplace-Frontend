import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  buildFrontendSentryEnvelope,
  captureFrontendErrorToSentry,
  parseSentryDsn,
  scrubSensitiveText,
} from "../../src/shared/observability/sentry-server";
import { POST } from "../../src/app/api/observability/client-errors/route";
import { onRequestError } from "../../src/instrumentation";

const SAMPLE_DSN = "https://samplepublickeyvalue@o42.ingest.example.test/987654";

describe("O5 — captura de errores en Frontend hacia Sentry (server-only)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.SENTRY_DSN;
    delete process.env.SENTRY_ENABLED;
    delete process.env.NEXT_RUNTIME;
  });

  it("valida DSN HTTPS y rechaza DSN vacíos, HTTP o malformados", () => {
    expect(parseSentryDsn(SAMPLE_DSN)).toEqual({
      dsn: SAMPLE_DSN,
      endpoint: "https://o42.ingest.example.test/api/987654/envelope/",
      publicKey: "samplepublickeyvalue",
      projectId: "987654",
    });
    expect(parseSentryDsn("")).toBeNull();
    expect(parseSentryDsn("http://samplepublickeyvalue@o42.ingest.example.test/987654")).toBeNull();
    expect(parseSentryDsn("https://samplepublickeyvalue@o42.ingest.example.test/abc")).toBeNull();
  });

  it("sanea tokens, JWT, correos y secretos antes de construir el envelope NDJSON", () => {
    const clean = scrubSensitiveText(
      "Fallo para buyer@example.com con Bearer tok_12345 y cookie=g1_session=xyz",
    );
    expect(clean).not.toContain("buyer@example.com");
    expect(clean).not.toContain("tok_12345");
    expect(clean).not.toContain("g1_session=xyz");

    const parsed = parseSentryDsn(SAMPLE_DSN)!;
    const { eventId, body } = buildFrontendSentryEnvelope(
      { name: "TypeError", message: "Error de buyer@example.com" },
      { surface: "browser", source: "error-boundary", pathname: "/carrito?token=abc" },
      parsed,
      { NODE_ENV: "production", VERCEL_GIT_COMMIT_SHA: "1234567890abcdef" },
    );
    const lines = body.trim().split("\n");
    expect(lines).toHaveLength(3);
    const event = JSON.parse(lines[2]);
    expect(event).toMatchObject({
      event_id: eventId,
      level: "error",
      platform: "javascript",
      release: "1234567890ab",
      tags: {
        service: "g1-marketplace-frontend",
        surface: "browser",
        source: "error-boundary",
        pathname: "/carrito",
      },
    });
    expect(event.exception.values[0].value).not.toContain("buyer@example.com");
  });

  it("POST /api/observability/client-errors rechaza cross-site, payloads inválidos o grandes y reenvía eventos válidos a Sentry", async () => {
    const crossSite = await POST(
      new NextRequest("http://127.0.0.1:3000/api/observability/client-errors", {
        method: "POST",
        headers: { "content-type": "application/json", "sec-fetch-site": "cross-site" },
        body: JSON.stringify({ message: "boom", source: "error-boundary" }),
      }),
    );
    expect(crossSite.status).toBe(403);

    const untrustedOrigin = await POST(
      new NextRequest("http://127.0.0.1:3000/api/observability/client-errors", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "127.0.0.1:3000",
          origin: "https://evil.example",
        },
        body: JSON.stringify({ message: "boom", source: "error-boundary" }),
      }),
    );
    expect(untrustedOrigin.status).toBe(403);

    const invalid = await POST(
      new NextRequest("http://127.0.0.1:3000/api/observability/client-errors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "boom", source: "unknown-source" }),
      }),
    );
    expect(invalid.status).toBe(400);

    const oversized = await POST(
      new NextRequest("http://127.0.0.1:3000/api/observability/client-errors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "a".repeat(5000), source: "error-boundary" }),
      }),
    );
    expect(oversized.status).toBe(413);

    // Payload multibyte UTF-8: menos de 4096 caracteres JS, pero más de 4096 bytes UTF-8.
    const multibyteBody = JSON.stringify({ message: "€".repeat(1400), source: "error-boundary" });
    expect(multibyteBody.length).toBeLessThan(4096);
    expect(Buffer.byteLength(multibyteBody, "utf8")).toBeGreaterThan(4096);
    const oversizedMultibyte = await POST(
      new NextRequest("http://127.0.0.1:3000/api/observability/client-errors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: multibyteBody,
      }),
    );
    expect(oversizedMultibyte.status).toBe(413);

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}", { status: 200 }));
    process.env.SENTRY_DSN = SAMPLE_DSN;
    process.env.SENTRY_ENABLED = "true";

    const accepted = await POST(
      new NextRequest("http://127.0.0.1:3000/api/observability/client-errors", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
        },
        body: JSON.stringify({
          name: "ChunkLoadError",
          message: "Failed to load chunk for user@example.com",
          source: "error-boundary",
          pathname: "/checkout?secret=1",
        }),
      }),
    );
    expect(accepted.status).toBe(202);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://o42.ingest.example.test/api/987654/envelope/");
    expect((init.headers as Record<string, string>)["X-Sentry-Auth"]).toContain(
      "sentry_key=samplepublickeyvalue",
    );
    expect(String(init.body)).not.toContain("user@example.com");
    expect(String(init.body)).not.toContain("secret=1");
  });

  it("instrumentation onRequestError captura errores de servidor en runtime nodejs", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}", { status: 200 }));
    process.env.SENTRY_DSN = SAMPLE_DSN;
    process.env.SENTRY_ENABLED = "true";
    process.env.NEXT_RUNTIME = "nodejs";

    await onRequestError(
      new Error("SSR failure"),
      { path: "/catalogo?q=nike", method: "GET", headers: {} },
      { routerKind: "App Router", routePath: "/catalogo", routeType: "render", revalidateReason: undefined },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = String((fetchSpy.mock.calls[0][1] as RequestInit).body);
    expect(body).toContain('"surface":"server"');
    expect(body).toContain('"source":"next-on-request-error"');
    expect(body).toContain('"pathname":"/catalogo"');
    expect(body).not.toContain("q=nike");

    // No-op when DSN is not configured.
    const skipped = await captureFrontendErrorToSentry(
      { name: "Error", message: "no-op" },
      { surface: "server", source: "test" },
      { NODE_ENV: "production" },
      fetchSpy as unknown as typeof fetch,
    );
    expect(skipped.sent).toBe(false);
  });
});
