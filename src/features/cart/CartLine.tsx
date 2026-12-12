'use client';

import { useState } from 'react';
import type { CartItemDTO } from './types';
import { Button } from '@/shared/ui/Button';
import { MoveCartToWishlistAction } from './MoveCartToWishlistAction';
import { CartItemThumbnail, useCartItemPresentation } from './CartItemThumbnail';

export interface CartLineProps {
  line: CartItemDTO;
  busy?: boolean;
  authenticated?: boolean;
  onQuantityChange?: (sku: string, qty: number) => void;
  onRemove?: (sku: string, productHref?: string) => void;
  onMoveToWishlist?: (sku: string) => Promise<void> | void;
  onRequireAuth?: (returnPath: string) => void;
}

function formatAttentionMessage(attention: string): string {
  switch (attention) {
    case 'PRECIO_PENDIENTE':
      return 'Precio pendiente de confirmación';
    case 'SIN_STOCK':
      return 'Producto sin stock disponible. Quítalo o guárdalo en favoritos para continuar.';
    case 'DISPONIBILIDAD_PENDIENTE':
      return 'No pudimos confirmar la disponibilidad en este momento.';
    default:
      return attention;
  }
}

/**
 * CMP-F019-002 / CMP-F017-001 · CartLine & QuantityStepper
 * Línea de producto dentro del carrito (V-008).
 * Mantiene draftQuantity local para edición numérica y envía la mutación
 * al presionar Enter o perder el foco (blur) con validación estricta de enteros 1-99.
 */
export function CartLine({
  line,
  busy = false,
  authenticated = true,
  onQuantityChange,
  onRemove,
  onMoveToWishlist,
  onRequireAuth,
}: CartLineProps) {
  const [prevQuantity, setPrevQuantity] = useState(line.quantity);
  const [draftQuantity, setDraftQuantity] = useState(String(line.quantity));
  const { name, imageUrl, variantName, productHref } = useCartItemPresentation(line);

  if (line.quantity !== prevQuantity) {
    setPrevQuantity(line.quantity);
    setDraftQuantity(String(line.quantity));
  }

  const money = (amount: number, currency = 'PEN') =>
    (currency === 'PEN' ? 'S/ ' : currency + ' ') + amount.toFixed(2);

  const priceFormatted = line.unitPrice
    ? money(line.unitPrice.amount, line.unitPrice.currency)
    : 'Precio pendiente';

  const lineTotal = line.unitPrice
    ? money(line.unitPrice.amount * line.quantity, line.unitPrice.currency)
    : 'Pendiente';

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDraftQuantity(e.target.value);
  };

  const commitDraft = () => {
    const trimmed = draftQuantity.trim();
    // Validación estricta: solo enteros positivos sin decimales ni ceros
    if (!/^[1-9]\d*$/.test(trimmed)) {
      setDraftQuantity(String(line.quantity));
      return;
    }
    const val = Number(trimmed);
    if (!Number.isInteger(val) || val < 1 || val > 99) {
      setDraftQuantity(String(line.quantity));
      return;
    }
    if (val !== line.quantity) {
      onQuantityChange?.(line.sku, val);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
      commitDraft();
    } else if (e.key === 'Escape') {
      setDraftQuantity(String(line.quantity));
    }
  };

  return (
    <article className="cart-line-item" aria-label={"Producto " + name}>
      <div className="cart-line-main">
        <div className="cart-line-thumb" aria-hidden="true">
          <CartItemThumbnail imageUrl={imageUrl} />
        </div>
        <div className="cart-line-details">
          <div className="cart-line-header">
            <h3 className="cart-line-title">{name}</h3>
            <span className="cart-line-meta">
              {variantName && <span className="cart-line-variant">Talla/variante: {variantName}</span>}
              <span className="cart-line-sku">SKU: {line.sku}</span>
            </span>
          </div>

          <div className="cart-line-pricing">
            <span className={"cart-line-unit-price" + (line.unitPrice ? "" : " is-pending")}>{priceFormatted}</span>
            {line.unitPrice && <span className="cart-line-unit-label">c/u</span>}
            {line.quantity > 1 && (
              <span key={line.quantity} className="cart-line-total cart-value-pop">Total línea: {lineTotal}</span>
            )}
          </div>

          {line.attention && (
            <div className="cart-line-attention" role="status">
              <span className="cart-line-attention-icon" aria-hidden="true">i</span>
              <span>{formatAttentionMessage(line.attention)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="cart-line-controls">
        <div className="cart-quantity-selector" role="group" aria-label="Cantidad del producto">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy || line.quantity <= 1}
            onClick={() => onQuantityChange?.(line.sku, line.quantity - 1)}
            aria-label="Disminuir cantidad"
            className="cart-quantity-btn"
          >
            <span aria-hidden="true">−</span>
          </Button>
          <input
            type="number"
            min={1}
            max={99}
            value={draftQuantity}
            onChange={handleInputChange}
            onBlur={commitDraft}
            onKeyDown={handleKeyDown}
            disabled={busy}
            className="cart-quantity-input"
            aria-label={"Cantidad de " + name}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy || line.quantity >= 99 || line.availability === 'OUT_OF_STOCK'}
            onClick={() => onQuantityChange?.(line.sku, line.quantity + 1)}
            aria-label="Aumentar cantidad"
            className="cart-quantity-btn"
          >
            <span aria-hidden="true">+</span>
          </Button>
        </div>

        <div className="cart-line-actions">
          {onMoveToWishlist && (
            <MoveCartToWishlistAction
              sku={line.sku}
              authenticated={authenticated}
              busy={busy}
              onMove={onMoveToWishlist}
              onRequireAuth={onRequireAuth}
            />
          )}
          {onRemove && (
            <Button
              type="button"
              variant="tertiary"
              size="sm"
              disabled={busy}
              onClick={() => productHref ? onRemove(line.sku, productHref) : onRemove(line.sku)}
              className="cart-remove-btn"
              aria-label={"Quitar " + name + " del carrito"}
            >
              Eliminar
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
