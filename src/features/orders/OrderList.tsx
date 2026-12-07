import Link from "next/link";
import type { OrderSummary } from "./types";
import { OrderReorderControl } from "./ReorderAction";
import { useEffect, useState } from "react";
import { isCatalogPage, readCatalog } from "@/features/catalog/api";
import { fetchProductVariants } from "@/features/catalog/services/product-variants.service";
import { fetchProductPrice } from "@/features/catalog/services/product-price.service";
import type { ProductCardDTO } from "@/features/catalog/types";
import { loadListingPrice } from "@/features/catalog/hooks/useListingPrice";

type Line = { sku: string; quantity: number; description?: string; name?: string; image?: string; price?: number; currency?: string };
const placeholder = "/images/product-placeholder.svg";

async function enrichLine(line: Line, signal: AbortSignal): Promise<Line> {
  const code = line.sku.split("-").find(part => /^(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{4,20}$/i.test(part));
  if (!code) return line;
  try {
    const { data } = await readCatalog(`products?${new URLSearchParams({ q: code, pageSize: "3" })}`, isCatalogPage, signal);
    for (const product of data.data) {
      const variants = await fetchProductVariants(product.slug, signal);
      const matchesSku = variants.data.hasVariants
        ? variants.data.variants.some(variant => variant.sku === line.sku)
        : variants.data.baseSku === line.sku;
      if (variants.data.productId !== product.productId || !matchesSku) continue;
      const variant = variants.data.variants.find(item => item.sku === line.sku);
      const found: Line = { ...line, name: product.name, image: variant?.image?.url ?? product.image?.url };
      try {
        const { data: current } = await fetchProductPrice(product.slug, line.sku, signal);
        if (current.productId === product.productId && current.sku === line.sku) {
          found.price = current.price.saleAmount ?? current.price.regularAmount;
          found.currency = current.price.currency;
        }
      } catch { /* Show the item without an unconfirmed price. */ }
      return found;
    }
  } catch { /* A catalog outage must not hide the order. */ }
  return line;
}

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
export function OrderList({ orders, reorderEnabled = false }: { orders: OrderSummary[]; reorderEnabled?: boolean }) {
  const [lines, setLines] = useState<Record<string, Line[] | null>>({});
  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) setLines({}); });
    let cursor = 0;
    const worker = async () => {
      while (!controller.signal.aborted && cursor < orders.length) {
        const order = orders[cursor++];
        let result: Line[] | null = null;
        try {
          const response = await fetch(`/api/orders/${encodeURIComponent(order.orderId)}/lines`, { cache: "no-store", signal: controller.signal });
          if (response.ok) {
            const payload: unknown = await response.json();
            if (payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown }).data)) {
              const data = (payload as { data: unknown[] }).data;
              if (data.every(item => item && typeof item === "object" && typeof (item as Line).sku === "string" && Number.isSafeInteger((item as Line).quantity) && (item as Line).quantity > 0)) {
                result = await Promise.all(data.map(item => enrichLine(item as Line, controller.signal)));
              }
            }
          }
        } catch { /* Keep the order summary when its lines are unavailable. */ }
        if (!controller.signal.aborted) setLines(current => ({ ...current, [order.orderId]: result }));
      }
    };
    void Promise.all(Array.from({ length: Math.min(3, orders.length) }, worker));
    return () => controller.abort();
  }, [orders]);
  return <>
    <div className="orders-redesign-list">{orders.map(order => <article className="orders-redesign" key={order.orderId}>
      <header className="orders-redesign__header"><strong>{order.orderId}</strong><span>{formatDate(order.createdAt)}</span><StatusBadge state={order.state} /></header>
      <div className="orders-redesign__body">
        <div className="orders-redesign__products">{lines[order.orderId] === undefined ? <p>Cargando productos…</p>
          : lines[order.orderId] === null ? <p>No pudimos cargar los productos de este pedido.</p>
          : (lines[order.orderId] ?? []).map(line => <div className="orders-redesign__line" key={line.sku}>
            <img src={line.image ?? placeholder} alt="" loading="lazy" width="96" height="96" onError={event => { event.currentTarget.src = placeholder; }} />
            <div><strong>{line.name ?? line.description ?? `Producto ${line.sku}`}</strong><small>SKU: {line.sku}</small><span>Cantidad: {line.quantity}</span>
              {line.price !== undefined && line.currency && <span>Precio actual: {new Intl.NumberFormat("es-PE", { style: "currency", currency: line.currency }).format(line.price)} c/u</span>}
            </div>
          </div>)}
        </div>
        <div className="orders-redesign__aside"><span>Total pagado: <strong>{formatMoney(order)}</strong></span>
          <Link className="button button--secondary button--sm" href={`/mis-pedidos/${encodeURIComponent(order.orderId)}`}>Ver detalle</Link>
          {reorderEnabled && <OrderReorderControl orderId={order.orderId} compact />}
        </div>
      </div>
    </article>)}</div>
    <MoreToBuy />
  </>;
}
