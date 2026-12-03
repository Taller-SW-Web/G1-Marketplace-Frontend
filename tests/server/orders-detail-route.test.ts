import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getDetail } from "../../src/app/api/orders/[orderId]/route";
import { GET as getTracking } from "../../src/app/api/orders/[orderId]/tracking/route";

describe("order detail and tracking BFF routes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("forwards only the validated G1 session cookie to the detail backend", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {} }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-MOCK-004", { headers: { Cookie: `g1_session=${"a".repeat(43)}; analytics=private` } });
    await getDetail(request, { params: Promise.resolve({ orderId: "PED-MOCK-004" }) });
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://127.0.0.1:10000/api/v1/orders/PED-MOCK-004");
    expect(init.headers).toMatchObject({ Cookie: `g1_session=${"a".repeat(43)}` });
    expect(JSON.stringify(init)).not.toMatch(/analytics|authorization/i);
  });

  it.each([403, 404])("F-030 preserves a detail owner denial without caching (%s)", async (status) => {
    const denial = { error: { code: "ORDER_NOT_AVAILABLE" } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(denial, { status })));
    const request = new NextRequest("http://localhost/api/orders/PED-MOCK-004", {
      headers: { Cookie: `g1_session=${"a".repeat(43)}` },
    });

    const response = await getDetail(request, { params: Promise.resolve({ orderId: "PED-MOCK-004" }) });

    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual(denial);
  });

  it("forwards __Host-g1_session for tracking and preserves the backend 200 response", async () => {
    const session = "a".repeat(43);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { state: "DESPACHADO", milestones: [] } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-MOCK-004/tracking", {
      headers: { Cookie: `__Host-g1_session=${session}; analytics=private` },
    });

    const response = await getTracking(request, { params: Promise.resolve({ orderId: "PED-MOCK-004" }) });

    expect(response.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://127.0.0.1:10000/api/v1/orders/PED-MOCK-004/tracking");
    expect(init.headers).toMatchObject({ Accept: "application/json", Cookie: `__Host-g1_session=${session}` });
    expect(JSON.stringify(init)).not.toMatch(/analytics/i);
  });

  it("preserves backend 202 for tracking that is not ready and disables caching", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "TRACKING_NOT_READY" } }), { status: 202 })));
    const response = await getTracking(new NextRequest("http://localhost/api/orders/PED-MOCK-002/tracking"), { params: Promise.resolve({ orderId: "PED-MOCK-002" }) });
    expect(response.status).toBe(202);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: { code: "TRACKING_NOT_READY" } });
  });

  it("preserves a tracking 503 instead of converting it to the pending 202 state", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "TRACKING_UNAVAILABLE" } }), { status: 503 })));
    const response = await getTracking(new NextRequest("http://localhost/api/orders/PED-MOCK-002/tracking"), { params: Promise.resolve({ orderId: "PED-MOCK-002" }) });
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: { code: "TRACKING_UNAVAILABLE" } });
  });

  it("forwards only the validated buyer session to tracking and has no Authorization fallback", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "TRACKING_NOT_READY" } }), { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-MOCK-002/tracking", {
      headers: { Cookie: `g1_session=${"b".repeat(43)}; analytics=private`, Authorization: "Bearer synthetic-user-token" },
    });
    await getTracking(request, { params: Promise.resolve({ orderId: "PED-MOCK-002" }) });
    const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(init.headers).toEqual({ Accept: "application/json", Cookie: `g1_session=${"b".repeat(43)}` });
    expect(JSON.stringify(init)).not.toMatch(/analytics|authorization|synthetic-user-token/i);

    fetchMock.mockClear();
    await getTracking(new NextRequest("http://localhost/api/orders/PED-MOCK-002/tracking", {
      headers: { Authorization: "Bearer synthetic-user-token" },
    }), { params: Promise.resolve({ orderId: "PED-MOCK-002" }) });
    const [, anonymousInit] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(anonymousInit.headers).toEqual({ Accept: "application/json" });
    expect(JSON.stringify(anonymousInit)).not.toMatch(/authorization|synthetic-user-token/i);
  });

  it("preserves the unavailable-order denial for tracking without caching", async () => {
    const sessionCookie = `g1_session=${"a".repeat(43)}`;
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ error: { code: "ORDER_NOT_AVAILABLE" } }, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-MOCK-004/tracking", { headers: { Cookie: sessionCookie } });
    const response = await getTracking(request, { params: Promise.resolve({ orderId: "PED-MOCK-004" }) });
    const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: { code: "ORDER_NOT_AVAILABLE" } });
    expect(new Headers(init.headers).get("Cookie")).toBe(sessionCookie);
  });

  it.each([undefined, "g1_session=short"])("does not forward an absent or malformed session cookie: %s", async (cookie) => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-MOCK-002/tracking", { headers: cookie ? { Cookie: cookie } : undefined });
    const response = await getTracking(request, { params: Promise.resolve({ orderId: "PED-MOCK-002" }) });
    const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    const headers = new Headers(init.headers);
    expect(response.status).toBe(401);
    expect(headers.has("Cookie")).toBe(false);
    expect(headers.has("Authorization")).toBe(false);
    expect(headers.has("X-Ventas-Webhook-Token")).toBe(false);
  });

  it("maps a tracking backend/network failure to no-store 503", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("fixture network failure")));
    const response = await getTracking(new NextRequest("http://localhost/api/orders/PED-MOCK-002/tracking"), { params: Promise.resolve({ orderId: "PED-MOCK-002" }) });
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: { code: "TRACKING_UNAVAILABLE" } });
  });});
