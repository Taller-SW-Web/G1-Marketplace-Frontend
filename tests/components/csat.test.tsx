import { act, cleanup, fireEvent, renderHook, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PostDeliveryFeedback, usePostDeliveryFeedback, type FeedbackResult, type ReasonCatalog } from "../../src/features/csat/PostDeliveryFeedback";
import { OrderDeliveryFeedback } from "../../src/features/csat/OrderDeliveryFeedback";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const catalog: ReasonCatalog = { GOOD: [], REGULAR: [], BAD: [] };
it('hides the invitation without identity or eligibility', () => {
  const submit = vi.fn();
  const view = render(<PostDeliveryFeedback orderId="one" identity={null} eligible catalog={catalog} submit={submit} />);
  expect(screen.queryByText('Evaluar entrega')).toBeNull();
  view.rerender(<PostDeliveryFeedback orderId="one" identity="A" eligible={false} catalog={catalog} submit={submit} />);
  expect(screen.queryByText('Evaluar entrega')).toBeNull();
  expect(submit).not.toHaveBeenCalled();
});
it('clears incompatible reasons without deleting the comment', () => {
  const { result } = renderHook(() => usePostDeliveryFeedback(vi.fn()));
  act(() => { result.current.changeSentiment('GOOD'); result.current.setReasons(['FAST']); result.current.setComment('Mi experiencia'); });
  act(() => result.current.changeSentiment('BAD'));
  expect(result.current.reasons).toEqual([]); expect(result.current.comment).toBe('Mi experiencia');
});
it('retains the draft on a failed send and never retries automatically', async () => {
  const submit = vi.fn().mockRejectedValue(new Error('provider-private-detail'));
  const { result } = renderHook(() => usePostDeliveryFeedback(submit));
  act(() => { result.current.changeSentiment('REGULAR'); result.current.setComment('Conservar'); });
  await act(async () => { await result.current.send(); });
  expect(result.current.state).toBe('editing'); expect(result.current.comment).toBe('Conservar');
  expect(result.current.error).not.toContain('provider-private-detail'); expect(submit).toHaveBeenCalledTimes(1);
});
it.each(['submitted', 'duplicate', 'ineligible'] as const)('accepts the explicit result %s and clears private text', async outcome => {
  const { result } = renderHook(() => usePostDeliveryFeedback(async () => outcome));
  act(() => { result.current.changeSentiment('GOOD'); result.current.setComment('Privado'); });
  await act(async () => { await result.current.send(); });
  expect(result.current.state).toBe(outcome); expect(result.current.comment).toBe('');
});
it('blocks concurrent sends and ignores an aborted response after clearing', async () => {
  let finish!: (value: FeedbackResult) => void;
  const submit = vi.fn(() => new Promise<FeedbackResult>(resolve => { finish = resolve; }));
  const { result } = renderHook(() => usePostDeliveryFeedback(submit));
  act(() => result.current.changeSentiment('GOOD'));
  let first!: Promise<void>;
  act(() => { first = result.current.send(); void result.current.send(); });
  expect(submit).toHaveBeenCalledTimes(1);
  act(() => result.current.clear());
  await act(async () => { finish('submitted'); await first; });
  expect(result.current.state).toBe('editing'); expect(result.current.sentiment).toBeUndefined();
});

it('notifies onShown once when eligible invitation becomes visible', () => {
  const onShown = vi.fn();
  const view = render(<PostDeliveryFeedback orderId="PED-2026-00109" identity="A" eligible={false} catalog={catalog} submit={vi.fn()} onShown={onShown} />);
  expect(onShown).not.toHaveBeenCalled();
  view.rerender(<PostDeliveryFeedback orderId="PED-2026-00109" identity="A" eligible={true} catalog={catalog} submit={vi.fn()} onShown={onShown} />);
  expect(onShown).toHaveBeenCalledTimes(1);
  view.rerender(<PostDeliveryFeedback orderId="PED-2026-00109" identity="A" eligible={true} catalog={catalog} submit={vi.fn()} onShown={onShown} />);
  expect(onShown).toHaveBeenCalledTimes(1);
});

it('checks CSAT eligibility and marks shown only for delivered orders', async () => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/csat')) return Response.json({ eligible: true }, { status: 200 });
    if (url.endsWith('/csat/shown')) return new Response(null, { status: 204 });
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);

  const view = render(<OrderDeliveryFeedback orderId="PED-2026-00109" orderState="EN_TRANSITO" />);
  expect(fetchMock).not.toHaveBeenCalled();

  view.rerender(<OrderDeliveryFeedback orderId="PED-2026-00109" orderState="ENTREGADO" />);
  expect(await screen.findByText('Evaluar entrega')).toBeTruthy();

  await waitFor(() => {
    expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/orders/PED-2026-00109/csat')).toBe(true);
    expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/orders/PED-2026-00109/csat/shown')).toBe(true);
  });
});

it('hides invitation when GET /csat returns eligible=false', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ eligible: false }, { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);

  render(<OrderDeliveryFeedback orderId="PED-2026-00110" orderState="ENTREGADO" />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(screen.queryByText('Evaluar entrega')).toBeNull();
});

it('blocks submission until POST /csat/shown returns 2xx (delayed /shown)', async () => {
  let resolveShown!: (value: Response) => void;
  const shownPromise = new Promise<Response>((resolve) => { resolveShown = resolve; });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/csat')) return Response.json({ eligible: true }, { status: 200 });
    if (url.endsWith('/csat/shown')) return shownPromise;
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);

  render(<OrderDeliveryFeedback orderId="PED-2026-00111" orderState="ENTREGADO" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Evaluar entrega' }));
  fireEvent.click(screen.getByLabelText(/Bien/i));

  const submitBtn = screen.getByRole('button', { name: 'Enviar evaluación' });
  expect(submitBtn.hasAttribute('disabled')).toBe(true);
  expect(screen.getByText(/Confirmando disponibilidad/i)).toBeTruthy();

  await act(async () => {
    resolveShown(new Response(null, { status: 204 }));
  });
  await waitFor(() => expect(submitBtn.hasAttribute('disabled')).toBe(false));
});

it('surfaces an explicit error and keeps submit disabled when POST /csat/shown fails, allowing retry', async () => {
  let shownCalls = 0;
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/csat')) return Response.json({ eligible: true }, { status: 200 });
    if (url.endsWith('/csat/shown')) {
      shownCalls += 1;
      return shownCalls === 1
        ? Response.json({ code: 'CSAT_UNAVAILABLE' }, { status: 503 })
        : new Response(null, { status: 204 });
    }
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);

  render(<OrderDeliveryFeedback orderId="PED-2026-00112" orderState="ENTREGADO" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Evaluar entrega' }));
  fireEvent.click(screen.getByLabelText(/Bien/i));

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('No pudimos confirmar la disponibilidad de la evaluación');
  const submitBtn = screen.getByRole('button', { name: 'Enviar evaluación' });
  expect(submitBtn.hasAttribute('disabled')).toBe(true);

  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await waitFor(() => expect(submitBtn.hasAttribute('disabled')).toBe(false));
  expect(screen.queryByRole('alert')).toBeNull();
});
