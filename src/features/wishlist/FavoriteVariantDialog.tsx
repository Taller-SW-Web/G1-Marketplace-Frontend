"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ProductCommerce } from "@/features/catalog/components/ProductCommerce";
import { useAddCartItem } from "@/features/cart/useAddCartItem";
import type { AddToCartPayload } from "@/features/cart/types";
import type { VariantSelection } from "./FavoritesController";
import styles from "./favorites-cart.module.css";

interface Props {
  variant: VariantSelection | null;
  onClose: () => void;
  onAdded: (productId: string) => void;
}

/**
 * Selector modal nativo (`<dialog>`) para elegir variante desde `/favoritos`
 * y agregar al carrito sin salir de la lista ni borrar el favorito.
 */
export function FavoriteVariantDialog({ variant, onClose, onAdded }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [cartErrorState, setCartErrorState] = useState<{ productId: string; message: string } | null>(null);
  const inFlightProductIdRef = useRef<string | null>(null);
  const isBusyRef = useRef(false);

  const cartError = variant && cartErrorState?.productId === variant.productId ? cartErrorState.message : null;

  const { isBusy, addItem } = useAddCartItem({
    useMock: false,
    onSuccess: () => {
      const productId = inFlightProductIdRef.current;
      inFlightProductIdRef.current = null;
      setCartErrorState(null);
      dialogRef.current?.close("added");
      if (productId) onAdded(productId);
    },
    onError: (result) => {
      const productId = inFlightProductIdRef.current;
      inFlightProductIdRef.current = null;
      if (productId) {
        setCartErrorState({
          productId,
          message: result.message || "No pudimos agregar esta variante al carrito.",
        });
      }
    },
  });

  useEffect(() => {
    isBusyRef.current = isBusy;
  }, [isBusy]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (variant) {
      if (!dialog.open && typeof dialog.showModal === "function") {
        dialog.showModal();
      }
    } else if (dialog.open && typeof dialog.close === "function") {
      dialog.close();
    }
  }, [variant]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      if (isBusyRef.current) {
        event.preventDefault();
      }
    };
    const handleClose = () => {
      const result = dialog.returnValue;
      dialog.returnValue = "";
      if (result !== "added") onClose();
    };
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("close", handleClose);

    // Fallback de light-dismiss para navegadores sin `HTMLDialogElement.prototype.closedBy`.
    let cleanupFallback: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onDown = (e: PointerEvent) => { pressedOutside = !isBusyRef.current && outside(e); };
      const onUp = (e: PointerEvent) => {
        if (!isBusyRef.current && pressedOutside && outside(e) && dialog.open) dialog.close();
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      cleanupFallback = () => {
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("close", handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  const handleAdd = useCallback(
    (payload: AddToCartPayload) => {
      if (!variant || isBusyRef.current) return;
      inFlightProductIdRef.current = variant.productId;
      setCartErrorState(null);
      void addItem(
        { sku: payload.sku, productId: variant.productId, quantity: payload.quantity },
        { name: variant.name, imageUrl: variant.image?.url },
      );
    },
    [addItem, variant],
  );

  return (
    <dialog
      ref={dialogRef}
      className={styles.variantDialog}
      aria-labelledby={titleId}
      {...({ closedby: isBusy ? "none" : "any" } as Record<string, string>)}
    >
      {variant && (
        <div className={styles.variantDialogInner}>
          <header className={styles.variantDialogHeader}>
            <div className={styles.variantDialogProduct}>
              {variant.image && (
                <img
                  src={variant.image.url}
                  alt={variant.image.alt}
                  width={56}
                  height={56}
                  className={styles.variantDialogThumb}
                />
              )}
              <div>
                <p className={styles.variantDialogEyebrow}>Selecciona tu variante</p>
                <h1 id={titleId} className={styles.variantDialogTitle}>
                  {variant.name}
                </h1>
              </div>
            </div>
            <button
              type="button"
              className={styles.variantDialogClose}
              aria-label="Cerrar selector de variante"
              disabled={isBusy}
              onClick={() => { if (!isBusy) dialogRef.current?.close(); }}
            >
              ×
            </button>
          </header>

          <p className={styles.variantDialogHint}>
            Elige las opciones disponibles para agregarlo al carrito sin quitarlo de tus favoritos.
          </p>

          <ProductCommerce
            key={variant.slug}
            slug={variant.slug}
            productId={variant.productId}
            showCart={true}
            showUnavailableCart={true}
            busy={isBusy}
            onAdd={handleAdd}
          />

          {cartError && (
            <p className={styles.variantDialogError} role="alert">
              {cartError}
            </p>
          )}

          <footer className={styles.variantDialogFooter}>
            {isBusy ? (
              <span className={styles.variantDialogLinkDisabled} aria-disabled="true">
                Ver ficha completa
              </span>
            ) : (
              <Link
                className="text-link"
                href={`/productos/${encodeURIComponent(variant.slug)}?returnTo=%2Ffavoritos`}
              >
                Ver ficha completa
              </Link>
            )}
            <button
              type="button"
              className={styles.variantDialogCancel}
              disabled={isBusy}
              onClick={() => { if (!isBusy) dialogRef.current?.close(); }}
            >
              Cancelar
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
