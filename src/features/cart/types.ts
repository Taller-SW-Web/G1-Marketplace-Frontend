/**
 * Tipos y contratos para el módulo de Carrito de Compras (F-016 a F-021).
 * Cumple con SPEC-04, DS-001 v0.2.0 y ARQUITECTURA-REACT.
 */

export type AvailabilityState = 'UNSELECTED' | 'UNAVAILABLE' | 'AVAILABLE' | 'STOCK_LOW';
export type CartItemAvailability = AvailabilityState | 'OUT_OF_STOCK';

export interface CartUnitPrice {
  amount: number;
  currency: string;
  version?: number;
}

export interface CartItemDTO {
  sku: string;
  productId?: string;
  name?: string;
  quantity: number;
  unitPrice?: CartUnitPrice;
  imageUrl?: string;
  variantName?: string;
  /** URL interna resuelta desde el catálogo, solo para navegación de presentación. */
  productHref?: string;
  availability?: CartItemAvailability;
  attention?: string | null;
}

export type CartItemPresentation = Pick<CartItemDTO, 'name' | 'imageUrl' | 'variantName'> & {
  productHref?: string;
};
export type CartItemPreview = CartItemPresentation & Pick<CartItemDTO, 'sku' | 'quantity'>;

export interface CartSnapshot {
  cartId: string | null;
  version: number;
  items: CartItemDTO[];
  subtotal?: {
    amount: number;
    currency: string;
  } | null;
}

export type CartMutationCode =
  | 'ITEM_CREATED'
  | 'ITEM_INCREMENTED'
  | 'QUANTITY_UPDATED'
  | 'ITEM_REMOVED'
  | 'STOCK_LIMIT_REACHED'
  | 'INVALID_QUANTITY'
  | 'SKU_NOT_AVAILABLE'
  | 'CART_CONFLICT'
  | 'COMMERCE_DATA_UNAVAILABLE'
  | 'ERROR';

export interface CartMutationResult {
  success: boolean;
  status: 200 | 201 | 400 | 404 | 409 | 500 | 503;
  code: CartMutationCode;
  message: string;
  item?: CartItemDTO;
  cart?: CartSnapshot;
}

export interface AddToCartPayload {
  /** Legacy direct-SKU callers remain supported; product detail sends productId. */
  sku?: string;
  productId?: string;
  /** Contract del carrito: una mutación puede agregar entre 1 y 99 unidades. */
  quantity: number;
}

export interface AddToCartActionProps {
  productId?: string;
  /** SKU de la variante resuelta (F-013); se envía junto al producto. */
  sku?: string;
  availability: AvailabilityState;
  priceReady: boolean;
  busy: boolean;
  onAdd: (payload: AddToCartPayload) => void;
  onRetryAvailability?: () => void;
}

export interface AddedToCartFeedbackProps {
  result: CartMutationResult | null;
  opened: boolean;
  onViewCart: () => void;
  onContinue: () => void;
  onClose?: () => void;
}

export type AddCartFlowState =
  | 'UNSELECTED'
  | 'UNAVAILABLE'
  | 'READY'
  | 'ADDING'
  | 'ADDED'
  | 'ADJUSTED'
  | 'ERROR';

export interface UndoRemovalFeedbackProps {
  label: string;
  canUndo?: boolean;
  remainingSeconds?: number;
  busy?: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}

export type MergeAdjustmentReason = 'OUT_OF_STOCK' | 'COMMERCE_POLICY' | 'STOCK_LIMIT';

export interface MergeAdjustment {
  sku: string;
  requestedQuantity: number;
  confirmedQuantity: number;
  reason: MergeAdjustmentReason;
}

export interface MergePriceChange {
  sku: string;
  previousUnitPrice: number;
  confirmedUnitPrice: number;
  currency: string;
}

export interface CartMergeResult {
  cartId: string;
  version: number;
  merged: boolean;
  adjustments: MergeAdjustment[];
  priceChanges: MergePriceChange[];
}

export type MergeStatus = 'IDLE' | 'MERGING' | 'MERGED' | 'NO_SOURCE' | 'FAILED' | 'DEFERRED';

export interface CartMergeCoordinatorProps {
  sessionReady: boolean;
  useMock?: boolean;
  returnPath?: string;
  onMerged?: (result: CartMergeResult) => void;
  onFailed?: () => void;
}

export interface MergeFailureNoticeProps {
  busy?: boolean;
  canRetry?: boolean;
  onRetry: () => void;
  onContinueWithoutMerge: () => void;
}

export interface MergeAdjustmentsDialogProps {
  adjustments: MergeAdjustment[];
  priceChanges?: MergePriceChange[];
  opened: boolean;
  onViewCart?: () => void;
  onClose: () => void;
}


// --- F-021: Mover ítem del carrito a favoritos (Wishlist) ---

export interface MoveToWishlistResult {
  cartId: string;
  version: number;
  productId: string;
  wishlistCreated: boolean;
}

export type MoveToWishlistStatus = 'READY' | 'AUTH_REQUIRED' | 'MOVING' | 'MOVED' | 'ALREADY_FAVORITE' | 'ERROR';

export interface MoveCartToWishlistActionProps {
  sku: string;
  authenticated?: boolean;
  busy?: boolean;
  onMove?: (sku: string) => Promise<void> | void;
  onRequireAuth?: (returnPath: string) => void;
}
