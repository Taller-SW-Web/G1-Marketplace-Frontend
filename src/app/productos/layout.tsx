import type { ReactNode } from "react";
import { MiniCart } from "@/features/cart/MiniCart";

/** Detalle de producto con el carrito lateral siempre a la vista. */
export default function ProductsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <MiniCart />
    </>
  );
}
