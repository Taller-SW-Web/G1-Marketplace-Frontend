import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../../src/app/api/orders/me/route";

describe("GET /api/orders/me", () => {
  const originalBase = process.env.MARKETPLACE_API_URL;

  beforeEach(() => {
    process.env.MARKETPLACE_API_URL = "http://127.0.0.1:10000";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    if (originalBase === undefined) delete process.env.MARKETPLACE_API_URL;
    else process.env.MARKETPLACE_API_URL = originalBase;
  });

  it("forwards only the allow-listed paging and filter values to the G1 backend", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [], page: {
      number: 0, size: 10, totalElements: 0, totalPages: 0,
    } }), { status: 200, headers: { "Content-Type": "application/json", "X-Orders-Source": "MOCK" } }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new NextRequest(
      "http://localhost/api/orders/me?page=0&pageSize=10&state=PAGADO&from=2026-10-10&to=2026-10-10&customerId=somebody-else",
    ));

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://127.0.0.1:10000/api/v1/orders/me?page=0&pageSize=10&state=PAGADO&from=2026-10-10&to=2026-10-10");
    expect(init.headers).toMatchObject({ Accept: "application/json" });
    expect(JSON.stringify(init)).not.toMatch(/authorization|customerId/i);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Orders-Source")).toBe("MOCK");
  });

  it("forwards the session, paging and includeLines to APIM without returning its subscription key", async () => {
    vi.stubEnv("MARKETPLACE_API_URL", "https://apim-g1-marketplace-20.azure-api.net");
    vi.stubEnv("MARKETPLACE_API_BASE_PATH", "/v1");
    vi.stubEnv("APIM_SUBSCRIPTION_KEY", "server-only-test-key");
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [] }, { headers: { "api-key": "not-for-browser" } }));
    vi.stubGlobal("fetch", fetchMock);
    const session = `__Host-g1_session=${"a".repeat(43)}`;

    const response = await GET(new NextRequest("https://web.example/api/orders/me?page=2&pageSize=5&includeLines=true", {
      headers: { Cookie: session, "api-key": "untrusted-header" },
    }));

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("https://apim-g1-marketplace-20.azure-api.net/v1/orders/me?page=2&pageSize=5&includeLines=true");
    const headers = new Headers(init.headers);
    expect(headers.get("Cookie")).toBe(session);
    expect(headers.get("api-key")).toBe("server-only-test-key");
    expect(headers.has("Authorization")).toBe(false);
    expect(response.status).toBe(200);
    expect(response.headers.has("api-key")).toBe(false);
  });

  it.each([
    ["APIM_SUBSCRIPTION_KEY", ""],
    ["APIM_SUBSCRIPTION_KEY", "invalid test key"],
    ["MARKETPLACE_API_URL", "invalid test URL"],
    ["MARKETPLACE_API_URL", "https://user:fake-password@example.com"],
    ["MARKETPLACE_API_BASE_PATH", "/v1?invalid"],
  ])("logs only the name of a missing or invalid %s and returns a generic error", async (name, value) => {
    vi.stubEnv("MARKETPLACE_API_URL", "https://apim-g1-marketplace-20.azure-api.net");
    vi.stubEnv("MARKETPLACE_API_BASE_PATH", "/v1");
    vi.stubEnv("APIM_SUBSCRIPTION_KEY", "server-only-test-key");
    vi.stubEnv(name, value);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new NextRequest("https://web.example/api/orders/me"));

    expect(log.mock.calls).toEqual([[`[marketplace-config] Missing or invalid ${name}`]]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      code: "ORDERS_UNAVAILABLE",
      status: 503,
      title: "No pudimos cargar tus pedidos.",
    });
  });
});
