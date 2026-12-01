import { CartItemThumbnail, useCartItemPresentation } from "@/features/cart/CartItemThumbnail";
import type { CartItemPreview } from "@/features/cart/types";
import { formatCheckoutMoney } from "./fixtures";

type CheckoutItemPreview = CartItemPreview & { unitPrice?: number };

export function CheckoutItems({ items, cartItems = [], showUnitPrice = false }: { items: CheckoutItemPreview[]; cartItems?: CartItemPreview[]; showUnitPrice?: boolean }) {
  const bySku = new Map(cartItems.map(item => [item.sku, item]));
  return <ul className="checkout-lines checkout-items" aria-label="Productos del pedido">
    {items.map(item => <CheckoutItem key={item.sku} item={{ ...bySku.get(item.sku), ...item }} showUnitPrice={showUnitPrice} />)}
  </ul>;
}

function CheckoutItem({ item, showUnitPrice }: { item: CheckoutItemPreview; showUnitPrice: boolean }) {
  const { name, imageUrl, variantName } = useCartItemPresentation(item);
  return <li>
    <span className="checkout-item-photo" aria-hidden="true"><CartItemThumbnail imageUrl={imageUrl} /></span>
    <span className="checkout-item-info">
      <strong>{name}</strong>
      {variantName && <small>{variantName}</small>}
      {showUnitPrice && item.unitPrice !== undefined && <small>{formatCheckoutMoney(item.unitPrice)} c/u</small>}
    </span>
    <span className="checkout-item-quantity" aria-label={`Cantidad: ${item.quantity}`}>×{item.quantity}</span>
  </li>;
}
