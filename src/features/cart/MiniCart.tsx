'use client';

import Link from 'next/link';
import { useEffect, useSyncExternalStore } from 'react';
import { CartItemThumbnail, useCartItemPresentation } from './CartItemThumbnail';
import { useLiveCart, type LiveCartStatus } from './useLiveCart';
import type { CartItemDTO, CartSnapshot } from './types';
import './mini-cart.css';

const money = (amount: number, currency = 'PEN') => (currency === 'PEN' ? 'S/ ' : `${currency} `) + amount.toFixed(2);

export interface MiniCartViewProps {
  cart: CartSnapshot | null;
  status: LiveCartStatus;
  errorMessage?: string;
  isBusy?: boolean;
  onRetry?: () => void;
  onQuantityChange?: (sku: string, quantity: number) => void;
  onRemove?: (sku: string) => void;
}

/** Subtotal solo si todos los precios están confirmados: nunca se muestra S/ 0.00 por falta de datos. */
function subtotalOf(items: CartItemDTO[], cart: CartSnapshot | null) {
  if (items.some((item) => !item.unitPrice || Boolean(item.attention))) return null;
  if (cart?.subtotal) return cart.subtotal;
  return {
    amount: items.reduce((total, item) => total + (item.unitPrice?.amount ?? 0) * item.quantity, 0),
    currency: items[0]?.unitPrice?.currency || 'PEN',
  };
}

function MiniCartItem({ line, busy, onQuantityChange, onRemove }: {
  line: CartItemDTO;
  busy: boolean;
  onQuantityChange?: (sku: string, quantity: number) => void;
  onRemove?: (sku: string) => void;
}) {
  const { name, imageUrl } = useCartItemPresentation(line);
  return (
    <li className="mini-cart-item">
      <div className="mini-cart-thumb">
        <CartItemThumbnail imageUrl={imageUrl} />
        <button type="button" className="mini-cart-remove" disabled={busy} aria-label={`Quitar ${name} del carrito`}
          onClick={() => onRemove?.(line.sku)}>×</button>
      </div>
      <p className="mini-cart-item-name" title={name}>{name}</p>
      <p className="mini-cart-item-price">
        {line.unitPrice ? money(line.unitPrice.amount * line.quantity, line.unitPrice.currency) : 'Precio pendiente'}
      </p>
      <div className="mini-cart-stepper" role="group" aria-label={`Cantidad de ${name}`}>
        <button type="button" disabled={busy || line.quantity <= 1} aria-label={`Disminuir cantidad de ${name}`}
          onClick={() => onQuantityChange?.(line.sku, line.quantity - 1)}>−</button>
        <span aria-live="polite">{line.quantity}</span>
        <button type="button" disabled={busy || line.quantity >= 99} aria-label={`Aumentar cantidad de ${name}`}
          onClick={() => onQuantityChange?.(line.sku, line.quantity + 1)}>+</button>
      </div>
    </li>
  );
}

/** Columna lateral del carrito (como la cesta de AliExpress), separada de los datos para probarla sin red. */
export function MiniCartView({
  cart, status, errorMessage, isBusy = false, onRetry, onQuantityChange, onRemove,
}: MiniCartViewProps) {
  const items = cart?.items ?? [];
  const count = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = subtotalOf(items, cart);
  const hasItems = status === 'ready' && items.length > 0;
  const empty = status === 'empty' || (status === 'ready' && items.length === 0);
  return (
    <aside className="mini-cart" aria-label="Mi carrito">
      <header className="mini-cart-summary">
        {hasItems ? (
          <>
            <p className="mini-cart-total">
              {subtotal ? money(subtotal.amount, subtotal.currency) : 'Por confirmar'}
            </p>
            <p className="mini-cart-total-note">{count} {count === 1 ? 'artículo' : 'artículos'} en tu carrito</p>
            {subtotal
              ? <Link className="button button--primary button--md button--full" href="/checkout?origen=carrito">Ir a pagar</Link>
              : <span className="button button--primary button--md button--full is-disabled" aria-disabled="true">Ir a pagar</span>}
            <Link className="button button--secondary button--md button--full" href="/carrito">Ver carrito</Link>
          </>
        ) : (
          <>
            <h2 className="mini-cart-title">Mi carrito</h2>
            {status === 'loading' && <p className="mini-cart-note" role="status">Cargando tu carrito…</p>}
            {empty && <p className="mini-cart-note">Aún no agregaste productos. Aparecerán aquí.</p>}
            {status === 'error' && (
              <div className="mini-cart-note" role="alert">
                <p>{errorMessage || 'No pudimos cargar tu carrito.'}</p>
                {onRetry && <button type="button" className="mini-cart-retry" onClick={onRetry}>Reintentar</button>}
              </div>
            )}
          </>
        )}
      </header>

      {hasItems && (
        <div className="mini-cart-scroll">
          <h2 className="mini-cart-title">Productos en tu carrito</h2>
          {errorMessage && <p className="mini-cart-error" role="alert">{errorMessage}</p>}
          <ul className="mini-cart-grid" aria-label="Productos en tu carrito">
            {items.map((line) => (
              <MiniCartItem key={line.sku} line={line} busy={isBusy}
                onQuantityChange={onQuantityChange} onRemove={onRemove} />
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

const WIDE_SCREEN = '(min-width: 1200px)';

function subscribeWideScreen(onChange: () => void) {
  const query = window.matchMedia(WIDE_SCREEN);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/**
 * Carrito lateral para el catálogo y el detalle de producto. En pantallas anchas es una columna fija a la
 * derecha con su propio scroll; la página queda a su izquierda con el scroll del navegador al borde.
 * En pantallas pequeñas no se muestra: el icono del encabezado lleva al carrito.
 */
export function MiniCart() {
  const visible = useSyncExternalStore(subscribeWideScreen, () => window.matchMedia(WIDE_SCREEN).matches, () => false);
  return visible ? <MiniCartLive /> : null;
}

function MiniCartLive() {
  const { cart, status, errorMessage, isBusy, retry, changeQuantity, remove } = useLiveCart();

  // Avisa al resto de la página para que le deje espacio a la columna (ver mini-cart.css).
  useEffect(() => {
    document.documentElement.dataset.miniCart = 'open';
    return () => { delete document.documentElement.dataset.miniCart; };
  }, []);

  return (
    <MiniCartView cart={cart} status={status} errorMessage={errorMessage} isBusy={isBusy}
      onRetry={retry} onQuantityChange={changeQuantity} onRemove={remove} />
  );
}
