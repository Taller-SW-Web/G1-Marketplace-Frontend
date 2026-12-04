/**
 * Aviso interno de «el carrito cambió». Lo emite quien agrega, cambia o quita
 * un producto, y lo escuchan el contador del encabezado y el panel lateral del
 * catálogo para actualizarse al instante, sin esperar el sondeo periódico.
 */
export const CART_CHANGED_EVENT = 'marketplace:cart-changed';

export function notifyCartChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CART_CHANGED_EVENT));
}
