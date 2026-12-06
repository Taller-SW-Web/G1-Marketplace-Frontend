'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAnonymousCartMerge } from './useAnonymousCartMerge';
import { MergeFailureNotice } from './MergeFailureNotice';
import { MergeAdjustmentsDialog } from './MergeAdjustmentsDialog';
import { notifyCartChanged } from './cart-events';
import type { CartMergeCoordinatorProps, CartMergeResult } from './types';

/**
 * CMP-F020-001: CartMergeCoordinator
 * Orquesta la fusión del carrito anónimo con el del usuario titular tras completar
 * el inicio de sesión (G7) y valida las reglas RC-F-020-01 a RC-F-020-04.
 */
export const CartMergeCoordinator: React.FC<CartMergeCoordinatorProps> = ({
  sessionReady,
  useMock = false,
  onMerged,
  onFailed,
}) => {
  const {
    status,
    adjustments,
    busy,
    executeMerge,
    continueWithoutMerge,
  } = useAnonymousCartMerge(useMock);

  const [dialogOpen, setDialogOpen] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const executedRef = useRef<boolean>(false);

  const presentMergeResult = useCallback((res: CartMergeResult) => {
    notifyCartChanged();
    onMerged?.(res);
    const hasQuantityReduction = res.adjustments.some((adjustment) => adjustment.confirmedQuantity < adjustment.requestedQuantity);
    const hasPriceChange = res.adjustments.some((adjustment) => /PRICE_CHANGED|PRICE_UPDATED/u.test(adjustment.reason));
    if (hasQuantityReduction) {
      setNotice(hasPriceChange ? 'Los precios del carrito se actualizaron con la fusión.' : null);
      setDialogOpen(true);
      return;
    }
    setNotice(hasPriceChange
      ? 'Los precios del carrito se actualizaron con la fusión.'
      : 'Tu carrito se combinó con tu cuenta.');
  }, [onMerged]);

  // Regla RC-F-020-02: MFA incompleto o sesión no lista no dispara la fusión
  useEffect(() => {
    if (!sessionReady) {
      executedRef.current = false;
      return;
    }
    if (executedRef.current) return;
    executedRef.current = true;

    executeMerge().then((res) => {
      if (res?.merged) {
        presentMergeResult(res);
      } else if (res && !res.merged) {
        // No había carrito anónimo (merged: false)
        onMerged?.(res);
      } else {
        onFailed?.();
      }
    });
  }, [sessionReady, executeMerge, presentMergeResult, onMerged, onFailed]);

  // Si el usuario eligió diferir la fusión (RC-F-020-03) o no hay feedback visible que mostrar
  if (
    status === 'DEFERRED' ||
    status === 'IDLE' ||
    status === 'NO_SOURCE' ||
    (status === 'MERGED' && !dialogOpen && !notice)
  ) {
    return null;
  }

  return (
    <div className="merge-coordinator container my-4">
      {status === 'MERGING' && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-600"
        >
          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <span>Sincronizando los productos de tu carrito…</span>
        </div>
      )}

      {status === 'FAILED' && (
        <MergeFailureNotice
          busy={busy}
          canRetry={true}
          onRetry={async () => {
            const res = await executeMerge();
            if (res?.merged) {
              presentMergeResult(res);
            } else if (res && !res.merged) {
              onMerged?.(res);
            } else {
              onFailed?.();
            }
          }}
          onContinueWithoutMerge={() => {
            continueWithoutMerge();
            onFailed?.();
          }}
        />
      )}

      {notice && <div className="merge-notice" role="status" aria-live="polite">
        <p>{notice}</p>
        <button type="button" aria-label="Cerrar aviso de fusión" onClick={() => setNotice(null)}>Cerrar</button>
      </div>}

      <MergeAdjustmentsDialog
        adjustments={adjustments}
        opened={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onViewCart={() => {
          setDialogOpen(false);
          if (typeof window !== 'undefined') {
            window.location.href = '/carrito';
          }
        }}
      />
    </div>
  );
};
