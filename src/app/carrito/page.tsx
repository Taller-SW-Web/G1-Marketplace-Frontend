'use client';

import { useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/AuthProvider';
import { useWishlist } from '@/features/wishlist/WishlistProvider';
import { CartPageContainer } from '@/features/cart/CartPageContainer';
import { useCurrentCart } from '@/features/cart/useCurrentCart';
import { useMoveCartToWishlist } from '@/features/cart/useMoveCartToWishlist';
import { clearAnonymousCartPending, markAnonymousCartPending } from '@/features/cart/cart-events';

export default function CarritoPage() {
  const router = useRouter();
  const auth = useAuth();
  const wishlist = useWishlist();
  const isAuthenticated = auth.enabled
    ? auth.session.authenticated
    : Boolean(wishlist.session.identity);

  const {
    cart,
    status,
    errorMessage,
    undoNotice,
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
    dismissUndoNotice,
  } = useCurrentCart(false);

  const {
    status: moveStatus,
    busy: moveBusy,
    message: moveMessage,
    moveItem,
    reset: resetMove,
  } = useMoveCartToWishlist(false);

  // Registrar o limpiar carrito anónimo pendiente para F-020 al visitar /carrito como invitado
  useEffect(() => {
    if (auth.busy || isAuthenticated || status === 'loading' || status === 'error') return;
    if (cart && cart.items.length > 0) {
      markAnonymousCartPending();
    } else if (status === 'empty') {
      clearAnonymousCartPending();
    }
  }, [auth.busy, isAuthenticated, status, cart]);

  const handleCheckout = useCallback(() => {
    router.push('/checkout?origen=carrito');
  }, [router]);

  const handleRequireAuth = useCallback(
    (returnPath: string) => {
      router.push(`/login?returnTo=${encodeURIComponent(returnPath)}`);
    },
    [router]
  );

  const handleMoveToWishlist = useCallback(
    async (sku: string) => {
      clearError();
      const result = await moveItem(sku, isAuthenticated, cart?.version);
      if (result) {
        if (result.productId) {
          wishlist.confirm(result.productId, true);
        }
        refreshCart();
      }
    },
    [cart?.version, clearError, isAuthenticated, moveItem, refreshCart, wishlist]
  );

  const activeError =
    errorMessage || (moveStatus === 'ERROR' ? moveMessage ?? undefined : undefined);
  const activeStatus = undoNotice?.message
    ?? (moveStatus === 'MOVED' || moveStatus === 'ALREADY_FAVORITE' ? moveMessage : null);

  const handleDismissError = useCallback(() => {
    clearError();
    if (moveStatus === 'ERROR') resetMove();
  }, [clearError, moveStatus, resetMove]);

  return (
    <div className="cart-page-shell">
      <CartPageContainer
        cart={cart}
        status={status}
        errorMessage={activeError}
        statusMessage={activeStatus}
        statusHref={undoNotice?.productHref}
        onDismissStatus={undoNotice ? dismissUndoNotice : undefined}
        authenticated={isAuthenticated}
        onRetry={retry}
        onCheckout={handleCheckout}
        onQuantityChange={handleQuantityChange}
        onRemove={handleRemove}
        onMoveToWishlist={handleMoveToWishlist}
        onRequireAuth={handleRequireAuth}
        onDismissError={handleDismissError}
        undoItem={
          lastRemoved
            ? {
                sku: lastRemoved.sku,
                label: lastRemoved.label,
                quantity: lastRemoved.quantity,
                productHref: lastRemoved.productHref,
                restoreStage: lastRemoved.restoreStage,
              }
            : null
        }
        undoBusy={undoBusy}
        onUndoRemove={handleUndoRemove}
        onDismissUndo={dismissUndo}
        isBusy={isBusy || moveBusy || undoBusy}
      />
    </div>
  );
}
