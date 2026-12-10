import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrderDetailContainer } from "../../src/features/orders/OrderDetailContainer";
import { OrderList } from "../../src/features/orders/OrderList";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const order = {
  orderId: "PED-MOCK-001",
  state: "DESPACHADO",
  total: { amount: 355, currency: "PEN" },
  createdAt: "2026-09-27T18:30:00.000Z",
};

// Route product reads separately so these assertions track the detail and reorder calls.
function mockDetailFetch(fetchMock: (url: string, init?: RequestInit) => unknown) {
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => url.endsWith("/lines")
    ? Promise.resolve(Response.json({ data: [] }))
    : fetchMock(url, init));
}

describe("F-031 order detail reorder", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
    push.mockReset();
  });

  it("posts to the same-origin BFF and presents only the confirmed partial result", async () => {
    vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValue("33333333-3333-4333-8333-333333333333") });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(order), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        cartId: "cart-fixture", version: 4,
        added: [{ sku: "SKU-AVAILABLE", quantity: 2 }],
        adjustments: [{ sku: "SKU-RETIRED", reason: "NOT_AVAILABLE" }],
      } }), { status: 200 }));
    mockDetailFetch(fetchMock);
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    fireEvent.click(await screen.findByRole("button", { name: "Agregar productos al carrito" }));
    expect(await screen.findByRole("dialog", { name: "Resultado parcial del reordenado" })).toBeDefined();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/orders/PED-MOCK-001/reorder");
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "POST", cache: "no-store" });
    expect(fetchMock.mock.calls[1][1].headers).toEqual({ "Idempotency-Key": "33333333-3333-4333-8333-333333333333" });
    fireEvent.click(screen.getByRole("button", { name: "Ver carrito" }));
    expect(push).toHaveBeenCalledWith("/carrito");
  });

  it("lets the buyer attempt reorder from a created order detail", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...order, state: "CREADO" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        cartId: "cart-fixture", version: 4,
        added: [], adjustments: [{ sku: "SKU-PENDING", reason: "COMMERCE_DATA_UNAVAILABLE" }],
      } }), { status: 200 }));
    mockDetailFetch(fetchMock);
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    fireEvent.click(await screen.findByRole("button", { name: "Agregar productos al carrito" }));
    expect(await screen.findByRole("dialog", { name: "No se agregaron productos" })).toBeDefined();
    expect(screen.getByText(/No se pudo confirmar su disponibilidad\. No se agregó\./)).toBeDefined();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/orders/PED-MOCK-001/reorder");
  });

  it("reuses the action key after a timeout so a retry cannot double-add", async () => {
    vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValue("44444444-4444-4444-8444-444444444444") });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(order), { status: 200 }))
      .mockRejectedValueOnce(new Error("synthetic timeout"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        cartId: "cart-fixture", version: 5, added: [{ sku: "SKU-A", quantity: 1 }], adjustments: [],
      } }), { status: 200 }));
    mockDetailFetch(fetchMock);
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    fireEvent.click(await screen.findByRole("button", { name: "Agregar productos al carrito" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/revisa el carrito/i);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Agregar productos al carrito" }));
    expect(await screen.findByRole("dialog", { name: "Productos agregados al carrito" })).toBeDefined();
    const firstKey = fetchMock.mock.calls[1][1].headers["Idempotency-Key"];
    const retryKey = fetchMock.mock.calls[2][1].headers["Idempotency-Key"];
    expect(retryKey).toBe(firstKey);
  });

  it("does not POST when the attempt key cannot be persisted, then allows an explicit retry after storage recovers", async () => {
    const attemptKey = "88888888-8888-4888-8888-888888888888";
    vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValue(attemptKey) });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(order), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        cartId: "cart-fixture", version: 8, added: [{ sku: "SKU-A", quantity: 1 }], adjustments: [],
      } }), { status: 200 }));
    mockDetailFetch(fetchMock);
    const setItem = vi.spyOn(window.sessionStorage, "setItem")
      .mockImplementationOnce(() => { throw new DOMException("storage disabled", "SecurityError"); });
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    fireEvent.click(await screen.findByRole("button", { name: "Agregar productos al carrito" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/no se envió la solicitud.*habilita el almacenamiento de sesión/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("marketplace:reorder-attempt:PED-MOCK-001")).toBeNull();

    setItem.mockRestore();
    fireEvent.click(screen.getByRole("button", { name: "Agregar productos al carrito" }));
    expect(await screen.findByRole("dialog", { name: "Productos agregados al carrito" })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].headers["Idempotency-Key"]).toBe(attemptKey);
    expect(window.sessionStorage.getItem("marketplace:reorder-attempt:PED-MOCK-001")).toBeNull();
  });

  it("fails closed without POST when session storage contains an invalid attempt key", async () => {
    window.sessionStorage.setItem("marketplace:reorder-attempt:PED-MOCK-001", "not-a-uuid");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(order), { status: 200 }));
    mockDetailFetch(fetchMock);
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    fireEvent.click(await screen.findByRole("button", { name: "Agregar productos al carrito" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/no enviaremos otra solicitud para evitar duplicados/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("marketplace:reorder-attempt:PED-MOCK-001")).toBe("not-a-uuid");
  });

  it("fails closed without writing or POST when session storage cannot be read", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(order), { status: 200 }));
    mockDetailFetch(fetchMock);
    const getItem = vi.spyOn(window.sessionStorage, "getItem")
      .mockImplementationOnce(() => { throw new DOMException("storage unavailable", "SecurityError"); });
    const setItem = vi.spyOn(window.sessionStorage, "setItem");
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    fireEvent.click(await screen.findByRole("button", { name: "Agregar productos al carrito" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/no se envió la solicitud porque no pudimos leer/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(setItem).not.toHaveBeenCalled();

    getItem.mockRestore();
    setItem.mockRestore();
  });

  it("keeps the same key when a timed-out attempt is retried from the order list view", async () => {
    vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValue("77777777-7777-4777-8777-777777777777") });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(order), { status: 200 }))
      .mockRejectedValueOnce(new Error("synthetic response lost after commit"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        cartId: "cart-fixture", version: 7, added: [{ sku: "SKU-A", quantity: 1 }], adjustments: [],
      } }), { status: 200 }));
    mockDetailFetch(fetchMock);

    const detail = render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);
    fireEvent.click(await screen.findByRole("button", { name: "Agregar productos al carrito" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/revisa el carrito/i);
    const firstKey = fetchMock.mock.calls[1][1].headers["Idempotency-Key"];

    detail.unmount();
    fetchMock.mockImplementation((url: string) => url.includes("/lines")
      ? Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 }))
      : url.includes("/api/catalog/")
        ? Promise.resolve(new Response(JSON.stringify({ data: [], page: { number: 0, size: 6, totalElements: 0, totalPages: 0 } }), { status: 200 }))
        : Promise.resolve(new Response(JSON.stringify({ data: {
          cartId: "cart-fixture", version: 7, added: [{ sku: "SKU-A", quantity: 1 }], adjustments: [],
        } }), { status: 200 })));
    render(<OrderList orders={[order]} reorderEnabled />);
    const listActions = screen.getAllByRole("button", { name: "Agregar productos del pedido PED-MOCK-001 al carrito" });
    fireEvent.click(listActions[0]);

    expect(await screen.findByRole("dialog", { name: "Productos agregados al carrito" })).toBeDefined();
    const reorderCalls = fetchMock.mock.calls.filter(call => String(call[0]).includes("/reorder"));
    expect(reorderCalls).toHaveLength(2);
    expect(reorderCalls[1][1].headers["Idempotency-Key"]).toBe(firstKey);
  });

  it("does not auto-retry an upstream 503 and keeps the key for an explicit retry", async () => {
    vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValue("66666666-6666-4666-8666-666666666666") });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(order), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "REORDER_UNAVAILABLE" } }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        cartId: "cart-fixture", version: 6, added: [{ sku: "SKU-A", quantity: 1 }], adjustments: [],
      } }), { status: 200 }));
    mockDetailFetch(fetchMock);
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    fireEvent.click(await screen.findByRole("button", { name: "Agregar productos al carrito" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/revisa el carrito/i);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Agregar productos al carrito" }));
    expect(await screen.findByRole("dialog", { name: "Productos agregados al carrito" })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][1].headers["Idempotency-Key"])
      .toBe(fetchMock.mock.calls[1][1].headers["Idempotency-Key"]);
  });

  it("keeps the feature hidden unless the server enables the flag", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(order), { status: 200 })));
    render(<OrderDetailContainer orderId="PED-MOCK-001" />);
    await screen.findByRole("heading", { name: "Detalle del pedido" });
    expect(screen.queryByRole("button", { name: "Agregar productos al carrito" })).toBeNull();
  });

  it("prevents a double click from starting a second reorder request", async () => {
    let resolveRequest: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(order), { status: 200 }))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveRequest = resolve; }));
    mockDetailFetch(fetchMock);
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    const action = await screen.findByRole("button", { name: "Agregar productos al carrito" });
    fireEvent.click(action);
    fireEvent.click(action);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((screen.getByRole("button", { name: "Agregando productos al carrito" }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      resolveRequest?.(new Response(JSON.stringify({ data: {
        cartId: "cart-fixture", version: 4, added: [{ sku: "SKU-A", quantity: 1 }], adjustments: [],
      } }), { status: 200 }));
    });
    expect(await screen.findByRole("dialog", { name: "Productos agregados al carrito" })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows recovery for unauthorized and cart-conflict responses", async () => {
    vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValue("55555555-5555-4555-8555-555555555555") });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(order), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED" } }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "UNAUTHORIZED" } }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "CART_CONFLICT" } }), { status: 409 }));
    mockDetailFetch(fetchMock);
    render(<OrderDetailContainer orderId="PED-MOCK-001" reorderEnabled />);

    const action = await screen.findByRole("button", { name: "Agregar productos al carrito" });
    fireEvent.click(action);
    expect(await screen.findByText("Inicia sesión para volver a agregar estos productos.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Iniciar sesión" }).getAttribute("href"))
      .toBe("/login?returnTo=%2Fmis-pedidos%2FPED-MOCK-001");

    fireEvent.click(screen.getByRole("button", { name: "Agregar productos al carrito" }));
    expect(await screen.findByText("Inicia sesión para volver a agregar estos productos.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Iniciar sesión" })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Agregar productos al carrito" }));
    expect(await screen.findByText("El carrito cambió. Actualízalo e inténtalo nuevamente.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Revisar carrito" }));
    expect(push).toHaveBeenCalledWith("/carrito");
  });
});
