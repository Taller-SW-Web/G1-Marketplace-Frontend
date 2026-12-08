/**
 * Rótulos técnicos y herramientas de QA del checkout (fuentes G2/G6, escenarios locales,
 * códigos de ejemplo). Apagado por defecto: el comprador ve solo copy de producto.
 * Se resuelve en la compilación (NEXT_PUBLIC_*).
 */
export const checkoutQaEnabled = process.env.NEXT_PUBLIC_CHECKOUT_QA === "true";
