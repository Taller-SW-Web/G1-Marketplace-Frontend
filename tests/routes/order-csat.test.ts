// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "../../src/app/api/orders/[orderId]/csat/route";
import { POST as SHOWN } from "../../src/app/api/orders/[orderId]/csat/shown/route";

const origin = "https://web.example";
const orderId = "PED-2026-00109";
const session = `__Host-g1_session=${"a".repeat(43)}`;
const endpoint = `/api/orders/${orderId}/csat`;
const context = { params: Promise.resolve({ orderId }) };

beforeEach(() => {
  vi.stubEnv("CSAT_UI_ENABLED", "true");
  vi.stubEnv("MARKETPLACE_API_URL", "https://marketplace.example");
  vi.stubEnv("MARKETPLACE_API_BASE_PATH", "/api/v1");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("projects eligibility and forwards the established session", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ eligible: true, internal: "private" }));
  vi.stubGlobal("fetch", fetcher);
  const response = await GET(new NextRequest(origin + endpoint, { headers: { Cookie: session } }), context);
  expect(await response.json()).toEqual({ eligible: true });
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(String(fetcher.mock.calls[0][0])).toBe(`https://marketplace.example/api/v1/orders/${orderId}/csat`);
  expect(fetcher.mock.calls[0][1].headers.Cookie).toBe(session);
});

it("acknowledges shown without a body and preserves the upstream 204", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetcher);
  const request = new NextRequest(origin + endpoint + "/shown", { method: "POST", headers: { Origin: origin, Cookie: session } });
  expect((await SHOWN(request, context)).status).toBe(204);
  expect(fetcher.mock.calls[0][1]).toMatchObject({ method: "POST", body: undefined });
});

it("rejects an invalid BAD draft before the upstream call and propagates an uncertain submission", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ code: "RESULT_UNCERTAIN" }, { status: 502 }));
  vi.stubGlobal("fetch", fetcher);
  const submit = (reasons: string[]) => POST(new NextRequest(origin + endpoint, {
    method: "POST", headers: { Origin: origin, Cookie: session },
    body: JSON.stringify({ sentiment: "BAD", reasons, comment: "" }),
  }), context);
  expect((await submit([])).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
  const response = await submit(["RETRASO"]);
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ code: "RESULT_UNCERTAIN" });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
