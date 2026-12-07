import { act, fireEvent, renderHook, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PostDeliveryFeedback, usePostDeliveryFeedback, type FeedbackResult, type ReasonCatalog } from "../../src/features/csat/PostDeliveryFeedback";

const catalog: ReasonCatalog = { GOOD: [], REGULAR: [], BAD: [] };
it('hides the invitation without identity or eligibility', () => {
  const submit = vi.fn();
  const view = render(<PostDeliveryFeedback orderId="one" identity={null} eligible catalog={catalog} submit={submit} />);
  expect(screen.queryByText('Evaluar entrega')).toBeNull();
  view.rerender(<PostDeliveryFeedback orderId="one" identity="A" eligible={false} catalog={catalog} submit={submit} />);
  expect(screen.queryByText('Evaluar entrega')).toBeNull();
  expect(submit).not.toHaveBeenCalled();
});
it('dismisses the list invitation for this view, while detail mode keeps its evaluation link', () => {
  const submit = vi.fn();
  const view = render(<PostDeliveryFeedback orderId="one" identity="A" eligible catalog={catalog} submit={submit} />);
  fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
  expect(screen.queryByRole('button', { name: 'Evaluar entrega' })).toBeNull();

  view.rerender(<PostDeliveryFeedback orderId="two" identity="A" eligible catalog={catalog} submit={submit} dismissible={false} />);
  expect(screen.getByRole('button', { name: 'Evaluar entrega' })).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Ahora no' })).toBeNull();
});
it('does not allow BAD without an approved reason catalog', () => {
  render(<PostDeliveryFeedback orderId="one" identity="A" eligible catalog={catalog} submit={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Evaluar entrega' }));
  fireEvent.click(screen.getByLabelText(/Mal/));
  expect(screen.getByText('Los motivos para esta evaluación aún no están configurados.')).toBeDefined();
  expect((screen.getByRole('button', { name: 'Enviar evaluación' }) as HTMLButtonElement).disabled).toBe(true);
});
it('clears incompatible reasons without deleting the comment', () => {
  const { result } = renderHook(() => usePostDeliveryFeedback(vi.fn()));
  act(() => { result.current.changeSentiment('GOOD'); result.current.setReasons(['FAST']); result.current.setComment('Mi experiencia'); });
  act(() => result.current.changeSentiment('BAD'));
  expect(result.current.reasons).toEqual([]); expect(result.current.comment).toBe('Mi experiencia');
});
it('requires a reason for BAD and counts the reason prefix in the G5 comment limit', async () => {
  const submit = vi.fn().mockResolvedValue('submitted');
  const { result } = renderHook(() => usePostDeliveryFeedback(submit));
  act(() => result.current.changeSentiment('BAD'));
  await act(async () => { await result.current.send(); });
  expect(result.current.error).toContain('al menos un motivo');
  expect(submit).not.toHaveBeenCalled();

  act(() => { result.current.setReasons(['DELAY']); result.current.setComment('x'.repeat(1000)); });
  await act(async () => { await result.current.send(); });
  expect(result.current.error).toContain('1000 caracteres');
  expect(submit).not.toHaveBeenCalled();

  const exactCommentLength = 1000 - 'Motivos: [DELAY] - '.length;
  act(() => result.current.setComment('x'.repeat(exactCommentLength)));
  await act(async () => { await result.current.send(); });
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith({ sentiment: 'BAD', reasons: ['DELAY'], comment: 'x'.repeat(exactCommentLength) }, expect.any(AbortSignal));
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
