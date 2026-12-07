import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OrderFeedback } from "@/features/csat/OrderFeedback";

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ session: { authenticated: true, user: { id: "qa-customer" } } }),
}));

afterEach(() => vi.unstubAllGlobals());

it("waits for shown before sending and preserves the draft on an uncertain result", async () => {
  const endpoint = "/api/orders/PED-2026-00109/csat";
  let acknowledge!: (response: Response) => void;
  const shown = new Promise<Response>(resolve => { acknowledge = resolve; });
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ eligible: true }))
    .mockReturnValueOnce(shown)
    .mockResolvedValueOnce(Response.json({ code: "RESULT_UNCERTAIN" }, { status: 502 }))
    .mockResolvedValueOnce(Response.json({ code: "CSAT_ALREADY_SUBMITTED" }, { status: 409 }));
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("IntersectionObserver", undefined);

  render(<OrderFeedback orderId="PED-2026-00109" />);
  fireEvent.click(await screen.findByRole("button", { name: "Evaluar" }));
  fireEvent.click(screen.getByLabelText(/Mal/));
  fireEvent.click(screen.getByLabelText("Llegó tarde"));
  const comment = screen.getByRole("textbox");
  fireEvent.change(comment, { target: { value: "El pedido llegó al día siguiente" } });
  const send = screen.getByRole<HTMLButtonElement>("button", { name: "Enviar evaluación" });
  expect(send.disabled).toBe(true);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([endpoint, `${endpoint}/shown`]);
  expect(fetcher.mock.calls[1][1].body).toBeUndefined();

  acknowledge(new Response(null, { status: 204 }));
  await waitFor(() => expect(send.disabled).toBe(false));
  fireEvent.click(send);
  expect((await screen.findByRole("alert")).textContent).toContain("Resultado por confirmar");
  expect((comment as HTMLTextAreaElement).value).toBe("El pedido llegó al día siguiente");
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(JSON.parse(fetcher.mock.calls[2][1].body).reasons).toEqual(["RETRASO"]);

  fireEvent.click(send);
  expect(await screen.findByText("Esta entrega ya tenía una evaluación registrada.")).toBeDefined();
  expect(fetcher).toHaveBeenCalledTimes(4);
});

it("keeps the invitation hidden when the order is ineligible", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ eligible: false }));
  vi.stubGlobal("fetch", fetcher);
  render(<OrderFeedback orderId="PED-2026-00110" />);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("button", { name: "Evaluar" })).toBeNull();
});

it("acknowledges the visible Evaluate action, not the surrounding invitation", async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ eligible: true }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const observe = vi.fn();
  let deliver!: (entries: Pick<IntersectionObserverEntry, "isIntersecting">[]) => void;
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("IntersectionObserver", class {
    observe = observe;
    disconnect = vi.fn();
    constructor(callback: typeof deliver) { deliver = callback; }
  });
  render(<OrderFeedback orderId="PED-2026-00109" />);
  const evaluate = await screen.findByRole("button", { name: "Evaluar" });
  expect(observe).toHaveBeenCalledWith(evaluate);
  act(() => deliver([{ isIntersecting: false }]));
  expect(fetcher).toHaveBeenCalledTimes(1);
  await act(async () => { deliver([{ isIntersecting: true }]); });
  expect(fetcher).toHaveBeenCalledTimes(2);
});
