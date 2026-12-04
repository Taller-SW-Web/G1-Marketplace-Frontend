import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as postReorder } from "../../src/app/api/orders/[orderId]/reorder/route";
import { reorderOrder } from "../../src/features/orders/api";

const frontendOrigin = "http://marketplace.test";
const sessionA = "a".repeat(43);
const sessionB = "b".repeat(43);
const orderA = "PED-F031-CONTRACT-001";
const orderB = "PED-F031-CONTRACT-002";
const key = "33333333-3333-4333-8333-333333333333";
const conformanceTest = process.env.F031_BACKEND_ORIGIN ? it : it.skip;

describe("F-031 idempotency conformance: Frontend → BFF → Backend", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  conformanceTest("forwards the same key and scopes a durable replay by customer, order, and key", async () => {
    const backendOrigin = process.env.F031_BACKEND_ORIGIN ?? "http://127.0.0.1:4317";
    vi.stubEnv("REORDER_UI_ENABLED", "true");
    vi.stubEnv("MARKETPLACE_API_URL", backendOrigin);
    const nativeFetch = globalThis.fetch.bind(globalThis);
    let activeSession = sessionA;
    const bffHeaders: Array<{ orderId: string; key: string | null; cookie: string | null }> = [];

    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof input === "string" && input.startsWith("/api/orders/")) {
        const url = new URL(input, frontendOrigin);
        const requestHeaders = new Headers(init?.headers);
        requestHeaders.set("Origin", frontendOrigin);
        requestHeaders.set("Cookie", `g1_session=${activeSession}`);
        const request = new NextRequest(url, {
          method: init?.method ?? "POST",
          headers: requestHeaders,
          ...(init?.body ? { body: init.body } : {}),
        });
        const orderId = decodeURIComponent(url.pathname.split("/")[3]);
        return postReorder(request, { params: Promise.resolve({ orderId }) });
      }

      const url = input instanceof URL ? input : new URL(input.toString());
      if (url.origin === new URL(backendOrigin).origin) {
        const headers = new Headers(init?.headers);
        bffHeaders.push({
          orderId: decodeURIComponent(url.pathname.split("/").at(-2) ?? ""),
          key: headers.get("Idempotency-Key"),
          cookie: headers.get("Cookie"),
        });
      }
      return nativeFetch(input, init);
    });

    const first = await reorderOrder(orderA, key);
    expect(first).toMatchObject({
      added: [{ sku: "F031-CONTRACT-SKU", quantity: 1 }],
      cartId: expect.any(String),
      version: expect.any(Number),
    });
    expect(first.version).toBeGreaterThan(0);

    const replay = await reorderOrder(orderA, key);
    expect(replay).toEqual(first);

    const sameKeyForAnotherOrder = await reorderOrder(orderB, key);
    expect(sameKeyForAnotherOrder.version).toBe(first.version + 1);

    activeSession = sessionB;
    await expect(reorderOrder(orderA, key)).rejects.toMatchObject({ code: "ORDER_NOT_AVAILABLE" });

    expect(bffHeaders).toEqual([
      { orderId: orderA, key, cookie: `g1_session=${sessionA}` },
      { orderId: orderA, key, cookie: `g1_session=${sessionA}` },
      { orderId: orderB, key, cookie: `g1_session=${sessionA}` },
      { orderId: orderA, key, cookie: `g1_session=${sessionB}` },
    ]);
  });
});
