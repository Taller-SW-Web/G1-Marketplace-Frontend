'use client';

import { useState, useEffect, useCallback } from 'react';
import type { CartSnapshot } from './types';
import { addCartItemApi, getCartApi, updateCartItemQuantityApi, removeCartItemApi } from './api';
import { CART_CHANGED_EVENT, notifyCartChanged } from './cart-events';

export type UndoRestoreStage = 'initial' | 'needs_patch' | 'needs_refresh';

export interface RemovedCartItemUndo {
  sku: string;
  productId?: string;
  label: string;
  quantity: number;
  partialRestore?: boolean;
  restoreStage?: UndoRestoreStage;
  pendingVersion?: number;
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

  const dismissUndo = useCallback(() => {
    setLastRemoved(null);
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
    async (sku: string) => {
      const removedLine = cart?.items.find((it) => it.sku === sku);
      setIsBusy(true);
      try {
        const result = await removeCartItemApi(sku, cart?.version, useMock);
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

        setErrorMessage(undefined);
        setCart((prev) => {
          if (!prev) return prev;
          const updatedItems = prev.items.filter((it) => it.sku !== sku);
          const newCart = {
            ...prev,
            version: result.cart?.version ?? prev.version + 1,
            items: updatedItems,
            subtotal: updatedItems.length === 0 ? null : prev.subtotal,
          };
          if (updatedItems.length === 0) {
            setStatus('empty');
          }
          return newCart;
        });

        if (removedLine) {
          setLastRemoved({
            sku: removedLine.sku,
            ...(removedLine.productId ? { productId: removedLine.productId } : {}),
            label: removedLine.name || removedLine.sku,
            quantity: removedLine.quantity,
            partialRestore: false,
            restoreStage: 'initial',
          });
        }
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
    const initialStage: UndoRestoreStage =
      itemToRestore.restoreStage ?? (itemToRestore.partialRestore ? 'needs_patch' : 'initial');
    let currentStage: UndoRestoreStage = initialStage;
    let versionForPatch = itemToRestore.pendingVersion ?? cart?.version;

    setUndoBusy(true);
    try {
      if (currentStage === 'initial') {
        const added = await addCartItemApi(
          {
            sku: itemToRestore.sku,
            ...(itemToRestore.productId ? { productId: itemToRestore.productId } : {}),
            quantity: 1,
          },
          useMock
        );
        if (!added.success) {
          setErrorMessage(added.message || 'No pudimos restaurar el producto eliminado.');
          return;
        }
        if (added.cart) {
          setCart((prev) => mergeCartWithPresentation(added.cart!, prev));
          setStatus(added.cart.items.length === 0 ? 'empty' : 'ready');
          versionForPatch = added.cart.version;
        }
        currentStage = itemToRestore.quantity > 1 ? 'needs_patch' : 'needs_refresh';
        setLastRemoved({
          ...itemToRestore,
          partialRestore: currentStage === 'needs_patch',
          restoreStage: currentStage,
          ...(versionForPatch !== undefined ? { pendingVersion: versionForPatch } : {}),
        });
      }

      if (currentStage === 'needs_patch' && itemToRestore.quantity > 1) {
        const patched = await updateCartItemQuantityApi(
          itemToRestore.sku,
          itemToRestore.quantity,
          versionForPatch,
          useMock
        );
        if (!patched.success) {
          let nextVersion = versionForPatch;
          try {
            const partialFresh = await getCartApi(useMock);
            setCart((prev) => mergeCartWithPresentation(partialFresh, prev));
            setStatus(partialFresh.items.length === 0 ? 'empty' : 'ready');
            nextVersion = partialFresh.version;
          } catch {
            // conservar estado actual si GET falla
          }
          setLastRemoved({
            ...itemToRestore,
            partialRestore: true,
            restoreStage: 'needs_patch',
            ...(nextVersion !== undefined ? { pendingVersion: nextVersion } : {}),
          });
          setErrorMessage(
            `Se restauró 1 unidad de ${itemToRestore.label}, pero no pudimos restablecer la cantidad original (${itemToRestore.quantity}). ${patched.message || 'Puedes volver a intentarlo.'}`
          );
          notifyCartChanged();
          return;
        }
        if (patched.cart) {
          setCart((prev) => mergeCartWithPresentation(patched.cart!, prev));
          setStatus(patched.cart.items.length === 0 ? 'empty' : 'ready');
          versionForPatch = patched.cart.version;
        }
        currentStage = 'needs_refresh';
        setLastRemoved({
          ...itemToRestore,
          partialRestore: false,
          restoreStage: 'needs_refresh',
          ...(versionForPatch !== undefined ? { pendingVersion: versionForPatch } : {}),
        });
      }

      const fresh = await getCartApi(useMock);
      setCart((prev) => mergeCartWithPresentation(fresh, prev));
      setStatus(fresh.items.length === 0 ? 'empty' : 'ready');
      setErrorMessage(undefined);
      setLastRemoved(null);
      notifyCartChanged();
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : undefined;
      if (currentStage === 'needs_refresh') {
        setLastRemoved({
          ...itemToRestore,
          partialRestore: false,
          restoreStage: 'needs_refresh',
          ...(versionForPatch !== undefined ? { pendingVersion: versionForPatch } : {}),
        });
        setErrorMessage(
          `Se restauró ${itemToRestore.label}, pero no pudimos sincronizar la vista del carrito. ${detail || 'Reintenta para actualizarla.'}`
        );
      } else if (currentStage === 'needs_patch') {
        setLastRemoved({
          ...itemToRestore,
          partialRestore: true,
          restoreStage: 'needs_patch',
          ...(versionForPatch !== undefined ? { pendingVersion: versionForPatch } : {}),
        });
        setErrorMessage(
          `Se restauró 1 unidad de ${itemToRestore.label}, pero no pudimos restablecer la cantidad original (${itemToRestore.quantity}). ${detail || 'Puedes volver a intentarlo.'}`
        );
      } else {
        setErrorMessage(detail || 'No pudimos restaurar el producto.');
      }
    } finally {
      setUndoBusy(false);
    }
  }, [cart, lastRemoved, undoBusy, useMock]);

  return {
    cart,
    status,
    errorMessage,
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
  };
}
