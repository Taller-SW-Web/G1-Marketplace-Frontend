import { readCartPresentation } from "@/features/cart/cart-presentation";
import type { CartItemPreview } from "@/features/cart/types";
import type { CheckoutAddress, CheckoutAddressInput, CheckoutQuote } from "./fixtures";

type Envelope<T> = { data: T };
export type CheckoutOperation = {
  checkoutOperationId: string;
  state: "PREPARED" | "SUBMITTED" | "SUCCEEDED" | "FAILED";
  orderId?: string;
  orderState?: "CREADO" | "PAGADO" | "ANULADO";
  orderTotal?: number;
  orderCreatedAt?: string;
  recoveryRequired?: boolean;
  failureCode?: string;
  /** Segundos que el BFF pide esperar antes de volver a consultar (cabecera Retry-After). */
  retryAfterSeconds?: number;
  revalidatedAt?: string;
  revalidationSource?: "G6_REAL" | "G5_FIXTURE" | "MOCK" | "UNKNOWN";
};
export type ShippingPriceChange = {
  previousShippingAmount?: number;
  shippingQuote: { amount: number; currency: "PEN"; estimatedDays: number; quotedAt: string };
  total: { amount: number; currency: "PEN" };
};
export type Contact = {
  fullName: string;
  documentType: "DNI" | "RUC" | "CE" | "PASAPORTE";
  documentNumber: string;
  phone: string;
  email: string;
};
export type CheckoutCartSnapshot = {
  cartId: string | null;
  version: number;
  items: Array<CartItemPreview & { unitPrice?: number }>;
  subtotal?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseAddress(value: unknown): CheckoutAddress {
  if (!isRecord(value) || typeof value.addressId !== "string" || typeof value.street !== "string" ||
      typeof value.district !== "string" || typeof value.province !== "string" ||
      typeof value.department !== "string" ||
      (value.phone !== undefined && typeof value.phone !== "string") ||
      (value.label !== undefined && typeof value.label !== "string") ||
      (value.reference !== undefined && typeof value.reference !== "string")) {
    throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  }
  return {
    addressId: value.addressId,
    street: value.street,
    district: value.district,
    province: value.province,
    department: value.department,
    ...(typeof value.phone === "string" ? { phone: value.phone } : {}),
    ...(typeof value.label === "string" ? { label: value.label } : {}),
    ...(typeof value.reference === "string" ? { reference: value.reference } : {}),
  };
}

function parseOperation(value: unknown, operationId?: string): CheckoutOperation {
  if (!isRecord(value) ||
      (typeof value.checkoutOperationId !== "string" && !operationId) ||
      !["PREPARED", "SUBMITTED", "SUCCEEDED", "FAILED"].includes(String(value.state)) ||
      (value.revalidatedAt !== undefined && (typeof value.revalidatedAt !== "string" || !Number.isFinite(Date.parse(value.revalidatedAt)))) ||
      (value.revalidationSource !== undefined && !["G6_REAL", "G5_FIXTURE", "MOCK"].includes(String(value.revalidationSource)))) {
    throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  }

  const operation: CheckoutOperation = {
    checkoutOperationId: typeof value.checkoutOperationId === "string" ? value.checkoutOperationId : operationId!,
    state: value.state as CheckoutOperation["state"],
    ...(typeof value.recoveryRequired === "boolean" ? { recoveryRequired: value.recoveryRequired } : {}),
    ...(typeof value.failureCode === "string" ? { failureCode: value.failureCode } : {}),
    ...(typeof value.retryAfterSeconds === "number" ? { retryAfterSeconds: value.retryAfterSeconds } : {}),
    ...(typeof value.revalidatedAt === "string" && Number.isFinite(Date.parse(value.revalidatedAt)) ? { revalidatedAt: value.revalidatedAt } : {}),
    ...(value.revalidationSource === "G6_REAL" || value.revalidationSource === "G5_FIXTURE" || value.revalidationSource === "MOCK"
      ? { revalidationSource: value.revalidationSource }
      : {}),
  };

  if (value.order !== undefined) {
    if (!isRecord(value.order) || typeof value.order.orderId !== "string" ||
        !["CREADO", "PAGADO", "ANULADO"].includes(String(value.order.state)) ||
        !isRecord(value.order.total) || typeof value.order.total.amount !== "number" || !Number.isFinite(value.order.total.amount) ||
        value.order.total.currency !== "PEN" || typeof value.order.createdAt !== "string" ||
        !Number.isFinite(Date.parse(value.order.createdAt))) {
      throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
    }
    operation.orderId = value.order.orderId;
    operation.orderState = value.order.state as NonNullable<CheckoutOperation["orderState"]>;
    operation.orderTotal = value.order.total.amount;
    operation.orderCreatedAt = value.order.createdAt;
  } else {
    const flatTotal = isRecord(value.total) ? value.total : undefined;
    const flatTotalAmount = typeof value.orderTotal === "number"
      ? value.orderTotal
      : flatTotal && typeof flatTotal.amount === "number" && Number.isFinite(flatTotal.amount) && flatTotal.currency === "PEN"
        ? flatTotal.amount
        : undefined;
    const flatCreatedAt = typeof value.orderCreatedAt === "string"
      ? value.orderCreatedAt
      : typeof value.createdAt === "string"
        ? value.createdAt
        : undefined;
    if ((value.orderId !== undefined && typeof value.orderId !== "string") ||
        (value.orderState !== undefined && !["CREADO", "PAGADO", "ANULADO"].includes(String(value.orderState))) ||
        (value.orderTotal !== undefined && (typeof value.orderTotal !== "number" || !Number.isFinite(value.orderTotal))) ||
        (value.total !== undefined && !isRecord(value.total)) ||
        (flatTotal !== undefined && (typeof flatTotal.amount !== "number" || !Number.isFinite(flatTotal.amount) || flatTotal.currency !== "PEN")) ||
        (value.orderCreatedAt !== undefined && (typeof value.orderCreatedAt !== "string" || !Number.isFinite(Date.parse(value.orderCreatedAt)))) ||
        (value.createdAt !== undefined && (typeof value.createdAt !== "string" || !Number.isFinite(Date.parse(value.createdAt))))) {
      throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
    }
    if (typeof value.orderId === "string") operation.orderId = value.orderId;
    if (typeof value.orderState === "string") operation.orderState = value.orderState as NonNullable<CheckoutOperation["orderState"]>;
    if (flatTotalAmount !== undefined) operation.orderTotal = flatTotalAmount;
    if (flatCreatedAt !== undefined) operation.orderCreatedAt = flatCreatedAt;
  }
  if ((value.recoveryRequired !== undefined && typeof value.recoveryRequired !== "boolean") ||
      (value.failureCode !== undefined && typeof value.failureCode !== "string")) {
    throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  }
  return operation;
}

/**
 * Mismo formato que valida el BFF (`checkout.service.ts`): evita enviar a la API
 * códigos con espacios, signos de SQL/HTML o longitudes fuera del contrato.
 */
export const COUPON_CODE_PATTERN = /^[A-Za-z0-9_-]{3,30}$/;

export function isValidCouponCode(value: string): boolean {
  return COUPON_CODE_PATTERN.test(value);
}

export class CheckoutApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields?: string[],
    readonly retryAfterSeconds?: number,
    readonly shippingPriceChange?: ShippingPriceChange,
  ) {
    super(code);
  }
}

function parseValidationFields(payload: unknown): string[] | undefined {
  const error = isRecord(payload) ? payload.error : undefined;
  if (!isRecord(error) || !Array.isArray(error.fields)) return undefined;

  const fields = [...new Set(error.fields.filter((field): field is string =>
    typeof field === "string" && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(field),
  ))].slice(0, 32);
  return fields.length > 0 ? fields : undefined;
}

function parseShippingPriceChange(error: unknown): ShippingPriceChange | undefined {
  if (!isRecord(error) || !isRecord(error.shippingQuote) || !isRecord(error.total)) return undefined;
  const quote = error.shippingQuote;
  const total = error.total;
  if (typeof quote.amount !== "number" || !Number.isFinite(quote.amount) || quote.amount < 0 || quote.currency !== "PEN" ||
      typeof quote.estimatedDays !== "number" || !Number.isFinite(quote.estimatedDays) || quote.estimatedDays < 0 ||
      typeof quote.quotedAt !== "string" || !Number.isFinite(Date.parse(quote.quotedAt)) ||
      typeof total.amount !== "number" || !Number.isFinite(total.amount) || total.amount < 0 || total.currency !== "PEN" ||
      (error.previousShippingAmount !== undefined &&
        (typeof error.previousShippingAmount !== "number" || !Number.isFinite(error.previousShippingAmount) || error.previousShippingAmount < 0))) {
    return undefined;
  }
  return {
    ...(typeof error.previousShippingAmount === "number" ? { previousShippingAmount: error.previousShippingAmount } : {}),
    shippingQuote: { amount: quote.amount, currency: "PEN", estimatedDays: quote.estimatedDays, quotedAt: quote.quotedAt },
    total: { amount: total.amount, currency: "PEN" },
  };
}

const publicErrorMessages: Record<string, string> = {
  ADDRESS_VALIDATION_ERROR: "Revisa los datos de la dirección e inténtalo de nuevo.",
  ADDRESS_NOT_FOUND: "No encontramos esa dirección. Selecciona otra o agrega una nueva.",
  ADDRESS_SERVICE_UNAVAILABLE: "El servicio de direcciones no está disponible. Inténtalo de nuevo.",
  BENEFITS_UNAVAILABLE: "No pudimos validar el beneficio. Puedes conservar el resumen actual.",
  CART_CHANGED: "Tu carrito cambió. Vuelve al carrito y actualiza el resumen.",
  CART_AUTH_UNAVAILABLE: "No pudimos validar tu sesión para consultar el carrito. Inténtalo de nuevo.",
  CART_BACKEND_UNAVAILABLE: "No pudimos consultar tu carrito. Inténtalo de nuevo.",
  CART_BACKEND_MODE_DISABLED: "La consulta del carrito no está disponible en este entorno.",
  CART_EMPTY: "Agrega un producto al carrito para continuar.",
  CART_INCOMPLETE: "Algunos precios siguen por confirmar. Revisa el carrito antes de continuar.",
  CART_NOT_FOUND: "No encontramos un carrito activo. Vuelve al carrito para continuar.",
  CART_OWNERSHIP_CONFLICT: "Hay más de un carrito activo. Vuelve al carrito y revisa su contenido antes de continuar.",
  CHECKOUT_BACKEND_UNAVAILABLE: "No pudimos comunicarnos con Checkout. Inténtalo más tarde.",
  CONTACT_VALIDATION_ERROR: "Revisa los datos de contacto e inténtalo de nuevo.",
  COUPON_NOT_APPLICABLE: "Ese cupón no se puede aplicar a esta compra.",
  INVALID_COUPON_FORMAT: "Revisa el código promocional e inténtalo de nuevo.",
  INVALID_BACKEND_RESPONSE: "Recibimos una respuesta inesperada. Inténtalo más tarde.",
  LINE_NOT_AVAILABLE: "Uno o más productos del carrito ya no están disponibles.",
  NO_SHIPPING_COVERAGE: "No hay cobertura de envío para esta dirección.",
  OPERATION_NOT_PREPARED: "No pudimos continuar con esta operación. Revisa el resumen.",
  ORDER_CREATION_PENDING: "Tu pedido sigue en proceso de verificación.",
  SHIPPING_ADDRESS_CHANGED: "La dirección de entrega cambió. Actualiza el resumen antes de crear el pedido.",
  SHIPPING_PRICE_CHANGED: "El costo de envío se actualizó. Revisa el nuevo total y confírmalo para continuar.",
  SHIPPING_QUOTE_NOT_EXACT: "No se pudo obtener una tarifa exacta para esta dirección.",
  SHIPPING_QUOTE_CONTEXT_UNAVAILABLE: "No pudimos verificar la tarifa de envío. Actualiza el resumen e inténtalo de nuevo.",
  SHIPPING_RATE_UNAVAILABLE: "No pudimos revalidar el envío. Inténtalo de nuevo más tarde.",
  QUOTE_EXPIRED: "La cotización venció. Actualiza el resumen para continuar.",
  QUOTE_UNAVAILABLE: "No pudimos calcular el envío. Inténtalo más tarde.",
  REVALIDATION_UNAVAILABLE: "No pudimos verificar la disponibilidad. Inténtalo más tarde.",
  SALES_UNAVAILABLE: "No pudimos registrar el pedido. Conservamos la operación para verificarla.",
  SIMULATION_NOT_CONFIRMED: "Confirma que entiendes que esta compra es una simulación.",
  STOCK_NOT_AVAILABLE: "La disponibilidad cambió. Vuelve al carrito y revisa los productos.",
  UNAUTHENTICATED: "Tu sesión venció. Inicia sesión para continuar con tu compra.",
};

export function checkoutErrorMessage(error: unknown, fallback: string) {
  if (error instanceof CheckoutApiError) return publicErrorMessages[error.code] ?? fallback;
  return fallback;
}

export function isVerifiedPaidOperation(operation: CheckoutOperation): operation is CheckoutOperation & { orderId: string; orderTotal: number; orderCreatedAt: string } {
  return operation.state === "SUCCEEDED" && operation.orderState === "PAGADO" &&
    typeof operation.orderId === "string" && operation.orderId.length > 0 &&
    typeof operation.orderTotal === "number" && Number.isFinite(operation.orderTotal) &&
    typeof operation.orderCreatedAt === "string" && Number.isFinite(Date.parse(operation.orderCreatedAt));
}

async function request<T>(path: string, method: "GET" | "POST", body?: unknown, idempotencyKey?: string): Promise<T> {
  const response = await fetch(`/api/checkout/${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
  });
  const retryHeader = response.headers.get("retry-after");
  const retryAfterSeconds = retryHeader && /^\d{1,5}$/.test(retryHeader) ? Number(retryHeader) : undefined;
  let payload: unknown;
  try { payload = await response.json(); } catch { throw new CheckoutApiError(response.status, "INVALID_BACKEND_RESPONSE", undefined, retryAfterSeconds); }
  if (!response.ok) {
    const error = isRecord(payload) ? payload.error : undefined;
    const code = isRecord(error) && typeof error.code === "string" ? error.code : "CHECKOUT_REQUEST_FAILED";
    const shippingPriceChange = code === "SHIPPING_PRICE_CHANGED" ? parseShippingPriceChange(error) : undefined;
    if (code === "SHIPPING_PRICE_CHANGED" && !shippingPriceChange) {
      throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE", undefined, retryAfterSeconds);
    }
    throw new CheckoutApiError(response.status, code, parseValidationFields(payload), retryAfterSeconds, shippingPriceChange);
  }
  if (typeof payload !== "object" || payload === null || !("data" in payload)) throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  const data = (payload as Envelope<T>).data;
  if (retryAfterSeconds !== undefined && isRecord(data)) return { ...data, retryAfterSeconds } as T;
  return data;
}

async function requestCurrentCart(): Promise<CheckoutCartSnapshot> {
  const response = await fetch("/api/cart/current", { cache: "no-store" });
  let payload: unknown;
  try { payload = await response.json(); } catch {
    throw new CheckoutApiError(response.status, "INVALID_BACKEND_RESPONSE");
  }
  if (!response.ok) {
    const code = isRecord(payload) && isRecord(payload.error) && typeof payload.error.code === "string"
      ? payload.error.code
      : "CART_BACKEND_UNAVAILABLE";
    throw new CheckoutApiError(response.status, code);
  }
  if (!isRecord(payload) || !isRecord(payload.data)) {
    throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  }
  const data = payload.data;
  if ((data.cartId !== null && typeof data.cartId !== "string") ||
      typeof data.version !== "number" || !Number.isInteger(data.version) || data.version < 0 ||
      !Array.isArray(data.items) ||
      !data.items.every((item) => isRecord(item) && typeof item.sku === "string" && item.sku.length > 0 &&
        typeof item.quantity === "number" && Number.isInteger(item.quantity) && item.quantity > 0)) {
    throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  }
  return {
    cartId: data.cartId as string | null,
    version: data.version,
    items: data.items.map((item) => ({ sku: item.sku as string, quantity: item.quantity as number, ...readCartPresentation(item) })),
  };
}

type BackendQuote = {
  quoteId: string;
  expiresAt: string;
  subtotal: { amount: number };
  discount: { amount: number };
  shipping: { amount: number; estimatedDays: number };
  total: { amount: number };
  addressId: string;
  cartVersion: number;
  lines: Array<{ sku: string; quantity: number; productId?: string; unitPrice?: { amount: number; currency: string }; availability?: "AVAILABLE" | "STOCK_LOW" | "OUT_OF_STOCK" | "UNDETERMINED" }>;
  sources?: {
    pricing: "G6_REAL" | "G5_FIXTURE" | "MOCK";
    shipping: "G2_REAL" | "G5_FIXTURE" | "MOCK" | "NOT_QUOTED";
    benefits: "G6_REAL" | "G5_FIXTURE" | "MOCK" | "NOT_QUOTED";
    inventoryRevalidation: "G6_REAL" | "G5_FIXTURE" | "MOCK";
  };
  selectedBenefit?: { type: string; id: string; discount: { amount: number } };
  couponValidation?: { valid: boolean; reason?: string };
};

function parseExpiry(value: unknown) {
  if (typeof value !== "string") throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  const expiry = Date.parse(value);
  if (!Number.isFinite(expiry)) throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  return expiry;
}

function normalizeQuote(payload: unknown): CheckoutQuote {
  if (!isRecord(payload)) throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  const quote = payload as unknown as BackendQuote;
  const validMoney = (money: unknown): money is { amount: number } => isRecord(money) && typeof money.amount === "number" && Number.isFinite(money.amount);
  const validLines = Array.isArray(quote.lines) && quote.lines.every((line) => {
    if (!isRecord(line) || typeof line.sku !== "string" || typeof line.quantity !== "number" ||
        !Number.isInteger(line.quantity) || line.quantity <= 0) return false;
    return (line.productId === undefined || typeof line.productId === "string") &&
      (line.availability === undefined || ["AVAILABLE", "STOCK_LOW", "OUT_OF_STOCK", "UNDETERMINED"].includes(String(line.availability))) &&
      (line.unitPrice === undefined || (isRecord(line.unitPrice) && typeof line.unitPrice.amount === "number" &&
        Number.isFinite(line.unitPrice.amount) && line.unitPrice.amount >= 0 && line.unitPrice.currency === "PEN"));
  });
  const validSources = quote.sources === undefined || (isRecord(quote.sources) &&
    ["G6_REAL", "G5_FIXTURE", "MOCK"].includes(String(quote.sources.pricing)) &&
    ["G2_REAL", "G5_FIXTURE", "MOCK", "NOT_QUOTED"].includes(String(quote.sources.shipping)) &&
    ["G6_REAL", "G5_FIXTURE", "MOCK", "NOT_QUOTED"].includes(String(quote.sources.benefits)) &&
    ["G6_REAL", "G5_FIXTURE", "MOCK"].includes(String(quote.sources.inventoryRevalidation)));
  if (typeof quote.quoteId !== "string" || typeof quote.expiresAt !== "string" ||
      !validMoney(quote.subtotal) || !validMoney(quote.discount) || !validMoney(quote.shipping) ||
      typeof quote.shipping.estimatedDays !== "number" || !Number.isFinite(quote.shipping.estimatedDays) ||
      !validMoney(quote.total) || typeof quote.addressId !== "string" || !validLines ||
      typeof quote.cartVersion !== "number" || !Number.isInteger(quote.cartVersion) || !validSources ||
      (quote.selectedBenefit !== undefined && (!isRecord(quote.selectedBenefit) || typeof quote.selectedBenefit.type !== "string" || typeof quote.selectedBenefit.id !== "string" || !validMoney(quote.selectedBenefit.discount))) ||
      (quote.couponValidation !== undefined && (!isRecord(quote.couponValidation) || typeof quote.couponValidation.valid !== "boolean" ||
        (quote.couponValidation.reason !== undefined && typeof quote.couponValidation.reason !== "string")))) {
    throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  }
  const expiresAt = parseExpiry(quote.expiresAt);
  if (!quote.quoteId) throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  return {
    quoteId: quote.quoteId,
    expiresAt,
    subtotal: quote.subtotal.amount,
    discount: quote.discount.amount,
    shipping: quote.shipping.amount,
    estimatedDays: quote.shipping.estimatedDays,
    total: quote.total.amount,
    addressId: quote.addressId,
    cartVersion: quote.cartVersion,
    lines: quote.lines.map((line) => ({
      sku: line.sku,
      quantity: line.quantity,
      ...(typeof line.productId === "string" ? { productId: line.productId } : {}),
      ...(line.unitPrice ? { unitPrice: line.unitPrice.amount } : {}),
      ...(typeof line.availability === "string" ? { availability: line.availability } : {}),
    })),
    sources: quote.sources ? { ...quote.sources } : {
      pricing: "UNKNOWN", shipping: "UNKNOWN", benefits: "UNKNOWN", inventoryRevalidation: "UNKNOWN",
    },
    ...(quote.selectedBenefit ? { selectedBenefit: { type: quote.selectedBenefit.type, id: quote.selectedBenefit.id, discount: quote.selectedBenefit.discount.amount } } : {}),
    ...(quote.couponValidation ? { couponValidation: quote.couponValidation } : {}),
  };
}

function normalizeBenefit(
  payload: unknown,
  currentQuote: CheckoutQuote,
  couponRequested: boolean,
): CheckoutQuote {
  if (!isRecord(payload) || typeof payload.quoteId !== "string" || !payload.quoteId ||
      !isRecord(payload.total) || typeof payload.total.amount !== "number" || !Number.isFinite(payload.total.amount) ||
      !isRecord(payload.discount) || typeof payload.discount.amount !== "number" || !Number.isFinite(payload.discount.amount) ||
      (payload.selectedBenefit !== undefined && (!isRecord(payload.selectedBenefit) || typeof payload.selectedBenefit.type !== "string" ||
        typeof payload.selectedBenefit.id !== "string" || !isRecord(payload.selectedBenefit.discount) ||
        typeof payload.selectedBenefit.discount.amount !== "number" || !Number.isFinite(payload.selectedBenefit.discount.amount))) ||
      (payload.couponValidation !== undefined && (!isRecord(payload.couponValidation) || typeof payload.couponValidation.valid !== "boolean" ||
        (payload.couponValidation.reason !== undefined && typeof payload.couponValidation.reason !== "string")))) {
    throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  }
  // La evaluación sin cupón devuelve la cotización base sin `selectedBenefit`;
  // si se pidió un cupón, su ausencia es una respuesta incompleta y no un éxito,
  // salvo que el BFF confirme el rechazo comercial con `couponValidation`.
  if (couponRequested && !isRecord(payload.selectedBenefit) &&
      !(isRecord(payload.couponValidation) && payload.couponValidation.valid === false)) {
    throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
  }
  const expiresAt = parseExpiry(payload.expiresAt);

  // The G6 evaluation's result_amount is the authoritative amount already mapped to total.
  const selectedBenefit = isRecord(payload.selectedBenefit) ? {
    type: payload.selectedBenefit.type as string,
    id: payload.selectedBenefit.id as string,
    discount: (payload.selectedBenefit.discount as { amount: number }).amount,
  } : undefined;
  return {
    ...currentQuote,
    quoteId: payload.quoteId,
    expiresAt,
    total: payload.total.amount,
    discount: (payload.discount as { amount: number }).amount,
    selectedBenefit,
    couponValidation: isRecord(payload.couponValidation)
      ? payload.couponValidation as { valid: boolean; reason?: string }
      : undefined,
  };
}

export const checkoutApi = {
  getCurrentCart: requestCurrentCart,
  async listAddresses() {
    const addresses: unknown = await request("delivery-addresses", "GET");
    if (!Array.isArray(addresses)) throw new CheckoutApiError(502, "INVALID_BACKEND_RESPONSE");
    return addresses.map(parseAddress);
  },
  async createAddress(address: CheckoutAddressInput) {
    return parseAddress(await request("delivery-addresses", "POST", address));
  },
  async createQuote(addressId: string, cartVersion: number) {
    return normalizeQuote(await request("quotes", "POST", { addressId, cartVersion }));
  },
  async applyBenefit(currentQuote: CheckoutQuote, couponCode: string) {
    // Un código con formato inválido no llega al BFF: se rechaza con el mismo
    // código público que usa el backend y la cotización actual se conserva.
    if (couponCode && !isValidCouponCode(couponCode)) {
      throw new CheckoutApiError(400, "INVALID_COUPON_FORMAT");
    }
    // Omitir el código pide la evaluación base sin cupón; así un rechazo previo
    // no se confunde con una promoción automática devuelta por el BFF/G6.
    const payload = await request("benefits", "POST", couponCode
      ? { quoteId: currentQuote.quoteId, couponCode }
      : { quoteId: currentQuote.quoteId });
    return normalizeBenefit(payload, currentQuote, Boolean(couponCode));
  },
  async removeBenefit(currentQuote: CheckoutQuote) {
    // Re-evaluate the same basket without coupon_code so automatic promotions survive.
    return normalizeBenefit(await request("benefits", "POST", { quoteId: currentQuote.quoteId }), currentQuote, false);
  },
  async prepare(quoteId: string, cartVersion: number, idempotencyKey: string) {
    return parseOperation(await request("preparations", "POST", { quoteId, cartVersion, simulationConfirmed: true }, idempotencyKey));
  },
  async createOrder(operationId: string, contact: Contact, idempotencyKey: string, shippingQuoteConfirmedAt?: string) {
    return parseOperation(await request("orders", "POST", {
      checkoutOperationId: operationId,
      contact,
      paymentMethod: "TARJETA_CREDITO",
      ...(shippingQuoteConfirmedAt ? { shippingQuoteConfirmedAt } : {}),
    }, idempotencyKey));
  },
  async getOperation(operationId: string) {
    return parseOperation(await request(`operations/${encodeURIComponent(operationId)}`, "GET"), operationId);
  },
};

export type CheckoutMode = "local-fixtures" | "backend-mock" | "bff";
const configuredCheckoutMode = process.env.NEXT_PUBLIC_CHECKOUT_MODE;
export const checkoutMode: CheckoutMode =
  configuredCheckoutMode === "backend-mock" || configuredCheckoutMode === "bff" ? configuredCheckoutMode : "local-fixtures";
/** El flujo usa `/api/checkout/*` (Backend MOCK local o BFF real) en lugar de fixtures. */
export const backendMockEnabled = checkoutMode !== "local-fixtures";
/** El flujo usa la sesión de la cuenta y el BFF real (direcciones de G7, cotización y pedido en Ventas). */
export const checkoutBffEnabled = checkoutMode === "bff";
