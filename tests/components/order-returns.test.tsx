import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrderDetailContainer } from "../../src/features/orders/OrderDetailContainer";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const order = { orderId: "PED-2026-00109", state: "ENTREGADO", total: { amount: 355, currency: "PEN" }, createdAt: "2026-12-01T18:30:00.000Z",
  history: [{ state: "ENTREGADO", at: "2026-12-09T15:00:00.000Z" }] };
const lines = [{ sku: "SKU-A", quantity: 2, description: "Zapatilla Predator", purchaseUnitPrice: { amount: 259, currency: "PEN" } },
  { sku: "SKU-B", quantity: 1, description: "Medias" }];
const eligible = { data: { eligibility: { eligible: true, deadline: "2026-12-16T15:00:00.000Z" }, returns: [] } };
const created = { returnId: "DEV-2026-0001", orderId: "PED-2026-00109", type: "CAMBIO", state: "SOLICITADA", reason: "OTRO", createdAt: "2026-12-10T10:00:00.000Z" };

type Route = (url: string, init?: RequestInit) => Response | undefined;
function mockApi(routes: Route[], state = "ENTREGADO") {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    for (const route of routes) { const response = route(url, init); if (response) return response; }
    if (url === "/api/orders/PED-2026-00109") return Response.json({ ...order, state });
    if (url.endsWith("/lines")) return Response.json({ data: lines });
    return Response.json({ error: { code: "RETURNS_UNAVAILABLE" } }, { status: 503 });
  }));
  return calls;
}
const returnsGet: (body: unknown) => Route = (body) => (url, init) =>
  url.endsWith("/returns") && !init?.method ? Response.json(body) : undefined;

describe("order returns", () => {
  beforeEach(() => { HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); }; });
  afterEach(() => vi.unstubAllGlobals());

  it("offers the button for a delivered order inside the window, with its deadline", async () => {
    mockApi([returnsGet(eligible)]);
    render(<OrderDetailContainer orderId="PED-2026-00109" returnsEnabled />);
    const button = await screen.findByRole("button", { name: "Solicitar devolución" });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByText(/hasta el/)).toBeDefined();
  });

  it("does not render the section when the feature flag is off or the order is not delivered", async () => {
    const calls = mockApi([returnsGet(eligible)]);
    const { unmount } = render(<OrderDetailContainer orderId="PED-2026-00109" returnsEnabled={false} />);
    await screen.findByText("Productos del pedido");
    expect(screen.queryByText("Devoluciones y cambios")).toBeNull();
    expect(calls.some((call) => call.url.endsWith("/returns"))).toBe(false);
    unmount();
    mockApi([returnsGet(eligible)], "DESPACHADO");
    render(<OrderDetailContainer orderId="PED-2026-00109" returnsEnabled />);
    await screen.findByText("Productos del pedido");
    expect(screen.queryByText("Devoluciones y cambios")).toBeNull();
  });

  it("explains an expired window and offers no button", async () => {
    mockApi([returnsGet({ data: { eligibility: { eligible: false, reason: "RETURN_WINDOW_EXPIRED", deadline: "2026-12-01T15:00:00.000Z" }, returns: [] } })]);
    render(<OrderDetailContainer orderId="PED-2026-00109" returnsEnabled />);
    expect(await screen.findByText(/El plazo de 7 días para solicitar una devolución venció/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Solicitar devolución" })).toBeNull();
  });

  it("requires a reason, products and evidence before sending, then registers the request", async () => {
    const calls = mockApi([
      (url, init) => url.endsWith("/returns/evidence") && init?.method === "POST"
        ? Response.json({ data: { type: "IMAGEN", url: "https://g5.test/e.png", fileName: "evidencia.png" } }, { status: 201 }) : undefined,
      (url, init) => url.endsWith("/returns") && init?.method === "POST" ? Response.json({ data: created }, { status: 201 }) : undefined,
      returnsGet(eligible),
    ]);
    render(<OrderDetailContainer orderId="PED-2026-00109" returnsEnabled />);
    const open = await screen.findByRole("button", { name: "Solicitar devolución" });
    await waitFor(() => expect((open as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(open);
    const dialog = await screen.findByRole("dialog", { name: "Solicitar devolución" });
    const send = within(dialog).getByRole("button", { name: "Enviar solicitud" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);

    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Zapatilla Predator/ }));
    fireEvent.change(within(dialog).getByLabelText("Motivo"), { target: { value: "PRODUCTO_DANADO" } });
    expect(send.disabled).toBe(true); // damaged product needs evidence
    expect(within(dialog).getByText(/obligatorio para este motivo/)).toBeDefined();

    const file = new File([new Uint8Array([1, 2, 3])], "foto.png", { type: "image/png" });
    fireEvent.change(dialog.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    await within(dialog).findByText("foto.png");
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.change(within(dialog).getByLabelText(/Cuéntanos qué pasó/), { target: { value: "  Llegó roto  " } });
    fireEvent.click(send);

    await waitFor(() => expect(calls.some((call) => call.init?.method === "POST" && call.url.endsWith("/returns"))).toBe(true));
    const request = calls.find((call) => call.init?.method === "POST" && call.url.endsWith("/returns"))!;
    expect(JSON.parse(String(request.init?.body))).toEqual({ type: "DEVOLUCION_DINERO", reason: "PRODUCTO_DANADO", description: "Llegó roto",
      items: [{ sku: "SKU-A", quantity: 1 }], evidence: [{ type: "IMAGEN", url: "https://g5.test/e.png" }] });
    expect(await screen.findByText(/Registramos tu solicitud DEV-2026-0001/)).toBeDefined();
  });

  it("shows a duplicate rejection and a lost answer as safe messages, never as success", async () => {
    mockApi([
      (url, init) => url.endsWith("/returns") && init?.method === "POST" ? Response.json({ code: "RETURN_IN_PROGRESS" }, { status: 409 }) : undefined,
      returnsGet(eligible),
    ]);
    render(<OrderDetailContainer orderId="PED-2026-00109" returnsEnabled />);
    const open = await screen.findByRole("button", { name: "Solicitar devolución" });
    await waitFor(() => expect((open as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(open);
    const dialog = await screen.findByRole("dialog", { name: "Solicitar devolución" });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Medias/ }));
    fireEvent.change(within(dialog).getByLabelText("Motivo"), { target: { value: "OTRO" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Enviar solicitud" }));
    expect(await within(dialog).findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("Ya existe una devolución en curso"));
    expect(screen.queryByText(/Registramos tu solicitud/)).toBeNull();
  });

  it("lists the returns of the order with the Postventa state and expands their history", async () => {
    mockApi([
      (url) => url.endsWith("/returns/DEV-2026-0001") ? Response.json({ data: { ...created, state: "RECHAZADA", description: "No me gustó", items: [{ productId: "p", quantity: 1 }],
        evidenceCount: 1, resolution: { decision: "RECHAZADA", resolutionType: "RECHAZO", rationale: "Fuera de garantía" },
        history: [{ state: "SOLICITADA", actor: "CLIENTE", at: "2026-12-10T10:00:00.000Z" }, { state: "RECHAZADA", actor: "GESTOR", at: "2026-12-11T09:00:00.000Z" }] } }) : undefined,
      returnsGet({ data: { eligibility: { eligible: false, reason: "RETURN_WINDOW_EXPIRED" }, returns: [{ ...created, state: "RECHAZADA" }] } }),
    ]);
    render(<OrderDetailContainer orderId="PED-2026-00109" returnsEnabled />);
    expect(await screen.findByText("DEV-2026-0001")).toBeDefined();
    expect(screen.getAllByText("Rechazada").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Ver detalle" }));
    expect(await screen.findByText("Fuera de garantía")).toBeDefined();
    expect(screen.getByText("Historial")).toBeDefined();
  });

  it("shows a retry when Postventa is unavailable instead of hiding the problem", async () => {
    mockApi([]);
    render(<OrderDetailContainer orderId="PED-2026-00109" returnsEnabled />);
    expect(await screen.findByText(/no están disponibles en este momento/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeDefined();
  });
});
