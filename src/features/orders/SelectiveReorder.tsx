import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ComponentType } from "react";
import { Button } from "@/shared/ui/Button";
import { OrdersRequestError, readReorderPreview, reorderOrder, type ReorderPreviewLine, type ReorderResponse, type ReorderSelection } from "./api";

const reasons = {
  NOT_AVAILABLE: "La variante ya no está disponible",
  OUT_OF_STOCK: "Agotado",
  STOCK_LIMIT: "Llegaste al límite de cantidad",
  COMMERCE_DATA_UNAVAILABLE: "No pudimos confirmar disponibilidad",
};
const price = (amount: number, currency: string) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency }).format(amount);
const attemptKey = (orderId: string) => `marketplace:reorder-selection:${orderId}`;
const validAttemptKey = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function readSavedSelection(orderId: string): ReorderSelection[] | null {
  const raw = sessionStorage.getItem(attemptKey(orderId));
  if (!raw) return null;
  const attempt = JSON.parse(raw);
  if (typeof attempt?.key !== "string" || !validAttemptKey.test(attempt.key) || typeof attempt.signature !== "string") {
    throw new Error("Invalid saved attempt");
  }
  const items: ReorderSelection[] = JSON.parse(attempt.signature);
  if (!Array.isArray(items) || !items.length || items.length > 50 ||
      !items.every(item => item && typeof item.sku === "string" && /^[A-Za-z0-9._-]{1,100}$/.test(item.sku) &&
        Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99 &&
        item.unitPrice && Number.isFinite(item.unitPrice.amount) && item.unitPrice.amount > 0 &&
        typeof item.unitPrice.currency === "string" && /^[A-Z]{3}$/.test(item.unitPrice.currency))) {
    throw new Error("Invalid saved selection");
  }
  return items;
}

function savedAttempt(orderId: string, items: ReorderSelection[]) {
  const storageKey = attemptKey(orderId);
  const signature = JSON.stringify([...items].sort((a, b) => a.sku.localeCompare(b.sku)));
  const raw = sessionStorage.getItem(storageKey);
  if (raw) {
    const value = JSON.parse(raw);
    if (value.signature === signature && typeof value.key === "string" && validAttemptKey.test(value.key)) return value.key as string;
    throw new Error("La selección anterior quedó sin confirmar. Revisa tu carrito antes de iniciar otra recompra.");
  }
  const key = crypto.randomUUID();
  const value = JSON.stringify({ key, signature });
  sessionStorage.setItem(storageKey, value);
  if (sessionStorage.getItem(storageKey) !== value) throw new Error("No se pudo guardar la selección para reintentar.");
  return key;
}

export function SelectiveReorder({ orderId, compact, ResultDialog }: {
  orderId: string;
  compact: boolean;
  ResultDialog: ComponentType<{ result: ReorderResponse; onViewCart: () => void; onClose: () => void }>;
}) {
  const router = useRouter();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [open, setOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [lines, setLines] = useState<ReorderPreviewLine[] | null>(null);
  const [selection, setSelection] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<ReorderSelection[] | null>(null);
  const [result, setResult] = useState<ReorderResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    const panel = dialog.current;
    panel?.showModal();
    return () => { panel?.close(); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void readReorderPreview(orderId, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setLines(data);
      const first = data.find(item => item.status === "AVAILABLE");
      setSelection(previous => Object.keys(previous).length ? previous : first ? { [first.sku]: 1 } : {});
    }).catch(() => {
      if (!controller.signal.aborted) setError("No pudimos cargar los artículos. Inténtalo nuevamente.");
    });
    return () => controller.abort();
  }, [open, orderId, reload]);

  const items = (lines ?? []).flatMap(item => {
    const quantity = selection[item.sku];
    return item.status === "AVAILABLE" && quantity > 0
      ? [{ sku: item.sku, quantity, unitPrice: item.unitPrice }] : [];
  });
  const totals = new Map<string, number>();
  const shownItems = pending ?? items;
  for (const item of shownItems) {
    const { amount, currency } = item.unitPrice;
    totals.set(currency, (totals.get(currency) ?? 0) + amount * item.quantity);
  }
  const itemCount = shownItems.reduce((sum, item) => sum + item.quantity, 0);

  function openSelector() {
    let previous: ReorderSelection[] | null = null;
    try { previous = readSavedSelection(orderId); }
    catch { /* Submission refuses to replace an unreadable stored attempt. */ }
    setPending(previous);
    setSelection(previous ? Object.fromEntries(previous.map(item => [item.sku, item.quantity])) : {});
    setLines(null);
    setError("");
    setOpen(true);
  }

  function refresh() {
    setError("");
    setLines(null);
    if (!pending) setSelection({});
    setReload(value => value + 1);
  }

  async function submit(requestItems = items) {
    if (submitting.current || !requestItems.length || requestItems.length > 50) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const key = savedAttempt(orderId, requestItems);
      setPending(requestItems);
      const response = await reorderOrder(orderId, key, requestItems);
      try { sessionStorage.removeItem(attemptKey(orderId)); } catch { /* Receipt is confirmed. */ }
      setPending(null);
      setOpen(false);
      setResult(response);
    } catch (reason) {
      if (reason instanceof OrdersRequestError && ["REORDER_PRICE_CHANGED", "CART_CONFLICT"].includes(reason.code)) {
        try { sessionStorage.removeItem(attemptKey(orderId)); } catch { /* Leave the saved key intact. */ }
        setPending(null);
      }
      setError(reason instanceof Error ? reason.message : "No pudimos confirmar la recompra.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function row(item: ReorderPreviewLine) {
    const available = item.status === "AVAILABLE";
    const quantity = selection[item.sku] || 1;
    const setQuantity = (value: number) => setSelection(previous => ({ ...previous, [item.sku]: value }));
    const name = item.product?.name || item.description || item.sku;
    return <li key={item.sku} className="selective-reorder__row">
      <input type="checkbox" aria-label={`Seleccionar ${name} (${item.sku})`}
        checked={available && !!selection[item.sku]} disabled={!available || busy || !!pending}
        onChange={event => setQuantity(event.target.checked ? 1 : 0)} />
      <img src={item.product?.image?.url || "/images/product-placeholder.svg"} alt="" width={64} height={64} />
      <div><strong>{name}</strong><small>{item.product?.variantLabel || `Variante original · ${item.sku}`}</small>
        {!available && <small>{reasons[item.status]}</small>}</div>
      {available && <>
        <strong>{price(item.unitPrice.amount, item.unitPrice.currency)}</strong>
        <div className="selective-reorder__quantity">
          <button type="button" aria-label={`Reducir cantidad de ${name}`} disabled={busy || !!pending || !selection[item.sku] || quantity <= 1} onClick={() => setQuantity(quantity - 1)}>−</button>
          <span>{quantity}</span>
          <button type="button" aria-label={`Aumentar cantidad de ${name}`} disabled={busy || !!pending || !selection[item.sku] || quantity >= item.maxQuantity} onClick={() => setQuantity(quantity + 1)}>+</button>
        </div>
      </>}
    </li>;
  }

  return <>
    {!compact && <h2 id="reorder-action-heading">Comprar de nuevo</h2>}
    <Button variant="primary" onClick={openSelector}>Comprar de nuevo</Button>
    {open && <dialog ref={dialog} className="selective-reorder" aria-labelledby={title} onCancel={event => { event.preventDefault(); if (!busy) setOpen(false); }}>
      <header><h2 id={title}>Comprar de nuevo</h2><button type="button" aria-label="Cerrar" disabled={busy} onClick={() => setOpen(false)}>×</button></header>
      <p>Elige los artículos y ajusta las cantidades.</p>
      {!lines && !error && <p role="status">Consultando precios y disponibilidad…</p>}
      {lines && <div className="selective-reorder__list">
        {lines.some(item => item.status === "AVAILABLE") && <><h3>Disponibles</h3><ul>{lines.filter(item => item.status === "AVAILABLE").map(row)}</ul></>}
        {lines.some(item => item.status !== "AVAILABLE") && <><h3>No disponibles</h3><ul>{lines.filter(item => item.status !== "AVAILABLE").map(row)}</ul></>}
      </div>}
      {error && <div role="alert"><p>{error}</p><Button variant="secondary" onClick={refresh}>Actualizar productos</Button></div>}
      <footer><span>{itemCount} {itemCount === 1 ? "artículo seleccionado" : "artículos seleccionados"}</span>
        {totals.size > 0 && <strong>Subtotal: {[...totals].map(([currency, amount]) => price(amount, currency)).join(" + ")}</strong>}
        <Button variant="primary" disabled={busy || (!pending && (!items.length || items.length > 50))}
          onClick={() => void submit(pending ?? items)}>{busy ? "Confirmando…" : pending ? "Confirmar intento anterior" : "Agregar al carrito"}</Button>
      </footer>
    </dialog>}
    {result && <ResultDialog result={result} onClose={() => setResult(null)} onViewCart={() => router.push("/carrito")} />}
  </>;
}
