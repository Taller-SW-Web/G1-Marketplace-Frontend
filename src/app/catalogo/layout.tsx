import type { ReactNode } from "react";
import { MiniCart } from "@/features/cart/MiniCart";

/** Catálogo con el carrito lateral siempre a la vista. */
export default function CatalogLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <MiniCart />
    </>
  );
}
