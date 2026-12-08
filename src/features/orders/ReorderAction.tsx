import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { OrdersRequestError, reorderOrder, type ReorderResponse } from "./api";
import { SelectiveReorder } from "./SelectiveReorder";

const adjustmentLabels: Record<ReorderResponse["adjustments"][number]["reason"], string> = {
  NOT_AVAILABLE: "Ya no está disponible",
  OUT_OF_STOCK: "No hay unidades disponibles",
  STOCK_LIMIT: "Se agregó la cantidad disponible",
  COMMERCE_DATA_UNAVAILABLE: "No se pudo confirmar su disponibilidad",
};

function reorderAttemptStorageKey(orderId: string) {
  return `marketplace:reorder-attempt:${orderId}`;
}

const reorderAttemptKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getReorderAttemptKey(orderId: string) {
  const storageKey = reorderAttemptStorageKey(orderId);
  let storage: Storage;
  let existing: string | null;
  try {
    storage = window.sessionStorage;
    existing = storage.getItem(storageKey);
  } catch {
    throw new OrdersRequestError(
      "REORDER_ATTEMPT_STORAGE_UNAVAILABLE",
      "No se envió la solicitud porque no pudimos leer el almacenamiento de sesión. Restáuralo y vuelve a intentarlo.",
    );
  }

  if (existing !== null) {
    if (reorderAttemptKeyPattern.test(existing)) return existing;
    throw new OrdersRequestError(
      "REORDER_ATTEMPT_KEY_INVALID",
      "La clave guardada del intento no es válida. No enviaremos otra solicitud para evitar duplicados. Revisa el carrito para comprobar si los productos ya se agregaron antes de volver a intentarlo.",
    );
  }

  let key: string;
  try {
    key = crypto.randomUUID();
    if (!reorderAttemptKeyPattern.test(key)) throw new Error("Invalid UUID v4");
    storage.setItem(storageKey, key);
    const saved = storage.getItem(storageKey);
    if (saved !== key || !reorderAttemptKeyPattern.test(saved)) throw new Error("Reorder attempt key was not persisted");
  } catch {
    throw new OrdersRequestError(
      "REORDER_ATTEMPT_STORAGE_UNAVAILABLE",
      "No se envió la solicitud porque no pudimos guardar y verificar la clave del intento. Habilita el almacenamiento de sesión y vuelve a intentarlo.",
    );
  }
  return key;
}

function clearReorderAttemptKey(orderId: string, key: string) {
  const storageKey = reorderAttemptStorageKey(orderId);
  try {
    if (window.sessionStorage.getItem(storageKey) === key) window.sessionStorage.removeItem(storageKey);
  } catch {
    // Ignore unavailable browser storage after the server confirmed the result.
  }
}

export function ReorderAction({ busy, onReorder, compact = false, orderId }: {
  busy: boolean;
  onReorder: () => void;
  compact?: boolean;
  orderId?: string;
}) {
  const contextId = useId();
  return <div className={`reorder-action${compact ? " reorder-action--compact" : ""}`}>
    {!compact && <>
      <h2 id="reorder-action-heading">Agregar productos al carrito</h2>
      <p id={contextId}>Revisaremos los precios y la disponibilidad actuales. Esto no crea una compra.</p>
    </>}
    {compact && <span className="sr-only" id={contextId}>Revisaremos los precios y la disponibilidad actuales; esto no crea una compra.</span>}
    <Button
      variant="primary"
      loading={busy}
      loadingLabel="Agregando productos al carrito"
      aria-label={busy ? "Agregando productos al carrito" : compact && orderId ? `Agregar productos del pedido ${orderId} al carrito` : undefined}
      aria-describedby={compact ? contextId : undefined}
      onClick={onReorder}
    >
      {busy ? "Agregando productos…" : "Agregar productos al carrito"}
    </Button>
  </div>;
}

export function OrderReorderControl({ orderId, compact = false, selective = false }: { orderId: string; compact?: boolean; selective?: boolean }) {
  return selective ? <SelectiveReorder orderId={orderId} compact={compact} ResultDialog={ReorderResultDialog} />
    : <LegacyReorderControl orderId={orderId} compact={compact} />;
}

function LegacyReorderControl({ orderId, compact }: { orderId: string; compact: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [result, setResult] = useState<ReorderResponse | null>(null);
  const inFlight = useRef(false);

  async function handleReorder() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const key = getReorderAttemptKey(orderId);
      const confirmed = await reorderOrder(orderId, key);
      clearReorderAttemptKey(orderId, key);
      setResult(confirmed);
    } catch (reason) {
      setError(reason instanceof OrdersRequestError
        ? { code: reason.code, message: reason.message }
        : { code: "REORDER_UNAVAILABLE", message: "No pudimos confirmar el resultado. Revisa el carrito antes de volver a intentarlo." });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <>
    <ReorderAction busy={busy} onReorder={handleReorder} compact={compact} orderId={orderId} />
    {error && <div className="reorder-error" role="alert">
      <p>{error.message}</p>
      {(error.code === "UNAUTHENTICATED" || error.code === "UNAUTHORIZED") && <Link className="auth-text-link" href={`/login?returnTo=${encodeURIComponent(`/mis-pedidos/${encodeURIComponent(orderId)}`)}`}>Iniciar sesión</Link>}
      {error.code === "CART_CONFLICT" && <Button variant="secondary" onClick={() => router.push("/carrito")}>Revisar carrito</Button>}
    </div>}
    {result && <ReorderResultDialog
      result={result}
      onViewCart={() => router.push("/carrito")}
      onClose={() => setResult(null)}
    />}
  </>;
}

export function ReorderResultDialog({
  result,
  onViewCart,
  onClose,
}: {
  result: ReorderResponse;
  onViewCart: () => void;
  onClose: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const closeOnEscape = useEffectEvent(onClose);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    titleRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeOnEscape();
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (controls.length === 0) {
        event.preventDefault();
        titleRef.current?.focus();
        return;
      }
      const first = controls[0];
      const last = controls[controls.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && (active === first || active === titleRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  const hasAddedLines = result.added.length > 0;
  const adjustedLines = result.adjustments.filter((line) => line.reason === "STOCK_LIMIT");
  const unavailableLines = result.adjustments.filter((line) => line.reason === "NOT_AVAILABLE" || line.reason === "OUT_OF_STOCK");
  const unconfirmedLines = result.adjustments.filter((line) => line.reason === "COMMERCE_DATA_UNAVAILABLE");
  const title = !hasAddedLines
    ? "No se agregaron productos"
    : result.adjustments.length > 0 ? "Resultado parcial del reordenado" : "Productos agregados al carrito";

  return <div className="reorder-dialog-backdrop">
    <section
      className="reorder-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reorder-result-title"
      ref={dialogRef}
    >
      <h2 id="reorder-result-title" ref={titleRef} tabIndex={-1}>{title}</h2>
      <p role="status" aria-live="polite">
        {hasAddedLines
          ? "El carrito se actualizó con los precios y la disponibilidad actuales. No se creó una compra."
          : "No se agregaron productos al carrito. Revisa los motivos antes de intentarlo nuevamente."}
      </p>
      {hasAddedLines && <section aria-labelledby="reorder-added-title">
        <h3 id="reorder-added-title">Agregados al carrito</h3>
        <ul>{result.added.map((line, index) => (
          <li key={`${line.sku}-${index}`}>Producto {line.sku} · Cantidad agregada: {line.quantity}</li>
        ))}</ul>
      </section>}
      {adjustedLines.length > 0 && <section aria-labelledby="reorder-adjusted-title">
        <h3 id="reorder-adjusted-title">Ajustados</h3>
        <ul>{adjustedLines.map((line, index) => (
          <li key={`${line.sku}-${index}`}>Producto {line.sku} · {adjustmentLabels[line.reason]}</li>
        ))}</ul>
      </section>}
      {unavailableLines.length > 0 && <section aria-labelledby="reorder-unavailable-title">
        <h3 id="reorder-unavailable-title">No disponibles</h3>
        <ul>{unavailableLines.map((line, index) => (
          <li key={`${line.sku}-${index}`}>Producto {line.sku} · {adjustmentLabels[line.reason]}</li>
        ))}</ul>
      </section>}
      {unconfirmedLines.length > 0 && <section aria-labelledby="reorder-unconfirmed-title">
        <h3 id="reorder-unconfirmed-title">Disponibilidad por confirmar</h3>
        <ul>{unconfirmedLines.map((line, index) => (
          <li key={`${line.sku}-${index}`}>Producto {line.sku} · No se pudo confirmar su disponibilidad. No se agregó.</li>
        ))}</ul>
      </section>}
      <div className="reorder-dialog-actions">
        {hasAddedLines && <Button variant="primary" onClick={onViewCart}>Ver carrito</Button>}
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
      </div>
    </section>
  </div>;
}
