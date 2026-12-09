import type { OrderTracking } from "./types";

const stages: Record<string, string> = {
  CREADO: "Creado", PAGADO: "Pagado", EN_PREPARACION: "En preparación", PREPARANDO: "En preparación",
  DESPACHADO: "Despachado", EN_RUTA: "En tránsito", EN_CAMINO: "En tránsito", EN_TRANSITO: "En tránsito",
  ENTREGADO: "Entregado", ANULADO: "Anulado", CANCELADO: "Cancelado", ASIGNADO: "Asignado",
  PROGRAMADO: "Programado", REPROGRAMADO: "Reprogramado", INCIDENCIA: "Incidencia",
};

export function shipmentStage(state: string) {
  return state.trim().toUpperCase();
}

export function shipmentLabel(state: string) {
  const stage = shipmentStage(state);
  return stages[stage] ?? stage.replaceAll("_", " ");
}

export function isShipmentInTransit(state: string) {
  return ["DESPACHADO", "EN_RUTA", "EN_CAMINO", "EN_TRANSITO"].includes(shipmentStage(state));
}

export function shipmentTone(state: string) {
  if (shipmentStage(state) === "ENTREGADO") return "delivered";
  if (["ANULADO", "CANCELADO"].includes(shipmentStage(state))) return "cancelled";
  return isShipmentInTransit(state) ? "transit" : "neutral";
}

export function TrackingIcon({ name, className }: { name: string; className?: string }) {
  return <img className={className ? "tracking-icon " + className : "tracking-icon"} src={"/images/shipment-tracking/" + name + ".svg"} alt="" />;
}

const milestoneTime = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" });

export function ShipmentTimeline({ state, milestones, orderMilestones = [] }: Pick<OrderTracking, "state" | "milestones" | "orderMilestones">) {
  const stage = shipmentStage(state);
  const tone = shipmentTone(state);
  const unique = new Map<string, { state: string; at?: string }>();
  for (const event of [...orderMilestones, ...milestones]) {
    unique.set(shipmentStage(event.state) + ":" + event.at, event);
  }
  const events = [...unique.values()].sort((a, b) => Date.parse(a.at ?? "") - Date.parse(b.at ?? ""));
  let active = events.findLastIndex((item) => shipmentStage(item.state) === stage);
  if (active === -1 && isShipmentInTransit(stage)) active = events.findLastIndex((item) => isShipmentInTransit(item.state));
  if (active === -1) {
    active = events.length;
    events.push({ state });
  }
  const showPending = tone === "transit" && !events.some((event) => shipmentStage(event.state) === "ENTREGADO");
  return <section className="order-detail-section tracking-timeline" aria-labelledby="tracking-history">
    <h2 id="tracking-history">Historial de despacho</h2>
    <ol className="tracking-events">
      {events.map((event, index) => <li key={shipmentStage(event.state) + ":" + (event.at ?? "current")}
        className={index === active ? "tracking-event--active tracking-event--" + tone : "tracking-event--complete"}
        aria-current={index === active ? "step" : undefined}>
        <span className="tracking-event__marker" aria-hidden="true"><TrackingIcon name={index === active && tone === "transit" ? "truck" : "completed"} /></span>
        <div className="tracking-event__content">
          <strong>{shipmentLabel(event.state)}</strong>
          {index === active && <span className="tracking-event__label">Actual</span>}
          {event.at && <time dateTime={event.at}>{milestoneTime.format(new Date(event.at))}</time>}
        </div>
      </li>)}
      {showPending && <li className="tracking-event--pending">
        <span className="tracking-event__marker" aria-hidden="true"><TrackingIcon name="pending" /></span>
        <div className="tracking-event__content"><strong>Entregado</strong><small>Pendiente</small></div>
      </li>}
    </ol>
  </section>;
}
