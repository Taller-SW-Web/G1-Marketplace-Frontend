import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { OrdersHistory } from "../../src/features/orders/OrdersHistory";

const push = vi.fn();
const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
}));

const twoOrders = {
  data: [
    {
      orderId: "PED-MOCK-001",
      state: "PAGADO",
      total: { amount: 355, currency: "PEN" },
      createdAt: "2026-09-27T18:30:00.000Z",
    },
    {
      orderId: "PED-MOCK-002",
      state: "CREADO",
      total: { amount: 129.9, currency: "PEN" },
      createdAt: "2026-09-18T12:15:00.000Z",
    },
  ],
  page: { number: 0, size: 10, totalElements: 2, totalPages: 1 },
};

function mockFetch(body: unknown, init: { status?: number; source?: string } = {}) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (init.source) headers.set("x-orders-source", init.source);
  const fetchMock = vi.fn((url: string) => Promise.resolve(
    url.startsWith("/api/orders/me?")
      ? new Response(JSON.stringify(body), { status: init.status ?? 200, headers })
      : url.includes("/lines")
        ? new Response(JSON.stringify({ data: [] }), { status: 200 })
        : new Response(JSON.stringify({ data: [], page: { number: 0, size: 6, totalElements: 0, totalPages: 0 } }), { status: 200 }),
  ));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
function historyCalls(fetchMock: ReturnType<typeof mockFetch>) {
  return fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/orders/me?"));
}

describe("F-028 OrdersHistory (MOCK Hito 3)", () => {
  beforeEach(() => {
    push.mockReset();
    replace.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("muestra los pedidos del cliente y el aviso de datos MOCK", async () => {
    const fetchMock = mockFetch(twoOrders, { source: "MOCK" });
    render(<OrdersHistory initialPage={0} />);

    expect((await screen.findAllByText("PED-MOCK-001")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("PED-MOCK-002").length).toBeGreaterThan(0);
    expect(screen.getByRole("status").textContent).toBe("Datos sintéticos de prueba (MOCK)");
    expect(screen.getByText("Mostrando 1–2 de 2 pedidos")).toBeDefined();
    expect(historyCalls(fetchMock)).toHaveLength(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/orders/me?page=0&pageSize=10");
  });

  it("transición de carga: anuncia el skeleton hasta recibir la lista", async () => {
    let resolveResponse: (response: Response) => void = () => undefined;
    const pendingResponse = new Promise<Response>((resolve) => {
      resolveResponse = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(pendingResponse);
    vi.stubGlobal("fetch", fetchMock);
    render(<OrdersHistory initialPage={0} />);

    expect(screen.getByRole("status", { name: "Cargando tus pedidos" })).toBeDefined();
    resolveResponse(new Response(JSON.stringify(twoOrders), {
      status: 200,
      headers: { "Content-Type": "application/json", "x-orders-source": "MOCK" },
    }));

    expect(await screen.findAllByText("PED-MOCK-001")).toHaveLength(1);
    expect(screen.queryByRole("status", { name: "Cargando tus pedidos" })).toBe(null);
    expect(fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/api/orders/me?"))).toHaveLength(1);
  });

  it("no envía identidad del cliente desde el navegador", async () => {
    const fetchMock = mockFetch(twoOrders, { source: "MOCK" });
    render(<OrdersHistory initialPage={0} />);
    await screen.findAllByText("PED-MOCK-001");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit?];
    expect(String(url)).not.toMatch(/cliente|customer/i);
    expect(JSON.stringify(init)).not.toMatch(/cliente|customer|authorization/i);
  });

  it("no aviso MOCK cuando la fuente no es MOCK", async () => {
    mockFetch(twoOrders, { source: "REAL" });
    render(<OrdersHistory initialPage={0} />);
    await screen.findAllByText("PED-MOCK-001");
    expect(screen.queryByText(/MOCK\)/)).toBe(null);
  });

  it("enlaza el detalle de cada pedido en tabla y tarjeta", async () => {
    mockFetch(twoOrders, { source: "MOCK" });
    const { container } = render(<OrdersHistory initialPage={0} />);
    await screen.findAllByText("PED-MOCK-001");

    expect(container.querySelectorAll('a[href^="/mis-pedidos/"]').length).toBe(2);
    expect(screen.getAllByRole("link", { name: /ver detalle/i })).toHaveLength(2);
    expect(container.querySelector('a[href="/mis-pedidos/PED-MOCK-001"]')).toBeDefined();
  });

  it("lista vacía muestra estado vacío con acción hacia el catálogo", async () => {
    mockFetch(
      { data: [], page: { number: 0, size: 10, totalElements: 0, totalPages: 0 } },
      { source: "MOCK" },
    );
    render(<OrdersHistory initialPage={0} />);

    expect(await screen.findByText("Aún no has realizado pedidos")).toBeDefined();
    expect(screen.getByRole("link", { name: "Explorar catálogo" }).getAttribute("href")).toBe("/catalogo");
    expect(screen.queryByRole("table")).toBe(null);
  });

  it("paginación: muestra rango, página actual y navega con Siguiente/Anterior", async () => {
    mockFetch(
      {
        data: twoOrders.data,
        page: { number: 1, size: 2, totalElements: 5, totalPages: 3 },
      },
      { source: "MOCK" },
    );
    render(<OrdersHistory initialPage={1} />);

    expect(await screen.findByText("Mostrando 3–4 de 5 pedidos")).toBeDefined();
    expect(screen.getByText("Página 2 de 3")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(push).toHaveBeenLastCalledWith("/mis-pedidos?page=2");
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(push).toHaveBeenLastCalledWith("/mis-pedidos?page=0");
  });

  it("la meta y la paginación conservan estado y fechas al avanzar de página", async () => {
    const pagedOrders = {
      ...twoOrders,
      page: { number: 1, size: 2, totalElements: 5, totalPages: 3 },
    };
    mockFetch(pagedOrders, { source: "MOCK" });
    render(<OrdersHistory
      initialPage={1}
      initialFilters={{ state: "PAGADO", from: "2026-09-01", to: "2026-09-30" }}
    />);

    expect(await screen.findAllByText("PED-MOCK-001")).toHaveLength(1);
    expect(screen.getByText("Mostrando 3–4 de 5 pedidos")).toBeDefined();
    expect(screen.getByText("Página 2 de 3")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(push).toHaveBeenLastCalledWith(
      "/mis-pedidos?page=2&state=PAGADO&from=2026-09-01&to=2026-09-30",
    );
  });

  it("401 durante una nueva página oculta la lista anterior y ofrece login", async () => {
    const fetchMock = mockFetch(twoOrders, { source: "MOCK" });
    const unauthorized = new Response(JSON.stringify({ code: "UNAUTHENTICATED" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
    const { rerender } = render(<OrdersHistory initialPage={0} />);
    expect(await screen.findAllByText("PED-MOCK-001")).toHaveLength(1);

    fetchMock.mockImplementation((url: string) => Promise.resolve(url.startsWith("/api/orders/me?")
      ? unauthorized : new Response(JSON.stringify({ data: [] }), { status: 200 })));
    rerender(<OrdersHistory initialPage={1} />);
    expect(screen.getByRole("status", { name: "Cargando tus pedidos" })).toBeDefined();
    expect(screen.queryByText("PED-MOCK-001")).toBe(null);

    expect(await screen.findByText("Inicia sesión para consultar tus pedidos")).toBeDefined();
    expect(screen.getByText("Accede con tu cuenta para ver tu historial.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Iniciar sesión" }).getAttribute("href"))
      .toBe("/login?returnTo=%2Fmis-pedidos");
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    expect(screen.queryByText("PED-MOCK-001")).toBe(null);
    expect(screen.queryByText("Datos sintéticos de prueba (MOCK)")).toBe(null);
    expect(historyCalls(fetchMock)).toHaveLength(2);
  });

  it("página fuera de rango redirige a la última página disponible", async () => {
    mockFetch(
      { data: [], page: { number: 9, size: 10, totalElements: 12, totalPages: 2 } },
      { source: "MOCK" },
    );
    render(<OrdersHistory initialPage={9} />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/mis-pedidos?page=1"));
  });

  it("F-029 applies state and date filters from page zero without shifting the selected calendar day", async () => {
    const fetchMock = mockFetch(twoOrders, { source: "MOCK" });
    render(<OrdersHistory initialPage={0} />);
    await screen.findAllByText("PED-MOCK-001");

    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "PAGADO" } });
    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-10-10" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-10-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));

    expect(push).toHaveBeenLastCalledWith("/mis-pedidos?page=0&state=PAGADO&from=2026-10-10&to=2026-10-10");
    expect(historyCalls(fetchMock)).toHaveLength(1);
  });

  it("F-029 blocks an inverted or over-one-year range before navigation", async () => {
    const fetchMock = mockFetch(twoOrders, { source: "MOCK" });
    render(<OrdersHistory initialPage={0} />);
    await screen.findAllByText("PED-MOCK-001");

    fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-10-11" } });
    fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-10-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));

    expect(push).not.toHaveBeenCalled();
    expect(historyCalls(fetchMock)).toHaveLength(1);
    expect(screen.getByText("La fecha inicial no puede ser posterior a la fecha final.")).toBeDefined();

    fireEvent.change(screen.getByLabelText(/Desde/), { target: { value: "2025-10-01" } });
    fireEvent.change(screen.getByLabelText(/Hasta/), { target: { value: "2026-10-02" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(push).not.toHaveBeenCalled();
    expect(historyCalls(fetchMock)).toHaveLength(1);
    expect(screen.getAllByText("El rango no puede superar un año.")).toHaveLength(2);
  });

  it("F-029 explains empty filtered results and clears filters from the zero state", async () => {
    mockFetch(
      { data: [], page: { number: 0, size: 10, totalElements: 0, totalPages: 0 } },
      { source: "MOCK" },
    );
    render(<OrdersHistory initialPage={0} initialFilters={{ state: "PAGADO" }} />);

    expect(await screen.findByText("No hay pedidos con estos filtros")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(push).toHaveBeenLastCalledWith("/mis-pedidos?page=0");
  });

  it("error 503: muestra mensaje y permite reintentar", async () => {
    const fetchMock = mockFetch({ code: "ORDERS_UNAVAILABLE" }, { status: 503 });
    render(<OrdersHistory initialPage={0} />);

    expect(await screen.findByText("No pudimos cargar tus pedidos")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Iniciar sesión" })).toBeNull();
    fetchMock.mockImplementation((url: string) => Promise.resolve(url.startsWith("/api/orders/me?")
      ? new Response(JSON.stringify(twoOrders), { status: 200, headers: { "x-orders-source": "MOCK" } })
      : new Response(JSON.stringify({ data: [] }), { status: 200 })));
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect((await screen.findAllByText("PED-MOCK-001")).length).toBeGreaterThan(0);
    expect(historyCalls(fetchMock)).toHaveLength(2);
  });

  it("error 401: ofrece iniciar sesión a una persona anónima y no repite la solicitud", async () => {
    const fetchMock = mockFetch({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
    render(<OrdersHistory initialPage={0} />);
    expect(await screen.findByText("Inicia sesión para consultar tus pedidos")).toBeDefined();
    expect(screen.getByText("Accede con tu cuenta para ver tu historial.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Iniciar sesión" }).getAttribute("href"))
      .toBe("/login?returnTo=%2Fmis-pedidos");
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    expect(historyCalls(fetchMock)).toHaveLength(1);
  });

  it("respuesta con forma inesperada se trata como error, no se renderiza", async () => {
    mockFetch({ data: [{ orderId: "" }], page: {} }, { source: "MOCK" });
    render(<OrdersHistory initialPage={0} />);
    expect(await screen.findByText("No pudimos cargar tus pedidos")).toBeDefined();
  });
});
