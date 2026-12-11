export type ReturnType = "DEVOLUCION_DINERO" | "CAMBIO";
export type ReturnReason = "PRODUCTO_DEFECTUOSO" | "PRODUCTO_DANADO" | "PRODUCTO_INCORRECTO" | "OTRO";
export type ReturnState = "SOLICITADA" | "EN_EVALUACION" | "APROBADA" | "RECHAZADA" | "COMPLETADA";
export type ReturnEvidenceType = "IMAGEN" | "DOCUMENTO";

export const RETURN_TYPES: Array<{ value: ReturnType; label: string; hint: string }> = [
  { value: "DEVOLUCION_DINERO", label: "Devolución de dinero", hint: "Te reembolsamos lo pagado por los productos devueltos." },
  { value: "CAMBIO", label: "Cambio de producto", hint: "Te enviamos un reemplazo sin costo, si hay stock." },
];
export const RETURN_REASONS: Array<{ value: ReturnReason; label: string; evidenceRequired: boolean }> = [
  { value: "PRODUCTO_DEFECTUOSO", label: "El producto llegó defectuoso", evidenceRequired: true },
  { value: "PRODUCTO_DANADO", label: "El producto llegó dañado", evidenceRequired: true },
  { value: "PRODUCTO_INCORRECTO", label: "Recibí un producto distinto al que compré", evidenceRequired: true },
  { value: "OTRO", label: "Otro motivo", evidenceRequired: false },
];
export const RETURN_STATE_LABELS: Record<ReturnState, string> = {
  SOLICITADA: "Solicitada",
  EN_EVALUACION: "En evaluación",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  COMPLETADA: "Completada",
};
export const RETURN_STATE_HELP: Record<ReturnState, string> = {
  SOLICITADA: "Recibimos tu solicitud. Postventa la revisará pronto.",
  EN_EVALUACION: "Postventa está revisando tu solicitud.",
  APROBADA: "Tu solicitud fue aprobada. Sigue las indicaciones para enviar el producto.",
  RECHAZADA: "Tu solicitud no pudo aprobarse.",
  COMPLETADA: "Tu devolución terminó.",
};

export type ReturnEligibility = { eligible: boolean; reason?: "ORDER_NOT_DELIVERED" | "RETURN_WINDOW_EXPIRED"; deadline?: string };
export type ReturnSummary = {
  returnId: string; orderId: string; type: ReturnType; state: ReturnState; reason: ReturnReason; refundState?: string; createdAt: string;
};
export type ReturnDetail = ReturnSummary & {
  description?: string;
  items: Array<{ productId: string; quantity: number }>;
  evidenceCount: number;
  resolution?: {
    decision: "APROBADA" | "RECHAZADA"; resolutionType: "CAMBIO" | "REEMBOLSO" | "RECHAZO"; rationale?: string; resolvedAt?: string;
    requiresPhysicalReturn?: boolean; refund?: { state: string; amount?: number; currency?: string };
  };
  history: Array<{ state: ReturnState; actor: string; at: string }>;
};
export type ReturnsOverview = { eligibility: ReturnEligibility; returns: ReturnSummary[] };
export type ReturnRequestInput = {
  type: ReturnType; reason: ReturnReason; description?: string;
  items: Array<{ sku: string; quantity: number }>; evidence: Array<{ type: ReturnEvidenceType; url: string }>;
};
export type UploadedEvidence = { type: ReturnEvidenceType; url: string; fileName?: string };

export class ReturnsRequestError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const states = Object.keys(RETURN_STATE_LABELS);
const isState = (value: unknown): value is ReturnState => typeof value === "string" && states.includes(value);
const isIso = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

const errorMessages: Record<string, string> = {
  UNAUTHENTICATED: "Tu sesión venció. Inicia sesión para continuar.",
  UNAUTHORIZED: "Tu sesión venció. Inicia sesión para continuar.",
  ORDER_NOT_AVAILABLE: "No encontramos un pedido disponible para tu cuenta.",
  RETURN_NOT_FOUND: "No encontramos esa devolución.",
  ORDER_NOT_DELIVERED: "Solo puedes pedir una devolución cuando el pedido ya fue entregado.",
  RETURN_WINDOW_EXPIRED: "El plazo de 7 días para solicitar la devolución ya venció.",
  RETURN_IN_PROGRESS: "Ya existe una devolución en curso para esos productos. Revisa su estado más abajo.",
  EVIDENCE_REQUIRED: "Para este motivo debes adjuntar al menos una foto o documento.",
  EVIDENCE_INVALID: "La evidencia adjunta no es válida. Súbela nuevamente.",
  EVIDENCE_FILE_INVALID: "Adjunta una imagen JPG, PNG o WebP, o un PDF de hasta 4 MB.",
  INVALID_RETURN_ITEMS: "Revisa los productos y las cantidades que elegiste.",
  RETURN_PRODUCT_UNRESOLVED: "No pudimos identificar uno de los productos del pedido. Inténtalo más tarde.",
  RESULT_UNCERTAIN: "No pudimos confirmar si tu solicitud se registró. Revisa «Mis devoluciones» antes de intentarlo de nuevo.",
  RETURNS_UNAVAILABLE: "Las devoluciones no están disponibles en este momento. Inténtalo más tarde.",
};

async function request(path: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { cache: "no-store", ...init });
  } catch {
    // For a creation, a lost response is never an automatic retry: the buyer is told to check the list first.
    throw new ReturnsRequestError(init.method === "POST" ? "RESULT_UNCERTAIN" : "RETURNS_UNAVAILABLE",
      errorMessages[init.method === "POST" ? "RESULT_UNCERTAIN" : "RETURNS_UNAVAILABLE"]);
  }
  let payload: unknown = null;
  try { payload = await response.json(); } catch { /* handled below */ }
  if (!response.ok) {
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : payload;
    const code = isRecord(error) && typeof error.code === "string" ? error.code : "RETURNS_UNAVAILABLE";
    throw new ReturnsRequestError(code, errorMessages[code] ?? "No pudimos completar la operación. Inténtalo nuevamente.");
  }
  if (!isRecord(payload) || !isRecord(payload.data)) {
    throw new ReturnsRequestError("INVALID_RESPONSE", "Recibimos una respuesta que no pudimos interpretar.");
  }
  return payload.data;
}

function decodeSummary(value: unknown): ReturnSummary | undefined {
  if (!isRecord(value) || typeof value.returnId !== "string" || typeof value.orderId !== "string" || !isState(value.state)
    || (value.type !== "DEVOLUCION_DINERO" && value.type !== "CAMBIO") || !isIso(value.createdAt)
    || !RETURN_REASONS.some((reason) => reason.value === value.reason)) return undefined;
  return { returnId: value.returnId, orderId: value.orderId, type: value.type, state: value.state, reason: value.reason as ReturnReason,
    createdAt: value.createdAt, ...(typeof value.refundState === "string" ? { refundState: value.refundState } : {}) };
}

export async function readReturnsOverview(orderId: string, signal?: AbortSignal): Promise<ReturnsOverview> {
  const data = await request(`/api/orders/${encodeURIComponent(orderId)}/returns`, { signal });
  const eligibility = isRecord(data) && isRecord(data.eligibility) ? data.eligibility : undefined;
  if (!isRecord(data) || !eligibility || typeof eligibility.eligible !== "boolean" || !Array.isArray(data.returns)) {
    throw new ReturnsRequestError("INVALID_RESPONSE", "Recibimos una respuesta que no pudimos interpretar.");
  }
  const returns = data.returns.flatMap((item) => { const summary = decodeSummary(item); return summary ? [summary] : []; });
  return {
    eligibility: { eligible: eligibility.eligible,
      ...(eligibility.reason === "ORDER_NOT_DELIVERED" || eligibility.reason === "RETURN_WINDOW_EXPIRED" ? { reason: eligibility.reason } : {}),
      ...(isIso(eligibility.deadline) ? { deadline: eligibility.deadline } : {}) },
    returns,
  };
}

export async function readReturnDetail(orderId: string, returnId: string, signal?: AbortSignal): Promise<ReturnDetail> {
  const data = await request(`/api/orders/${encodeURIComponent(orderId)}/returns/${encodeURIComponent(returnId)}`, { signal });
  const summary = decodeSummary(data);
  if (!summary || !isRecord(data)) throw new ReturnsRequestError("INVALID_RESPONSE", "Recibimos una respuesta que no pudimos interpretar.");
  const history = Array.isArray(data.history) ? data.history.flatMap((entry) =>
    isRecord(entry) && isState(entry.state) && isIso(entry.at) ? [{ state: entry.state, actor: typeof entry.actor === "string" ? entry.actor : "SISTEMA", at: entry.at }] : []) : [];
  const items = Array.isArray(data.items) ? data.items.flatMap((item) =>
    isRecord(item) && typeof item.productId === "string" && Number.isSafeInteger(item.quantity) ? [{ productId: item.productId, quantity: Number(item.quantity) }] : []) : [];
  const detail: ReturnDetail = { ...summary, items, history, evidenceCount: Number.isSafeInteger(data.evidenceCount) ? Number(data.evidenceCount) : 0,
    ...(typeof data.description === "string" ? { description: data.description } : {}) };
  const resolution = data.resolution;
  if (isRecord(resolution) && (resolution.decision === "APROBADA" || resolution.decision === "RECHAZADA")
    && (resolution.resolutionType === "CAMBIO" || resolution.resolutionType === "REEMBOLSO" || resolution.resolutionType === "RECHAZO")) {
    const refund = isRecord(resolution.refund) && typeof resolution.refund.state === "string" ? {
      state: resolution.refund.state,
      ...(typeof resolution.refund.amount === "number" ? { amount: resolution.refund.amount } : {}),
      ...(typeof resolution.refund.currency === "string" ? { currency: resolution.refund.currency } : {}) } : undefined;
    detail.resolution = { decision: resolution.decision, resolutionType: resolution.resolutionType,
      ...(typeof resolution.rationale === "string" ? { rationale: resolution.rationale } : {}),
      ...(isIso(resolution.resolvedAt) ? { resolvedAt: resolution.resolvedAt } : {}),
      ...(typeof resolution.requiresPhysicalReturn === "boolean" ? { requiresPhysicalReturn: resolution.requiresPhysicalReturn } : {}),
      ...(refund ? { refund } : {}) };
  }
  return detail;
}

export async function uploadReturnEvidence(orderId: string, file: File): Promise<UploadedEvidence> {
  const form = new FormData();
  form.append("file", file);
  const data = await request(`/api/orders/${encodeURIComponent(orderId)}/returns/evidence`, { method: "POST", body: form });
  if (!isRecord(data) || (data.type !== "IMAGEN" && data.type !== "DOCUMENTO") || typeof data.url !== "string") {
    throw new ReturnsRequestError("INVALID_RESPONSE", "Recibimos una respuesta que no pudimos interpretar.");
  }
  return { type: data.type, url: data.url, ...(typeof data.fileName === "string" ? { fileName: data.fileName } : {}) };
}

export async function requestReturn(orderId: string, input: ReturnRequestInput): Promise<ReturnSummary> {
  const data = await request(`/api/orders/${encodeURIComponent(orderId)}/returns`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
  const summary = decodeSummary(data);
  if (!summary) throw new ReturnsRequestError("RESULT_UNCERTAIN", errorMessages.RESULT_UNCERTAIN);
  return summary;
}
