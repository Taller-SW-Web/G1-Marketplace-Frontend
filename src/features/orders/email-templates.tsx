import "server-only";

import { renderToStaticMarkup } from "react-dom/server";

declare const safeConfiguredUrlBrand: unique symbol;

export type SafeConfiguredUrl = string & { readonly [safeConfiguredUrlBrand]: true };

/** Minimal, public C-002 fields accepted by the server renderer. No recipient or event transport data. */
export type ShipmentEmailPayload = {
  orderId: string;
  stateLabel: string;
  occurredAt: string;
  estimatedDelivery?: string;
  /** Must be an approved public message; arbitrary provider or operational text is not accepted by contract. */
  publicMessage?: string;
};

export type ShipmentEmailRenderInput = {
  payload: ShipmentEmailPayload;
  trackingUrl: string;
  supportUrl: string;
};

export type RenderedShipmentEmail = {
  subject: string;
  html: string;
  text: string;
};

type NormalizedShipmentEmail = {
  orderId: string;
  stateLabel: string;
  occurredAt: string;
  estimatedDelivery?: string;
  publicMessage?: string;
  trackingUrl: SafeConfiguredUrl;
  supportUrl: SafeConfiguredUrl;
  subject: string;
  occurredAtLocalized: string;
  estimatedDeliveryLocalized?: string;
};

function configuredOrigin(): URL {
  const configured = process.env.G1_WEB_ORIGIN
    ?? (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:3000" : "");
  if (!configured) throw new Error("G1_WEB_ORIGIN is required to render shipment email links");

  let origin: URL;
  try {
    origin = new URL(configured);
  } catch {
    throw new Error("G1_WEB_ORIGIN must be an absolute origin");
  }

  const localHttp = process.env.NODE_ENV !== "production"
    && origin.protocol === "http:"
    && ["localhost", "127.0.0.1"].includes(origin.hostname);
  if ((!localHttp && origin.protocol !== "https:") || origin.username || origin.password
    || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error("G1_WEB_ORIGIN must be a safe HTTPS origin");
  }
  return origin;
}

function safeInternalUrl(value: string, origin: URL, expectedPath?: string): SafeConfiguredUrl {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Email links must be absolute configured URLs");
  }

  const localHttp = process.env.NODE_ENV !== "production"
    && url.protocol === "http:"
    && ["localhost", "127.0.0.1"].includes(url.hostname);
  if ((!localHttp && url.protocol !== "https:") || url.origin !== origin.origin
    || url.username || url.password || url.search || url.hash || value !== value.trim()
    || (expectedPath && url.pathname !== expectedPath)) {
    throw new Error("Email links must be safe internal URLs without credentials or query data");
  }
  return url.toString() as SafeConfiguredUrl;
}

function safeHeader(value: string, label: string): string {
  const clean = value.trim();
  const hasControlCharacter = Array.from(clean).some((character) => {
    const code = character.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });
  if (!clean || clean.length > 180 || hasControlCharacter) {
    throw new Error(`Invalid email ${label}`);
  }
  return clean;
}

function localizedDate(value: string, includeTime: boolean): string {
  const isCalendarDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(isCalendarDate ? `${value}T00:00:00.000Z` : value);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid shipment email date");
  if (isCalendarDate && date.toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid shipment email date");
  }
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "long",
    ...(includeTime ? { timeStyle: "short" as const } : {}),
    timeZone: isCalendarDate ? "UTC" : "America/Lima",
  }).format(date);
}

function normalize(input: ShipmentEmailRenderInput): NormalizedShipmentEmail {
  const orderId = safeHeader(input.payload.orderId, "order ID");
  if (!/^PED-\d{4}-\d{5}$/.test(orderId)) throw new Error("Invalid shipment email order ID");

  const stateLabel = safeHeader(input.payload.stateLabel, "state label");
  const occurredAt = input.payload.occurredAt;
  const occurredAtLocalized = localizedDate(occurredAt, true);
  const estimatedDelivery = input.payload.estimatedDelivery?.trim() || undefined;
  const estimatedDeliveryLocalized = estimatedDelivery
    ? localizedDate(estimatedDelivery, false)
    : undefined;
  const publicMessage = input.payload.publicMessage?.trim() || undefined;
  const origin = configuredOrigin();
  const expectedTrackingPath = `/mis-pedidos/${encodeURIComponent(orderId)}/seguimiento`;
  const trackingUrl = safeInternalUrl(input.trackingUrl, origin, expectedTrackingPath);
  const supportUrl = safeInternalUrl(input.supportUrl, origin);
  const subject = safeHeader(`Actualización de tu pedido ${orderId}: ${stateLabel}`, "subject");

  return {
    orderId,
    stateLabel,
    occurredAt,
    estimatedDelivery,
    publicMessage,
    trackingUrl,
    supportUrl,
    subject,
    occurredAtLocalized,
    estimatedDeliveryLocalized,
  };
}

/** Server-only C-002 email document; it renders content but never requests or sends anything. */
export function ShipmentEmailTemplate({ payload, trackingUrl, supportUrl }: {
  payload: ShipmentEmailPayload;
  trackingUrl: SafeConfiguredUrl;
  supportUrl: SafeConfiguredUrl;
}) {
  const normalized = normalize({ payload, trackingUrl, supportUrl });
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Actualización de tu pedido</title>
      </head>
      <body style={{ margin: 0, padding: 0, backgroundColor: "#f4f6f8", color: "#17212b", fontFamily: "Arial, sans-serif" }}>
        <div style={{ display: "none", maxHeight: 0, overflow: "hidden" }}>
          Tu pedido tiene una actualización: {normalized.stateLabel}
        </div>
        <main style={{ boxSizing: "border-box", width: "100%", maxWidth: 600, margin: "0 auto", padding: 24, backgroundColor: "#ffffff" }}>
          <header style={{ marginBottom: 24 }}>
            <strong>Inka Athletics · Marketplace</strong>
          </header>
          <section>
            <h1>Tu pedido tiene una actualización</h1>
            <p>
              <strong>Pedido:</strong> {normalized.orderId}<br />
              <strong>Estado:</strong> {normalized.stateLabel}<br />
              <strong>Actualizado el:</strong> {normalized.occurredAtLocalized}
            </p>
            {normalized.estimatedDeliveryLocalized && (
              <p><strong>Entrega estimada:</strong> {normalized.estimatedDeliveryLocalized}</p>
            )}
            {normalized.publicMessage && <p>{normalized.publicMessage}</p>}
            <p>
              <a href={normalized.trackingUrl} style={{ color: "#174ea6", textDecoration: "underline" }}>
                Ver seguimiento
              </a>
            </p>
            <p>
              <a href={normalized.supportUrl} style={{ color: "#174ea6", textDecoration: "underline" }}>
                Canales oficiales de ayuda
              </a>
            </p>
          </section>
          <footer style={{ marginTop: 32, borderTop: "1px solid #d8dee5", paddingTop: 16 }}>
            <p>Recibes este mensaje por una actualización de tu pedido en Marketplace.</p>
          </footer>
        </main>
      </body>
    </html>
  );
}

/** Deterministic C-002 HTML/plain-text render. This function does not enqueue or deliver email. */
export function renderShipmentUpdateEmail(input: ShipmentEmailRenderInput): RenderedShipmentEmail {
  const normalized = normalize(input);
  const html = `<!doctype html>${renderToStaticMarkup(
    <ShipmentEmailTemplate
      payload={input.payload}
      trackingUrl={normalized.trackingUrl}
      supportUrl={normalized.supportUrl}
    />,
  )}`;
  const text = [
    normalized.subject,
    "",
    "Tu pedido tiene una actualización.",
    `Pedido: ${normalized.orderId}`,
    `Estado: ${normalized.stateLabel}`,
    `Actualizado el: ${normalized.occurredAtLocalized}`,
    ...(normalized.estimatedDeliveryLocalized ? [`Entrega estimada: ${normalized.estimatedDeliveryLocalized}`] : []),
    ...(normalized.publicMessage ? [normalized.publicMessage] : []),
    `Ver seguimiento: ${normalized.trackingUrl}`,
    `Ayuda: ${normalized.supportUrl}`,
  ].join("\n");
  return { subject: normalized.subject, html, text };
}
