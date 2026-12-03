import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { OrderDetailContainer } from "../../src/features/orders/OrderDetailContainer";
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
    expect(screen.queryByRole("link", { name: "Ver seguimiento" })).toBeNull();
    const tracking = await screen.findByRole("link", { name: "Ver seguimiento" });
    expect(tracking.getAttribute("href")).toBe("/mis-pedidos/PED-2026-00001/seguimiento");
    expect(screen.getByText(orderId)).toBeDefined();
    expect(screen.getByText("PAGADO")).toBeDefined();
    expect(screen.getByText(/139[.,]90/)).toBeDefined();
    expect(screen.getByText(/26 de noviembre de 2026/i)).toBeDefined();
  });

  it.each([403, 404])("shows no order data or tracking link when detail returns %s", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: { code: "upstream" } }, { status })));
    render(<OrderDetailContainer orderId={orderId} />);
    await screen.findByRole("heading", { name: "Pedido no disponible" });
    expect(screen.queryByText(orderId)).toBeNull();
    expect(screen.queryByRole("link", { name: "Ver seguimiento" })).toBeNull();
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
    expect(await screen.findByRole("heading", { name: "EN RUTA" })).toBeDefined();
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
    expect(await screen.findByRole("heading", { name: "EN RUTA" })).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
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

  it("shows a 503 as recoverable and reloads the same order on manual retry", async () => {
    const trackingPath = `/api/orders/${orderId}/tracking`;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { code: "TRACKING_UNAVAILABLE" } }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ data: {
        state: "EN_TRANSITO",
        milestones: [{ state: "DESPACHADO", at: "2026-11-29T10:00:00Z" }],
      } }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ShipmentTrackingContainer orderId={orderId} />);

    expect(await screen.findByRole("heading", { name: "No pudimos consultar el seguimiento" })).toBeDefined();
    expect(screen.getByText("No pudimos cargar el seguimiento. Inténtalo nuevamente.")).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(trackingPath);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("heading", { name: "EN TRÁNSITO" })).toBeDefined();
    expect(screen.getByText("Historial del envío")).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(trackingPath);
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
    expect(screen.queryByRole("heading", { name: "DESPACHADO" })).toBeNull();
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
    await screen.findByRole("heading", { name: "ENTREGADO" });
    expect(oldSignal?.aborted).toBe(true);
    resolveOldRequest(Response.json({ data: { state: "OBSOLETO", milestones: [] } }));
    expect(screen.queryByRole("heading", { name: "OBSOLETO" })).toBeNull();
  });
  it("shows the shipment timeline and public estimated date", () => {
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
    expect(screen.getByRole("heading", { name: "DESPACHADO" })).toBeDefined();
    expect(screen.getByText("Entrega estimada:")).toBeDefined();
    expect(screen.getAllByText("DESPACHADO")).toHaveLength(2);
    expect(document.querySelector('time[datetime="2026-10-10T10:00:00Z"]')).not.toBeNull();
    expect(container.textContent).not.toMatch(/Synthetic Driver|5550000|-12\.04|-77\.03|map/i);
    expect(container.querySelector("iframe, [data-map], [data-driver-location]")).toBeNull();
  });
});
