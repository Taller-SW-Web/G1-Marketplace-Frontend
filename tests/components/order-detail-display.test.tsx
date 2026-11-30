import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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

  it("offers retry after tracking 503 and reloads the same order", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { code: "TRACKING_UNAVAILABLE" } }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ data: {
        state: "EN_TRANSITO",
        milestones: [{ state: "DESPACHADO", at: "2026-11-29T10:00:00Z" }],
      } }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ShipmentTrackingContainer orderId={orderId} />);

    await screen.findByRole("heading", { name: "No pudimos consultar el seguimiento" });
    expect(screen.getByText("No pudimos cargar el seguimiento. Inténtalo nuevamente.")).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`/api/orders/${orderId}/tracking`);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    await screen.findByRole("heading", { name: "EN TRÁNSITO" });
    expect(screen.getByText("Historial del envío")).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(`/api/orders/${orderId}/tracking`);
  });

  it("shows the shipment timeline and public estimated date", () => {
    render(<ShipmentTimeline
      state="DESPACHADO"
      estimatedDelivery="2026-10-12"
      milestones={[{ state: "DESPACHADO", at: "2026-10-10T10:00:00Z" }]}
    />);
    expect(screen.getByRole("heading", { name: "DESPACHADO" })).toBeDefined();
    expect(screen.getByText("Entrega estimada:")).toBeDefined();
    expect(screen.getAllByText("DESPACHADO")).toHaveLength(2);
    expect(document.querySelector('time[datetime="2026-10-10T10:00:00Z"]')).not.toBeNull();
  });
});
