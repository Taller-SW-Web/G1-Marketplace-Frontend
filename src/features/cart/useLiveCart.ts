'use client';

import { useCallback, useEffect, useState } from 'react';
import { getCartApi, removeCartItemApi, updateCartItemQuantityApi } from './api';
import { CART_CHANGED_EVENT, notifyCartChanged } from './cart-events';
import type { CartSnapshot } from './types';

export type LiveCartStatus = 'loading' | 'ready' | 'empty' | 'error';

/**
 * Carrito «vivo» para el panel lateral: lee el carrito real del BFF, lo vuelve a leer
 * (sin parpadeo) cuando alguien lo cambia en cualquier parte de la app, y permite
 * cambiar cantidades y quitar productos con control de versión.
 */
export function useLiveCart() {
  const [cart, setCart] = useState<CartSnapshot | null>(null);
  const [status, setStatus] = useState<LiveCartStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [isBusy, setIsBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getCartApi(false).then((snapshot) => {
      if (cancelled) return;
      setCart(snapshot);
      setStatus(snapshot.items.length === 0 ? 'empty' : 'ready');
      setErrorMessage(undefined);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'No pudimos consultar el carrito.');
    });
    return () => { cancelled = true; };
  }, [reloadKey]);

  useEffect(() => {
    const refresh = () => setReloadKey((key) => key + 1);
    window.addEventListener(CART_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(CART_CHANGED_EVENT, refresh);
  }, []);

  const retry = useCallback(() => {
    setStatus('loading');
    setErrorMessage(undefined);
    setReloadKey((key) => key + 1);
  }, []);

  const version = cart?.version;

  const changeQuantity = useCallback(async (sku: string, quantity: number) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await updateCartItemQuantityApi(sku, quantity, version, false);
      // Éxito o conflicto de versión: en ambos casos se vuelve a leer el carrito real.
      if (result.success) notifyCartChanged();
      else {
        setErrorMessage(result.message);
        setReloadKey((key) => key + 1);
      }
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : 'No pudimos actualizar la cantidad.');
    } finally {
      setIsBusy(false);
    }
  }, [version, isBusy]);

  const remove = useCallback(async (sku: string) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const result = await removeCartItemApi(sku, version, false);
      if (!result.success) {
        // El servidor puede borrar el producto y aun así responder error: se confirma leyendo el carrito real.
        const fresh = await getCartApi(false);
        if (fresh.items.some((item) => item.sku === sku)) setErrorMessage(result.message);
      }
      notifyCartChanged();
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : 'No pudimos quitar el producto.');
    } finally {
      setIsBusy(false);
    }
  }, [version, isBusy]);

  return { cart, status, errorMessage, isBusy, retry, changeQuantity, remove };
}
