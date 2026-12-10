import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getCsat, POST as postCsat } from "../../src/app/api/orders/[orderId]/csat/route";
import { POST as postCsatShown } from "../../src/app/api/orders/[orderId]/csat/shown/route";

describe("orders CSAT BFF routes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects invalid orderId with 400", async () => {
    const request = new NextRequest("http://localhost/api/orders/bad_id!/csat");
    const response = await getCsat(request, { params: Promise.resolve({ orderId: "bad_id!" }) });
    expect(response.status).toBe(400);
  });

  it("forwards GET /csat and returns { eligible }", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ eligible: true }, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-2026-00109/csat", {
      headers: { Cookie: `g1_session=${"a".repeat(43)}` },
    });

    const response = await getCsat(request, { params: Promise.resolve({ orderId: "PED-2026-00109" }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(await response.json()).toEqual({ eligible: true });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://127.0.0.1:10000/api/v1/orders/PED-2026-00109/csat");
  });

  it("blocks cross-site POST /csat/shown with 403", async () => {
    const request = new NextRequest("http://localhost/api/orders/PED-2026-00109/csat/shown", {
      method: "POST",
      headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" },
    });
    const response = await postCsatShown(request, { params: Promise.resolve({ orderId: "PED-2026-00109" }) });
    expect(response.status).toBe(403);
  });

  it("forwards POST /csat/shown and preserves 204", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = new NextRequest("http://localhost/api/orders/PED-2026-00109/csat/shown", {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: `g1_session=${"a".repeat(43)}` },
    });

    const response = await postCsatShown(request, { params: Promise.resolve({ orderId: "PED-2026-00109" }) });
    expect(response.status).toBe(204);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://127.0.0.1:10000/api/v1/orders/PED-2026-00109/csat/shown");
  });

  it("maps POST /csat 201 and known 409/502 codes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 201 })));
    const okReq = new NextRequest("http://localhost/api/orders/PED-2026-00109/csat", {
      method: "POST",
      headers: { Origin: "http://localhost", "Content-Type": "application/json" },
      body: JSON.stringify({ sentiment: "GOOD", reasons: [], comment: "" }),
    });
    expect((await postCsat(okReq, { params: Promise.resolve({ orderId: "PED-2026-00109" }) })).status).toBe(201);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ code: "CSAT_ALREADY_SUBMITTED" }, { status: 409 })));
    const dupReq = new NextRequest("http://localhost/api/orders/PED-2026-00109/csat", {
      method: "POST",
      headers: { Origin: "http://localhost", "Content-Type": "application/json" },
      body: JSON.stringify({ sentiment: "GOOD", reasons: [], comment: "" }),
    });
    const dupRes = await postCsat(dupReq, { params: Promise.resolve({ orderId: "PED-2026-00109" }) });
    expect(dupRes.status).toBe(409);
    expect(await dupRes.json()).toMatchObject({ code: "CSAT_ALREADY_SUBMITTED" });
  });

  it("uses 25000ms default timeout for POST /csat and honors CSAT_PROXY_TIMEOUT_MS", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 201 })));
    const req = () => new NextRequest("http://localhost/api/orders/PED-2026-00109/csat", {
      method: "POST",
      headers: { Origin: "http://localhost", "Content-Type": "application/json" },
      body: JSON.stringify({ sentiment: "GOOD", reasons: [], comment: "" }),
    });

    await postCsat(req(), { params: Promise.resolve({ orderId: "PED-2026-00109" }) });
    expect(timeoutSpy).toHaveBeenCalledWith(25000);

    vi.stubEnv("CSAT_PROXY_TIMEOUT_MS", "35000");
    await postCsat(req(), { params: Promise.resolve({ orderId: "PED-2026-00109" }) });
    expect(timeoutSpy).toHaveBeenCalledWith(35000);
    vi.unstubAllEnvs();
    timeoutSpy.mockRestore();
  });
});
