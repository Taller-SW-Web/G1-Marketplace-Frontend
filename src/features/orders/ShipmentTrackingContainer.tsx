"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { TrackingIllustration } from "@/shared/ui/Illustrations";
import { OrdersRequestError, readOrderLines, readOrderTracking } from "./api";
import { isShipmentInTransit, shipmentLabel, shipmentStage, shipmentTone, ShipmentTimeline, TrackingIcon } from "./ShipmentTimeline";
import type { OrderLine, OrderTracking, OrderTrackingResponse } from "./types";
import "./orders-ux.css";
import "./shipment-tracking.css";

type TrackingError = { code: string; message: string };
type TrackingResult = { key: string; orderId: string; data?: OrderTrackingResponse; checkedAt?: string; error?: TrackingError };

const localDay = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Lima" });
const localDateTime = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" });
const placeholder = "/images/shipment-tracking/product.svg";

export function ShipmentTrackingContainer({ orderId }: { orderId: string }) {
  const [result, setResult] = useState<TrackingResult>();
  const [retry, setRetry] = useState(0);
  const [products, setProducts] = useState<{ orderId: string; lines: OrderLine[] | null }>();
  const [copy, setCopy] = useState<{ orderId: string; message: string }>();

  const key = orderId + ":" + retry;
  const current = result?.orderId === orderId ? result : undefined;
  const loading = current?.key !== key;
  const response = current?.data;
  const preparing = response != null && "orderState" in response;
  const data = preparing ? null : response;
  const error = loading ? undefined : current?.error;
  const denied = error?.code === "ORDER_NOT_AVAILABLE";
  const unauthenticated = error?.code === "UNAUTHENTICATED";
  const available = Boolean(data);
  const state = data?.state;
  const stage = state ? shipmentStage(state) : undefined;
  const badgeIcon = stage === "FALLIDO" ? "badge-failed" : stage === "DEVUELTO_A_ORIGEN" ? "badge-returned" : undefined;
  const stateLabel = state ? shipmentLabel(state, data?.stateLabel) : undefined;
  const badgeLabel = stage === "FALLIDO" ? "Entrega fallida" : stateLabel;
  const backHref = "/mis-pedidos/" + encodeURIComponent(orderId);

  useEffect(() => {
    const controller = new AbortController();
    void readOrderTracking(orderId, controller.signal).then((tracking) => {
      if (!controller.signal.aborted) setResult({ key, orderId, data: tracking, checkedAt: new Date().toISOString() });
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      const requestError = reason instanceof OrdersRequestError
        ? { code: reason.code, message: reason.message }
        : { code: "TRACKING_UNAVAILABLE", message: "No pudimos cargar el seguimiento." };
      const mayKeepData = requestError.code !== "ORDER_NOT_AVAILABLE" && requestError.code !== "UNAUTHENTICATED";
      if (!mayKeepData) setProducts(undefined);
      setResult(previous => ({
        ...(mayKeepData && previous?.orderId === orderId ? previous : {}),
        key, orderId, error: requestError,
      }));
    });
    return () => controller.abort();
  }, [orderId, key]);

  useEffect(() => {
    if (!available) return;
    const controller = new AbortController();
    void readOrderLines(orderId, controller.signal).catch(() => null).then((lines) => {
      if (!controller.signal.aborted) setProducts({ orderId, lines });
    });
    return () => controller.abort();
  }, [available, orderId]);

  const refresh = <Button variant="secondary" disabled={loading} onClick={() => setRetry(value => value + 1)}
    startIcon={<><TrackingIcon name="refresh" className="tracking-mobile-icon" /><TrackingIcon name="desktop-refresh" className="tracking-desktop-icon" /></>}>
    {loading && data ? "Actualizando seguimiento…" : "Actualizar seguimiento"}
  </Button>;

  return <main className="order-detail-page tracking-page">
    <nav className={data ? "orders-breadcrumb tracking-navigation tracking-navigation--available" : "orders-breadcrumb tracking-navigation"} aria-label="Ruta de navegación">
      <Link href="/">Inicio</Link><span aria-hidden="true">›</span><Link href="/mis-pedidos" className="tracking-navigation-orders">Mis pedidos</Link><span aria-hidden="true">›</span>
      {(data || (data === null && !error && !loading)) && <><Link href={backHref}>Detalle</Link><span aria-hidden="true">›</span></>}
      <span aria-current="page">Seguimiento</span>
      {data && <Link href={backHref} className="tracking-navigation-back"><TrackingIcon name="back" className="tracking-mobile-icon" /><TrackingIcon name="desktop-back" className="tracking-desktop-icon" />Volver al pedido</Link>}
    </nav>
    <header className={data ? "order-detail-section tracking-order-header" : "orders-heading"}>
      <div className="tracking-heading-row">
        <h1>Seguimiento del pedido</h1>
        {(data || (data === null && !error && !loading)) && <strong className="tracking-order-code">{orderId}</strong>}
        {data && <Button variant="secondary" size="sm" startIcon={<TrackingIcon name="copy" />} onClick={async () => {
          try {
            await navigator.clipboard.writeText(orderId);
            setCopy({ orderId, message: "Código copiado" });
          } catch {
            setCopy({ orderId, message: "No se pudo copiar el código" });
          }
        }}>Copiar</Button>}
      </div>
      {data && <>
        <span className={"order-status tracking-state order-status--" + shipmentTone(data.state)} aria-label={"Estado actual: " + badgeLabel}>
          {badgeIcon ? <TrackingIcon name={badgeIcon} /> : isShipmentInTransit(data.state)
            ? <><TrackingIcon name="truck" className="tracking-mobile-icon" /><TrackingIcon name="desktop-truck" className="tracking-desktop-icon" /></>
            : <span className="order-status__dot" aria-hidden="true" />}
          {badgeLabel}
        </span>
        {isShipmentInTransit(data.state) && <p className="tracking-status-note">Tu pedido ya fue despachado.</p>}
        {current?.checkedAt && <p className="tracking-consulted" aria-live="polite"><TrackingIcon name="clock" className="tracking-desktop-icon" />Última consulta <time dateTime={current.checkedAt}>{localDateTime.format(new Date(current.checkedAt))}</time></p>}
        {copy?.orderId === orderId && <p className="tracking-copy" role="status">{copy.message}</p>}
      </>}
    </header>
    {!data && loading && <p role="status" aria-live="polite">Consultando seguimiento…</p>}
    {!data && error && <EmptyState className="orders-error"
      title={denied ? "Pedido no disponible" : unauthenticated ? "Sesión vencida" : "No pudimos consultar el seguimiento"}
      description={error.message}
      actions={denied ? undefined : unauthenticated ? <Link className="button button--primary button--md" href="/login?returnTo=%2Fmis-pedidos">Iniciar sesión</Link>
        : <Button variant="primary" onClick={() => setRetry(value => value + 1)}>Reintentar</Button>} />}
    {data === null && !loading && !error && <EmptyState className="tracking-pending" icon={<TrackingIllustration />}
      title={preparing ? "Tu pedido está en preparación" : "El pedido aún no está en despacho"}
      description={preparing ? "Podrás ver los avances del envío cuando el centro de despacho reciba tu pedido." : "Puedes volver a consultar cuando cambie el estado."}
      actions={refresh} />}
    {data && <div className="tracking-layout">
      <div className="tracking-context">
        <DeliveryDate tracking={data} />
        <TrackingDelivery tracking={data} />
        <TrackingProducts lines={products?.orderId === orderId ? products.lines : undefined} />
      </div>
      <div className="tracking-main">
        <ShipmentTimeline state={data.state} stateLabel={data.stateLabel} milestones={data.milestones} orderMilestones={data.orderMilestones} />
        <div className="tracking-refresh">
          {error && <p role="alert" className="tracking-update-error">{error.message}</p>}
          {refresh}
        </div>
        <p className="tracking-note"><TrackingIcon name="info" />El seguimiento muestra los estados de entrega. La ubicación en vivo queda fuera de esta vista.</p>
        <Link className="button button--primary button--md tracking-back" href={backHref}>
          <TrackingIcon name="return" className="tracking-mobile-icon" />Volver al pedido<TrackingIcon name="desktop-return" className="tracking-desktop-icon" />
        </Link>
      </div>
    </div>}
  </main>;
}

function DeliveryDate({ tracking }: { tracking: OrderTracking }) {
  const stage = shipmentStage(tracking.state);
  if (stage === "FALLIDO") return <section className="order-detail-section tracking-eta tracking-incident tracking-incident--failed">
    <h2>No se pudo entregar</h2>
    <p>El paquete está regresando al centro de despacho.</p>
    <p className="tracking-incident-note">Próxima fecha de entrega por confirmar.</p>
  </section>;
  if (stage === "DEVUELTO_A_ORIGEN") return <section className="order-detail-section tracking-eta tracking-incident tracking-incident--returned">
    <h2>Despacho cerrado</h2>
    <p>El paquete volvió al centro y la entrega se cerró sin completarse.</p>
  </section>;
  const delivered = stage === "ENTREGADO";
  const cancelled = shipmentTone(tracking.state) === "cancelled";
  const deliveredAt = [...tracking.milestones]
    .filter(({ state }) => shipmentStage(state) === "ENTREGADO")
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]?.at;
  const estimate = tracking.estimatedDelivery;
  const estimateDate = estimate ? new Date(estimate.length === 10 ? estimate + "T12:00:00Z" : estimate) : undefined;
  return <section className="order-detail-section tracking-eta">
    {delivered ? <>
      <h2><span className="tracking-calendar"><TrackingIcon name="calendar" /></span>Entregado</h2>
      {deliveredAt && <p><time dateTime={deliveredAt}>{localDateTime.format(new Date(deliveredAt))}</time></p>}
    </> : cancelled ? <h2>{shipmentLabel(tracking.state)}</h2> : <>
      <h2><span className="tracking-calendar"><TrackingIcon name="calendar" /></span>{estimate ? "Entrega estimada" : "Fecha de entrega por confirmar"}</h2>
      {estimateDate && <p className="tracking-eta-date"><time dateTime={estimate}>{localDay.format(estimateDate)}</time></p>}
      <p className="tracking-eta-reference">Horario de referencia de 9 a. m. a 6 p. m.<br />Sujeto a confirmación del operador logístico.</p>
    </>}
  </section>;
}

function TrackingDelivery({ tracking }: { tracking: OrderTracking }) {
  const { delivery, maskedContact } = tracking;
  const address = [...new Set([delivery?.address, delivery?.district, delivery?.province, delivery?.department].filter(Boolean))].join(", ");
  const contact = [maskedContact?.email, maskedContact?.phone].filter(Boolean).join(" · ");
  if (!address && !contact) return null;
  return <section className="order-detail-section tracking-delivery">
    <h2>Datos de entrega</h2>
    <dl>
      {address && <div><dt><TrackingIcon name="delivery" className="tracking-mobile-icon" /><TrackingIcon name="desktop-delivery" className="tracking-desktop-icon" />Dirección de envío</dt><dd>{address}</dd></div>}
      {contact && <div><dt><TrackingIcon name="lock" />Contacto enmascarado</dt><dd>{contact}</dd></div>}
    </dl>
  </section>;
}

function TrackingProducts({ lines }: { lines: OrderLine[] | null | undefined }) {
  return <section className="order-detail-section tracking-products">
    <h2>Productos del pedido{lines?.length ? " (" + lines.length + ")" : ""}</h2>
    {lines === undefined ? <p role="status">Cargando productos…</p> :
      lines === null ? <p>No pudimos cargar los productos de este pedido.</p> :
      !lines.length ? <p>Este pedido no tiene productos registrados.</p> :
      <ul>{lines.map((line, index) => <li key={line.sku + ":" + index}>
        <div className="tracking-product-image">
          <img src={line.product?.image?.url ?? placeholder} alt="" loading="lazy"
            className={line.product?.image?.url ? "tracking-product-photo" : undefined}
            onError={event => {
              if (event.currentTarget.getAttribute("src") === placeholder) return;
              event.currentTarget.src = placeholder;
              event.currentTarget.classList.remove("tracking-product-photo");
            }} />
        </div>
        <div><strong>{line.product?.name || line.description || "Producto " + line.sku}</strong><small>Cantidad: {line.quantity}</small></div>
      </li>)}</ul>}
  </section>;
}
