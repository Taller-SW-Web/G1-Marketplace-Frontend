import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ErrorPage from "@/app/error";
import GlobalError from "@/app/global-error";
import { onRequestError } from "@/instrumentation";
import { reportClientError } from "@/shared/observability/client-error-reporter";
import {
  buildFrontendSentryEnvelope,
  captureFrontendErrorToSentry,
  parseSentryDsn,
  scrubSensitiveText,
} from "@/shared/observability/sentry-server";

const SAMPLE_DSN = "https://samplepublickeyvalue@o42.ingest.example.test/987654";

describe("O5 — reporte de errores en cliente, boundaries y helpers de Sentry", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.SENTRY_DSN;
    delete process.env.SENTRY_ENABLED;
    delete process.env.NEXT_RUNTIME;
  });

  it("reportClientError envía payload JSON con keepalive, deduplica dentro de 5 s y nunca lanza", () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response('{"accepted":true}', { status: 202 }));

    const err = new TypeError("fallo único de prueba 1");
    reportClientError(err, "window-error", { digest: "dig-1" });
    reportClientError(err, "window-error", { digest: "dig-1" });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/observability/client-errors");
    expect(init.method).toBe("POST");
    expect(init.keepalive).toBe(true);
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      name: "TypeError",
      message: "fallo único de prueba 1",
      source: "window-error",
      digest: "dig-1",
    });

    // Soporta strings y objetos no-Error, y absorbe fallos síncronos/asíncronos de fetch.
    reportClientError("texto de error", "unhandled-rejection");
    fetchSpy.mockImplementationOnce(() => {
      throw new Error("network unavailable");
    });
    expect(() => reportClientError({ unexpected: true }, "unhandled-rejection")).not.toThrow();
  });

  it("ErrorPage y GlobalError reportan automáticamente al proxy same-origin y permiten reintentar", () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response('{"accepted":true}', { status: 202 }));
    const reset = vi.fn();
    const boundaryError = Object.assign(new Error("Render boundary boom"), { digest: "dg-eb" });

    render(<ErrorPage error={boundaryError} reset={reset} />);
    expect(screen.getByRole("heading", { name: /No pudimos cargar esta página/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Reintentar/i }));
    expect(reset).toHaveBeenCalledTimes(1);

    const globalReset = vi.fn();
    const globalErr = Object.assign(new Error("Global layout boom"), { digest: "dg-gl" });
    render(<GlobalError error={globalErr} reset={globalReset} />);
    expect(screen.getByRole("heading", { name: /Ocurrió un problema inesperado/i })).toBeTruthy();

    const sources = fetchSpy.mock.calls.map(
      (call) => JSON.parse(String((call[1] as RequestInit).body)).source,
    );
    expect(sources).toContain("error-boundary");
    expect(sources).toContain("global-error");
  });

  it("sentry-server parsea DSN, sanea PII/secretos, construye envelope con frames y degrada sin lanzar", async () => {
    expect(parseSentryDsn(SAMPLE_DSN)?.endpoint).toBe(
      "https://o42.ingest.example.test/api/987654/envelope/",
    );
    expect(parseSentryDsn("https://samplepublickeyvalue@o42.ingest.example.test/sub/123")?.endpoint).toBe(
      "https://o42.ingest.example.test/sub/api/123/envelope/",
    );
    expect(parseSentryDsn("not-a-url")).toBeNull();
    expect(parseSentryDsn("https://samplepublickeyvalue@o42.ingest.example.test/")).toBeNull();

    const clean = scrubSensitiveText(
      "Error de client@example.com con Bearer tok_123 y token=abc123",
    );
    expect(clean).toContain("[REDACTED_EMAIL]");
    expect(clean).toContain("Bearer [REDACTED]");
    expect(clean).toContain("token=[REDACTED]");

    const parsed = parseSentryDsn(SAMPLE_DSN)!;
    const sampleErr = new Error("Fallo de catálogo");
    const { body } = buildFrontendSentryEnvelope(
      { name: sampleErr.name, message: sampleErr.message, stack: sampleErr.stack },
      {
        surface: "server",
        source: "next-on-request-error",
        pathname: "/productos/test?utm=1",
        method: "GET",
        digest: "dg-srv",
        routeType: "render",
      },
      parsed,
      { NODE_ENV: "production", VERCEL_GIT_COMMIT_SHA: "abcdef1234567890" },
    );
    expect(body).toContain('"pathname":"/productos/test"');
    expect(body).not.toContain("utm=1");

    const fetchOk = vi.fn(async () => new Response("{}", { status: 200 }));
    const ok = await captureFrontendErrorToSentry(
      { name: "Error", message: "SSR crash" },
      { surface: "server", source: "test" },
      { NODE_ENV: "production", SENTRY_DSN: SAMPLE_DSN },
      fetchOk as unknown as typeof fetch,
    );
    expect(ok.sent).toBe(true);

    const fetchFail = vi.fn(async () => {
      throw new Error("timeout");
    });
    const failed = await captureFrontendErrorToSentry(
      { name: "Error", message: "SSR crash" },
      { surface: "server", source: "test" },
      { NODE_ENV: "production", SENTRY_DSN: SAMPLE_DSN },
      fetchFail as unknown as typeof fetch,
    );
    expect(failed.sent).toBe(false);

    const disabled = await captureFrontendErrorToSentry(
      { name: "Error", message: "disabled" },
      { surface: "server", source: "test" },
      { NODE_ENV: "production", SENTRY_ENABLED: "false", SENTRY_DSN: SAMPLE_DSN },
      fetchOk as unknown as typeof fetch,
    );
    expect(disabled.sent).toBe(false);

    const globalFetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}", { status: 200 }));
    process.env.SENTRY_DSN = SAMPLE_DSN;
    process.env.SENTRY_ENABLED = "true";
    process.env.NEXT_RUNTIME = "nodejs";
    await onRequestError(
      new Error("Hook server failure"),
      { path: "/carrito", method: "GET", headers: {} },
      { routerKind: "App Router", routePath: "/carrito", routeType: "render", revalidateReason: undefined },
    );
    expect(globalFetchSpy).toHaveBeenCalledTimes(1);
  });
});
