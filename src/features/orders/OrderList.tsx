import Link from "next/link";
import type { OrderHistoryEntry, OrderLine, OrderSummary } from "./types";
import { readOrderLines } from "./api";
import { OrderReorderControl } from "./ReorderAction";
import { OrderDeliveryFeedback } from "@/features/csat/OrderDeliveryFeedback";
import { useEffect, useState } from "react";
import { isCatalogPage, readCatalog } from "@/features/catalog/api";
import type { ProductCardDTO } from "@/features/catalog/types";
import { loadListingPrice } from "@/features/catalog/hooks/useListingPrice";

const placeholder = "/images/product-placeholder.svg";

function MoreProduct({ product }: { product: ProductCardDTO }) {
  const [price, setPrice] = useState<{ amount: number; currency: string }>();
  useEffect(() => {
    let active = true;
    void loadListingPrice(product.slug, product.productId).then(result => {
      if (active && result) setPrice({ amount: result.price.saleAmount ?? result.price.regularAmount, currency: result.price.currency });
    });
    return () => { active = false; };
  }, [product.slug, product.productId]);
  return <Link href={`/productos/${encodeURIComponent(product.slug)}`} className="orders-more__item">
    <img src={product.image?.url ?? placeholder} alt="" loading="lazy" width="160" height="150" />
    <span>{product.name}</span>{price !== undefined && <strong>{new Intl.NumberFormat("es-PE", { style: "currency", currency: price.currency }).format(price.amount)}</strong>}<small>Ver producto →</small>
  </Link>;
}

function MoreToBuy() {
  const [products, setProducts] = useState<ProductCardDTO[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    readCatalog("products?page=0&pageSize=6", isCatalogPage, controller.signal)
      .then(({ data }) => setProducts(data.data)).catch(() => undefined);
    return () => controller.abort();
  }, []);
  if (!products.length) return null;
  return <section className="orders-more" aria-labelledby="orders-more-title"><h2 id="orders-more-title">Más para comprar</h2>
    <div className="orders-more__grid">{products.map(product => <MoreProduct key={product.productId} product={product} />)}</div>
  </section>;
}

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

/** Responsive presentation of the current page of the customer's orders. */
export function OrderList({ orders, reorderEnabled = false, selectiveReorder = false }: { orders: OrderHistoryEntry[]; reorderEnabled?: boolean; selectiveReorder?: boolean }) {
  const [lines, setLines] = useState<Record<string, OrderLine[] | null>>({});
  useEffect(() => {
    const missing = orders.filter((order) => order.lines === undefined);
    if (!missing.length) return;
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) setLines({}); });
    let cursor = 0;
    const worker = async () => {
      while (!controller.signal.aborted && cursor < missing.length) {
        const order = missing[cursor++];
        const result = await readOrderLines(order.orderId, controller.signal).catch(() => null);
        if (!controller.signal.aborted) setLines(current => ({ ...current, [order.orderId]: result }));
      }
    };
    void Promise.all(Array.from({ length: Math.min(3, missing.length) }, worker));
    return () => controller.abort();
  }, [orders]);
  return <>
    <div className="orders-redesign-list">{orders.map(order => {
      const orderLines = order.lines ?? lines[order.orderId];
      return <article className="orders-redesign" key={order.orderId}>
        <header className="orders-redesign__header"><strong>{order.orderId}</strong><span>{formatDate(order.createdAt)}</span><StatusBadge state={order.state} /></header>
        <div className="orders-redesign__body">
          <div className="orders-redesign__products">{orderLines === undefined ? <p>Cargando productos…</p>
            : orderLines === null ? <p>No pudimos cargar los productos de este pedido.</p>
            : orderLines.length === 0 ? <p>Este pedido no tiene productos registrados.</p>
            : orderLines.map((line, index) => <div className="orders-redesign__line" key={line.sku + ":" + index}>
              <img src={line.product?.image?.url ?? placeholder} alt="" loading="lazy" width="96" height="96" onError={event => { event.currentTarget.src = placeholder; }} />
              <div><strong>{line.product?.name ?? line.description ?? `Producto ${line.sku}`}</strong><small>SKU: {line.sku}</small><span>Cantidad: {line.quantity}</span>
                {line.purchaseUnitPrice && Number.isFinite(line.purchaseUnitPrice.amount) && line.purchaseUnitPrice.amount >= 0 && /^[A-Z]{3}$/.test(line.purchaseUnitPrice.currency) && <span className="orders-purchase-price">Precio al que se compró: {new Intl.NumberFormat("es-PE", { style: "currency", currency: line.purchaseUnitPrice.currency }).format(line.purchaseUnitPrice.amount)} c/u</span>}
              </div>
            </div>)}
          </div>
          <div className="orders-redesign__aside"><span>Total pagado: <strong>{formatMoney(order)}</strong></span>
            <Link className="button button--secondary button--sm" href={`/mis-pedidos/${encodeURIComponent(order.orderId)}`}>Ver detalle</Link>
            {reorderEnabled && <OrderReorderControl selective={selectiveReorder} orderId={order.orderId} compact />}
          </div>
        </div>
        <OrderDeliveryFeedback orderId={order.orderId} orderState={order.state} />
      </article>;
    })}</div>
    <MoreToBuy />
  </>;
}
