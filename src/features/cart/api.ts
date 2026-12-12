import type { AddToCartPayload, CartItemDTO, CartMutationCode, CartMutationResult, CartSnapshot, CartMergeResult, MergeAdjustment, MergePriceChange, MoveToWishlistResult } from './types';
import { readCartPresentation } from './cart-presentation';

// Almacén en memoria para simular persistencia MOCK en Hito 3 si el backend no está disponible
let mockCart: CartSnapshot = {
  cartId: 'MOCK-CART-001',
  version: 1,
  items: [],
};

interface BffErrorResponse {
  error?: {
    code?: string;
    message?: string;
  } | string;
  code?: string;
  message?: string;
}

interface BffSuccessResponse {
  data?: {
    cartId: string;
    version: number;
    items?: CartItemDTO[];
  };
}

function normalizeMutationCart(data: BffSuccessResponse['data']): CartSnapshot | undefined {
  if (!data) return;
  return { ...data, items: (data.items ?? []).map(item => ({ ...item, ...readCartPresentation(item) })) };
}

function normalizeMergePriceChanges(value: unknown): MergePriceChange[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('Respuesta inválida de cambios de precio.');
  return value.map((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) throw new Error('Respuesta inválida de cambios de precio.');
    const change = entry as Record<string, unknown>;
    if (typeof change.sku !== 'string' || change.sku.trim().length === 0
      || typeof change.previousUnitPrice !== 'number' || !Number.isFinite(change.previousUnitPrice) || change.previousUnitPrice < 0
      || typeof change.confirmedUnitPrice !== 'number' || !Number.isFinite(change.confirmedUnitPrice) || change.confirmedUnitPrice < 0
      || typeof change.currency !== 'string' || !/^[A-Z]{3}$/u.test(change.currency)) {
      throw new Error('Respuesta inválida de cambios de precio.');
    }
    return {
      sku: change.sku,
      previousUnitPrice: change.previousUnitPrice,
      confirmedUnitPrice: change.confirmedUnitPrice,
      currency: change.currency,
    };
  });
}

/**
 * Cliente de Cart API con soporte para modo MOCK (Hito 3 / Semana 8)
 * y llamada real al BFF cuando esté disponible.
 */
export async function addCartItemApi(
  payload: AddToCartPayload,
  useMock: boolean = true
): Promise<CartMutationResult> {
  if (!Number.isInteger(payload.quantity) || payload.quantity < 1 || payload.quantity > 99) {
    return {
      success: false,
      status: 400,
      code: 'INVALID_QUANTITY',
      message: 'La cantidad debe ser un entero entre 1 y 99.',
    };
  }

  if (useMock) {
    // Simulación MOCK controlada para H3
    await new Promise((resolve) => setTimeout(resolve, 350));

    // Regla de simulación de rechazo por producto sin stock (caso negativo para QA)
    const mockSku = payload.sku ?? payload.productId ?? '';
    if (mockSku.toUpperCase().includes('OUT-OF-STOCK') || mockSku === 'SKU-UNAVAILABLE') {
      return {
        success: false,
        status: 404,
        code: 'SKU_NOT_AVAILABLE',
        message: 'El producto solicitado no está disponible para compra.',
      };
    }

    // Regla de simulación de límite de stock (409 STOCK_LIMIT_REACHED)
    const existingIndex = mockCart.items.findIndex((it) => it.sku === mockSku);
    if (existingIndex >= 0 && mockCart.items[existingIndex].quantity + payload.quantity > 3) {
      return {
        success: payload.quantity === 1,
        status: 409,
        code: 'STOCK_LIMIT_REACHED',
        message: payload.quantity === 1
          ? 'Ajustamos la cantidad al máximo disponible (3 unidades).'
          : 'No pudimos restaurar la cantidad completa disponible.',
        item: { ...mockCart.items[existingIndex] },
        cart: { ...mockCart },
      };
    }

    if (existingIndex >= 0) {
      // Línea incrementada (200)
      mockCart.version += 1;
      mockCart.items[existingIndex].quantity += payload.quantity;
      return {
        success: true,
        status: 200,
        code: 'ITEM_INCREMENTED',
        message: 'Producto incrementado en el carrito.',
        item: { ...mockCart.items[existingIndex] },
        cart: { ...mockCart },
      };
    }

    // Línea creada (201)
    mockCart.version += 1;
    const newItem: CartItemDTO = {
      sku: mockSku,
      name: 'Camiseta Deportiva Inka Pro',
      quantity: payload.quantity,
      unitPrice: {
        amount: 89.9,
        currency: 'PEN',
        version: 1,
      },
    };
    mockCart.items.push(newItem);

    return {
      success: true,
      status: 201,
      code: 'ITEM_CREATED',
      message: 'Producto agregado al carrito.',
      item: newItem,
      cart: { ...mockCart },
    };
  }

  // Llamada real al BFF de Next.js
  try {
    const res = await fetch('/api/cart/current/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });

    const json = (await res.json().catch(() => ({}))) as BffErrorResponse & BffSuccessResponse;

    if (!res.ok) {
      const errCode = (
        json.code ??
        (typeof json.error === 'object' ? json.error?.code : undefined) ??
        (typeof json.error === 'string' ? json.error : undefined) ??
        'ERROR'
      ) as CartMutationCode;

      const errMessage = (
        json.message ??
        (typeof json.error === 'object' ? json.error?.message : undefined) ??
        (typeof json.error === 'string' ? json.error : undefined) ??
        'Error al agregar el producto al carrito.'
      );

      return {
        success: false,
        status: (res.status === 400 || res.status === 404 || res.status === 409 || res.status === 503 ? res.status : 500),
        code: errCode,
        message: errMessage,
      };
    }

    const cartData = normalizeMutationCart(json.data);
    const items = cartData?.items ?? [];
    return {
      success: true,
      status: (res.status === 201 ? 201 : 200),
      code: res.status === 201 ? 'ITEM_CREATED' : 'ITEM_INCREMENTED',
      message: 'Operación confirmada por el servidor.',
      item: items.find((i) => i.sku === payload.sku || i.productId === payload.productId),
      cart: cartData,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'No fue posible conectar con el servidor backend.';
    return {
      success: false,
      status: 503,
      code: 'COMMERCE_DATA_UNAVAILABLE',
      message,
    };
  }
}

/**
 * Obtener carrito actual (para F-019)
 */
export async function getCartApi(useMock: boolean = true): Promise<CartSnapshot> {
  if (useMock) {
    const hasIncompletePrices = mockCart.items.some((it) => !it.unitPrice);
    const subtotal = (mockCart.items.length > 0 && !hasIncompletePrices)
      ? {
          amount: Number(
            mockCart.items.reduce(
              (acc, it) => acc + (it.unitPrice?.amount ?? 0) * it.quantity,
              0
            ).toFixed(2)
          ),
          currency: mockCart.items[0]?.unitPrice?.currency || 'PEN',
        }
      : null;

    return {
      ...mockCart,
      subtotal,
    };
  }
  let res: Response;
  try {
    res = await fetch('/api/cart/current', {
      credentials: 'include',
    });
  } catch (error: unknown) {
    throw new Error('No pudimos cargar la información de tu carrito. Inténtalo nuevamente.', { cause: error });
  }
  if (!res.ok) {
    throw new Error(`Error ${res.status}: no se pudo obtener el carrito del backend`);
  }
  const json = await res.json();
  const data = json.data;
  return {
    cartId: data?.cartId ?? null,
    version: data?.version ?? 0,
    items: (data?.items ?? []).map((it: CartItemDTO) => ({
      sku: it.sku,
      ...(it.productId ? { productId: it.productId } : {}),
      ...readCartPresentation(it),
      quantity: it.quantity,
      unitPrice: it.unitPrice
        ? {
            amount: Number(it.unitPrice.amount),
            currency: it.unitPrice.currency || 'PEN',
            version: it.unitPrice.version || 1,
          }
        : undefined,
      availability: it.availability || 'AVAILABLE',
      attention: it.attention ?? null,
    })),
    subtotal: data?.subtotal ?? null,
  };
}

/**
 * Actualizar cantidad de un ítem en el carrito (F-017)
 */
export async function updateCartItemQuantityApi(
  sku: string,
  quantity: number,
  expectedVersion?: number,
  useMock: boolean = true
): Promise<CartMutationResult> {
  if (quantity < 1 || quantity > 99) {
    return {
      success: false,
      status: 400,
      code: 'INVALID_QUANTITY',
      message: 'La cantidad debe ser un entero entre 1 y 99.',
    };
  }

  if (useMock) {
    await new Promise((resolve) => setTimeout(resolve, 200));

    const existingIndex = mockCart.items.findIndex((it) => it.sku === sku);
    if (existingIndex < 0) {
      return {
        success: false,
        status: 404,
        code: 'SKU_NOT_AVAILABLE',
        message: 'El ítem no existe en el carrito.',
      };
    }

    if (expectedVersion !== undefined && expectedVersion !== mockCart.version) {
      return {
        success: false,
        status: 409,
        code: 'CART_CONFLICT',
        message: 'El carrito ha sido modificado concurrentemente.',
        cart: { ...mockCart },
      };
    }

    // Fixture sintético MOCK para pruebas locales (SPEC React §8, RC-F-017-03):
    // No representa stock real ni consulta a G6 (gate G-QUANTITY / X-P0-03 bloqueado).
    const isMockFixture = sku.includes('LIMITED') || sku.includes('FIXTURE-STOCK-3');
    if (isMockFixture && quantity > 3) {
      mockCart.items[existingIndex].quantity = 3;
      mockCart.version += 1;
      return {
        success: false,
        status: 409,
        code: 'STOCK_LIMIT_REACHED',
        message: 'Stock insuficiente para este fixture. Cantidad ajustada al límite (3 unidades).',
        item: { ...mockCart.items[existingIndex] },
        cart: { ...mockCart },
      };
    }

    mockCart.items[existingIndex].quantity = quantity;
    mockCart.version += 1;

    return {
      success: true,
      status: 200,
      code: 'QUANTITY_UPDATED',
      message: 'Cantidad actualizada correctamente.',
      item: { ...mockCart.items[existingIndex] },
      cart: { ...mockCart },
    };
  }

  // Llamada real al BFF de Next.js
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (expectedVersion !== undefined) {
      headers['If-Match'] = String(expectedVersion);
    }

    const res = await fetch(`/api/cart/current/items/${encodeURIComponent(sku)}`, {
      method: 'PATCH',
      headers,
      credentials: 'include',
      body: JSON.stringify({ quantity }),
    });

    const json = (await res.json().catch(() => ({}))) as BffErrorResponse & BffSuccessResponse;

    if (!res.ok) {
      const errCode = (
        json.code ??
        (typeof json.error === 'object' ? json.error?.code : undefined) ??
        (typeof json.error === 'string' ? json.error : undefined) ??
        'ERROR'
      ) as CartMutationCode;

      const errMessage = (
        json.message ??
        (typeof json.error === 'object' ? json.error?.message : undefined) ??
        (typeof json.error === 'string' ? json.error : undefined) ??
        'Error al actualizar la cantidad.'
      );

      return {
        success: false,
        status: (res.status === 400 || res.status === 404 || res.status === 409 || res.status === 503 ? res.status : 500),
        code: errCode,
        message: errMessage,
      };
    }

    const cartData = normalizeMutationCart(json.data);
    const items = cartData?.items ?? [];
    return {
      success: true,
      status: 200,
      code: 'QUANTITY_UPDATED',
      message: 'Cantidad actualizada correctamente.',
      item: items.find((i) => i.sku === sku),
      cart: cartData,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'No fue posible conectar con el servidor backend.';
    return {
      success: false,
      status: 503,
      code: 'COMMERCE_DATA_UNAVAILABLE',
      message,
    };
  }
}


/**
 * TASK-F018-FE-001: Quitar un ítem del carrito (DELETE)
 */
export async function removeCartItemApi(
  sku: string,
  expectedVersion?: number,
  useMock: boolean = true
): Promise<CartMutationResult> {
  const trimmed = sku.trim();
  if (!trimmed) {
    return {
      success: false,
      status: 400,
      code: 'SKU_NOT_AVAILABLE',
      message: 'El parámetro SKU es requerido.',
    };
  }

  if (useMock) {
    await new Promise((resolve) => setTimeout(resolve, 150));

    if (expectedVersion !== undefined && expectedVersion !== mockCart.version) {
      return {
        success: false,
        status: 409,
        code: 'CART_CONFLICT',
        message: 'El carrito ha sido modificado concurrentemente.',
        cart: { ...mockCart },
      };
    }

    const removedItem = mockCart.items.find((it) => it.sku === trimmed);
    mockCart.items = mockCart.items.filter((it) => it.sku !== trimmed);
    if (removedItem) {
      mockCart.version += 1;
    }

    return {
      success: true,
      status: 200,
      code: 'ITEM_REMOVED',
      message: 'Ítem eliminado correctamente del carrito.',
      item: removedItem,
      cart: { ...mockCart },
    };
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (expectedVersion !== undefined) {
      headers['If-Match'] = String(expectedVersion);
    }

    const res = await fetch(`/api/cart/current/items/${encodeURIComponent(trimmed)}`, {
      method: 'DELETE',
      headers,
      credentials: 'include',
    });

    if (res.status === 204 || res.ok) {
      const rawVersion = res.headers.get('x-cart-version');
      const newVersion = rawVersion ? parseInt(rawVersion, 10) : undefined;
      return {
        success: true,
        status: 200,
        code: 'ITEM_REMOVED',
        message: 'Ítem eliminado correctamente.',
        cart: newVersion ? { cartId: '', version: newVersion, items: [] } : undefined,
      };
    }

    const json = (await res.json().catch(() => ({}))) as BffErrorResponse;
    const errCode = (
      json.code ??
      (typeof json.error === 'object' ? json.error?.code : undefined) ??
      (typeof json.error === 'string' ? json.error : undefined) ??
      'ERROR'
    ) as CartMutationCode;

    const errMessage = (
      json.message ??
      (typeof json.error === 'object' ? json.error?.message : undefined) ??
      (typeof json.error === 'string' ? json.error : undefined) ??
      'Error al eliminar el ítem del carrito.'
    );

    return {
      success: false,
      status: (res.status === 400 || res.status === 404 || res.status === 409 || res.status === 503 ? res.status : 500),
      code: errCode,
      message: errMessage,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'No fue posible conectar con el servidor backend.';
    return {
      success: false,
      status: 503,
      code: 'COMMERCE_DATA_UNAVAILABLE',
      message,
    };
  }
}

/**
 * Reiniciar mock para pruebas unitarias
 */
export function resetMockCart(initialCart?: Partial<CartSnapshot>) {
  mockCart = {
    cartId: 'MOCK-CART-001',
    version: 1,
    items: [],
    ...initialCart,
  };
}

/**
 * Fusionar carrito anónimo al iniciar sesión (F-020)
 */
export async function mergeAnonymousCartApi(useMock: boolean = true): Promise<CartMergeResult> {
  if (useMock) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const adjustments: MergeAdjustment[] = [];

    mockCart.items.forEach((it) => {
      if (it.quantity > 99) {
        adjustments.push({
          sku: it.sku,
          requestedQuantity: it.quantity,
          confirmedQuantity: 99,
          reason: 'STOCK_LIMIT',
        });
        it.quantity = 99;
      }
    });

    const hadItems = mockCart.items.length > 0;
    return {
      cartId: 'MOCK-AUTH-CART-001',
      version: mockCart.version + 1,
      merged: hadItems,
      adjustments,
      priceChanges: [],
    };
  }

  const res = await fetch('/api/cart/current/merge-anonymous', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'include',
  });

  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as BffErrorResponse;
    const message =
      json.message ??
      (typeof json.error === 'object' ? json.error?.message : undefined) ??
      (typeof json.error === 'string' ? json.error : undefined) ??
      `Error ${res.status}: no se pudo fusionar el carrito`;
    throw new Error(message);
  }

  const json = await res.json();
  const data = json.data;
  return {
    cartId: data?.cartId ?? '',
    version: data?.version ?? 0,
    merged: Boolean(data?.merged),
    adjustments: data?.adjustments ?? [],
    // Older deployed BFFs omit this field; the current contract always returns it.
    priceChanges: normalizeMergePriceChanges(data?.priceChanges),
  };
}


/**
 * Mover un ítem del carrito a favoritos (F-021)
 */
export async function moveCartItemToWishlistApi(
  sku: string,
  useMock: boolean = true,
  expectedVersion?: number
): Promise<MoveToWishlistResult> {
  if (useMock) {
    const itemIndex = mockCart.items.findIndex((it) => it.sku === sku);
    if (itemIndex === -1) {
      throw new Error(`Error 404: CART_ITEM_NOT_FOUND`);
    }
    mockCart.items.splice(itemIndex, 1);
    mockCart.version += 1;
    return {
      cartId: mockCart.cartId ?? 'MOCK-CART-001',
      version: mockCart.version,
      productId: sku.replace(/^SKU-/, 'PRD-'),
      wishlistCreated: true,
    };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (expectedVersion !== undefined) {
    headers['If-Match'] = String(expectedVersion);
  }

  const res = await fetch(`/api/cart/current/items/${encodeURIComponent(sku)}/move-to-wishlist`, {
    method: 'POST',
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as BffErrorResponse;
    const errCode =
      json.code ??
      (typeof json.error === 'object' ? json.error?.code : undefined) ??
      (typeof json.error === 'string' ? json.error : undefined);
    const errMessage =
      json.message ??
      (typeof json.error === 'object' ? json.error?.message : undefined) ??
      (typeof json.error === 'string' ? json.error : undefined);

    if (res.status === 401 || errCode === 'UNAUTHENTICATED') {
      throw new Error('Inicia sesión para guardar productos en favoritos.');
    }
    if (errCode === 'PRODUCT_NOT_AVAILABLE') {
      throw new Error(errMessage || 'Este producto ya no está disponible para guardarse en favoritos.');
    }
    if (res.status === 409 || errCode === 'CART_CONFLICT') {
      throw new Error('Tu carrito se actualizó recientemente. Intenta guardar el producto nuevamente.');
    }
    if (res.status === 503 || errCode === 'CATALOG_UNAVAILABLE') {
      throw new Error('No pudimos verificar el producto en el catálogo. Inténtalo nuevamente.');
    }
    throw new Error(errMessage || `Error ${res.status}: no se pudo mover el producto a favoritos`);
  }

  const json = await res.json();
  const data = json.data;
  return {
    cartId: data?.cartId ?? '',
    version: data?.version ?? 0,
    productId: data?.productId ?? '',
    wishlistCreated: Boolean(data?.wishlistCreated),
  };
}
