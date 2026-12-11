"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { OrdersRequestError, readOrderDetail, readOrderLines } from "./api";
import type { OrderDetail, OrderLine } from "./types";
import { OrderProgress, orderStateCode, orderStateTone } from "./OrderProgress";
import "./orders-ux.css";
import "./order-detail.css";
import { OrderReorderControl } from "./ReorderAction";
import { OrderDeliveryFeedback } from "@/features/csat/OrderDeliveryFeedback";
import { OrderReturns } from "./OrderReturns";


function money(amount: number, currency: string) {
  return new Intl.NumberFormat("es-PE", { style: "currency", currency }).format(amount);
}

export function OrderDetailContainer({ orderId, reorderEnabled = false, selectiveReorder = false, returnsEnabled = false }: { orderId: string; reorderEnabled?: boolean; selectiveReorder?: boolean; returnsEnabled?: boolean }) {
  type Result = { key: string } & ({ detail: OrderDetail } | { error: { code: string; message: string } });
  const [result, setResult] = useState<Result | null>(null);
  const [retry, setRetry] = useState(0);
  const [lines, setLines] = useState<{ key: string; data: OrderLine[] | null }>();
  const [copy, setCopy] = useState<{ orderId: string; message: string }>();
  const key = `${orderId}:${retry}`;
  const current = result?.key === key ? result : null;
  const detail = current && "detail" in current ? current.detail : null;
  const error = current && "error" in current ? current.error : null;
  useEffect(() => {
    const controller = new AbortController();
    readOrderDetail(orderId, controller.signal).then((loadedDetail) => {
      if (controller.signal.aborted) return;
      setResult({ key, detail: loadedDetail });
      void readOrderLines(orderId, controller.signal).catch(() => null).then((data) => {
        if (!controller.signal.aborted) setLines({ key, data });
      });
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      const requestError = reason instanceof OrdersRequestError
        ? { code: reason.code, message: reason.message }
        : { code: "ORDER_UNAVAILABLE", message: "No pudimos cargar el detalle. Inténtalo nuevamente." };
      setResult({ key, error: requestError });
    });
    return () => controller.abort();
  }, [orderId, key]);

  return <main className="order-detail-page">
    <div className="order-detail-navigation"><nav className="orders-breadcrumb" aria-label="Ruta de navegación">
      <Link href="/">Inicio</Link><span aria-hidden="true">›</span><Link href="/mis-pedidos">Mis pedidos</Link><span aria-hidden="true">›</span><span aria-current="page">Detalle</span>
    </nav><Link className="order-detail-back" href="/mis-pedidos"><DetailIcon name="back" /> Volver a mis pedidos</Link></div>
    <header className="orders-heading"><h1>Detalle del pedido</h1></header>
    {!detail && !error && <p role="status" aria-live="polite">Cargando detalle del pedido…</p>}
    {error && <EmptyState className="orders-error" title={error.code === "ORDER_NOT_AVAILABLE" ? "Pedido no disponible" : "No pudimos cargar el pedido"} description={error.message} actions={<Button variant="primary" onClick={() => setRetry((value) => value + 1)}>Reintentar</Button>} />}
    {detail && <>
      <section className="order-detail-section order-detail-header" aria-label="Identificación del pedido">
        <div className="order-detail-header__info">
          <strong className="order-detail-code">{detail.orderId}</strong>
          <Button variant="secondary" size="sm" startIcon={<DetailIcon name="copy" />} onClick={async () => {
            try {
              await navigator.clipboard.writeText(detail.orderId);
              setCopy({ orderId, message: "Código copiado" });
            } catch {
              setCopy({ orderId, message: "No se pudo copiar el código" });
            }
          }}>Copiar</Button>
          <span className={"order-status order-status--" + orderStateTone(detail.state)}>
            <span className="order-status__dot" aria-hidden="true" />{orderStateCode(detail.state)}
          </span>
        </div>
        <Link className="button button--secondary button--md order-detail-track" href={"/mis-pedidos/" + encodeURIComponent(detail.orderId) + "/seguimiento"}><DetailIcon name="truck" /> Seguir envío</Link>
        <time dateTime={detail.createdAt}><DetailIcon name="calendar" />{orderDate(detail.createdAt)}</time>
        {copy?.orderId === orderId && <p className="order-detail-copy" role="status">{copy.message}</p>}
      </section>
      <div className="order-detail-layout">
        <OrderProducts lines={lines?.key === key ? lines.data : undefined} />
        <aside className="order-detail-side">
          <OrderPayment detail={detail} />
          <section className="order-detail-section order-detail-delivery">
            <h2>Datos de entrega</h2>
            <p><DetailIcon name="delivery" /><span>{Array.from(new Set([detail.delivery?.address, detail.delivery?.district, detail.delivery?.province,
              detail.delivery?.department].filter(Boolean))).join(", ")
              || "Dirección de entrega no disponible."}</span></p>
          </section>
          {reorderEnabled && <section className="order-detail-section order-detail-reorder" aria-labelledby="reorder-action-heading">
            <OrderReorderControl selective={selectiveReorder} orderId={orderId} />
          </section>}
        </aside>
        <section className="order-detail-section order-detail-history">
          <h2>Historial del pedido</h2>
          <OrderProgress state={detail.state} history={detail.history} />
        </section>
      </div>
      {returnsEnabled && detail.state === "ENTREGADO" && <OrderReturns orderId={detail.orderId} lines={lines?.key === key ? lines.data : undefined} />}
      <OrderDeliveryFeedback orderId={detail.orderId} orderState={detail.state} />
    </>}
  </main>;
}

function DetailIcon({ name }: { name: "back" | "copy" | "truck" | "calendar" | "delivery" }) {
  return <img className="order-detail-icon" src={"/images/order-detail/" + name + ".svg"} alt="" />;
}

function orderDate(value: string) {
  return new Intl.DateTimeFormat("es-PE", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Lima",
  }).format(new Date(value));
}

const placeholder = "/images/product-placeholder.svg";

function OrderProducts({ lines }: { lines: OrderLine[] | null | undefined }) {
  return <section className="order-detail-section order-detail-products">
    <h2>Productos del pedido</h2>
    {lines === undefined ? <p role="status">Cargando productos…</p>
      : lines === null ? <p>No pudimos cargar los productos de este pedido.</p>
      : !lines.length ? <p>Este pedido no tiene productos registrados.</p>
      : <>
        <table role="table" className="order-detail-products__table" aria-label="Productos del pedido">
          <thead><tr><th scope="col">Producto / SKU</th><th scope="col">Cant.</th><th scope="col">Precio unitario de compra</th><th scope="col">Subtotal</th></tr></thead>
          <tbody role="rowgroup">{lines.map((line, index) => {
            const price = line.purchaseUnitPrice;
            return <tr role="row" key={line.sku + ":" + index}>
              <td role="cell"><div className="order-detail-product">
                <img src={line.product?.image?.url ?? placeholder} alt="" width="64" height="64" loading="lazy"
                  onError={(event) => { if (event.currentTarget.getAttribute("src") !== placeholder) event.currentTarget.src = placeholder; }} />
                <div><strong>{line.product?.name || line.description || "Producto " + line.sku}</strong><small>SKU: {line.sku}</small></div>
              </div></td>
              <td role="cell"><span className="order-detail-mobile-label" aria-hidden="true">Cantidad</span>{line.quantity}</td>
              <td role="cell"><span className="order-detail-mobile-label" aria-hidden="true">Precio unitario</span>{price ? money(price.amount, price.currency) : "—"}</td>
              <td role="cell"><span className="order-detail-mobile-label" aria-hidden="true">Subtotal</span>{price ? money(price.amount * line.quantity, price.currency) : "—"}</td>
            </tr>;
          })}</tbody>
        </table>
        <p className="order-detail-products__note">Precios registrados al momento de la compra.</p>
      </>}
  </section>;
}

function OrderPayment({ detail }: { detail: OrderDetail }) {
  const { total, payment } = detail;
  return <section className="order-detail-section order-detail-payment">
    <h2>Resumen de pago</h2>
    <dl>
      {payment?.subtotal !== undefined && <div><dt>Subtotal</dt><dd>{money(payment.subtotal, total.currency)}</dd></div>}
      {payment?.discount !== undefined && <div className="order-detail-discount"><dt>Descuento aplicado</dt><dd>{money(payment.discount === 0 ? 0 : -payment.discount, total.currency)}</dd></div>}
      {payment?.shipping !== undefined && <div><dt>Envío</dt><dd>{money(payment.shipping, total.currency)}</dd></div>}
      <div className="order-detail-total"><dt>Total del pedido</dt><dd>{money(total.amount, total.currency)}</dd></div>
    </dl>
  </section>;
}
