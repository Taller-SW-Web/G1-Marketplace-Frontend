/**
 * Aviso interno de «el carrito cambió». Lo emite quien agrega, cambia o quita
 * un producto, y lo escuchan el contador del encabezado y el panel lateral del
 * catálogo para actualizarse al instante, sin esperar el sondeo periódico.
 */
export const CART_CHANGED_EVENT = 'marketplace:cart-changed';

const ANONYMOUS_CART_PENDING_KEY = 'g1:cart-anonymous-pending';

export function notifyCartChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CART_CHANGED_EVENT));
}

export function markAnonymousCartPending(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANONYMOUS_CART_PENDING_KEY, '1');
  } catch {
    // Almacenamiento restringido (modo privado o políticas del navegador)
  }
}

export function clearAnonymousCartPending(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ANONYMOUS_CART_PENDING_KEY);
  } catch {
    // Ignorar en entornos sin acceso a localStorage
  }
}

export function hasAnonymousCartPending(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ANONYMOUS_CART_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}
