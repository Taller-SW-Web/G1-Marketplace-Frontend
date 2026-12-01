'use client';

import { useRouter } from 'next/navigation';
import { CartPageContainer } from '@/features/cart/CartPageContainer';
import { useCurrentCart } from '@/features/cart/useCurrentCart';

export default function CarritoPage() {
  const router = useRouter();
  const { cart, status, errorMessage, removedItemName, isBusy, retry, handleQuantityChange, handleRemove } =
    useCurrentCart(false);

  const handleCheckout = () => {
    router.push('/checkout?origen=carrito');
  };

  return (
    <div className="cart-page-shell">
      <CartPageContainer
        cart={cart}
        status={status}
        errorMessage={errorMessage}
        removedItemName={removedItemName}
        onRetry={retry}
        onCheckout={handleCheckout}
        onQuantityChange={handleQuantityChange}
        onRemove={handleRemove}
        isBusy={isBusy}
      />
    </div>
  );
}
