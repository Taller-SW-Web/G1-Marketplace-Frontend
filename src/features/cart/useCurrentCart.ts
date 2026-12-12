'use client';

import { useState, useEffect, useCallback } from 'react';
import type { CartSnapshot } from './types';
import { addCartItemApi, getCartApi, updateCartItemQuantityApi, removeCartItemApi } from './api';
import { resolveCartPresentation } from './cart-presentation';
import { CART_CHANGED_EVENT, notifyCartChanged } from './cart-events';

export type UndoRestoreStage = 'initial' | 'needs_check' | 'needs_refresh';

export interface RemovedCartItemUndo {
  sku: string;
  productId?: string;
  productHref?: string;
  label: string;
  quantity: number;
  previousUnitPrice?: CartSnapshot['items'][number]['unitPrice'];
  restoreStage?: UndoRestoreStage;
}

export interface CartUndoNotice {
  message: string;
  productHref?: string;
}

function mergeCartWithPresentation(incomingCart: CartSnapshot, previousCart: CartSnapshot | null): CartSnapshot {
  return {
    ...incomingCart,
    items: incomingCart.items.map((newItem) => {
      const existing = previousCart?.items.find((it) => it.sku === newItem.sku);
      return {
        ...newItem,
        productId: newItem.productId ?? existing?.productId,
        name: newItem.name ?? existing?.name,
        imageUrl: newItem.imageUrl ?? existing?.imageUrl,
        variantName: newItem.variantName ?? existing?.variantName,
        productHref: newItem.productHref ?? existing?.productHref,
      };
    }),
  };
}

export function useCurrentCart(useMock: boolean = true) {
  const [cart, setCart] = useState<CartSnapshot | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [isBusy, setIsBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [lastRemoved, setLastRemoved] = useState<RemovedCartItemUndo | null>(null);
  const [undoNotice, setUndoNotice] = useState<CartUndoNotice | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadCart() {
      try {
        const data = await getCartApi(useMock);
        if (!cancelled) {
          setCart((prev) => mergeCartWithPresentation(data, prev));
          if (!data.items || data.items.length === 0) {
            setStatus('empty');
          } else {
            setStatus('ready');
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setStatus('error');
          setErrorMessage(err instanceof Error ? err.message : 'Error al consultar el carrito.');
        }
      }
    }

    loadCart();

    return () => {
      cancelled = true;
    };
  }, [useMock, reloadKey]);

  // Mantener /carrito sincronizado cuando la fusión F-020 o el panel lateral cambian el carrito
  useEffect(() => {
    const refresh = () => setReloadKey((k) => k + 1);
    window.addEventListener(CART_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(CART_CHANGED_EVENT, refresh);
  }, []);

  const retry = useCallback(() => {
    setStatus('loading');
    setErrorMessage(undefined);
    setReloadKey((k) => k + 1);
  }, []);

  const refreshCart = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(undefined);
  }, []);

  const dismissUndoNotice = useCallback(() => {
    setUndoNotice(null);
  }, []);

  const dismissUndo = useCallback(() => {
    setLastRemoved(null);
    setUndoNotice(null);
  }, []);

  const handleQuantityChange = useCallback(
    async (sku: string, newQty: number) => {
      if (newQty < 1 || newQty > 99) return;
      setIsBusy(true);
      try {
        const result = await updateCartItemQuantityApi(sku, newQty, cart?.version, useMock);

        if (result.success && result.cart) {
          setCart((prev) => mergeCartWithPresentation(result.cart!, prev));
          setErrorMessage(undefined);
          notifyCartChanged();
        } else if (result.success) {
          setCart((prev) => {
            if (!prev) return prev;
            const updatedItems = prev.items.map((it) =>
              it.sku === sku ? { ...it, quantity: newQty } : it
            );
            return {
              ...prev,
              version: prev.version + 1,
              items: updatedItems,
            };
          });
          setErrorMessage(undefined);
          notifyCartChanged();
        } else {
          // Reconciliar tras 409 CART_CONFLICT o 404 SKU_NOT_AVAILABLE según SPEC React §5
          if (result.status === 409 || result.code === 'CART_CONFLICT' || result.status === 404) {
            try {
              const freshSnapshot = await getCartApi(useMock);
              setCart((prev) => mergeCartWithPresentation(freshSnapshot, prev));
              setStatus(freshSnapshot.items.length === 0 ? 'empty' : 'ready');
            } catch {
              // si falla GET, conservar el snapshot previo
            }
          }
          setErrorMessage(result.message);
        }
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Error al actualizar la cantidad.');
      } finally {
        setIsBusy(false);
      }
    },
    [cart, useMock]
  );

  const handleRemove = useCallback(
    async (sku: string, productHref?: string) => {
      const removedLine = cart?.items.find((it) => it.sku === sku);
      if (!cart || !removedLine) return;
      let resolvedProductHref = productHref ?? removedLine.productHref;
      setIsBusy(true);
      setErrorMessage(undefined);
      setUndoNotice(null);
      try {
        if (!resolvedProductHref) {
          const presentation = await resolveCartPresentation({
            sku: removedLine.sku,
            name: removedLine.name,
            imageUrl: removedLine.imageUrl,
          });
          resolvedProductHref = presentation?.productHref;
        }

        if (!resolvedProductHref) {
          setErrorMessage('No encontramos la ficha del producto. No se quitó del carrito; inténtalo nuevamente más tarde.');
          return;
        }

        const result = await removeCartItemApi(sku, cart.version, useMock);
        if (!result.success) {
          if (result.status === 409 || result.code === 'CART_CONFLICT') {
            try {
              const freshSnapshot = await getCartApi(useMock);
              setCart((prev) => mergeCartWithPresentation(freshSnapshot, prev));
              setStatus(freshSnapshot.items.length === 0 ? 'empty' : 'ready');
            } catch {
              // conservar snapshot previo si GET falla
            }
          }
          setErrorMessage(result.message || 'No pudimos eliminar el producto del carrito.');
          return;
        }

        setCart((prev) => {
          if (!prev) return prev;
          const updatedItems = prev.items.filter((it) => it.sku !== sku);
          const newCart = {
            ...prev,
            version: result.cart?.version ?? prev.version + 1,
            items: updatedItems,
            subtotal: updatedItems.length === 0 ? null : undefined,
          };
          if (updatedItems.length === 0) {
            setStatus('empty');
          }
          return newCart;
        });

        setLastRemoved({
          sku: removedLine.sku,
          ...(removedLine.productId ? { productId: removedLine.productId } : {}),
          ...(resolvedProductHref ? { productHref: resolvedProductHref } : {}),
          label: removedLine.name || removedLine.sku,
          quantity: removedLine.quantity,
          ...(removedLine.unitPrice ? { previousUnitPrice: removedLine.unitPrice } : {}),
          restoreStage: 'initial',
        });
        notifyCartChanged();
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Error al eliminar el producto.');
      } finally {
        setIsBusy(false);
      }
    },
    [cart, useMock]
  );

  const handleUndoRemove = useCallback(async () => {
    if (!lastRemoved || undoBusy) return;
    const itemToRestore = lastRemoved;
    let currentStage: UndoRestoreStage = itemToRestore.restoreStage ?? 'initial';
    const quantityToRestore = itemToRestore.quantity;
    let quantityVerificationError: string | undefined;

    setErrorMessage(undefined);
    setUndoBusy(true);
    try {
      if (currentStage === 'needs_check') {
        const checked = await getCartApi(useMock);
        const existing = checked.items.find((item) => item.sku === itemToRestore.sku);
        setCart((prev) => mergeCartWithPresentation(checked, prev));
        setStatus(checked.items.length === 0 ? 'empty' : 'ready');
        if (existing && existing.quantity >= itemToRestore.quantity) {
          currentStage = 'needs_refresh';
        } else {
          // The backend add is atomic; a smaller line can only be a separate
          // concurrent add, so restore the full removed quantity on top of it.
          currentStage = 'initial';
          setLastRemoved({ ...itemToRestore, restoreStage: 'initial' });
        }
      }

      if (currentStage === 'initial') {
        const added = await addCartItemApi(
          {
            sku: itemToRestore.sku,
            ...(itemToRestore.productId ? { productId: itemToRestore.productId } : {}),
            quantity: quantityToRestore,
          },
          useMock
        );
        if (!added.success) {
          if (added.status === 404 || ['SKU_NOT_AVAILABLE', 'PRODUCT_NOT_AVAILABLE', 'OUT_OF_STOCK'].includes(added.code)) {
            setLastRemoved(null);
            setUndoNotice({ message: 'Ya no está disponible.', ...(itemToRestore.productHref ? { productHref: itemToRestore.productHref } : {}) });
          } else if (added.code === 'STOCK_LIMIT_REACHED') {
            setLastRemoved(null);
            setUndoNotice({ message: 'No se pudo restaurar la cantidad completa.', ...(itemToRestore.productHref ? { productHref: itemToRestore.productHref } : {}) });
          } else {
            setLastRemoved({ ...itemToRestore, restoreStage: 'needs_check' });
            setErrorMessage('No pudimos confirmar la disponibilidad. Deshacer sigue disponible para reintentar.');
          }
          return;
        }
        if (added.cart) {
          setCart((prev) => mergeCartWithPresentation(added.cart!, prev));
          setStatus(added.cart.items.length === 0 ? 'empty' : 'ready');
        }
        currentStage = 'needs_refresh';
        setLastRemoved({
          ...itemToRestore,
          restoreStage: currentStage,
        });
      }

      const fresh = await getCartApi(useMock);
      const restored = fresh.items.find((item) => item.sku === itemToRestore.sku);
      if (!restored || restored.quantity < itemToRestore.quantity) {
        quantityVerificationError = 'El servidor no muestra la cantidad completa restaurada. Reintenta la sincronización antes de volver a agregar el producto.';
        throw new Error(quantityVerificationError);
      }
      setCart((prev) => mergeCartWithPresentation(fresh, prev));
      setStatus(fresh.items.length === 0 ? 'empty' : 'ready');
      setErrorMessage(undefined);
      setLastRemoved(null);
      const oldPrice = itemToRestore.previousUnitPrice;
      const newPrice = restored.unitPrice;
      const priceChanged = Boolean(newPrice && (!oldPrice
        || oldPrice.amount !== newPrice.amount || oldPrice.currency !== newPrice.currency));
      setUndoNotice(priceChanged ? { message: 'Se restauró con el precio actual' } : null);
      notifyCartChanged();
    } catch {
      const stage: UndoRestoreStage = currentStage === 'needs_refresh' ? 'needs_refresh' : 'needs_check';
      setLastRemoved({ ...itemToRestore, restoreStage: stage });
      setErrorMessage(quantityVerificationError ?? (stage === 'needs_refresh'
        ? `Se confirmó la restauración de ${itemToRestore.label}, pero no pudimos sincronizar el carrito. Reintenta la sincronización.`
        : 'No pudimos confirmar el resultado. Deshacer sigue disponible para reintentar.'));
    } finally {
      setUndoBusy(false);
    }
  }, [lastRemoved, undoBusy, useMock]);

  return {
    cart,
    status,
    errorMessage,
    undoNotice,
    isBusy,
    lastRemoved,
    undoBusy,
    retry,
    refreshCart,
    clearError,
    handleQuantityChange,
    handleRemove,
    handleUndoRemove,
    dismissUndo,
    dismissUndoNotice,
  };
}
