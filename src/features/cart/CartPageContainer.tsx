'use client';

import Link from 'next/link';
import type { CartSnapshot } from './types';
import { CartLine } from './CartLine';
import { CartSubtotal } from './CartSubtotal';
import { UndoRemovalFeedback } from './UndoRemovalFeedback';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Button } from '@/shared/ui/Button';
import { CartIllustration } from '@/shared/ui/Illustrations';

export interface CartPageContainerProps {
  cart: CartSnapshot | null;
  status: 'loading' | 'ready' | 'empty' | 'error';
  errorMessage?: string;
  statusMessage?: string | null;
  authenticated?: boolean;
  onRetry?: () => void;
  onCheckout?: () => void;
  onQuantityChange?: (sku: string, qty: number) => void;
  onRemove?: (sku: string, productHref?: string) => void;
  onMoveToWishlist?: (sku: string) => Promise<void> | void;
  onRequireAuth?: (returnPath: string) => void;
  onDismissError?: () => void;
  statusHref?: string;
  onDismissStatus?: () => void;
  undoItem?: {
    sku: string;
    label: string;
    quantity?: number;
    productHref?: string;
    restoreStage?: 'initial' | 'needs_check' | 'needs_refresh';
  } | null;
  undoBusy?: boolean;
  onUndoRemove?: () => void;
  onDismissUndo?: () => void;
  isBusy?: boolean;
}

/**
 * CMP-F019-001 · CartPageContainer
 * Vista principal del Carrito de Compras (V-008).
 * REGLA ESTRICTA (RC-F-019-01): Carrito vacío NUNCA renderiza el resumen ni el CTA de checkout.
 */
export function CartPageContainer({
  cart,
  status,
  errorMessage,
  statusMessage,
  authenticated = true,
  onRetry,
  onCheckout = () => {},
  onQuantityChange,
  onRemove,
  onMoveToWishlist,
  onRequireAuth,
  onDismissError,
  statusHref,
  onDismissStatus,
  undoItem,
  undoBusy = false,
  onUndoRemove,
  onDismissUndo,
  isBusy = false,
}: CartPageContainerProps) {
  if (status === 'loading') {
    return (
      <main className="cart-page-container container" aria-busy="true">
        <h1 className="cart-page-title">Carrito de compras</h1>
        <div className="cart-loading-state" role="status" aria-label="Cargando tu carrito">
          <p className="cart-loading-banner">Cargando productos de tu carrito…</p>
          <div className="cart-skeleton-column" aria-hidden="true">
            <div className="cart-skeleton-card" />
            <div className="cart-skeleton-card" />
          </div>
          <div className="cart-skeleton-summary" aria-hidden="true" />
        </div>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className="cart-page-container container">
        <h1 className="cart-page-title">Carrito de compras</h1>
        <div className="cart-error-state" role="alert">
          <p>{errorMessage || 'No pudimos cargar la información de tu carrito.'}</p>
          {onRetry && (
            <Button type="button" variant="primary" onClick={onRetry}>
              Reintentar carga
            </Button>
          )}
        </div>
      </main>
    );
  }

  const undoStage = undoItem?.restoreStage ?? 'initial';
  const isUndoRecovery = Boolean(undoItem && undoStage !== 'initial');

  const feedbackNotices = (
    <>
      {errorMessage && (
        <div className="cart-inline-alert" role="alert">
          <p>{errorMessage}</p>
          <div className="cart-inline-alert-actions">
            {isUndoRecovery && onUndoRemove && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={undoBusy}
                onClick={onUndoRemove}
              >
                {undoBusy
                  ? undoStage === 'needs_refresh'
                    ? 'Sincronizando…'
                    : 'Restaurando…'
                  : undoStage === 'needs_refresh'
                    ? 'Reintentar sincronización'
                    : 'Reintentar Deshacer'}
              </Button>
            )}
            {onDismissError && !isUndoRecovery && (
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                onClick={onDismissError}
                aria-label="Cerrar mensaje de error"
              >
                Cerrar
              </Button>
            )}
          </div>
        </div>
      )}
      {statusMessage && (
        <div className="cart-inline-status" role="status" aria-live="polite">
          <p>{statusMessage}</p>
          {statusHref && <Link href={statusHref}>Ver producto</Link>}
          {onDismissStatus && <Button type="button" variant="tertiary" size="sm" onClick={onDismissStatus}>Cerrar</Button>}
        </div>
      )}
      {undoItem && undoStage === 'initial' && onUndoRemove && onDismissUndo && (
        <UndoRemovalFeedback
          key={undoItem.sku}
          label={undoItem.label}
          busy={undoBusy}
          onUndo={onUndoRemove}
          onDismiss={onDismissUndo}
        />
      )}
    </>
  );

  const items = cart?.items ?? [];
  const isEmpty = status === 'empty' || items.length === 0;

  if (isEmpty) {
    return (
      <main className="cart-page-container container">
        <h1 className="cart-page-title">Carrito de compras</h1>
        {feedbackNotices}
        <div className="cart-empty-wrapper">
          <EmptyState
            title="Tu carrito está vacío"
            description="Aún no has agregado productos. Explora nuestra tienda y encuentra el mejor equipamiento deportivo."
            icon={<CartIllustration />}
            actions={
              <Link href="/catalogo">
                <Button type="button" variant="primary">
                  Explorar catálogo
                </Button>
              </Link>
            }
          />
        </div>
      </main>
    );
  }

  // Bloquear subtotal/checkout si falta precio, hay advertencias de atención o falta stock real en G6
  const hasIncompletePrices = items.some((it) => !it.unitPrice || Boolean(it.attention) || it.availability === 'OUT_OF_STOCK');
  const subtotal = hasIncompletePrices
    ? null
    : (cart?.subtotal !== undefined && cart.subtotal !== null
        ? cart.subtotal
        : {
            amount: items.reduce((acc, it) => acc + (it.unitPrice?.amount ?? 0) * it.quantity, 0),
            currency: items[0]?.unitPrice?.currency || 'PEN',
          });

  return (
    <main className="cart-page-container container">
      <div className="cart-header-row">
        <h1 className="cart-page-title">Carrito de compras</h1>
        <span className="cart-items-count-badge">
          {items.reduce((acc, it) => acc + it.quantity, 0)} {items.length === 1 ? 'artículo' : 'artículos'}
        </span>
      </div>

      {feedbackNotices}

      <div className="cart-grid-layout">
        {/* Listado de ítems */}
        <section className="cart-lines-list" aria-label="Productos en tu carrito">
          {items.map((line) => (
            <CartLine
              key={line.sku}
              line={line}
              busy={isBusy}
              authenticated={authenticated}
              onQuantityChange={onQuantityChange}
              onRemove={onRemove}
              onMoveToWishlist={onMoveToWishlist}
              onRequireAuth={onRequireAuth}
            />
          ))}
        </section>

        {/* Resumen del pedido (Subtotal) */}
        <CartSubtotal
          subtotal={subtotal}
          canCheckout={!hasIncompletePrices && items.length > 0}
          onCheckout={onCheckout}
          isBusy={isBusy}
          itemCount={items.reduce((acc, it) => acc + it.quantity, 0)}
        />
      </div>
    </main>
  );
}
