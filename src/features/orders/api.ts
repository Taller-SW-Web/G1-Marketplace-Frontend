import type {
  OrdersHistoryResponse,
  OrderTrackingResponse,
  OrdersSource,
  OrderSummary,
  OrderDetail,
  OrderLine,
  OrderHistoryEntry,
} from "./types";
import type { OrderFilters } from "./filters";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOrder(value: unknown): value is OrderSummary {
  if (!isRecord(value) || !isRecord(value.total)) return false;
  return (
    typeof value.orderId === "string" &&
    value.orderId.trim().length > 0 &&
    typeof value.state === "string" &&
    value.state.trim().length > 0 &&
    typeof value.total.amount === "number" &&
    Number.isFinite(value.total.amount) &&
    typeof value.total.currency === "string" &&
    /^[A-Z]{3}$/.test(value.total.currency) &&
    typeof value.createdAt === "string" &&
    !Number.isNaN(Date.parse(value.createdAt))
  );
}

export function isOrdersHistory(value: unknown): value is OrdersHistoryResponse {
  if (!isRecord(value) || !Array.isArray(value.data) || !isRecord(value.page))
    return false;
  const page = value.page;
  return (
    value.data.every(isOrder) &&
    ["number", "size", "totalElements", "totalPages"].every(
      (key) => Number.isSafeInteger(page[key]) && Number(page[key]) >= 0,
    ) &&
    Number(page.size) >= 1 &&
    value.data.length <= Number(page.size)
  );
}

function isMilestone(value: unknown): value is { state: string; at: string } {
  return isRecord(value) && typeof value.state === "string" && value.state.length > 0
    && typeof value.at === "string" && !Number.isNaN(Date.parse(value.at));
}
export class OrdersRequestError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function readOrderDetail(orderId: string, signal: AbortSignal): Promise<OrderDetail> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, { signal, cache: "no-store" });
  if (response.status === 403 || response.status === 404) {
    throw new OrdersRequestError("ORDER_NOT_AVAILABLE", "No encontramos un pedido disponible para tu cuenta.");
  }
  if (!response.ok) {
    const message = response.status === 401 ? "Inicia sesión para consultar el detalle de tus pedidos."
      : "No pudimos cargar el detalle. Inténtalo nuevamente.";
    throw new OrdersRequestError(response.status === 401 ? "UNAUTHENTICATED" : "ORDER_UNAVAILABLE", message);
  }
  const payload: unknown = await response.json();
  if (!isOrder(payload) || payload.orderId !== orderId) {
    throw new OrdersRequestError("INVALID_RESPONSE", "Recibimos un detalle que no pudimos interpretar.");
  }
  const { state, total, createdAt } = payload;
  const fields: Record<string, unknown> = payload as OrderSummary & Record<string, unknown>;
  const payment = isRecord(fields.payment) ? fields.payment : {};
  const delivery = isRecord(fields.delivery) ? fields.delivery : {};
  const asAmount = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
  const asText = (value: unknown) => typeof value === "string" ? value.trim() || undefined : undefined;
  return {
    orderId, state, total, createdAt,
    payment: { subtotal: asAmount(payment.subtotal), discount: asAmount(payment.discount), shipping: asAmount(payment.shipping) },
    delivery: { address: asText(delivery.address), district: asText(delivery.district),
      province: asText(delivery.province), department: asText(delivery.department) },
    history: Array.isArray(fields.history) ? fields.history.filter(isMilestone) : [],
  };
}

type LineWithUncheckedImage = Omit<OrderLine, "product"> & {
  product?: Omit<NonNullable<OrderLine["product"]>, "image"> & { image?: unknown };
};

function isOrderLine(value: unknown): value is LineWithUncheckedImage {
  if (!isRecord(value) || typeof value.sku !== "string" || !value.sku ||
      !Number.isSafeInteger(value.quantity) || Number(value.quantity) < 1 ||
      (value.description !== undefined && typeof value.description !== "string")) return false;
  const price = value.purchaseUnitPrice;
  if (price !== undefined && (!isRecord(price) || typeof price.amount !== "number" ||
      !Number.isFinite(price.amount) || price.amount < 0 || typeof price.currency !== "string" ||
      !/^[A-Z]{3}$/.test(price.currency))) return false;
  const product = value.product;
  return product === undefined || (isRecord(product) && typeof product.productId === "string" &&
    typeof product.slug === "string" && typeof product.name === "string");
}

function withSafeOrderLineImage(line: LineWithUncheckedImage): OrderLine {
  const { product, ...rest } = line;
  if (!product) return rest;
  const { image, ...identity } = product;
  if (!isRecord(image) || typeof image.url !== "string" || !image.url.startsWith("https://") ||
      !URL.canParse(image.url) || typeof image.alt !== "string") {
    return { ...rest, product: identity };
  }
  return { ...rest, product: { ...identity, image: { url: image.url, alt: image.alt } } };
}

function decodeOrderLines(value: unknown): OrderLine[] | undefined {
  return Array.isArray(value) && value.every(isOrderLine) ? value.map(withSafeOrderLineImage) : undefined;
}

export async function readOrderLines(orderId: string, signal: AbortSignal): Promise<OrderLine[]> {
  const response = await fetch("/api/orders/" + encodeURIComponent(orderId) + "/lines", { cache: "no-store", signal });
  if (!response.ok) throw new OrdersRequestError("ORDER_LINES_UNAVAILABLE", "No pudimos cargar los productos de este pedido.");
  const payload: unknown = await response.json();
  const lines = isRecord(payload) ? decodeOrderLines(payload.data) : undefined;
  if (lines === undefined) {
    throw new OrdersRequestError("INVALID_RESPONSE", "No pudimos interpretar los productos de este pedido.");
  }
  return lines;
}

export type ReorderAdjustmentReason =
  | "NOT_AVAILABLE"
  | "OUT_OF_STOCK"
  | "STOCK_LIMIT"
  | "COMMERCE_DATA_UNAVAILABLE";

export type ReorderResponse = {
  cartId: string;
  version: number;
  added: Array<{ sku: string; quantity: number }>;
  adjustments: Array<{ sku: string; reason: ReorderAdjustmentReason }>;
};

const reorderAdjustmentReasons: readonly ReorderAdjustmentReason[] = [
  "NOT_AVAILABLE", "OUT_OF_STOCK", "STOCK_LIMIT", "COMMERCE_DATA_UNAVAILABLE",
];

function isReorderResponse(value: unknown): value is ReorderResponse {
  return isRecord(value) && typeof value.cartId === "string" && value.cartId.length > 0
    && Number.isSafeInteger(value.version) && Number(value.version) >= 0
    && Array.isArray(value.added) && value.added.every((line) => isRecord(line)
      && typeof line.sku === "string" && Number.isSafeInteger(line.quantity) && Number(line.quantity) > 0)
    && Array.isArray(value.adjustments) && value.adjustments.every((line) => isRecord(line)
      && typeof line.sku === "string" && reorderAdjustmentReasons.includes(line.reason as ReorderAdjustmentReason))
    && (value.added.length > 0 || value.adjustments.length > 0);
}

export type ReorderSelection = { sku: string; quantity: number; unitPrice: { amount: number; currency: string } };
export type ReorderPreviewLine = {
  sku: string;
  description?: string;
  product?: { name: string; variantLabel?: string; image?: { url: string } };
} & ({ status: "AVAILABLE"; maxQuantity: number; unitPrice: ReorderSelection["unitPrice"] }
  | { status: "NOT_AVAILABLE" | "OUT_OF_STOCK" | "STOCK_LIMIT" | "COMMERCE_DATA_UNAVAILABLE" });

function isPreviewLine(value: unknown): value is ReorderPreviewLine {
  if (!isRecord(value) || typeof value.sku !== "string" || !value.sku ||
      (value.description !== undefined && typeof value.description !== "string")) return false;
  if (value.product !== undefined) {
    if (!isRecord(value.product) || typeof value.product.name !== "string") return false;
    if (value.product.variantLabel !== undefined && typeof value.product.variantLabel !== "string") return false;
    const image = value.product.image;
    if (image !== undefined && (!isRecord(image) || typeof image.url !== "string" || !image.url.startsWith("https://"))) return false;
  }
  if (value.status !== "AVAILABLE") return ["NOT_AVAILABLE", "OUT_OF_STOCK", "STOCK_LIMIT", "COMMERCE_DATA_UNAVAILABLE"].includes(String(value.status));
  return typeof value.maxQuantity === "number" && Number.isInteger(value.maxQuantity) && value.maxQuantity > 0 &&
    value.maxQuantity <= 99 && isRecord(value.unitPrice) && typeof value.unitPrice.amount === "number" &&
    Number.isFinite(value.unitPrice.amount) && value.unitPrice.amount > 0 &&
    typeof value.unitPrice.currency === "string" && /^[A-Z]{3}$/.test(value.unitPrice.currency);
}

export async function readReorderPreview(orderId: string, signal: AbortSignal): Promise<ReorderPreviewLine[]> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/reorder-preview`, { cache: "no-store", signal });
  if (!response.ok) throw new OrdersRequestError("REORDER_UNAVAILABLE", "No pudimos consultar los artículos para volver a comprar.");
  const payload: unknown = await response.json();
  if (!isRecord(payload) || !Array.isArray(payload.data) || !payload.data.every(isPreviewLine) ||
      new Set(payload.data.map(line => line.sku)).size !== payload.data.length) {
    throw new OrdersRequestError("INVALID_RESPONSE", "No pudimos interpretar los artículos del pedido.");
  }
  return payload.data;
}

export async function reorderOrder(orderId: string, idempotencyKey: string, items?: ReorderSelection[]): Promise<ReorderResponse> {
  let response: Response;
  try {
    response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/reorder`, {
      method: "POST",
      cache: "no-store",
      headers: { "Idempotency-Key": idempotencyKey, ...(items ? { "Content-Type": "application/json" } : {}) },
      ...(items ? { body: JSON.stringify({ items }) } : {}),
    });
  } catch {
    throw new OrdersRequestError(
      "REORDER_UNAVAILABLE",
      "No pudimos confirmar el resultado. Revisa el carrito antes de volver a intentarlo.",
    );
  }
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : payload;
    const code = isRecord(error) && typeof error.code === "string" ? error.code : "REORDER_UNAVAILABLE";
    const message = code === "UNAUTHENTICATED" || code === "UNAUTHORIZED"
      ? "Inicia sesión para volver a agregar estos productos."
      : code === "ORDER_NOT_AVAILABLE" ? "No encontramos un pedido disponible para tu cuenta."
      : code === "CART_CONFLICT" ? "El carrito cambió. Actualízalo e inténtalo nuevamente."
      : code === "REORDER_PRICE_CHANGED" ? "Cambió el precio de un artículo. Actualiza los productos y revisa los nuevos precios."
      : code === "REORDER_UNAVAILABLE" || code === "ORDERS_INTEGRATION_UNAVAILABLE"
        || code === "COMMERCE_DATA_UNAVAILABLE"
        ? "No pudimos confirmar el resultado. Revisa el carrito antes de volver a intentarlo."
        : "No pudimos volver a agregar los productos. Inténtalo nuevamente.";
    throw new OrdersRequestError(code, message);
  }
  const data = isRecord(payload) ? payload.data : null;
  if (!isReorderResponse(data)) {
    throw new OrdersRequestError("INVALID_RESPONSE", "Recibimos un resultado de recompra que no pudimos interpretar.");
  }
  return data;
}

export async function readOrderTracking(orderId: string, signal: AbortSignal): Promise<OrderTrackingResponse> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/tracking`, { signal, cache: "no-store" });
  if (response.status === 202) {
    const pending: unknown = await response.json().catch(() => null);
    return isRecord(pending) && pending.orderState === "EN_PREPARACION" ? { orderState: pending.orderState } : null;
  }
  if (response.status === 401) {
    throw new OrdersRequestError("UNAUTHENTICATED", "Tu sesión venció. Inicia sesión para volver a consultar tus pedidos.");
  }
  if (response.status === 403 || response.status === 404) {
    throw new OrdersRequestError("ORDER_NOT_AVAILABLE", "No encontramos un pedido disponible para tu cuenta.");
  }
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : payload;
    const code = isRecord(error) && typeof error.code === "string" ? error.code : "TRACKING_UNAVAILABLE";
    const message = code === "ORDER_NOT_AVAILABLE"
      ? "No encontramos un pedido disponible para tu cuenta."
      : code === "UNAUTHENTICATED"
        ? "Tu sesión venció. Inicia sesión para volver a consultar tus pedidos."
        : "No pudimos cargar el seguimiento. Inténtalo nuevamente.";
    throw new OrdersRequestError(code, message);
  }
  const data = isRecord(payload) && isRecord(payload.data) ? payload.data : null;
  if (!data || typeof data.state !== "string" || !Array.isArray(data.milestones) || !data.milestones.every(isMilestone)
    || (data.estimatedDelivery !== undefined && (typeof data.estimatedDelivery !== "string" || Number.isNaN(Date.parse(data.estimatedDelivery))))) {
    throw new OrdersRequestError("INVALID_RESPONSE", "Recibimos un seguimiento que no pudimos interpretar.");
  }
  const delivery = isRecord(data.delivery) ? data.delivery : {};
  const contact = isRecord(data.maskedContact) ? data.maskedContact : {};
  const deliveryText = (value: unknown) => typeof value === "string" ? value.trim() || undefined : undefined;
  return {
    state: data.state,
    stateLabel: deliveryText(data.stateLabel),
    estimatedDelivery: typeof data.estimatedDelivery === "string" ? data.estimatedDelivery : undefined,
    milestones: data.milestones.map(({ state, at, ...fields }) => ({
      state, at, label: isRecord(fields) ? deliveryText(fields.label) : undefined,
    })),
    orderMilestones: Array.isArray(data.orderMilestones) ? data.orderMilestones.filter(isMilestone) : undefined,
    delivery: {
      address: deliveryText(delivery.address), district: deliveryText(delivery.district),
      province: deliveryText(delivery.province), department: deliveryText(delivery.department),
    },
    maskedContact: {
      email: typeof contact.email === "string" && /^[a-z0-9]\*{3}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(contact.email) ? contact.email : undefined,
      phone: typeof contact.phone === "string" && /^\*{3} \*{3} \d{3}$/.test(contact.phone) ? contact.phone : undefined,
    },
  };
}

export async function readOrders(
  page: number,
  signal: AbortSignal,
  filters: OrderFilters = {},
): Promise<{ data: OrdersHistoryResponse; source: OrdersSource }> {
  const params = new URLSearchParams({ page: String(page), pageSize: "10", includeLines: "true" });
  if (filters.state) params.set("state", filters.state);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  const request = () => fetch(`/api/orders/me?${params.toString()}`, { signal, cache: "no-store" });
  let response = await request();
  let payload: unknown = await response.json();
  // An older backend rejects the option before contacting Ventas.
  if (response.status === 400 && isRecord(payload) && payload.code === "PARAMETRO_INVALIDO") {
    params.delete("includeLines");
    response = await request();
    payload = await response.json();
  }
  if (!response.ok) {
    const code =
      isRecord(payload) && typeof payload.code === "string"
        ? payload.code
        : response.status === 401
          ? "UNAUTHENTICATED"
          : "ORDERS_UNAVAILABLE";
    const message = code === "RANGO_FECHAS_INVALIDO"
      ? "Revisa el rango: las fechas deben estar en orden y no superar un año."
      : code === "FORMATO_INVALIDO"
        ? "Revisa el formato de los filtros e inténtalo nuevamente."
        : response.status === 401
          ? "Tu sesión venció. Inicia sesión para volver a consultar tus pedidos."
          : "No pudimos cargar tus pedidos. Inténtalo nuevamente.";
    throw new OrdersRequestError(code, message);
  }
  if (!isOrdersHistory(payload)) {
    throw new OrdersRequestError(
      "INVALID_RESPONSE",
      "Recibimos una respuesta que no pudimos interpretar. Inténtalo nuevamente.",
    );
  }
  const responseSource = response.headers.get("x-orders-source");
  const source: OrdersSource =
    responseSource === "MOCK" || responseSource === "REAL"
      ? responseSource
      : "UNCONFIGURED";
  const data = payload.data.map(({ lines, ...order }): OrderHistoryEntry => {
    const decoded = decodeOrderLines(lines);
    return decoded === undefined ? order : { ...order, lines: decoded };
  });
  return { data: { data, page: payload.page }, source };
}
