'use client';

import { useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { Button } from '@/shared/ui/Button';
import type { AddedToCartFeedbackProps } from './types';

type FeedbackProps = Omit<AddedToCartFeedbackProps, 'onViewCart'> & (
  | { cartHref: string; onViewCart?: never }
  | { cartHref?: never; onViewCart: AddedToCartFeedbackProps['onViewCart'] }
);

/**
 * CMP-F016-002 · AddedToCartFeedback (Overlay O-005)
 * Toast/banner no intrusivo que confirma la adición o explica el ajuste de cantidad.
 * Respeta DS-001: no roba foco, aria-live="polite", temporizador pausado al hover/foco.
 * REGLA ESTRICTA (UI-O005-004): NO muestra subtotal ni total final de checkout.
 */
export function AddedToCartFeedback({
  result,
  opened,
  onViewCart,
  onContinue,
  onClose,
  cartHref,
}: FeedbackProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const handleClose = useCallback(() => {
    if (onClose) {
      onClose();
    } else {
      onContinue();
    }
  }, [onClose, onContinue]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    timerRef.current = setTimeout(() => {
      handleClose();
    }, 6000);
  }, [stopTimer, handleClose]);

  useEffect(() => {
    if (opened && result?.success) {
      startTimer();
    } else {
      stopTimer();
    }
    return () => stopTimer();
  }, [opened, result, startTimer, stopTimer]);

  // Manejo de teclado (Escape para cerrar)
  useEffect(() => {
    if (!opened) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [opened, handleClose]);

  if (!opened || !result) {
    return null;
  }

  const isAdjusted = result.code === 'STOCK_LIMIT_REACHED' || result.status === 409;

  const titleText = isAdjusted
    ? 'Ajustamos la cantidad disponible en tu carrito'
    : 'Producto agregado al carrito';

  // Al agregar solo se avisa y se ofrece ir al carrito; el detalle se ve en el carrito lateral.
  // Únicamente cuando se ajusta la cantidad se explica el motivo.
  const descriptionText = isAdjusted
    ? (result.message || 'Se alcanzó el límite máximo de stock permitido para este producto.')
    : null;

  return (
    <div
      ref={containerRef}
      role={isAdjusted ? 'alert' : 'status'}
      aria-live="polite"
      className={`added-to-cart-feedback-banner ${isAdjusted ? 'added-to-cart-feedback-banner--adjusted' : ''}`}
      onMouseEnter={stopTimer}
      onMouseLeave={startTimer}
      onFocus={stopTimer}
      onBlur={startTimer}
      data-testid="added-to-cart-feedback"
    >
      <div className="feedback-content">
        <div className="feedback-icon-area" aria-hidden="true">
          {isAdjusted ? (
            <span className="feedback-badge feedback-badge--warning">⚠️</span>
          ) : (
            <span className="feedback-badge feedback-badge--success">✓</span>
          )}
        </div>

        <div className="feedback-text-area">
          <h3 className="feedback-title">{titleText}</h3>
          {descriptionText && <p className="feedback-description">{descriptionText}</p>}
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="feedback-close-btn"
          aria-label="Cerrar notificación"
        >
          ✕
        </button>
      </div>

      <div className="feedback-actions">
        <Link href="/catalogo" onClick={handleClose} className="button button--secondary button--sm feedback-back-btn">
          Volver al catálogo
        </Link>
        {cartHref ? (
          <Link href={cartHref} className="button button--primary button--sm feedback-view-cart-btn">Ir al carrito</Link>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onViewCart}
            className="feedback-view-cart-btn"
          >
            Ir al carrito
          </Button>
        )}
      </div>
    </div>
  );
}
