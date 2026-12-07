// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST, PATCH, DELETE } from "../../src/app/api/cart/[...path]/route";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("cart proxy with the shared Backend", () => {
  beforeEach(() => { vi.stubEnv("G1_WEB_ORIGIN", "https://web.example"); });

  it("uses an anonymous cart in production and never requests a default mock identity", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MARKETPLACE_API_URL", "https://marketplace.example");
    vi.stubEnv("MOCK_AUTH_URL", "https://mock-auth.invalid");
    const upstream = vi.fn().mockResolvedValue(Response.json({ data: { items: [] } }, {
      headers: { "Set-Cookie": "cart_session=anonymous; Path=/; HttpOnly; SameSite=Lax" },
    }));
    vi.stubGlobal("fetch", upstream);
    const response = await GET(new NextRequest("https://web.example/api/cart/current", {
      headers: { Cookie: "cart_session=anonymous" },
    }), { params: Promise.resolve({ path: ["current"] }) });
    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    const [url, options] = upstream.mock.calls[0];
    expect(String(url)).toBe("https://marketplace.example/api/v1/carts/current");
    expect(options.headers.get("Authorization")).toBeNull();
    expect(options.headers.get("Cookie")).toBe("cart_session=anonymous");
    expect(response.headers.get("Set-Cookie")).toContain("cart_session=anonymous;");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("uses the APIM /v1 route and adds the subscription key server-side", async () => {
    vi.stubEnv("MARKETPLACE_API_URL", "https://apim-g1-marketplace-20.azure-api.net");
    vi.stubEnv("MARKETPLACE_API_BASE_PATH", "");
    vi.stubEnv("APIM_SUBSCRIPTION_KEY", "server-only-test-key");
    const upstream = vi.fn().mockResolvedValue(Response.json({ data: { items: [] } }));
    vi.stubGlobal("fetch", upstream);

    const response = await GET(new NextRequest("https://web.example/api/cart/current"), {
      params: Promise.resolve({ path: ["current"] }),
    });

    const [url, options] = upstream.mock.calls[0];
    expect(String(url)).toBe("https://apim-g1-marketplace-20.azure-api.net/v1/carts/current");
    expect(options.headers.get("api-key")).toBe("server-only-test-key");
    expect(response.headers.get("api-key")).toBeNull();
  });

  it("forwards explicit authentication without replacing it or retrying anonymously", async () => {
    vi.stubEnv("MARKETPLACE_API_URL", "https://marketplace.example");
    const upstream = vi.fn().mockResolvedValue(Response.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 }));
    vi.stubGlobal("fetch", upstream);
    const response = await GET(new NextRequest("https://web.example/api/cart/current", {
      headers: { Authorization: "Bearer caller-provided-test-value" },
    }), { params: Promise.resolve({ path: ["current"] }) });
    expect(response.status).toBe(401);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(upstream.mock.calls[0][1].headers.get("Authorization")).toBe("Bearer caller-provided-test-value");
  });

  it("preserves POST payloads and maps the items alias to the shared cart endpoint", async () => {
    vi.stubEnv("MARKETPLACE_API_URL", "https://marketplace.example");
    const upstream = vi.fn().mockResolvedValue(Response.json({ data: { items: [] } }, { status: 201 }));
    vi.stubGlobal("fetch", upstream);
    const body = JSON.stringify({ sku: "fixture-sku", quantity: 1 });
    const response = await POST(new NextRequest("https://web.example/api/cart/items", {
      method: "POST", headers: { "Content-Type": "application/json", Origin: "https://web.example", "Sec-Fetch-Site": "same-origin" }, body,
    }), { params: Promise.resolve({ path: ["items"] }) });
    expect(response.status).toBe(201);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(String(upstream.mock.calls[0][0])).toBe("https://marketplace.example/api/v1/carts/current/items");
    expect(upstream.mock.calls[0][1].body).toBe(body);
    expect(upstream.mock.calls[0][1].headers.get("Origin")).toBe("https://web.example");
    expect(upstream.mock.calls[0][1].headers.get("Sec-Fetch-Site")).toBe("same-origin");
  });

  it("rejects missing, foreign, or cross-site Origins before contacting the Backend", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    const originHeaders: Array<Record<string, string>> = [
      {},
      { Origin: "https://evil.example" },
      { Origin: "https://web.example", "Sec-Fetch-Site": "cross-site" },
    ];

    for (const headers of originHeaders) {
      const response = await POST(new NextRequest("https://web.example/api/cart/current/items", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ sku: "fixture-sku", quantity: 1 }),
      }), { params: Promise.resolve({ path: ["current", "items"] }) });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: { code: "FORBIDDEN" } });
    }

    expect(upstream).not.toHaveBeenCalled();
  });

  it("returns 204 without a body when the Backend removes an item, instead of a false 503 (F-018)", async () => {
    vi.stubEnv("MARKETPLACE_API_URL", "https://marketplace.example");
    const upstream = vi.fn().mockResolvedValue(new Response(null, { status: 204, headers: { "X-Cart-Version": "5" } }));
    vi.stubGlobal("fetch", upstream);
    const response = await DELETE(new NextRequest("https://web.example/api/cart/current/items/SKU-1", {
      method: "DELETE", headers: { "If-Match": "4", Origin: "https://web.example", "Sec-Fetch-Site": "same-origin" },
    }), { params: Promise.resolve({ path: ["current", "items", "SKU-1"] }) });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(response.headers.get("X-Cart-Version")).toBe("5");
    expect(String(upstream.mock.calls[0][0])).toBe("https://marketplace.example/api/v1/carts/current/items/SKU-1");
    expect(upstream.mock.calls[0][1].headers.get("If-Match")).toBe("4");
    expect(upstream.mock.calls[0][1].headers.get("Origin")).toBe("https://web.example");
  });

  it("rejects arbitrary proxy paths before contacting any service", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    const response = await GET(new NextRequest("https://web.example/api/cart/admin"), {
      params: Promise.resolve({ path: ["admin"] }),
    });
    expect(response.status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("forwards PATCH requests to current/items/:sku preserving If-Match header and payload (F-017)", async () => {
    vi.stubEnv("MARKETPLACE_API_URL", "https://marketplace.example");
    const upstream = vi.fn().mockResolvedValue(
      Response.json({ data: { cartId: "c1", version: 2, items: [] } }, { status: 200 })
    );
    vi.stubGlobal("fetch", upstream);
    const body = JSON.stringify({ quantity: 5 });
    const response = await PATCH(
      new NextRequest("https://web.example/api/cart/current/items/INKA-PRO-M", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "If-Match": "1", Origin: "https://web.example" },
        body,
      }),
      { params: Promise.resolve({ path: ["current", "items", "INKA-PRO-M"] }) }
    );
    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(String(upstream.mock.calls[0][0])).toBe("https://marketplace.example/api/v1/carts/current/items/INKA-PRO-M");
    expect(upstream.mock.calls[0][1].headers.get("If-Match")).toBe("1");
    expect(upstream.mock.calls[0][1].body).toBe(body);
  });

  it('forwards GET /api/cart/current and returns enriched snapshot with subtotal and X-Cart-Version (F-019)', async () => {
    vi.stubEnv('MARKETPLACE_API_URL', 'https://marketplace.example');
    const mockSnapshot = {
      cartId: 'cart-f019-1',
      version: 3,
      items: [
        {
          sku: 'INKA-PRO-M',
          quantity: 2,
          unitPrice: { amount: 50.0, currency: 'PEN', version: 1 },
          availability: 'AVAILABLE',
          attention: null,
        },
      ],
      subtotal: { amount: 100.0, currency: 'PEN' },
    };
    const upstream = vi.fn().mockResolvedValue(
      Response.json({ status: 'OK', data: mockSnapshot }, {
        status: 200,
        headers: { 'X-Cart-Version': '3' },
      })
    );
    vi.stubGlobal('fetch', upstream);

    const response = await GET(new NextRequest('https://web.example/api/cart/current', {
      headers: { Cookie: 'cart_session=session-xyz' },
    }), { params: Promise.resolve({ path: ['current'] }) });

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Cart-Version')).toBe('3');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const json = await response.json();
    expect(json.data.subtotal).toEqual({ amount: 100.0, currency: 'PEN' });
    expect(json.data.items[0].sku).toBe('INKA-PRO-M');
  });

  it('maps upstream network failure or timeout to 503 CART_BACKEND_UNAVAILABLE (F-019)', async () => {
    vi.stubEnv('MARKETPLACE_API_URL', 'https://marketplace.example');
    const upstream = vi.fn().mockRejectedValue(new Error('Connection timeout / network failure'));
    vi.stubGlobal('fetch', upstream);

    const response = await GET(new NextRequest('https://web.example/api/cart/current'), {
      params: Promise.resolve({ path: ['current'] }),
    });

    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const json = await response.json();
    expect(json.error.code).toBe('CART_BACKEND_UNAVAILABLE');
  });

  it('forwards POST /api/cart/current/merge-anonymous preserving Authorization and Cookie (F-020)', async () => {
    vi.stubEnv('MARKETPLACE_API_URL', 'https://marketplace.example');
    const mergeResponse = {
      cartId: 'cart-auth-99',
      version: 4,
      merged: true,
      adjustments: [],
      priceChanges: [],
    };
    const upstream = vi.fn().mockResolvedValue(
      Response.json({ status: 'OK', data: mergeResponse }, {
        status: 200,
        headers: {
          'Set-Cookie': 'cart_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
          'X-Cart-Version': '4',
        },
      })
    );
    vi.stubGlobal('fetch', upstream);

    const response = await POST(
      new NextRequest('https://web.example/api/cart/current/merge-anonymous', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-jwt',
          Cookie: 'cart_session=anon-to-merge',
          Origin: 'https://web.example',
        },
      }),
      { params: Promise.resolve({ path: ['current', 'merge-anonymous'] }) }
    );

    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(String(upstream.mock.calls[0][0])).toBe('https://marketplace.example/api/v1/carts/current/merge-anonymous');
    expect(upstream.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer test-jwt');
    expect(upstream.mock.calls[0][1].headers.get('Cookie')).toBe('cart_session=anon-to-merge');
    expect(response.headers.get('Set-Cookie')).toContain('cart_session=');
  });

  it('forwards bodyless POST /api/cart/current/items/:sku/move-to-wishlist preserving Authorization (F-021)', async () => {
    vi.stubEnv('MARKETPLACE_API_URL', 'https://marketplace.example');
    const moveResponse = {
      cartId: 'cart-123',
      version: 5,
      productId: 'PRD-100',
      wishlistCreated: true,
    };
    const upstream = vi.fn().mockResolvedValue(
      Response.json({ status: 'OK', data: moveResponse }, {
        status: 200,
        headers: { 'X-Cart-Version': '5' },
      })
    );
    vi.stubGlobal('fetch', upstream);

    const response = await POST(
      new NextRequest('https://web.example/api/cart/current/items/INKA-PRO-M/move-to-wishlist', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-jwt-token',
          Origin: 'https://web.example',
        },
      }),
      { params: Promise.resolve({ path: ['current', 'items', 'INKA-PRO-M', 'move-to-wishlist'] }) }
    );

    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(String(upstream.mock.calls[0][0])).toBe('https://marketplace.example/api/v1/carts/current/items/INKA-PRO-M/move-to-wishlist');
    expect(upstream.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer test-jwt-token');
    expect(response.headers.get('X-Cart-Version')).toBe('5');
  });
});
