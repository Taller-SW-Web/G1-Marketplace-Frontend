import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getReturns, POST as postReturn } from "../../src/app/api/orders/[orderId]/returns/route";
import { GET as getReturn } from "../../src/app/api/orders/[orderId]/returns/[returnId]/route";
import { POST as postEvidence } from "../../src/app/api/orders/[orderId]/returns/evidence/route";

const ctx = (orderId = "PED-2026-00109") => ({ params: Promise.resolve({ orderId }) });
const session = `g1_session=${"s".repeat(43)}`;
const body = JSON.stringify({ type: "CAMBIO", reason: "OTRO", items: [{ sku: "SKU-A", quantity: 1 }] });
const post = (path: string, init: { body?: BodyInit; headers?: Record<string, string> } = {}) =>
  new NextRequest(`http://localhost/api/orders/PED-2026-00109/${path}`, { method: "POST", ...init,
    headers: { Origin: "http://localhost", Cookie: `${session}; analytics=synthetic-only`, ...init.headers } });

describe("order returns BFF routes", () => {
  beforeEach(() => vi.stubEnv("RETURNS_UI_ENABLED", "true"));
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("answers 503 without contacting the backend when the server flag is off", async () => {
    vi.stubEnv("RETURNS_UI_ENABLED", "false");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await getReturns(new NextRequest("http://localhost/api/orders/PED-2026-00109/returns"), ctx());
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards only the session cookie when reading the overview", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { eligibility: { eligible: true }, returns: [] } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await getReturns(new NextRequest("http://localhost/api/orders/PED-2026-00109/returns", { headers: { Cookie: `${session}; analytics=synthetic-only` } }), ctx());
    expect(response.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://127.0.0.1:10000/api/v1/orders/PED-2026-00109/returns");
    expect(init.headers).toMatchObject({ Cookie: session });
    expect(JSON.stringify(init)).not.toMatch(/analytics|authorization/i);
  });

  it("rejects malformed ids, tokens in the browser request and queries before contacting the backend", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await getReturns(new NextRequest("http://localhost/api/orders/x/returns"), ctx("../etc"))).status).toBe(400);
    expect((await getReturns(new NextRequest("http://localhost/api/orders/PED-2026-00109/returns", { headers: { Authorization: "Bearer synthetic" } }), ctx())).status).toBe(403);
    expect((await getReturns(new NextRequest("http://localhost/api/orders/PED-2026-00109/returns?clienteId=x"), ctx())).status).toBe(403);
    expect((await getReturn(new NextRequest("http://localhost/api/orders/PED-2026-00109/returns/bad"),
      { params: Promise.resolve({ orderId: "PED-2026-00109", returnId: "bad" }) })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates a return same-origin, relaying the JSON body and the BFF status (409 stays 409)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "RETURN_IN_PROGRESS" }), { status: 409 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await postReturn(post("returns", { body, headers: { "Content-Type": "application/json" } }), ctx());
    expect(response.status).toBe(409);
    expect(response.headers.get("Content-Type")).toBe("application/problem+json");
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://127.0.0.1:10000/api/v1/orders/PED-2026-00109/returns");
    expect(init).toMatchObject({ method: "POST", body });
    expect(init.headers).toMatchObject({ Cookie: session, Origin: "http://localhost", "Content-Type": "application/json" });
  });

  it("rejects cross-site and non-JSON creation attempts", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await postReturn(post("returns", { body, headers: { "Content-Type": "application/json", Origin: "https://untrusted.example" } }), ctx())).status).toBe(403);
    expect((await postReturn(post("returns", { body, headers: { "Content-Type": "text/plain" } }), ctx())).status).toBe(400);
    expect((await postReturn(post("returns", { body: "", headers: { "Content-Type": "application/json" } }), ctx())).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("turns an unreadable backend answer into a safe 503", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>gateway error</html>", { status: 502 })));
    const response = await getReturns(new NextRequest("http://localhost/api/orders/PED-2026-00109/returns"), ctx());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("gateway");
  });

  describe("evidence upload", () => {
    const upload = (file: File) => { const form = new FormData(); form.append("file", file); return post("returns/evidence", { body: form }); };
    it("accepts an image and forwards only the file part under a neutral name", async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { type: "IMAGEN", url: "https://g5.test/e.png" } }), { status: 201 }));
      vi.stubGlobal("fetch", fetchMock);
      const response = await postEvidence(upload(new File([new Uint8Array([1, 2, 3])], "foto-de-ana.png", { type: "image/png" })), ctx());
      expect(response.status).toBe(201);
      const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
      expect(url.toString()).toBe("http://127.0.0.1:10000/api/v1/orders/PED-2026-00109/returns/evidence");
      const sent = (init.body as FormData).get("file") as File;
      expect(sent.name).toBe("evidencia");
      expect(init.headers).toMatchObject({ Cookie: session, Origin: "http://localhost" });
      expect(JSON.stringify(init.headers)).not.toMatch(/content-type/i);
    });
    it.each([
      ["unsupported type", new File(["<script>"], "x.html", { type: "text/html" })],
      ["empty file", new File([], "x.png", { type: "image/png" })],
      ["over 4 MB", new File([new Uint8Array(4 * 1024 * 1024 + 1)], "x.png", { type: "image/png" })],
    ])("rejects %s without contacting the backend", async (_name, file) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      expect((await postEvidence(upload(file), ctx())).status).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    });
    it("rejects a body that is not multipart", async () => {
      vi.stubGlobal("fetch", vi.fn());
      expect((await postEvidence(post("returns/evidence", { body, headers: { "Content-Type": "application/json" } }), ctx())).status).toBe(400);
    });
  });
});
