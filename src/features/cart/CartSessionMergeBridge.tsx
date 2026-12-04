'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { CartMergeCoordinator } from './CartMergeCoordinator';
import {
  CART_CHANGED_EVENT,
  clearAnonymousCartPending,
  hasAnonymousCartPending,
  markAnonymousCartPending,
} from './cart-events';

/**
 * Puente global F-020 entre AuthProvider (G7) y CartMergeCoordinator.
 *
 * - Mientras la sesión es anónima, registra cualquier mutación del carrito para
 *   saber que existe un carrito de invitado pendiente de fusión.
 * - Cuando la sesión G7 queda confirmada (`sessionReady`) y hay un carrito anónimo
 *   pendiente, dispara una única fusión real (`POST /api/cart/current/merge-anonymous`)
 *   y sincroniza el resto de vistas mediante `CART_CHANGED_EVENT`.
 */
export function CartSessionMergeBridge() {
  const { enabled, session, busy } = useAuth();
  const sessionReady = enabled && !busy && session.authenticated;
  const scopeKey = sessionReady ? session.scope || 'authenticated' : null;

  const [prevScopeKey, setPrevScopeKey] = useState<string | null>(null);
  const [activeMergeScope, setActiveMergeScope] = useState<string | null>(null);

  if (scopeKey !== prevScopeKey) {
    setPrevScopeKey(scopeKey);
    setActiveMergeScope(scopeKey && hasAnonymousCartPending() ? scopeKey : null);
  }

  useEffect(() => {
    if (!enabled || busy || session.authenticated) return;
    const onAnonymousCartChange = () => {
      markAnonymousCartPending();
    };
    window.addEventListener(CART_CHANGED_EVENT, onAnonymousCartChange);
    return () => {
      window.removeEventListener(CART_CHANGED_EVENT, onAnonymousCartChange);
    };
  }, [enabled, busy, session.authenticated]);

  const handleMerged = useCallback(() => {
    clearAnonymousCartPending();
  }, []);

  if (!activeMergeScope) return null;

  return (
    <CartMergeCoordinator
      key={activeMergeScope}
      sessionReady={true}
      useMock={false}
      onMerged={handleMerged}
    />
  );
}
