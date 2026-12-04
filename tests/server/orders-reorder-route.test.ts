import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as postReorder } from "../../src/app/api/orders/[orderId]/reorder/route";

describe("order reorder BFF route", () => {
  beforeEach(() => vi.stubEnv("REORDER_UI_ENABLED", "true"));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects without contacting the backend when the server flag is disabled", async () => {
    vi.stubEnv("REORDER_UI_ENABLED", "false");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-MOCK-001/reorder", {
      method: "POST", headers: { Origin: "http://localhost", "Idempotency-Key": "33333333-3333-4333-8333-333333333333" },
    });

    const response = await postReorder(request, { params: Promise.resolve({ orderId: "PED-MOCK-001" }) });
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards the same-origin session and idempotency key to the backend contract", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {
      cartId: "cart-fixture", version: 4, added: [{ sku: "SKU-A", quantity: 1 }], adjustments: [],
    } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-MOCK-001/reorder", {
      method: "POST",
      headers: {
        Origin: "http://localhost",
        "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
        Cookie: `g1_session=${"s".repeat(43)}; analytics=synthetic-only`,
      },
    });

    const response = await postReorder(request, { params: Promise.resolve({ orderId: "PED-MOCK-001" }) });
    expect(response.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://127.0.0.1:10000/api/v1/orders/PED-MOCK-001/reorder");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Cookie: `g1_session=${"s".repeat(43)}`,
      Origin: "http://localhost",
      "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
    });
    expect(JSON.stringify(init)).not.toMatch(/analytics|authorization/i);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects cross-site requests and a body before contacting the backend", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const crossSite = new NextRequest("http://localhost/api/orders/PED-MOCK-001/reorder", {
      method: "POST", headers: { Origin: "https://untrusted.example", "Idempotency-Key": "33333333-3333-4333-8333-333333333333" },
    });
    const nonEmpty = new NextRequest("http://localhost/api/orders/PED-MOCK-001/reorder", {
      method: "POST", headers: { Origin: "http://localhost", "Idempotency-Key": "33333333-3333-4333-8333-333333333333" }, body: "{}",
    });
    const technicalToken = new NextRequest("http://localhost/api/orders/PED-MOCK-001/reorder", {
      method: "POST", headers: {
        Origin: "http://localhost", "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
        Authorization: "Bearer synthetic-not-a-secret",
      },
    });

    expect((await postReorder(crossSite, { params: Promise.resolve({ orderId: "PED-MOCK-001" }) })).status).toBe(403);
    expect((await postReorder(nonEmpty, { params: Promise.resolve({ orderId: "PED-MOCK-001" }) })).status).toBe(400);
    expect((await postReorder(technicalToken, { params: Promise.resolve({ orderId: "PED-MOCK-001" }) })).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a UUID v4 key and maps an unavailable upstream to a non-cacheable 503", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "REORDER_UNAVAILABLE" } }), { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    const invalid = new NextRequest("http://localhost/api/orders/PED-MOCK-001/reorder", {
      method: "POST", headers: { Origin: "http://localhost", "Idempotency-Key": "bad-key" },
    });
    const valid = new NextRequest("http://localhost/api/orders/PED-MOCK-001/reorder", {
      method: "POST", headers: { Origin: "http://localhost", "Idempotency-Key": "33333333-3333-4333-8333-333333333333" },
    });

    expect((await postReorder(invalid, { params: Promise.resolve({ orderId: "PED-MOCK-001" }) })).status).toBe(400);
    const response = await postReorder(valid, { params: Promise.resolve({ orderId: "PED-MOCK-001" }) });
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
