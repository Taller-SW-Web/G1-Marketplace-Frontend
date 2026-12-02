import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderShipmentUpdateEmail, type ShipmentEmailPayload, type ShipmentEmailRenderInput } from "../../src/features/orders/email-templates";

const orderId = "PED-2026-00021";
const baseInput: ShipmentEmailRenderInput = {
  payload: {
    orderId,
    stateLabel: "Despachado",
    occurredAt: "2026-11-26T15:00:00.000Z",
    estimatedDelivery: "2026-11-29",
    publicMessage: "Tu pedido continúa en camino.",
  },
  trackingUrl: `http://127.0.0.1:3000/mis-pedidos/${orderId}/seguimiento`,
  supportUrl: "http://127.0.0.1:3000/ayuda",
};

describe("server-only C-002 shipment email renderer", () => {
  beforeEach(() => vi.stubEnv("G1_WEB_ORIGIN", "http://127.0.0.1:3000"));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("renders deterministic, responsive HTML and equivalent plain text with the safe tracking CTA", () => {
    const first = renderShipmentUpdateEmail(baseInput);
    const second = renderShipmentUpdateEmail(baseInput);

    expect(first).toEqual(second);
    expect(first.subject).toBe(`Actualización de tu pedido ${orderId}: Despachado`);
    expect(first.html).toContain("<html lang=\"es\">");
    expect(first.html).toContain("name=\"viewport\"");
    expect(first.html).toContain("max-width:600px");
    expect(first.html).toContain("Tu pedido tiene una actualización");
    expect(first.html).toContain("Entrega estimada:");
    expect(first.html).toContain(`href="${baseInput.trackingUrl}"`);
    expect(first.html).toContain(`href="${baseInput.supportUrl}"`);
    expect(first.html).not.toMatch(/<script\b|<img\b|<iframe\b/i);
    expect(first.text).toContain(`Pedido: ${orderId}`);
    expect(first.text).toContain("Estado: Despachado");
    expect(first.text).toContain("Entrega estimada:");
    expect(first.text).toContain(`Ver seguimiento: ${baseInput.trackingUrl}`);
    expect(first.text).toContain(`Ayuda: ${baseInput.supportUrl}`);
  });

  it("preserves the calendar day of a date-only estimated delivery", () => {
    const result = renderShipmentUpdateEmail(baseInput);

    expect(result.html).toContain("29 de noviembre de 2026");
    expect(result.text).toContain("29 de noviembre de 2026");
  });

  it("escapes dynamic HTML and ignores extra private fields outside the typed payload", () => {
    const payload = {
      ...baseInput.payload,
      publicMessage: "<script>alert(1)</script>",
      driverPhone: "555-000-1234",
      driverName: "Fixture Driver",
      latitude: -12.04,
      longitude: -77.03,
      authToken: "fixture-secret-not-for-output",
    } as ShipmentEmailPayload;
    const result = renderShipmentUpdateEmail({ ...baseInput, payload });

    expect(result.html).toContain("&lt;script&gt;");
    expect(result.html).not.toContain("<script>");
    for (const privateValue of ["555-000-1234", "Fixture Driver", "-12.04", "-77.03", "fixture-secret-not-for-output"]) {
      expect(result.html).not.toContain(privateValue);
      expect(result.text).not.toContain(privateValue);
    }
  });

  it("omits the estimate when no delivery date was provided", () => {
    const payload = { ...baseInput.payload, estimatedDelivery: undefined };
    const result = renderShipmentUpdateEmail({ ...baseInput, payload });
    expect(result.html).not.toContain("Entrega estimada:");
    expect(result.text).not.toContain("Entrega estimada:");
  });

  it("renders the delivered state in text without inventing an estimated date", () => {
    const payload = { ...baseInput.payload, stateLabel: "Entregado", estimatedDelivery: undefined };
    const result = renderShipmentUpdateEmail({ ...baseInput, payload });
    expect(result.html).toContain("Estado:</strong> Entregado");
    expect(result.text).toContain("Estado: Entregado");
    expect(result.html).not.toContain("Entrega estimada:");
    expect(result.text).not.toContain("Entrega estimada:");
  });

  it.each([
    ["external tracking origin", "https://evil.example/mis-pedidos/PED-2026-00021/seguimiento", baseInput.supportUrl],
    ["wrong tracking path", "http://127.0.0.1:3000/mis-pedidos/PED-2026-00022/seguimiento", baseInput.supportUrl],
    ["tracking query", `${baseInput.trackingUrl}?token=fixture`, baseInput.supportUrl],
    ["support external origin", baseInput.trackingUrl, "https://evil.example/ayuda"],
  ])("rejects unsafe %s", (_caseName, trackingUrl, supportUrl) => {
    expect(() => renderShipmentUpdateEmail({ ...baseInput, trackingUrl, supportUrl })).toThrow();
  });

  it("rejects subject injection and malformed dates before rendering", () => {
    expect(() => renderShipmentUpdateEmail({
      ...baseInput,
      payload: { ...baseInput.payload, stateLabel: "Despachado\r\nBcc: fixture-value" },
    })).toThrow("Invalid email state label");
    expect(() => renderShipmentUpdateEmail({
      ...baseInput,
      payload: { ...baseInput.payload, occurredAt: "not-a-date" },
    })).toThrow("Invalid shipment email date");
  });

  it("does not issue browser or provider requests", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderShipmentUpdateEmail(baseInput);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
