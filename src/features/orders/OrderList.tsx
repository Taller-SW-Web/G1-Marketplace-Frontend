import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import type { OrderSummary } from "./types";
import { OrderReorderControl } from "./ReorderAction";

const mobileQuery = "(max-width: 767px)";
function subscribeToLayout(callback: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
function readLayout() { return window.matchMedia?.(mobileQuery).matches ? "mobile" : "desktop"; }
function serverLayout() { return null; }

type FeedbackSlot = (order: OrderSummary) => ReactNode;

const statusLabels: Record<string, string> = {
  PAGADO: "Pagado", CREADO: "Creado", EN_PREPARACION: "En preparación", DESPACHADO: "Despachado",
  PREPARANDO: "Preparando", EN_TRANSITO: "En tránsito", ENTREGADO: "Entregado", ANULADO: "Cancelado",
};

function statusTone(state: string) {
  switch (state) {
    case "PAGADO": return "paid";
    case "CREADO": case "PREPARANDO": case "EN_PREPARACION": return "preparing";
    case "EN_TRANSITO": case "DESPACHADO": return "transit";
    case "ENTREGADO": return "delivered";
    case "ANULADO": return "cancelled";
    default: return "neutral";
  }
}

function displayStatus(state: string) {
  return statusLabels[state] || state.replaceAll("_", " ").toLocaleLowerCase("es-PE");
}

function formatDate(value: string) {
  const parts = new Intl.DateTimeFormat("es-PE", {
    day: "2-digit", month: "short", year: "numeric", timeZone: "America/Lima",
  }).formatToParts(new Date(value));
  const day = parts.find((part) => part.type === "day")?.value;
  const month = parts.find((part) => part.type === "month")?.value.replace(".", "");
  const year = parts.find((part) => part.type === "year")?.value;
  return `${day} ${month} ${year}`;
}

function formatMoney(order: OrderSummary) {
  return new Intl.NumberFormat("es-PE", { style: "currency", currency: order.total.currency }).format(order.total.amount);
}

function StatusBadge({ state }: { state: string }) {
  return <span className={`order-status order-status--${statusTone(state)}`}>
    <span className="order-status__dot" aria-hidden="true" />{displayStatus(state)}
  </span>;
}

function OrderCard({ order, reorderEnabled, feedback }: { order: OrderSummary; reorderEnabled: boolean; feedback?: ReactNode }) {
  return <article className="order-card">
    <div className="order-card__top"><h2 className="order-card__id">{order.orderId}</h2><StatusBadge state={order.state} /></div>
    <div className="order-card__summary"><span>Fecha: {formatDate(order.createdAt)}</span><strong>{formatMoney(order)}</strong></div>
    <div className="order-card__actions">
      <Link className="button button--secondary button--sm" href={`/mis-pedidos/${encodeURIComponent(order.orderId)}`}>Ver detalle</Link>
      {reorderEnabled && <OrderReorderControl orderId={order.orderId} compact />}
    </div>
    {feedback}
  </article>;
}

function DesktopOrdersTable({ orders, reorderEnabled, renderFeedback }: {
  orders: OrderSummary[]; reorderEnabled: boolean; renderFeedback?: FeedbackSlot;
}) {
  return <div className="orders-table-wrap"><table className="orders-table">
    <caption className="sr-only">Historial de pedidos</caption>
    <thead><tr><th scope="col">Código</th><th scope="col">Fecha</th><th scope="col">Total</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
    <tbody>{orders.map((order) => <tr key={order.orderId}>
      <th scope="row">{order.orderId}</th><td>{formatDate(order.createdAt)}</td><td>{formatMoney(order)}</td><td><StatusBadge state={order.state} /></td>
      <td><div className="orders-table-actions">
        <Link href={`/mis-pedidos/${encodeURIComponent(order.orderId)}`} aria-label={`Ver detalle del pedido ${order.orderId}`}>Ver detalle</Link>
        {reorderEnabled && <OrderReorderControl orderId={order.orderId} compact />}
      </div>{renderFeedback?.(order)}</td>
    </tr>)}</tbody>
  </table></div>;
}

/** Responsive presentation of the current page of the customer's orders. */
export function OrderList({ orders, reorderEnabled = false, renderFeedback }: {
  orders: OrderSummary[]; reorderEnabled?: boolean; renderFeedback?: FeedbackSlot;
}) {
  const layout = useSyncExternalStore(subscribeToLayout, readLayout, serverLayout);
  return <>
    <DesktopOrdersTable orders={orders} reorderEnabled={reorderEnabled} renderFeedback={layout === "desktop" ? renderFeedback : undefined} />
    <div className="orders-cards" aria-label="Tus pedidos">{orders.map((order) =>
      <OrderCard order={order} reorderEnabled={reorderEnabled} key={order.orderId} feedback={layout === "mobile" ? renderFeedback?.(order) : undefined} />
    )}</div>
  </>;
}
