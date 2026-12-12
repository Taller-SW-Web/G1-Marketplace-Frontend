import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { CartMergeCoordinator } from '@/features/cart/CartMergeCoordinator';
import { CartSessionMergeBridge } from '@/features/cart/CartSessionMergeBridge';
import { CartPageContainer } from '@/features/cart/CartPageContainer';
import { useCurrentCart } from '@/features/cart/useCurrentCart';
import { useMoveCartToWishlist } from '@/features/cart/useMoveCartToWishlist';
import {
  CART_CHANGED_EVENT,
  clearAnonymousCartPending,
  hasAnonymousCartPending,
  markAnonymousCartPending,
  notifyCartChanged,
} from '@/features/cart/cart-events';
import * as cartApi from '@/features/cart/api';
import * as cartPresentation from '@/features/cart/cart-presentation';
import * as authProvider from '@/features/auth/AuthProvider';
import type { CartSnapshot, MoveToWishlistResult } from '@/features/cart/types';

function CartPageWithCurrentCart() {
  const current = useCurrentCart(false);
  return (
    <CartPageContainer
      cart={current.cart}
      status={current.status}
      errorMessage={current.errorMessage}
      onRetry={current.retry}
    />
  );
}

describe('Integraciones reales del Carrito en Frontend (F-018, F-019, F-020, F-021)', () => {
  beforeEach(() => {
    clearAnonymousCartPending();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    clearAnonymousCartPending();
  });

  describe('F-019: lectura del carrito y recuperación de transporte', () => {
    it('muestra un error de transporte en español y permite recuperar el carrito al reintentar', async () => {
      const cartResponse = new Response(
        JSON.stringify({
          status: 'OK',
          data: {
            cartId: 'CART-REAL',
            version: 4,
            items: [
              {
                sku: 'INKA-PRO-M',
                name: 'Camiseta Deportiva Inka Pro',
                imageUrl: '/images/product-placeholder.svg',
                quantity: 1,
                unitPrice: { amount: 89.9, currency: 'PEN', version: 1 },
              },
            ],
            subtotal: { amount: 89.9, currency: 'PEN' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
      const fetchMock = vi.fn()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(cartResponse);
      vi.stubGlobal('fetch', fetchMock);

      try {
        render(<CartPageWithCurrentCart />);

        await waitFor(() => {
          expect(screen.getByRole('alert').textContent).toContain(
            'No pudimos cargar la información de tu carrito. Inténtalo nuevamente.',
          );
        });
        fireEvent.click(screen.getByRole('button', { name: 'Reintentar carga' }));

        await waitFor(() => {
          expect(screen.getByText('Camiseta Deportiva Inka Pro')).toBeDefined();
          expect(screen.getByText('S/ 89.90 PEN')).toBeDefined();
        });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/cart/current', { credentials: 'include' });
        expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/cart/current', { credentials: 'include' });
        expect(screen.queryByRole('alert')).toBeNull();
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  describe('F-020: CartMergeCoordinator en modo real por defecto y CartSessionMergeBridge', () => {
    it('usa modo real (useMock=false) por defecto y emite CART_CHANGED_EVENT al fusionar', async () => {
      const mergeSpy = vi.spyOn(cartApi, 'mergeAnonymousCartApi').mockResolvedValueOnce({
        cartId: 'REAL-AUTH-CART',
        version: 4,
        merged: true,
        adjustments: [],
        priceChanges: [],
      });
      const cartChangedSpy = vi.fn();
      window.addEventListener(CART_CHANGED_EVENT, cartChangedSpy);

      render(<CartMergeCoordinator sessionReady={true} />);

      await waitFor(() => {
        expect(mergeSpy).toHaveBeenCalledWith(false);
      });
      expect(cartChangedSpy).toHaveBeenCalledTimes(1);
      window.removeEventListener(CART_CHANGED_EVENT, cartChangedSpy);
    });

    it('CartSessionMergeBridge marca carrito anónimo pendiente y fusiona una vez tras login G7', async () => {
      let authState = {
        enabled: true,
        busy: false,
        session: { authenticated: false as const, scope: 'anonymous' },
        sync: async () => {},
      };
      vi.spyOn(authProvider, 'useAuth').mockImplementation(() => authState as never);

      const mergeSpy = vi.spyOn(cartApi, 'mergeAnonymousCartApi').mockResolvedValue({
        cartId: 'REAL-CART-99',
        version: 2,
        merged: true,
        adjustments: [],
        priceChanges: [],
      });

      const { rerender } = render(<CartSessionMergeBridge />);

      // 1. Usuario invitado agrega producto -> emite CART_CHANGED_EVENT
      act(() => {
        notifyCartChanged();
      });
      expect(hasAnonymousCartPending()).toBe(true);
      expect(mergeSpy).not.toHaveBeenCalled();

      // 2. Usuario inicia sesión en G7 -> se dispara fusión real una sola vez
      authState = {
        enabled: true,
        busy: false,
        session: {
          authenticated: true,
          scope: 'g7-scope-1',
          user: { id: 'u1', nombreCompleto: 'Andres', roles: ['CLIENTE'] },
        } as never,
        sync: async () => {},
      };
      rerender(<CartSessionMergeBridge />);

      await waitFor(() => {
        expect(mergeSpy).toHaveBeenCalledTimes(1);
        expect(mergeSpy).toHaveBeenCalledWith(false);
      });
      expect(hasAnonymousCartPending()).toBe(false);
    });

    it('CartSessionMergeBridge NO llama a merge-anonymous si el usuario no tenía carrito anónimo pendiente', () => {
      vi.spyOn(authProvider, 'useAuth').mockReturnValue({
        enabled: true,
        busy: false,
        session: {
          authenticated: true,
          scope: 'g7-scope-clean',
          user: { id: 'u1', nombreCompleto: 'Andres', roles: ['CLIENTE'] },
        },
        sync: async () => {},
      } as never);
      const mergeSpy = vi.spyOn(cartApi, 'mergeAnonymousCartApi');

      render(<CartSessionMergeBridge />);

      expect(mergeSpy).not.toHaveBeenCalled();
    });
  });

  describe('F-019 / F-021 / F-018: CartPageContainer estados reales G6, favoritos, errores y deshacer', () => {
    const outOfStockCart: CartSnapshot = {
      cartId: 'CART-G6-1',
      version: 3,
      items: [
        {
          sku: 'ADI-OUT-42',
          name: 'Zapatilla Agotada',
          quantity: 1,
          unitPrice: { amount: 259, currency: 'PEN', version: 7 },
          availability: 'OUT_OF_STOCK',
          attention: 'SIN_STOCK',
        },
      ],
      subtotal: { amount: 259, currency: 'PEN' },
    };

    it('traduce SIN_STOCK y DISPONIBILIDAD_PENDIENTE, deshabilita + y bloquea checkout', () => {
      render(
        <CartPageContainer
          cart={outOfStockCart}
          status="ready"
          onQuantityChange={vi.fn()}
          onRemove={vi.fn()}
          onMoveToWishlist={vi.fn()}
        />
      );

      expect(
        screen.getByText(/Producto sin stock disponible\. Quítalo o guárdalo en favoritos/i)
      ).toBeDefined();
      const plusBtn = screen.getByRole('button', { name: 'Aumentar cantidad' }) as HTMLButtonElement;
      expect(plusBtn.disabled).toBe(true);
      const checkoutBtn = screen.getByRole('button', { name: 'Iniciar Checkout' }) as HTMLButtonElement;
      expect(checkoutBtn.disabled).toBe(true);
    });

    it('traduce DISPONIBILIDAD_PENDIENTE a mensaje claro para el usuario', () => {
      render(
        <CartPageContainer
          cart={{
            cartId: 'CART-G6-2',
            version: 1,
            items: [
              {
                sku: 'ADI-IND-42',
                name: 'Zapatilla Indeterminada',
                quantity: 1,
                unitPrice: { amount: 199, currency: 'PEN', version: 2 },
                availability: 'UNAVAILABLE',
                attention: 'DISPONIBILIDAD_PENDIENTE',
              },
            ],
          }}
          status="ready"
        />
      );

      expect(screen.getByText(/No pudimos confirmar la disponibilidad en este momento/i)).toBeDefined();
    });

    it('renderiza botón Guardar para después en /carrito y exige login si authenticated=false (F-021)', () => {
      const onMoveToWishlist = vi.fn();
      const onRequireAuth = vi.fn();

      render(
        <CartPageContainer
          cart={outOfStockCart}
          status="ready"
          authenticated={false}
          onMoveToWishlist={onMoveToWishlist}
          onRequireAuth={onRequireAuth}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /Guardar producto ADI-OUT-42 en favoritos/i }));
      expect(onRequireAuth).toHaveBeenCalledWith('/carrito');
      expect(onMoveToWishlist).not.toHaveBeenCalled();
    });

    it('muestra error inline en estado ready, mensaje de estado y toast UndoRemovalFeedback (O-006)', () => {
      const onUndoRemove = vi.fn();
      const onDismissError = vi.fn();

      render(
        <CartPageContainer
          cart={outOfStockCart}
          status="ready"
          errorMessage="El producto está agotado y no puede actualizarse la cantidad."
          statusMessage="Producto guardado en favoritos y retirado del carrito."
          onDismissError={onDismissError}
          undoItem={{ sku: 'SKU-REMOVED', label: 'Camiseta Inka' }}
          onUndoRemove={onUndoRemove}
          onDismissUndo={vi.fn()}
        />
      );

      expect(screen.getByRole('alert').textContent).toContain('no puede actualizarse la cantidad');
      expect(screen.getByText('Producto guardado en favoritos y retirado del carrito.')).toBeDefined();
      fireEvent.click(screen.getByRole('button', { name: /Deshacer eliminación de Camiseta Inka/i }));
      expect(onUndoRemove).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: 'Cerrar mensaje de error' }));
      expect(onDismissError).toHaveBeenCalledTimes(1);
    });
  });

  describe('F-018 / F-021: API If-Match y useCurrentCart con deshacer y reconciliación', () => {
    it('moveCartItemToWishlistApi envía If-Match y traduce PRODUCT_NOT_AVAILABLE', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({ code: 'PRODUCT_NOT_AVAILABLE', message: 'Producto retirado del catálogo.' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        )
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(cartApi.moveCartItemToWishlistApi('ADI-1', false, 7)).rejects.toThrow(
        'Producto retirado del catálogo.'
      );
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/cart/current/items/ADI-1/move-to-wishlist',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({ 'If-Match': '7' }),
        })
      );
      vi.unstubAllGlobals();
    });

    it('O-006 restaura la cantidad completa en una sola mutación y conserva productId (F-018 → F-021)', async () => {
      const productUuid = '32a4172c-81b2-b643-1d0f-ae66f627f2ef';
      const initialCart: CartSnapshot = {
        cartId: 'CART-1',
        version: 2,
        items: [
          {
            sku: 'SKU-UNDO',
            productId: productUuid,
            name: 'Short Runner',
            quantity: 2,
            unitPrice: { amount: 80, currency: 'PEN' },
          },
        ],
        subtotal: { amount: 160, currency: 'PEN' },
      };
      const restoredCart: CartSnapshot = {
        cartId: 'CART-1', version: 4,
        items: [{ sku: 'SKU-UNDO', productId: productUuid, quantity: 2, unitPrice: { amount: 95, currency: 'PEN' } }],
        subtotal: { amount: 190, currency: 'PEN' },
      };
      let serverCart = initialCart;
      vi.spyOn(cartApi, 'getCartApi').mockImplementation(async () => serverCart);
      vi.spyOn(cartApi, 'removeCartItemApi').mockImplementationOnce(async () => {
        serverCart = { cartId: 'CART-1', version: 3, items: [], subtotal: null };
        return { success: true, status: 200, code: 'ITEM_REMOVED', message: 'Eliminado', cart: serverCart };
      });
      const addSpy = vi.spyOn(cartApi, 'addCartItemApi').mockImplementationOnce(async () => {
        serverCart = restoredCart;
        return { success: true, status: 201, code: 'ITEM_CREATED', message: 'Agregado', cart: restoredCart };
      });
      const patchSpy = vi.spyOn(cartApi, 'updateCartItemQuantityApi');

      const { result } = renderHook(() => useCurrentCart(false));

      await waitFor(() => {
        expect(result.current.status).toBe('ready');
      });

      await act(async () => {
        await result.current.handleRemove('SKU-UNDO', '/productos/short-runner');
      });

      expect(result.current.lastRemoved).toEqual({
        sku: 'SKU-UNDO',
        productId: productUuid,
        productHref: '/productos/short-runner',
        label: 'Short Runner',
        quantity: 2,
        previousUnitPrice: { amount: 80, currency: 'PEN' },
        restoreStage: 'initial',
      });

      await act(async () => {
        await result.current.handleUndoRemove();
      });

      expect(addSpy).toHaveBeenCalledWith(
        { sku: 'SKU-UNDO', productId: productUuid, quantity: 2 },
        false
      );
      expect(patchSpy).not.toHaveBeenCalled();
      expect(result.current.lastRemoved).toBeNull();
      expect(result.current.undoNotice).toEqual({ message: 'Se restauró con el precio actual' });
      expect(result.current.cart?.items[0]?.unitPrice?.amount).toBe(95);
    });

    it('O-006 muestra el precio vigente si el snapshot eliminado no tenía un precio previo para comparar', async () => {
      const initialCart: CartSnapshot = {
        cartId: 'CART-UNKNOWN-PRICE', version: 1,
        items: [{ sku: 'SKU-UNKNOWN-PRICE', name: 'Producto', quantity: 1 }],
      };
      const restoredCart: CartSnapshot = {
        cartId: 'CART-UNKNOWN-PRICE', version: 3,
        items: [{ sku: 'SKU-UNKNOWN-PRICE', name: 'Producto', quantity: 1, unitPrice: { amount: 95, currency: 'PEN' } }],
      };
      let serverCart = initialCart;
      vi.spyOn(cartApi, 'getCartApi').mockImplementation(async () => serverCart);
      vi.spyOn(cartApi, 'removeCartItemApi').mockImplementationOnce(async () => {
        serverCart = { cartId: 'CART-UNKNOWN-PRICE', version: 2, items: [] };
        return { success: true, status: 200, code: 'ITEM_REMOVED', message: 'Eliminado', cart: serverCart };
      });
      vi.spyOn(cartApi, 'addCartItemApi').mockImplementationOnce(async () => {
        serverCart = restoredCart;
        return { success: true, status: 201, code: 'ITEM_CREATED', message: 'Agregado', cart: restoredCart };
      });

      const { result } = renderHook(() => useCurrentCart(false));
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await act(async () => { await result.current.handleRemove('SKU-UNKNOWN-PRICE', '/productos/producto'); });
      await act(async () => { await result.current.handleUndoRemove(); });

      expect(result.current.undoNotice).toEqual({ message: 'Se restauró con el precio actual' });
    });

    it('O-006 resuelve la ficha antes de guardar el contexto de Deshacer', async () => {
      const initialCart: CartSnapshot = {
        cartId: 'CART-LINK', version: 1,
        items: [{ sku: 'SKU-LINK', productId: 'PRODUCT-1', name: 'Producto', quantity: 1 }],
      };
      vi.spyOn(cartApi, 'getCartApi').mockResolvedValue(initialCart);
      vi.spyOn(cartApi, 'removeCartItemApi').mockResolvedValueOnce({
        success: true, status: 200, code: 'ITEM_REMOVED', message: 'Eliminado',
        cart: { cartId: 'CART-LINK', version: 2, items: [] },
      });
      const resolveSpy = vi.spyOn(cartPresentation, 'resolveCartPresentation').mockResolvedValueOnce({
        productHref: '/productos/producto-encontrado',
      });

      const { result } = renderHook(() => useCurrentCart(false));
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await act(async () => { await result.current.handleRemove('SKU-LINK'); });

      expect(resolveSpy).toHaveBeenCalledWith({ sku: 'SKU-LINK', name: 'Producto', imageUrl: undefined });
      expect(result.current.lastRemoved).toMatchObject({ productHref: '/productos/producto-encontrado' });
    });

    it('O-006 no quita la línea si Catálogo no puede resolver una ficha para el enlace de disponibilidad', async () => {
      const initialCart: CartSnapshot = {
        cartId: 'CART-LINK-UNAVAILABLE', version: 1,
        items: [{ sku: 'SKU-LINK-UNAVAILABLE', name: 'Producto sin ficha', quantity: 1 }],
      };
      vi.spyOn(cartApi, 'getCartApi').mockResolvedValue(initialCart);
      const removeSpy = vi.spyOn(cartApi, 'removeCartItemApi');
      vi.spyOn(cartPresentation, 'resolveCartPresentation').mockResolvedValueOnce(undefined);

      const { result } = renderHook(() => useCurrentCart(false));
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await act(async () => { await result.current.handleRemove('SKU-LINK-UNAVAILABLE'); });

      expect(removeSpy).not.toHaveBeenCalled();
      expect(result.current.cart?.items).toHaveLength(1);
      expect(result.current.lastRemoved).toBeNull();
      expect(result.current.errorMessage).toContain('No encontramos la ficha del producto');
    });

    it('O-006 conserva Deshacer ante 503 de G6 y reintenta una restauración atómica completa', async () => {
      const productUuid = '32a4172c-81b2-b643-1d0f-ae66f627f2ef';
      const initialCart: CartSnapshot = {
        cartId: 'CART-1', version: 2,
        items: [{ sku: 'SKU-RETRY', productId: productUuid, name: 'Casaca Trail', quantity: 3, unitPrice: { amount: 150, currency: 'PEN' } }],
        subtotal: { amount: 450, currency: 'PEN' },
      };
      const restoredCart: CartSnapshot = { ...initialCart, version: 4 };
      let serverCart: CartSnapshot = initialCart;
      vi.spyOn(cartApi, 'getCartApi').mockImplementation(async () => serverCart);
      vi.spyOn(cartApi, 'removeCartItemApi').mockImplementationOnce(async () => {
        serverCart = { cartId: 'CART-1', version: 3, items: [], subtotal: null };
        return { success: true, status: 200, code: 'ITEM_REMOVED', message: 'Eliminado', cart: serverCart };
      });
      const addSpy = vi.spyOn(cartApi, 'addCartItemApi')
        .mockResolvedValueOnce({ success: false, status: 503, code: 'COMMERCE_DATA_UNAVAILABLE', message: 'G6 no responde.' })
        .mockImplementationOnce(async () => {
          serverCart = restoredCart;
          return { success: true, status: 201, code: 'ITEM_CREATED', message: 'Agregado', cart: restoredCart };
        });
      const patchSpy = vi.spyOn(cartApi, 'updateCartItemQuantityApi');
      const { result } = renderHook(() => useCurrentCart(false));
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await act(async () => { await result.current.handleRemove('SKU-RETRY', '/productos/producto'); });
      await act(async () => { await result.current.handleUndoRemove(); });

      expect(result.current.errorMessage).toContain('Deshacer sigue disponible');
      expect(result.current.lastRemoved).toMatchObject({ restoreStage: 'needs_check', quantity: 3 });
      expect(patchSpy).not.toHaveBeenCalled();

      await act(async () => { await result.current.handleUndoRemove(); });
      expect(addSpy).toHaveBeenNthCalledWith(2, { sku: 'SKU-RETRY', productId: productUuid, quantity: 3 }, false);
      expect(patchSpy).not.toHaveBeenCalled();
      expect(result.current.lastRemoved).toBeNull();
      expect(result.current.cart?.items[0]?.quantity).toBe(3);
    });

    it('O-006 consulta el carrito antes de reintentar un POST incierto para no duplicar la cantidad', async () => {
      const initialCart: CartSnapshot = {
        cartId: 'CART-1', version: 2,
        items: [{ sku: 'SKU-UNCERTAIN', name: 'Medias Running', quantity: 2, unitPrice: { amount: 45, currency: 'PEN' } }],
        subtotal: { amount: 90, currency: 'PEN' },
      };
      let serverCart: CartSnapshot = initialCart;
      vi.spyOn(cartApi, 'getCartApi').mockImplementation(async () => serverCart);
      vi.spyOn(cartApi, 'removeCartItemApi').mockImplementationOnce(async () => {
        serverCart = { cartId: 'CART-1', version: 3, items: [], subtotal: null };
        return { success: true, status: 200, code: 'ITEM_REMOVED', message: 'Eliminado', cart: serverCart };
      });
      const addSpy = vi.spyOn(cartApi, 'addCartItemApi').mockImplementationOnce(async () => {
        serverCart = { ...initialCart, version: 4 };
        return { success: false, status: 503, code: 'COMMERCE_DATA_UNAVAILABLE', message: 'Respuesta perdida tras procesar el alta.' };
      });
      const { result } = renderHook(() => useCurrentCart(false));
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await act(async () => { await result.current.handleRemove('SKU-UNCERTAIN', '/productos/producto'); });
      await act(async () => { await result.current.handleUndoRemove(); });
      await act(async () => { await result.current.handleUndoRemove(); });

      expect(addSpy).toHaveBeenCalledTimes(1);
      expect(result.current.cart?.items[0]?.quantity).toBe(2);
      expect(result.current.lastRemoved).toBeNull();
    });

    it('O-006 restaura la cantidad completa además de un alta concurrente tras una respuesta incierta', async () => {
      const originalCart: CartSnapshot = {
        cartId: 'CART-CONCURRENT', version: 2,
        items: [{ sku: 'SKU-CONCURRENT', name: 'Medias Running', quantity: 2, unitPrice: { amount: 45, currency: 'PEN' } }],
        subtotal: { amount: 90, currency: 'PEN' },
      };
      let serverCart: CartSnapshot = originalCart;
      vi.spyOn(cartApi, 'getCartApi').mockImplementation(async () => serverCart);
      vi.spyOn(cartApi, 'removeCartItemApi').mockImplementationOnce(async () => {
        serverCart = { cartId: 'CART-CONCURRENT', version: 3, items: [], subtotal: null };
        return { success: true, status: 200, code: 'ITEM_REMOVED', message: 'Eliminado', cart: serverCart };
      });
      const addSpy = vi.spyOn(cartApi, 'addCartItemApi')
        .mockImplementationOnce(async () => {
          serverCart = {
            cartId: 'CART-CONCURRENT', version: 4,
            items: [{ sku: 'SKU-CONCURRENT', name: 'Medias Running', quantity: 1, unitPrice: { amount: 45, currency: 'PEN' } }],
            subtotal: { amount: 45, currency: 'PEN' },
          };
          return { success: false, status: 503, code: 'COMMERCE_DATA_UNAVAILABLE', message: 'Respuesta perdida.' };
        })
        .mockImplementationOnce(async () => {
          serverCart = {
            cartId: 'CART-CONCURRENT', version: 5,
            items: [{ sku: 'SKU-CONCURRENT', name: 'Medias Running', quantity: 3, unitPrice: { amount: 45, currency: 'PEN' } }],
            subtotal: { amount: 135, currency: 'PEN' },
          };
          return { success: true, status: 200, code: 'ITEM_INCREMENTED', message: 'Agregado', cart: serverCart };
        });

      const { result } = renderHook(() => useCurrentCart(false));
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await act(async () => { await result.current.handleRemove('SKU-CONCURRENT', '/productos/producto'); });
      await act(async () => { await result.current.handleUndoRemove(); });
      await act(async () => { await result.current.handleUndoRemove(); });

      expect(addSpy).toHaveBeenNthCalledWith(2, { sku: 'SKU-CONCURRENT', quantity: 2 }, false);
      expect(result.current.cart?.items[0]?.quantity).toBe(3);
      expect(result.current.lastRemoved).toBeNull();
    });

    it('O-006 no restaura una línea agotada y conserva el enlace a su ficha', async () => {
      const initialCart: CartSnapshot = {
        cartId: 'CART-OUT', version: 1,
        items: [{ sku: 'SKU-OUT', name: 'Producto agotado', quantity: 1, unitPrice: { amount: 30, currency: 'PEN' } }],
      };
      vi.spyOn(cartApi, 'getCartApi').mockResolvedValue(initialCart);
      vi.spyOn(cartApi, 'removeCartItemApi').mockResolvedValueOnce({
        success: true, status: 200, code: 'ITEM_REMOVED', message: 'Eliminado',
        cart: { cartId: 'CART-OUT', version: 2, items: [] },
      });
      vi.spyOn(cartApi, 'addCartItemApi').mockResolvedValueOnce({
        success: false, status: 404, code: 'SKU_NOT_AVAILABLE', message: 'SKU sin disponibilidad.',
      });
      const { result } = renderHook(() => useCurrentCart(false));
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await act(async () => { await result.current.handleRemove('SKU-OUT', '/productos/producto-agotado'); });
      await act(async () => { await result.current.handleUndoRemove(); });

      expect(result.current.lastRemoved).toBeNull();
      expect(result.current.undoNotice).toEqual({ message: 'Ya no está disponible.', productHref: '/productos/producto-agotado' });
    });

    it('O-006 no repite el POST si la restauración fue confirmada y solo falla la sincronización final', async () => {
      const productUuid = '32a4172c-81b2-b643-1d0f-ae66f627f2ef';
      let serverQty = 1;
      let serverVersion = 2;
      let failNextGet = false;

      const buildServerCart = (): CartSnapshot => ({
        cartId: 'CART-IDEMPOTENT',
        version: serverVersion,
        items:
          serverQty > 0
            ? [
                {
                  sku: 'SKU-QTY1',
                  productId: productUuid,
                  name: 'Medias Running',
                  quantity: serverQty,
                  unitPrice: { amount: 45, currency: 'PEN' },
                },
              ]
            : [],
        subtotal: serverQty > 0 ? { amount: 45 * serverQty, currency: 'PEN' } : null,
      });

      const getSpy = vi.spyOn(cartApi, 'getCartApi').mockImplementation(async () => {
        if (failNextGet) {
          failNextGet = false;
          throw new Error('Error temporal al sincronizar el carrito.');
        }
        return buildServerCart();
      });
      vi.spyOn(cartApi, 'removeCartItemApi').mockImplementationOnce(async () => {
        serverQty = 0;
        serverVersion = 3;
        return {
          success: true,
          status: 200,
          code: 'ITEM_REMOVED',
          message: 'Eliminado',
          cart: buildServerCart(),
        };
      });
      // Simula comportamiento real del backend: el POST agrega la cantidad solicitada de forma atómica.
      const addSpy = vi.spyOn(cartApi, 'addCartItemApi').mockImplementation(async () => {
        serverQty += 1;
        serverVersion += 1;
        return {
          success: true,
          status: 201,
          code: 'ITEM_CREATED',
          message: 'Agregado',
          cart: buildServerCart(),
        };
      });
      const patchSpy = vi.spyOn(cartApi, 'updateCartItemQuantityApi');

      const { result } = renderHook(() => useCurrentCart(false));

      await waitFor(() => {
        expect(result.current.status).toBe('ready');
      });

      await act(async () => {
        await result.current.handleRemove('SKU-QTY1', '/productos/producto');
      });
      expect(serverQty).toBe(0);

      // El POST de Undo tendrá éxito (qty -> 1), pero el GET final fallará
      failNextGet = true;
      await act(async () => {
        await result.current.handleUndoRemove();
      });

      expect(addSpy).toHaveBeenCalledTimes(1);
      expect(patchSpy).not.toHaveBeenCalled();
      expect(serverQty).toBe(1);
      expect(result.current.errorMessage).toContain('Se confirmó la restauración de Medias Running');
      expect(result.current.lastRemoved).toMatchObject({
        sku: 'SKU-QTY1',
        productId: productUuid,
        quantity: 1,
        restoreStage: 'needs_refresh',
      });

      // Reintentar Undo solo debe re-ejecutar GET (nunca repetir POST ni subir cantidad a 2)
      const getCallsBeforeRetry = getSpy.mock.calls.length;
      await act(async () => {
        await result.current.handleUndoRemove();
      });

      expect(addSpy).toHaveBeenCalledTimes(1);
      expect(patchSpy).not.toHaveBeenCalled();
      expect(getSpy.mock.calls.length).toBeGreaterThan(getCallsBeforeRetry);
      expect(serverQty).toBe(1);
      expect(result.current.cart?.items).toHaveLength(1);
      expect(result.current.cart?.items[0]?.quantity).toBe(1);
      expect(result.current.errorMessage).toBeUndefined();
      expect(result.current.lastRemoved).toBeNull();
    });

    it('O-006 no afirma que restauró la cantidad completa cuando GET devuelve una cantidad menor', async () => {
      const initialCart: CartSnapshot = {
        cartId: 'CART-MISMATCH', version: 1,
        items: [{ sku: 'SKU-MISMATCH', name: 'Producto', quantity: 2, unitPrice: { amount: 45, currency: 'PEN' } }],
      };
      const shortCart: CartSnapshot = {
        cartId: 'CART-MISMATCH', version: 3,
        items: [{ sku: 'SKU-MISMATCH', name: 'Producto', quantity: 1, unitPrice: { amount: 45, currency: 'PEN' } }],
      };
      const restoredCart: CartSnapshot = {
        cartId: 'CART-MISMATCH', version: 4,
        items: [{ sku: 'SKU-MISMATCH', name: 'Producto', quantity: 2, unitPrice: { amount: 45, currency: 'PEN' } }],
      };
      let deleteConfirmed = false;
      let postCompleted = false;
      let getCountAfterPost = 0;
      vi.spyOn(cartApi, 'getCartApi').mockImplementation(async () => {
        if (!deleteConfirmed) return initialCart;
        if (!postCompleted) return { cartId: 'CART-MISMATCH', version: 2, items: [] };
        getCountAfterPost += 1;
        return getCountAfterPost === 1 ? shortCart : restoredCart;
      });
      vi.spyOn(cartApi, 'removeCartItemApi').mockImplementationOnce(async () => {
        deleteConfirmed = true;
        return {
          success: true, status: 200, code: 'ITEM_REMOVED', message: 'Eliminado',
          cart: { cartId: 'CART-MISMATCH', version: 2, items: [] },
        };
      });
      const addSpy = vi.spyOn(cartApi, 'addCartItemApi').mockImplementationOnce(async () => {
        postCompleted = true;
        return { success: true, status: 201, code: 'ITEM_CREATED', message: 'Agregado', cart: restoredCart };
      });

      const { result } = renderHook(() => useCurrentCart(false));
      await waitFor(() => expect(result.current.status).toBe('ready'));
      await act(async () => { await result.current.handleRemove('SKU-MISMATCH', '/productos/producto'); });
      await act(async () => { await result.current.handleUndoRemove(); });

      expect(result.current.errorMessage).toContain('El servidor no muestra la cantidad completa restaurada');
      expect(result.current.errorMessage).not.toContain('Se confirmó la restauración');
      expect(result.current.lastRemoved).toMatchObject({ restoreStage: 'needs_refresh', quantity: 2 });

      await act(async () => { await result.current.handleUndoRemove(); });
      expect(addSpy).toHaveBeenCalledTimes(1);
      expect(result.current.errorMessage).toBeUndefined();
      expect(result.current.lastRemoved).toBeNull();
      expect(result.current.cart?.items[0]?.quantity).toBe(2);
    });

    it('CartPageContainer ofrece Reintentar sincronización cuando restoreStage es needs_refresh sin mostrar toast duplicado', () => {
      const onUndoRemove = vi.fn();

      render(
        <CartPageContainer
          cart={{
            cartId: 'CART-SYNC',
            version: 4,
            items: [
              {
                sku: 'SKU-QTY1',
                name: 'Medias Running',
                quantity: 1,
                unitPrice: { amount: 45, currency: 'PEN' },
              },
            ],
            subtotal: { amount: 45, currency: 'PEN' },
          }}
          status="ready"
          errorMessage="Se restauró Medias Running, pero no pudimos sincronizar la vista del carrito."
          undoItem={{
            sku: 'SKU-QTY1',
            label: 'Medias Running',
            quantity: 1,
            restoreStage: 'needs_refresh',
          }}
          onUndoRemove={onUndoRemove}
          onDismissUndo={vi.fn()}
        />
      );

      expect(screen.queryByRole('button', { name: /Deshacer eliminación/i })).toBeNull();
      const syncRetryBtn = screen.getByRole('button', { name: 'Reintentar sincronización' });
      fireEvent.click(syncRetryBtn);
      expect(onUndoRemove).toHaveBeenCalledTimes(1);
    });

    it('CartPageContainer expone la ficha cuando Deshacer confirma que el producto ya no está disponible', () => {
      render(<CartPageContainer cart={{ cartId: 'CART-OUT', version: 2, items: [] }} status="empty"
        statusMessage="Ya no está disponible." statusHref="/productos/producto-agotado" />);
      const link = screen.getByRole('link', { name: 'Ver producto' });
      expect(link.getAttribute('href')).toBe('/productos/producto-agotado');
      expect(screen.getByRole('status').textContent).toContain('Ya no está disponible.');
    });

    it('flujo real deshacer eliminación → mover a favoritos conserva productId de extremo a extremo', async () => {
      const productUuid = '32a4172c-81b2-b643-1d0f-ae66f627f2ef';
      let persistedProductId: string | undefined = productUuid;
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (url === '/api/cart/current' && method === 'GET') {
          return new Response(
            JSON.stringify({
              status: 'OK',
              data: {
                cartId: 'CART-REAL',
                version: 3,
                items: [
                  {
                    sku: 'ADI-IG7760-42',
                    ...(persistedProductId ? { productId: persistedProductId } : {}),
                    quantity: 1,
                    unitPrice: { amount: 259, currency: 'PEN', version: 7 },
                    availability: 'AVAILABLE',
                    attention: null,
                  },
                ],
                subtotal: { amount: 259, currency: 'PEN' },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url === '/api/cart/current/items/ADI-IG7760-42' && method === 'DELETE') {
          persistedProductId = undefined;
          return new Response(null, { status: 204, headers: { 'X-Cart-Version': '4' } });
        }
        if (url === '/api/cart/current/items' && method === 'POST') {
          const parsed = JSON.parse(String(init?.body ?? '{}')) as { sku?: string; productId?: string };
          persistedProductId = parsed.productId;
          return new Response(
            JSON.stringify({
              status: 'ITEM_CREATED',
              data: {
                cartId: 'CART-REAL',
                version: 5,
                items: [
                  {
                    sku: parsed.sku,
                    ...(parsed.productId ? { productId: parsed.productId } : {}),
                    quantity: 1,
                    unitPrice: { amount: 259, currency: 'PEN', version: 7 },
                  },
                ],
              },
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url === '/api/cart/current/items/ADI-IG7760-42/move-to-wishlist' && method === 'POST') {
          if (!persistedProductId) {
            return new Response(
              JSON.stringify({ code: 'PRODUCT_NOT_AVAILABLE', message: 'Falta productId' }),
              { status: 404, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({
              status: 'OK',
              data: {
                cartId: 'CART-REAL',
                version: 6,
                productId: persistedProductId,
                wishlistCreated: true,
              },
            }),
            { status: 201, headers: { 'Content-Type': 'application/json', 'X-Cart-Version': '6' } }
          );
        }
        return new Response(JSON.stringify({ error: 'unexpected' }), { status: 500 });
      });
      vi.stubGlobal('fetch', fetchMock);

      try {
        const cartHook = renderHook(() => useCurrentCart(false));
        const moveHook = renderHook(() => useMoveCartToWishlist(false));

        await waitFor(() => {
          expect(cartHook.result.current.status).toBe('ready');
        });
        expect(cartHook.result.current.cart?.items[0].productId).toBe(productUuid);

        await act(async () => {
          await cartHook.result.current.handleRemove('ADI-IG7760-42', '/productos/adidas-ig7760');
        });
        await act(async () => {
          await cartHook.result.current.handleUndoRemove();
        });

        // El POST de restauración preservó productId en el backend simulado
        expect(persistedProductId).toBe(productUuid);

        let moved: MoveToWishlistResult | null = null;
        await act(async () => {
          moved = await moveHook.result.current.moveItem('ADI-IG7760-42', true, 5);
        });

        expect(moved).toEqual({
          cartId: 'CART-REAL',
          version: 6,
          productId: productUuid,
          wishlistCreated: true,
        });
        expect(moveHook.result.current.status).toBe('MOVED');
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('useCurrentCart no borra la línea si DELETE falla con 409 y reconcilia con GET', async () => {
      const initialCart: CartSnapshot = {
        cartId: 'CART-1',
        version: 2,
        items: [{ sku: 'SKU-KEEP', name: 'Polera', quantity: 1, unitPrice: { amount: 90, currency: 'PEN' } }],
        subtotal: { amount: 90, currency: 'PEN' },
      };
      const getSpy = vi.spyOn(cartApi, 'getCartApi').mockResolvedValue(initialCart);
      vi.spyOn(cartApi, 'removeCartItemApi').mockResolvedValueOnce({
        success: false,
        status: 409,
        code: 'CART_CONFLICT',
        message: 'El carrito cambió en otra pestaña.',
      });

      const { result } = renderHook(() => useCurrentCart(false));

      await waitFor(() => {
        expect(result.current.status).toBe('ready');
      });

      await act(async () => {
        await result.current.handleRemove('SKU-KEEP', '/productos/polera');
      });

      expect(result.current.errorMessage).toBe('El carrito cambió en otra pestaña.');
      expect(result.current.lastRemoved).toBeNull();
      expect(result.current.cart?.items).toHaveLength(1);
      expect(getSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('cart-events helpers', () => {
    it('marca, consulta y limpia el indicador de carrito anónimo pendiente', () => {
      expect(hasAnonymousCartPending()).toBe(false);
      markAnonymousCartPending();
      expect(hasAnonymousCartPending()).toBe(true);
      clearAnonymousCartPending();
      expect(hasAnonymousCartPending()).toBe(false);
    });
  });
});
