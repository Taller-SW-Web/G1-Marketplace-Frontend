import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { OrderDetailContainer } from "../../src/features/orders/OrderDetailContainer";
import { OrderProgress } from "../../src/features/orders/OrderProgress";
import { ShipmentTimeline } from "../../src/features/orders/ShipmentTimeline";
import { ShipmentTrackingContainer } from "../../src/features/orders/ShipmentTrackingContainer";

describe("order detail and shipment presentation", () => {
  afterEach(() => vi.unstubAllGlobals());
  const orderId = "PED-2026-00001";

  it("shows the raw Ventas summary and only then offers tracking", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      orderId, state: "PAGADO", total: { amount: 139.90, currency: "PEN" }, createdAt: "2026-11-26T15:00:00Z",
    })));
    render(<OrderDetailContainer orderId={orderId} />);
    expect(screen.queryByRole("link", { name: "Seguir envío" })).toBeNull();
    const tracking = await screen.findByRole("link", { name: "Seguir envío" });
    expect(tracking.getAttribute("href")).toBe("/mis-pedidos/PED-2026-00001/seguimiento");
    expect(screen.getByText(orderId)).toBeDefined();
    expect(screen.getByText("PAGADO")).toBeDefined();
    expect(screen.getByText(/139[.,]90/)).toBeDefined();
    expect(screen.getByText(/26 de noviembre de 2026/i)).toBeDefined();
  });

  it("F-030 keeps the detail snapshot through loading, error and retry without refreshing catalog", async () => {
    let resolveFirst!: (response: Response) => void;
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveFirst = resolve; }))
      .mockResolvedValueOnce(Response.json({
        orderId, state: "DESPACHADO", total: { amount: 139.90, currency: "PEN" }, createdAt: "2026-11-26T15:00:00Z",
      }));
    vi.stubGlobal("fetch", fetchMock);
    render(<OrderDetailContainer orderId={orderId} />);

    expect(screen.getByRole("status").textContent).toBe("Cargando detalle del pedido…");
    expect(screen.queryByRole("link", { name: "Seguir envío" })).toBeNull();
    await act(async () => {
      resolveFirst(Response.json({ error: { code: "ORDER_UNAVAILABLE" } }, { status: 503 }));
    });
    expect(await screen.findByRole("heading", { name: "No pudimos cargar el pedido" })).toBeDefined();
    expect(screen.queryByText(orderId)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Resumen de pago" })).toBeDefined();
    expect(screen.getByText(orderId)).toBeDefined();
    expect(screen.getByText(/139[.,]90/)).toBeDefined();
    expect(screen.getByText(/26 de noviembre de 2026/i)).toBeDefined();
    expect(screen.getByText("DESPACHADO")).toBeDefined();
    expect(screen.getByRole("link", { name: "Seguir envío" }).getAttribute("href"))
      .toBe(`/mis-pedidos/${orderId}/seguimiento`);

    const steps = within(screen.getByRole("list", { name: "Avance del pedido" })).getAllByRole("listitem");
    expect(steps.map((step) => step.className)).toEqual(["is-done", "is-done", "is-current", ""]);
    expect(within(steps[2]).getByText("Despachado")).toBeDefined();
    expect(steps[2].getAttribute("aria-current")).toBe("step");
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      `/api/orders/${orderId}`,
      `/api/orders/${orderId}`,
      `/api/orders/${orderId}/lines`,
    ]);
  });

  it("shows historical line amounts, applied discount, shipping, destination and dated progress", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({
      orderId, state: "DESPACHADO", total: { amount: 91, currency: "PEN" }, createdAt: "2026-11-26T15:00:00Z",
      payment: { subtotal: 90, discount: 11, shipping: 12 },
      delivery: { address: "Avenida de prueba 123", district: "Chorrillos", province: "Lima",
        department: "Lima", reference: "Referencia privada" },
      billing: { address: "Dirección de facturación de prueba" },
      history: [{ state: "DESPACHADO", at: "2026-11-27T15:30:00Z" }],
    })).mockResolvedValueOnce(Response.json({ data: [{
      sku: "POLO-AZUL-M", quantity: 2, description: "Polo azul", purchaseUnitPrice: { amount: 45, currency: "PEN" },
    }] })));
    render(<OrderDetailContainer orderId={orderId} />);
    const table = await screen.findByRole("table", { name: "Productos del pedido" });
    expect(within(table).getByText("Polo azul")).toBeDefined();
    expect(within(table).getByText(/45[.,]00/)).toBeDefined();
    expect(within(table).getByText(/90[.,]00/)).toBeDefined();
    expect(screen.getByText("Avenida de prueba 123, Chorrillos, Lima")).toBeDefined();
    expect(screen.queryByText(/Referencia privada|Dirección de facturación de prueba/)).toBeNull();
    expect(screen.getByText("Descuento aplicado")).toBeDefined();
    expect(screen.getByText(/12[.,]00/)).toBeDefined();
    expect(document.querySelector('time[datetime="2026-11-27T15:30:00Z"]')).not.toBeNull();
  });

  it.each([
    ["CREADO", 0],
    ["PAGADO", 0],
    ["PREPARANDO", 1],
    ["EN_PREPARACION", 1],
    ["EN_TRANSITO", 2],
    ["DESPACHADO", 2],
    ["ENTREGADO", 3],
  ] as const)("F-030 maps detail state %s to the matching progress step", (state, currentStep) => {
    render(<OrderProgress state={state} />);
    const steps = screen.getAllByRole("listitem");
    expect(steps).toHaveLength(4);
    expect(steps[currentStep].getAttribute("aria-current")).toBe("step");
    if (state === "ENTREGADO") {
      expect(steps.map((step) => step.className)).toEqual(["is-done", "is-done", "is-done", "is-done"]);
    } else {
      expect(steps[currentStep].className).toBe("is-current");
    }
  });

  it("F-030 presents an annulled state without an active shipment progress", () => {
    render(<OrderProgress state="ANULADO" />);
    expect(screen.getByRole("note").textContent).toContain("Este pedido fue anulado");
    expect(screen.queryByRole("list", { name: "Avance del pedido" })).toBeNull();
  });

  it.each([403, 404])("shows no order data or tracking link when detail returns %s", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: { code: "upstream" } }, { status })));
    render(<OrderDetailContainer orderId={orderId} />);
    await screen.findByRole("heading", { name: "Pedido no disponible" });
    expect(screen.queryByText(orderId)).toBeNull();
    expect(screen.queryByRole("link", { name: "Seguir envío" })).toBeNull();
  });

  it.each([403, 404])("shows no tracking data when opening a denied URL (%s)", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: { code: "upstream" } }, { status })));
    render(<ShipmentTrackingContainer orderId={orderId} />);
    await screen.findByRole("heading", { name: "Pedido no disponible" });
    expect(screen.queryByText(orderId)).toBeNull();
    expect(screen.queryByRole("link", { name: "Detalle" })).toBeNull();
  });

  it("shows the initial loading state until tracking is available", async () => {
    let resolveTracking!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { resolveTracking = resolve; })));
    render(<ShipmentTrackingContainer orderId={orderId} />);

    expect(screen.getByRole("status").textContent).toBe("Consultando seguimiento…");
    await act(async () => {
      resolveTracking(Response.json({ data: { state: "EN_RUTA", milestones: [] } }));
    });
    expect(await screen.findByLabelText("Estado actual: En tránsito")).toBeDefined();
  });

  it("presents tracking 202 as informational and allows a manual refresh", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
      { error: { code: "TRACKING_NOT_READY" } }, { status: 202 },
    )));
    render(<ShipmentTrackingContainer orderId={orderId} />);
    expect(await screen.findByRole("heading", { name: "El pedido aún no está en despacho" })).toBeDefined();
    expect(screen.queryByRole("heading", { name: "No pudimos consultar el seguimiento" })).toBeNull();
    expect(screen.getByRole("button", { name: "Actualizar seguimiento" })).toBeDefined();
  });

  it("starts only one refresh for two activations in one React cycle and keeps it in flight", async () => {
    let resolveRefresh!: (response: Response) => void;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { code: "TRACKING_NOT_READY" } }, { status: 202 }))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveRefresh = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    const { rerender } = render(<ShipmentTrackingContainer orderId={orderId} />);

    const refreshButton = await screen.findByRole("button", { name: "Actualizar seguimiento" });
    act(() => {
      fireEvent.click(refreshButton);
      fireEvent.click(refreshButton);
    });
    await screen.findByText("Consultando seguimiento…");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: "Actualizar seguimiento" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();

    rerender(<ShipmentTrackingContainer orderId={orderId} />);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    resolveRefresh(Response.json({ data: { state: "EN_RUTA", milestones: [] } }));
    expect(await screen.findByLabelText("Estado actual: En tránsito")).toBeDefined();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/tracking"))).toHaveLength(2);
  });

  it("offers a safe sign-in return after session expiry without showing the order id", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
      { error: { code: "UNAUTHENTICATED" } }, { status: 401 },
    )));
    render(<ShipmentTrackingContainer orderId={orderId} />);

    expect(await screen.findByRole("heading", { name: "Sesión vencida" })).toBeDefined();
    expect(screen.getByText("Tu sesión venció. Inicia sesión para volver a consultar tus pedidos.")).toBeDefined();
    expect(screen.queryByText(orderId)).toBeNull();
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    expect(screen.getByRole("link", { name: "Iniciar sesión" }).getAttribute("href")).toBe("/login?returnTo=%2Fmis-pedidos");
  });

  it("shows a 503 as recoverable and displays the timeline after manual retry", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { code: "TRACKING_UNAVAILABLE" } }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ data: { state: "DESPACHADO", milestones: [] } }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ShipmentTrackingContainer orderId={orderId} />);

    expect(await screen.findByRole("heading", { name: "No pudimos consultar el seguimiento" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByLabelText("Estado actual: Despachado")).toBeDefined();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/tracking"))).toHaveLength(2);
  });

  it("does not show tracking details or a retry action for an unavailable order", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
      { error: { code: "ORDER_NOT_AVAILABLE" } }, { status: 404 },
    )));
    render(<ShipmentTrackingContainer orderId={orderId} />);

    expect(await screen.findByRole("heading", { name: "Pedido no disponible" })).toBeDefined();
    expect(screen.getByText("No encontramos un pedido disponible para tu cuenta.")).toBeDefined();
    expect(screen.queryByText(orderId)).toBeNull();
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    expect(screen.queryByLabelText("Estado actual: Despachado")).toBeNull();
  });

  it("aborts the previous order request and ignores its stale result", async () => {
    let resolveOldRequest!: (response: Response) => void;
    let oldSignal: AbortSignal | undefined;
    const fetchMock = vi.fn()
      .mockImplementationOnce((_url: string, init: RequestInit) => {
        oldSignal = init.signal ?? undefined;
        return new Promise<Response>((resolve) => { resolveOldRequest = resolve; });
      })
      .mockResolvedValueOnce(Response.json({ data: { state: "ENTREGADO", milestones: [] } }));
    vi.stubGlobal("fetch", fetchMock);
    const { rerender } = render(<ShipmentTrackingContainer orderId="PED-OLD" />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    rerender(<ShipmentTrackingContainer orderId="PED-NEW" />);
    await screen.findByRole("heading", { name: "Entregado" });
    expect(oldSignal?.aborted).toBe(true);
    resolveOldRequest(Response.json({ data: { state: "OBSOLETO", milestones: [] } }));
    expect(screen.queryByRole("heading", { name: "OBSOLETO" })).toBeNull();
  });
  it("keeps the dispatch time on refresh, shows masked buyer contact and highlights delivery", async () => {
    const dispatchedAt = "2026-12-08T13:10:00Z";
    const deliveredAt = "2026-12-09T16:20:00Z";
    const shipment = {
      state: "DESPACHADO", estimatedDelivery: "2026-12-10",
      milestones: [{ state: "DESPACHADO", at: dispatchedAt }],
      delivery: { address: "Av. de prueba 123", district: "Chorrillos", province: "Lima" },
      maskedContact: { email: "c***@correo.com", phone: "*** *** 888" },
    };
    const refreshResponses = [
      Response.json({ data: shipment }),
      Response.json({ error: { code: "TRACKING_UNAVAILABLE" } }, { status: 503 }),
      Response.json({ data: { ...shipment, state: "ENTREGADO", milestones: [
        ...shipment.milestones, { state: "ENTREGADO", at: deliveredAt },
      ] } }),
      new Response(null, { status: 401 }),
    ];
    const fetchMock = vi.fn(async (url: string) => url.endsWith("/tracking") ? refreshResponses.shift()
      : Response.json({ data: [{ sku: "POLO", quantity: 2, description: "Polo azul" }] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ShipmentTrackingContainer orderId={orderId} />);

    expect(await screen.findByText("Polo azul")).toBeDefined();
    expect(screen.getByText("c***@correo.com · *** *** 888")).toBeDefined();
    expect(screen.getByText("Av. de prueba 123, Chorrillos, Lima")).toBeDefined();
    expect(screen.getByRole("heading", { name: "Entrega estimada" })).toBeDefined();
    const consulted = screen.getByText("Última consulta").querySelector("time")?.dateTime;
    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    expect(await screen.findByRole("alert")).toBeDefined();
    expect(screen.getByText("Última consulta").querySelector("time")?.dateTime).toBe(consulted);

    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    expect(await screen.findByRole("heading", { name: "Entregado" })).toBeDefined();
    expect(screen.getByText("Despachado", { selector: "strong" }).closest("li")?.getAttribute("aria-current")).toBeNull();
    expect(screen.getByText("Entregado", { selector: "strong" }).closest("li")?.getAttribute("aria-current")).toBe("step");
    expect(document.querySelector('time[datetime="2026-12-08T13:10:00Z"]')).not.toBeNull();
    expect(document.querySelector('.tracking-eta time[datetime="2026-12-09T16:20:00Z"]')).not.toBeNull();
    expect(screen.queryByText(/Horario de referencia/)).toBeNull();
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/lines"))).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    expect(await screen.findByRole("heading", { name: "Sesión vencida" })).toBeDefined();
    expect(screen.queryByText(/Av\. de prueba|c\*\*\*@correo\.com|Polo azul/)).toBeNull();
  });

  it("moves from preparation to the logistics view as soon as G2 creates the shipment", async () => {
    const responses = [
      Response.json({ error: { code: "TRACKING_NOT_READY" }, orderState: "EN_PREPARACION" }, { status: 202 }),
      Response.json({ data: { state: "PENDIENTE_ASIGNACION", stateLabel: "En centro de despacho", milestones: [] } }),
      Response.json({ data: { state: "ASIGNADO", stateLabel: "Asignado a repartidor", milestones: [
        { state: "PENDIENTE_ASIGNACION", label: "En centro de despacho", at: "2026-12-07T14:00:00Z" },
        { state: "ASIGNADO", label: "Asignado a repartidor", at: "2026-12-07T15:00:00Z" },
      ] } }),
    ];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/tracking")
      ? responses.shift() : Response.json({ data: [] })));
    render(<ShipmentTrackingContainer orderId="PED-TEST" />);

    expect(await screen.findByRole("heading", { name: "Tu pedido está en preparación" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    expect(await screen.findByLabelText("Estado actual: En centro de despacho")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    expect(await screen.findByLabelText("Estado actual: Asignado a repartidor")).toBeDefined();
    expect(screen.getByText("Asignado a repartidor", { selector: "strong" }).closest("li")?.getAttribute("aria-current")).toBe("step");
  });

  it.each(["both", "latest", "no-new-milestone"] as const)("refreshes after an unsuccessful delivery (%s)", async (history) => {
    const firstDeparture = { state: "EN_CAMINO", label: "En camino", at: "2026-12-07T16:00:00Z" };
    const failed = { state: "FALLIDO", label: "No entregado, regresando al centro", at: "2026-12-07T18:00:00Z" };
    const secondDeparture = { state: "EN_CAMINO", label: "En camino", at: "2026-12-09T16:00:00Z" };
    const retryMilestones = history === "both" ? [firstDeparture, failed, secondDeparture, secondDeparture]
      : history === "latest" ? [secondDeparture] : [firstDeparture, failed];
    const responses = [
      Response.json({ data: { state: "FALLIDO", stateLabel: failed.label, milestones: [firstDeparture, failed] } }),
      Response.json({ data: { state: "EN_CAMINO", stateLabel: "En camino", estimatedDelivery: "2026-12-09", milestones: retryMilestones } }),
      Response.json({ data: { state: "DEVUELTO_A_ORIGEN", stateLabel: "Devuelto a origen", milestones: [
        firstDeparture, failed, { state: "DEVUELTO_A_ORIGEN", label: "Devuelto a origen", at: "2026-12-09T19:00:00Z" },
      ] } }),
    ];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/tracking")
      ? responses.shift() : Response.json({ data: [] })));
    render(<ShipmentTrackingContainer orderId="PED-TEST" />);

    expect(await screen.findByRole("heading", { name: "No se pudo entregar" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    expect(await screen.findByLabelText("Estado actual: En camino")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "No se pudo entregar" })).toBeNull();
    expect(screen.getByText(/miércoles,? 9 de diciembre/i)).toBeDefined();
    const departures = screen.getAllByText("En camino", { selector: "strong" });
    expect(departures).toHaveLength(history === "latest" ? 1 : 2);
    const active = departures.at(-1)?.closest("li");
    expect(active?.getAttribute("aria-current")).toBe("step");
    expect(active?.querySelector("time")?.dateTime).toBe(history === "no-new-milestone" ? undefined : secondDeparture.at);
    expect(Boolean(screen.queryByText("No entregado", { selector: "strong" }))).toBe(history !== "latest");

    fireEvent.click(screen.getByRole("button", { name: "Actualizar seguimiento" }));
    expect(await screen.findByRole("heading", { name: "Despacho cerrado" })).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Entrega estimada" })).toBeNull();
    expect(screen.getByText("Devuelto al origen", { selector: "strong" }).closest("li")?.getAttribute("aria-current")).toBe("step");
  });

  it("shows the shipment timeline without exposing private source fields", () => {
    const fixtureWithExtraFields = {
      state: "DESPACHADO",
      estimatedDelivery: "2026-10-12",
      milestones: [{ state: "DESPACHADO", at: "2026-10-10T10:00:00Z", driverPhone: "5550000", latitude: -12.04, longitude: -77.03 }],
      driverName: "Synthetic Driver",
      driverPhone: "5550000",
      latitude: -12.04,
      longitude: -77.03,
      mapUrl: "https://example.invalid/map",
    };
    const { container } = render(<ShipmentTimeline {...fixtureWithExtraFields} />);
    expect(screen.getByRole("heading", { name: "Historial de despacho" })).toBeDefined();
    expect(screen.getByText("Despachado").closest("li")?.getAttribute("aria-current")).toBe("step");
    expect(document.querySelector('time[datetime="2026-10-10T10:00:00Z"]')).not.toBeNull();
    expect(container.textContent).not.toMatch(/Synthetic Driver|5550000|-12\.04|-77\.03|map/i);
    expect(container.querySelector("iframe, [data-map], [data-driver-location]")).toBeNull();
  });
});
