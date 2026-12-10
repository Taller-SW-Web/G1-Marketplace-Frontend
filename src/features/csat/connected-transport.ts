import type { FeedbackDraft, FeedbackResult } from './PostDeliveryFeedback';

const INELIGIBLE_CODES = new Set(['ORDER_FORBIDDEN', 'ORDER_NOT_AVAILABLE', 'PROMPT_NOT_ELIGIBLE', 'ORDER_NOT_DELIVERED']);

async function parseSubmitResponse(response: Response): Promise<FeedbackResult> {
  if (response.status === 201) return 'submitted';
  const body = await response.json().catch(() => null) as { code?: unknown } | null;
  if (response.status === 409 && body?.code === 'CSAT_ALREADY_SUBMITTED') return 'duplicate';
  if ([403, 404, 409, 422].includes(response.status) && typeof body?.code === 'string' && INELIGIBLE_CODES.has(body.code)) {
    return 'ineligible';
  }
  throw new Error('Feedback not confirmed');
}

export async function submitConnectedFeedback(orderId: string, draft: FeedbackDraft, signal: AbortSignal): Promise<FeedbackResult> {
  const response = await fetch(`/api/h3/csat/${encodeURIComponent(orderId)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft), signal,
  });
  return parseSubmitResponse(response);
}

export async function readOrderCsatEligibility(orderId: string, signal?: AbortSignal): Promise<boolean> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/csat`, {
    method: 'GET', cache: 'no-store', signal,
  });
  if (!response.ok) return false;
  const body = await response.json().catch(() => null) as { eligible?: unknown } | null;
  return body?.eligible === true;
}

export async function markOrderCsatShown(orderId: string, signal?: AbortSignal): Promise<void> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/csat/shown`, {
    method: 'POST', cache: 'no-store', signal,
  });
  if (!response.ok) {
    throw new Error('Could not acknowledge CSAT prompt');
  }
}

export async function submitOrderFeedback(orderId: string, draft: FeedbackDraft, signal: AbortSignal): Promise<FeedbackResult> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/csat`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft), signal,
  });
  return parseSubmitResponse(response);
}
