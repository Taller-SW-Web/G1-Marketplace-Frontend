import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("OWASP A05 — cabeceras de seguridad y ocultamiento de X-Powered-By en Frontend", () => {
  it("deshabilita X-Powered-By", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("publica HSTS, nosniff, Referrer-Policy, Permissions-Policy y X-Frame-Options globalmente", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const rules = await nextConfig.headers!();

    const globalRule = rules.find((rule) => rule.source === "/:path*");
    expect(globalRule).toBeDefined();
    const globalHeaders = new Map(
      (globalRule?.headers ?? []).map(({ key, value }) => [key.toLowerCase(), value]),
    );

    expect(globalHeaders.get("strict-transport-security")).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
    expect(globalHeaders.get("x-content-type-options")).toBe("nosniff");
    expect(globalHeaders.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(globalHeaders.get("permissions-policy")).toBe(
      "camera=(), microphone=(), geolocation=(), payment=()",
    );
    expect(globalHeaders.get("x-frame-options")).toBe("DENY");

    const apiRule = rules.find((rule) => rule.source === "/api/:path*");
    const apiHeaders = new Map(
      (apiRule?.headers ?? []).map(({ key, value }) => [key.toLowerCase(), value]),
    );
    expect(apiHeaders.get("content-security-policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );

    const resetRule = rules.find((rule) => rule.source === "/restablecer-contrasena");
    const resetHeaders = new Map(
      (resetRule?.headers ?? []).map(({ key, value }) => [key.toLowerCase(), value]),
    );
    expect(resetHeaders.get("referrer-policy")).toBe("no-referrer");
    expect(resetHeaders.get("cache-control")).toBe("no-store, private");
  });
});
